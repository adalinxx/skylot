//! Transaction-scope validity policy for a Skylot country: one chain, many
//! cities, each with a map of its own. A city is 16 by 16 blocks of nine lots.
//!
//! | Record                      | Holds                                      |
//! |-----------------------------|--------------------------------------------|
//! | `city/<name>`               | its founder                                |
//! | `land/<city>/<bx>,<by>`     | the block it was opened from               |
//! | `lot/<city>/<x>,<y>`        | `<owner>[@<price>] <put> <floors> <style>` |
//! | `road/<city>/<v\|h>,<x>,<y>`| `<builder>[ <0\|1> <city it leads to>]`    |
//! | `art/<city>/<x>,<y>`        | the design of the building and its ground  |
//! | `door/<city>/<x>,<y>`       | `<owner> <https address> <name>`           |
//! | `res/<owner>/<name>`        | a character others can see                 |
//! | `user/<owner>/design/<name>`| `<owner> <price> <height> <a building>`    |
//! | `user/<owner>/<anything>`   | anything else of theirs                    |
//!
//! - **Found**: anyone, under an unused name, burning `FOUND`. The city starts
//!   as its middle block.
//! - **Open**: whoever holds a lot in a block that leads there. The middle
//!   block leads eight ways, every other block four. It burns the block's price
//!   times its neighbour's, over what was spent building in the neighbour, and
//!   never more than `FOUND`.
//! - **Build**: the first floor is free, the next burns 14, and each one after
//!   that twice the last.
//! - **Road**: whoever holds a lot beside it, burning `ROAD`.
//! - **Sell**: anyone may take a lot that has a price by paying it. A quarter
//!   of the gain goes to the other lots of the block, by what each spent
//!   building, and the rest to the seller. No price, no sale.
//! - **Design**: anyone may share a building at a price, or at `-`, which keeps
//!   it to themselves. Its height is the
//!   block it was shared at, give or take `FRESH`, and only its price may
//!   change without a new one, so of two alike it is known which came first.
//! - **Use a design**: a lot's art says so by ending `;d:<owner>/<name>`, and
//!   art in small blocks (`f:`) has to. Doing so pays the design's price to its
//!   owner in the same transaction, once for as long as the lot keeps it.
//!
//! Consensus checks every declared old value against the chain and refuses two
//! actions on one key in a block. So an old value is the key's real value, an
//! absent one means a new key, and naming a record unchanged proves it.
#![cfg_attr(not(test), no_std)]

use lattice_policy_rules::{decimal, holding, is_address, transaction_body, Action, Body};

lattice_policy_rules::lattice_policy_abi!(crate::validate);

/// Blocks along each side of a city.
pub const BLOCKS: u64 = 16;
/// The block a city starts as.
pub const MIDDLE: (u64, u64) = (8, 8);
/// Tiles from one street to the next: three lots and the street.
pub const EVERY: u64 = 4;
/// What founding a city burns: the full price of its nine lots.
pub const FOUND: u128 = 525;
/// What one stretch of road burns.
pub const ROAD: u128 = 18;
/// What the second floor burns; each one after it burns twice the last.
pub const FLOOR: u128 = 14;
pub const MAX_FLOORS: u64 = 30;
/// One part in this many of a seller's gain goes to the rest of the block.
pub const SHARE: u128 = 4;
pub const RESIDENT: u128 = 50;
pub const RESIDENT_MAX: usize = 256;
pub const USER_MAX: usize = 4096;
pub const DESIGN_NAME_MAX: usize = 32;
pub const DESIGN_PRICE_MAX: u64 = 1_000_000;
/// How many blocks a design may take to land after it was signed.
pub const FRESH: u64 = 360;
pub const ART_MAX: usize = 8192;
pub const CITY_MAX: usize = 20;
pub const URL_MAX: usize = 200;
pub const DOOR_NAME_MAX: usize = 40;
/// Reading a transaction costs its actions squared, so there is a limit.
pub const ACTIONS_MAX: usize = 64;
/// The burn address: coin credited to it never moves.
pub const BURN: &[u8] = b"bafyreidpifgzf5xtcgjeeruxls2cjah74as3q72wni7yyigzjjc5272d54";
const STYLES: [&[u8]; 3] = [b"glass", b"brick", b"stone"];

/// A lot's price by its squared distance, in tiles, from the middle of its
/// city: `round(18 × (1 + 2.6 × (1 − d ⁄ √128)^1.5))`.
pub const PRICES: [u64; 129] = [
    65, 59, 56, 54, 53, 52, 50, 49, 48, 47, 47, 46, 45, 44, 44, 43, 42, 42, 41, 41,
    40, 39, 39, 38, 38, 38, 37, 37, 36, 36, 35, 35, 35, 34, 34, 33, 33, 33, 32, 32,
    32, 31, 31, 31, 30, 30, 30, 30, 29, 29, 29, 28, 28, 28, 28, 27, 27, 27, 27, 27,
    26, 26, 26, 26, 25, 25, 25, 25, 25, 24, 24, 24, 24, 24, 23, 23, 23, 23, 23, 23,
    22, 22, 22, 22, 22, 22, 22, 21, 21, 21, 21, 21, 21, 21, 21, 20, 20, 20, 20, 20,
    20, 20, 20, 20, 19, 19, 19, 19, 19, 19, 19, 19, 19, 19, 19, 19, 18, 18, 18, 18,
    18, 18, 18, 18, 18, 18, 18, 18, 18,
];

/// The verdict for one policy context. Anything malformed is a rejection.
pub fn validate(context: &[u8]) -> bool {
    check(context).is_some()
}

fn check(context: &[u8]) -> Option<()> {
    let body = Body::parse(transaction_body(context)?)?;
    let height = u64::from_be_bytes(context.get(11..19)?.try_into().ok()?);
    let mut used = None;
    let mut burn: u128 = 0;
    let mut sale = None;
    for (count, action) in body.actions()?.enumerate() {
        let action = action?;
        if count >= ACTIONS_MAX {
            return None;
        }
        let key = Key::parse(action.key)?;
        // Naming a record as it stands is how a transaction proves it.
        if action.old_value.is_some() && action.old_value == action.new_value {
            continue;
        }
        burn = burn.checked_add(match key {
            Key::City(name) => city(&body, &action, name)?,
            Key::Land(at) => land(&body, &action, at)?,
            Key::Lot(at) => match lot(&body, &action, at)? {
                Change::Burns(burn) => burn,
                // One sale at a time, so that what each person is owed is plain.
                Change::Sale if sale.is_none() => {
                    sale = Some((at, Lot::parse(action.old_value?)?));
                    0
                }
                Change::Sale => return None,
            },
            Key::Road(road) => lay(&body, &action, &road)?,
            Key::Art(at) => {
                if let Some(design) = art(&body, &action, at)? {
                    // One at a time, so one credit can't pay twice.
                    if used.replace(design).is_some() {
                        return None;
                    }
                }
                0
            }
            Key::Design(owner, _) => design(&body, &action, owner, height)?,
            Key::Door(at) => door(&body, &action, at)?,
            Key::Resident(owner) => resident(&body, &action, owner)?,
            Key::User(owner) => user(&body, &action, owner)?,
        })?;
    }
    if let Some(design) = used {
        if sale.is_some() {
            return None;
        }
        pay_designer(&body, design)?;
    }
    if let Some((at, sold)) = sale {
        burn = burn.checked_add(pay(&body, at, &sold)?)?;
    }
    (body.credited(BURN)? >= burn).then_some(())
}

// ---------------------------------------------------------------------------
// Keys and values, each with one spelling.

/// A place on a city's map: a block or a lot.
#[derive(Clone, Copy, PartialEq)]
pub struct At<'a> {
    pub city: &'a [u8],
    pub x: u64,
    pub y: u64,
}

impl<'a> At<'a> {
    fn parse(rest: &'a [u8]) -> Option<Self> {
        let (city, place) = split(rest, b'/')?;
        let (x, y) = pair(place)?;
        city_name(city).then_some(At { city, x, y })
    }

    fn lot(rest: &'a [u8]) -> Option<Self> {
        let at = At::parse(rest)?;
        let on = |n: u64| n < BLOCKS * EVERY && n % EVERY != 0;
        (on(at.x) && on(at.y)).then_some(at)
    }

    fn land(rest: &'a [u8]) -> Option<Self> {
        At::parse(rest).filter(|at| at.x < BLOCKS && at.y < BLOCKS)
    }

    /// The block a lot is in.
    fn block(self) -> Self {
        At { x: self.x / EVERY, y: self.y / EVERY, ..self }
    }

    /// The nine lots of a block.
    fn lots(self) -> impl Iterator<Item = At<'a>> {
        (0..9).map(move |n| At { x: self.x * EVERY + 1 + n % 3, y: self.y * EVERY + 1 + n / 3, ..self })
    }

    /// The full price of a block's nine lots.
    pub fn price(self) -> u128 {
        self.lots().map(|lot| lot_price(lot.x, lot.y) as u128).sum()
    }
}

/// A lot's price, by how far it is from the middle of its city.
pub fn lot_price(x: u64, y: u64) -> u64 {
    let middle = |block: u64| block * EVERY + EVERY / 2;
    let (dx, dy) = (x.abs_diff(middle(MIDDLE.0)), y.abs_diff(middle(MIDDLE.1)));
    PRICES[((dx * dx + dy * dy) as usize).min(PRICES.len() - 1)]
}

/// A stretch of street from one crossing to the next: down (`v`) or across
/// (`h`) from the crossing `x`,`y`, counted in blocks.
struct Road<'a> {
    down: bool,
    from: At<'a>,
}

impl<'a> Road<'a> {
    fn parse(rest: &'a [u8]) -> Option<Self> {
        let (city, place) = split(rest, b'/')?;
        let (way, place) = split(place, b',')?;
        let (x, y) = pair(place)?;
        let down = match way {
            b"v" => true,
            b"h" => false,
            _ => return None,
        };
        // Streets also run along the far edge of the map.
        let (along, across) = if down { (y, x) } else { (x, y) };
        (city_name(city) && along < BLOCKS && across <= BLOCKS)
            .then_some(Road { down, from: At { city, x, y } })
    }

    fn beside(&self, lot: At) -> bool {
        let (along, across, from, line) = if self.down {
            (lot.y, lot.x, self.from.y, self.from.x)
        } else {
            (lot.x, lot.y, self.from.x, self.from.y)
        };
        lot.city == self.from.city && along / EVERY == from && across.abs_diff(line * EVERY) == 1
    }
}

enum Key<'a> {
    City(&'a [u8]),
    Land(At<'a>),
    Lot(At<'a>),
    Road(Road<'a>),
    Art(At<'a>),
    Door(At<'a>),
    Resident(&'a [u8]),
    Design(&'a [u8], &'a [u8]),
    User(&'a [u8]),
}

impl<'a> Key<'a> {
    fn parse(key: &'a [u8]) -> Option<Self> {
        let (kind, rest) = split(key, b'/')?;
        Some(match kind {
            b"city" => Key::City(Some(rest).filter(|name| city_name(name))?),
            b"land" => Key::Land(At::land(rest)?),
            b"lot" => Key::Lot(At::lot(rest)?),
            b"road" => Key::Road(Road::parse(rest)?),
            b"art" => Key::Art(At::lot(rest)?),
            b"door" => Key::Door(At::lot(rest)?),
            b"res" => {
                let (owner, name) = split(rest, b'/')?;
                if name.is_empty() || name.contains(&b'/') {
                    return None;
                }
                Key::Resident(owner)
            }
            b"user" => {
                let (owner, name) = split(rest, b'/')?;
                if name.is_empty() {
                    return None;
                }
                match name.strip_prefix(b"design/") {
                    Some(name) => Key::Design(owner, Some(name).filter(|name| design_name(name))?),
                    None => Key::User(owner),
                }
            }
            _ => return None,
        })
    }
}

/// A lot's record.
pub struct Lot<'a> {
    pub owner: &'a [u8],
    /// What it can be bought for; none means it is not for sale.
    pub price: Option<u64>,
    /// What the owner has put in: what they paid, and what they built.
    pub put: u64,
    pub floors: u64,
    pub style: &'a [u8],
}

impl<'a> Lot<'a> {
    pub fn parse(value: &'a [u8]) -> Option<Self> {
        let mut parts = value.split(|&byte| byte == b' ');
        let (owner, price) = holding(parts.next()?)?;
        let put = decimal(parts.next()?)?;
        let floors = decimal(parts.next()?)?;
        let style = parts.next()?;
        (parts.next().is_none()
            && is_address(owner)
            && price != Some(0)
            && floors <= MAX_FLOORS
            && STYLES.contains(&style))
        .then_some(Lot { owner, price, put, floors, style })
    }
}

/// What building this many floors burned.
pub fn spent(floors: u64) -> u128 {
    if floors < 2 { 0 } else { FLOOR * ((1u128 << (floors.min(MAX_FLOORS) - 1)) - 1) }
}

/// A city's name: lowercase letters and digits, in words joined by single
/// hyphens, so that no two names look alike.
fn city_name(name: &[u8]) -> bool {
    (1..=CITY_MAX).contains(&name.len())
        && name.split(|&byte| byte == b'-').all(|word| {
            !word.is_empty() && word.iter().all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
        })
}

fn design_name(name: &[u8]) -> bool {
    (1..=DESIGN_NAME_MAX).contains(&name.len()) && name.iter().all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'-')
}

/// A design's record: its owner, price, height, and the building. Without a
/// price only its owner may use it.
fn design_value(value: &[u8]) -> Option<(&[u8], Option<u64>, u64, &[u8])> {
    let (owner, rest) = split(value, b' ')?;
    let (price, rest) = split(rest, b' ')?;
    let (height, building) = split(rest, b' ')?;
    let price = if price == b"-" { None } else { Some(decimal(price).filter(|&price| price <= DESIGN_PRICE_MAX)?) };
    Some((owner, price, decimal(height)?, building))
}

/// The design some art says it uses, as `<owner>/<name>`.
fn made_by(art: &[u8]) -> Option<&[u8]> {
    art.rsplit(|&byte| byte == b';').next()?.strip_prefix(b"d:")
}

fn split(text: &[u8], at: u8) -> Option<(&[u8], &[u8])> {
    let index = text.iter().position(|&byte| byte == at)?;
    Some((&text[..index], &text[index + 1..]))
}

fn pair(text: &[u8]) -> Option<(u64, u64)> {
    let (x, y) = split(text, b',')?;
    Some((decimal(x)?, decimal(y)?))
}

// ---------------------------------------------------------------------------
// What else the transaction says.

/// The action in the body on the record `wanted` picks.
fn find<'a>(body: &Body<'a>, wanted: impl Fn(&Key<'a>) -> bool) -> Option<Action<'a>> {
    for action in body.actions()? {
        let action = action?;
        if wanted(&Key::parse(action.key)?) {
            return Some(action);
        }
    }
    None
}

fn lot_action<'a>(body: &Body<'a>, at: At) -> Option<Action<'a>> {
    find(body, |key| matches!(key, Key::Lot(lot) if *lot == at))
}

/// The lot's owner, as the transaction leaves it, signs.
fn holds(body: &Body, at: At) -> Option<()> {
    body.is_signer(Lot::parse(lot_action(body, at)?.new_value?)?.owner)
}

// ---------------------------------------------------------------------------
// The rules, one kind of record each. Each returns what it burns.

/// Founding a city, or its founder handing it on.
fn city(body: &Body, action: &Action, name: &[u8]) -> Option<u128> {
    let founder = action.new_value.filter(|new| is_address(new))?;
    if let Some(old) = action.old_value {
        body.is_signer(old)?;
        return Some(0);
    }
    body.is_signer(founder)?;
    let middle = At { city: name, x: MIDDLE.0, y: MIDDLE.1 };
    let land = find(body, |key| matches!(key, Key::Land(at) if *at == middle))?;
    land.old_value.is_none().then_some(FOUND)
}

/// Opening a block. Its record says which block it was opened from; a city's
/// first block names itself.
fn land(body: &Body, action: &Action, at: At) -> Option<u128> {
    // Land once open stays open.
    if action.old_value.is_some() {
        return None;
    }
    let (x, y) = pair(action.new_value?)?;
    let from = At { x, y, ..at };
    let (cost, burns) = if from == at {
        // Only a city being founded starts from nothing. Founding burns this.
        let founding = find(body, |key| matches!(key, Key::City(name) if *name == at.city))?;
        if (at.x, at.y) != MIDDLE || founding.old_value.is_some() {
            return None;
        }
        (FOUND, 0)
    } else {
        let cost = opening(body, at, from)?;
        (cost, cost)
    };
    // All nine lots come with it: bare, and each worth a ninth of what was paid.
    for place in at.lots() {
        let action = lot_action(body, place)?;
        let lot = Lot::parse(action.new_value?)?;
        body.is_signer(lot.owner)?;
        if action.old_value.is_some() || lot.floors != 0 || lot.put as u128 != cost / 9 {
            return None;
        }
    }
    Some(burns)
}

/// What opening `at` from `from` burns. The transaction names lots of `from`:
/// one a signer holds, and any others whose building should count.
fn opening(body: &Body, at: At, from: At) -> Option<u128> {
    let (dx, dy) = (at.x.abs_diff(from.x), at.y.abs_diff(from.y));
    if dx > 1 || dy > 1 || (dx == 1 && dy == 1 && (from.x, from.y) != MIDDLE) {
        return None;
    }
    let (mut held, mut built) = (false, 0);
    for action in body.actions()? {
        let action = action?;
        let Key::Lot(place) = Key::parse(action.key)? else { continue };
        let Some(old) = action.old_value.filter(|_| place.block() == from) else { continue };
        let lot = Lot::parse(old)?;
        held |= body.is_signer(lot.owner).is_some();
        built += spent(lot.floors);
    }
    let cost = (at.price() * from.price()).checked_div(built).unwrap_or(FOUND);
    held.then_some(cost.clamp(1, FOUND))
}

enum Change {
    Burns(u128),
    Sale,
}

/// A lot: new with its block, changed by its owner, or bought.
fn lot(body: &Body, action: &Action, at: At) -> Option<Change> {
    let new = Lot::parse(action.new_value?)?;
    let Some(old) = action.old_value else {
        // `land` checks the nine lots of every block it opens.
        let land = find(body, |key| matches!(key, Key::Land(block) if *block == at.block()))?;
        return land.old_value.is_none().then_some(Change::Burns(0));
    };
    let old = Lot::parse(old)?;
    if body.is_signer(old.owner).is_some() {
        // The owner may price it, restyle it, add floors, and give it away. What
        // was put in goes with it, so a gift hides no gain.
        let burns = spent(new.floors).checked_sub(spent(old.floors))?;
        let kept = new.floors >= old.floors && new.put as u128 == old.put as u128 + burns;
        return kept.then_some(Change::Burns(burns));
    }
    let bought = Some(new.put) == old.price && new.floors == old.floors && new.style == old.style;
    bought.then_some(Change::Sale)
}

/// Everyone a sale owes is credited; returns what it owes the burn address.
fn pay(body: &Body, at: At, sold: &Lot) -> Option<u128> {
    let price = sold.price? as u128;
    let gain = price.saturating_sub(sold.put as u128);
    let mut block: [Option<(&[u8], u128)>; 9] = [None; 9];
    let mut built = 0;
    for (slot, place) in block.iter_mut().zip(at.block().lots().filter(|&place| place != at)) {
        // All eight must be named, so nobody owed a share is left out.
        let lot = Lot::parse(lot_action(body, place)?.old_value?)?;
        built += spent(lot.floors);
        *slot = Some((lot.owner, spent(lot.floors)));
    }
    let mut rest = price;
    for (_, due) in block.iter_mut().flatten() {
        *due = (gain / SHARE * *due).checked_div(built).unwrap_or(0);
        rest -= *due;
    }
    block[8] = Some((sold.owner, rest));
    let mut burns = 0;
    for (owner, _) in block.iter().flatten() {
        // A signer agrees to what they get.
        if body.is_signer(owner).is_some() {
            continue;
        }
        // For all their lots together, so one credit can't pay twice.
        let owed: u128 = block.iter().flatten().filter(|(other, _)| other == owner).map(|(_, due)| due).sum();
        if *owner == BURN {
            burns = owed;
        } else if body.credited(owner)? < owed {
            return None;
        }
    }
    Some(burns)
}

/// Laying a road, or its builder saying where an end of it leads.
fn lay(body: &Body, action: &Action, road: &Road) -> Option<u128> {
    let (builder, leads) = road_value(action.new_value?)?;
    if leads == Some(road.from.city) {
        return None;
    }
    if let Some(old) = action.old_value {
        body.is_signer(road_value(old)?.0)?;
        return Some(0);
    }
    body.is_signer(builder)?;
    find(body, |key| matches!(key, Key::Lot(at) if road.beside(*at) && holds(body, *at).is_some()))?;
    Some(ROAD)
}

/// `<builder>`, or `<builder> <0|1> <city>` where the start (0) or the end (1)
/// of the stretch leads to another city.
fn road_value(value: &[u8]) -> Option<(&[u8], Option<&[u8]>)> {
    let mut parts = value.split(|&byte| byte == b' ');
    let builder = parts.next().filter(|builder| is_address(builder))?;
    let leads = match parts.next() {
        None => None,
        Some(b"0" | b"1") => Some(parts.next().filter(|city| city_name(city))?),
        Some(_) => return None,
    };
    parts.next().is_none().then_some((builder, leads))
}

/// What stands on a lot: short, plain, and only by the lot's owner. Returns the
/// design it now uses and did not before.
fn art<'a>(body: &Body, action: &Action<'a>, at: At) -> Option<Option<&'a [u8]>> {
    holds(body, at)?;
    let Some(value) = action.new_value else { return Some(None) };
    let plain = |byte: &u8| byte.is_ascii_alphanumeric() || b";,.:_-+/=".contains(byte);
    let design = made_by(value);
    let named = design.is_some() || !value.starts_with(b"f:");
    (named && value.len() <= ART_MAX && value.iter().all(plain))
        .then_some(design.filter(|_| design != action.old_value.and_then(made_by)))
}

/// A building to share, at its owner's price. It says when it was shared.
fn design(body: &Body, action: &Action, owner: &[u8], height: u64) -> Option<u128> {
    body.is_signer(owner)?;
    let Some(value) = action.new_value else { return Some(0) };
    let (by, _, at, building) = design_value(value)?;
    let since = match action.old_value.and_then(design_value) {
        Some((_, _, since, same)) if same == building => at == since,
        _ => at <= height && height - at <= FRESH,
    };
    (by == owner && since && !building.is_empty() && value.len() <= USER_MAX).then_some(0)
}

/// Whoever made the design is credited its price, which its record, named in
/// the same transaction, proves.
fn pay_designer(body: &Body, design: &[u8]) -> Option<()> {
    let (owner, name) = split(design, b'/')?;
    let record = find(body, |key| matches!(key, Key::Design(by, called) if *by == owner && *called == name))?;
    let (_, price, _, _) = design_value(record.new_value?)?;
    if body.is_signer(owner).is_some() {
        return Some(());
    }
    let price = price? as u128;
    (price == 0 || body.credited(owner)? >= price).then_some(())
}

/// A door: the lot's owner, an https address and a name. It names its owner, so
/// a door left behind by a sale is seen to be shut.
fn door(body: &Body, action: &Action, at: At) -> Option<u128> {
    holds(body, at)?;
    let Some(value) = action.new_value else { return Some(0) };
    let (owner, rest) = split(value, b' ')?;
    let (url, name) = split(rest, b' ')?;
    let owned = owner == Lot::parse(lot_action(body, at)?.new_value?)?.owner;
    let safe = url.len() <= URL_MAX
        && url.strip_prefix(b"https://").is_some_and(|host| host.first().is_some_and(u8::is_ascii_alphanumeric))
        && url.iter().all(|byte| byte.is_ascii_graphic() && !b"\"'<>\\`".contains(byte));
    let named = (1..=DOOR_NAME_MAX).contains(&name.len()) && !name.iter().any(u8::is_ascii_control);
    (owned && safe && named).then_some(0)
}

/// A character. Bringing one in burns `RESIDENT`; its owner may change it.
fn resident(body: &Body, action: &Action, owner: &[u8]) -> Option<u128> {
    body.is_signer(owner)?;
    let Some(value) = action.new_value else { return Some(0) };
    (value.len() <= RESIDENT_MAX).then_some(if action.old_value.is_none() { RESIDENT } else { 0 })
}

fn user(body: &Body, action: &Action, owner: &[u8]) -> Option<u128> {
    body.is_signer(owner)?;
    action.new_value.is_none_or(|value| value.len() <= USER_MAX).then_some(0)
}

#[cfg(test)]
mod tests;
