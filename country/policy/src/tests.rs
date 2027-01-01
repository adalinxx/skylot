//! Every row of the design's two tables, each with its refusals, on contexts
//! built by hand.
use super::*;

// ---------------------------------------------------------------------------
// Fixtures: a minimal DAG-CBOR encoder, the context envelope, and accounts.

fn head(out: &mut Vec<u8>, major: u8, argument: u64) {
    let major = major << 5;
    match argument {
        0..=23 => out.push(major | argument as u8),
        24..=0xff => out.extend([major | 24, argument as u8]),
        0x100..=0xffff => {
            out.push(major | 25);
            out.extend((argument as u16).to_be_bytes());
        }
        0x1_0000..=0xffff_ffff => {
            out.push(major | 26);
            out.extend((argument as u32).to_be_bytes());
        }
        _ => {
            out.push(major | 27);
            out.extend(argument.to_be_bytes());
        }
    }
}

fn text(out: &mut Vec<u8>, value: &str) {
    head(out, 3, value.len() as u64);
    out.extend(value.as_bytes());
}

fn int(out: &mut Vec<u8>, value: i64) {
    if value >= 0 {
        head(out, 0, value as u64);
    } else {
        head(out, 1, (-1 - value) as u64);
    }
}

/// How an action spells an absent value.
#[derive(Clone, Copy)]
enum Absent {
    Omitted,
    Null,
}

#[derive(Clone)]
struct Write {
    key: String,
    old: Option<String>,
    new: Option<String>,
}

fn put(key: &str, old: Option<&str>, new: Option<&str>) -> Write {
    Write { key: key.into(), old: old.map(Into::into), new: new.map(Into::into) }
}

#[derive(Clone, Default)]
struct Tx {
    writes: Vec<Write>,
    signers: Vec<String>,
    credits: Vec<(String, i64)>,
}

impl Tx {
    fn by(signers: &[&str]) -> Self {
        Tx { signers: signers.iter().map(|s| s.to_string()).collect(), ..Default::default() }
    }
    fn write(mut self, key: &str, old: Option<&str>, new: Option<&str>) -> Self {
        self.writes.push(put(key, old, new));
        self
    }
    fn pay(mut self, owner: &str, delta: i64) -> Self {
        self.credits.push((owner.into(), delta));
        self
    }
    fn burn(self, amount: i64) -> Self {
        self.pay(BURN_ADDRESS, amount)
    }
    fn body(&self, absent: Absent) -> Vec<u8> {
        let mut out = Vec::new();
        head(&mut out, 5, 8);
        text(&mut out, "nonce");
        int(&mut out, 7);
        text(&mut out, "actions");
        head(&mut out, 4, self.writes.len() as u64);
        for write in &self.writes {
            let fields = 1
                + match absent {
                    Absent::Null => 2,
                    Absent::Omitted => write.old.is_some() as u64 + write.new.is_some() as u64,
                };
            head(&mut out, 5, fields);
            text(&mut out, "key");
            text(&mut out, &write.key);
            for (name, value) in [("newValue", &write.new), ("oldValue", &write.old)] {
                match (value, absent) {
                    (Some(value), _) => {
                        text(&mut out, name);
                        text(&mut out, value);
                    }
                    (None, Absent::Null) => {
                        text(&mut out, name);
                        out.push(0xf6);
                    }
                    (None, Absent::Omitted) => {}
                }
            }
        }
        text(&mut out, "signers");
        head(&mut out, 4, self.signers.len() as u64);
        for signer in &self.signers {
            text(&mut out, signer);
        }
        text(&mut out, "chainPath");
        head(&mut out, 4, 2);
        text(&mut out, "Nexus");
        text(&mut out, "skylot");
        text(&mut out, "depositActions");
        head(&mut out, 4, 0);
        text(&mut out, "receiptActions");
        head(&mut out, 4, 0);
        text(&mut out, "accountActions");
        head(&mut out, 4, self.credits.len() as u64);
        for (owner, delta) in &self.credits {
            head(&mut out, 5, 2);
            text(&mut out, "delta");
            int(&mut out, *delta);
            text(&mut out, "owner");
            text(&mut out, owner);
        }
        text(&mut out, "withdrawalActions");
        head(&mut out, 4, 0);
        out
    }

    /// The verdict at `NOW`, which must not depend on how absent values are
    /// spelled.
    fn ok(&self) -> bool {
        let omitted = validate(&context(Some(&self.body(Absent::Omitted)), NOW, 2));
        let null = validate(&context(Some(&self.body(Absent::Null)), NOW, 2));
        assert_eq!(omitted, null, "null and omitted values disagree");
        record(&context(Some(&self.body(Absent::Omitted)), NOW, 2), omitted);
        omitted
    }
}

fn context(body: Option<&[u8]>, timestamp: i64, version: u16) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend(b"LWPCTX");
    out.extend(version.to_be_bytes());
    out.extend(1u16.to_be_bytes()); // ABI version
    out.push(0); // transaction scope
    out.extend(HEIGHT.to_be_bytes());
    out.extend(timestamp.to_be_bytes());
    out.extend(3u32.to_be_bytes());
    out.extend([0xa0, 0xa0, 0xa0]); // stand-in spec; the policy skips it
    out.extend(2u32.to_be_bytes());
    for segment in ["Nexus", "skylot"] {
        out.extend((segment.len() as u32).to_be_bytes());
        out.extend(segment.as_bytes());
    }
    match body {
        Some(body) => {
            out.push(1);
            out.extend((body.len() as u32).to_be_bytes());
            out.extend(body);
        }
        None => out.push(0),
    }
    out.extend([0, 0]); // no action, no action index
    out
}

/// With CONTEXT_DIR set, every context is kept with its verdict, for host-check
/// to put to the built module in Lattice's own evaluator.
fn record(context: &[u8], verdict: bool) {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static COUNT: AtomicUsize = AtomicUsize::new(0);
    let Ok(directory) = std::env::var("CONTEXT_DIR") else { return };
    let (count, verdict) = (COUNT.fetch_add(1, Ordering::Relaxed), if verdict { "accept" } else { "reject" });
    std::fs::write(format!("{directory}/{count}-{verdict}.bin"), context).unwrap();
}

const HEIGHT: u64 = 1000;
const NOW: i64 = 1_800_000_000_000;
const BURN_ADDRESS: &str = "bafyreidpifgzf5xtcgjeeruxls2cjah74as3q72wni7yyigzjjc5272d54";

/// A canonical address: `bafyrei`, then a first character worth less than 8
/// and 51 `a`s (the last worth 0).
fn address(first: char) -> &'static str {
    Box::leak(format!("bafyrei{first}{}", "a".repeat(51)).into_boxed_str())
}

fn alice() -> &'static str {
    address('b')
}
fn bob() -> &'static str {
    address('c')
}
fn carol() -> &'static str {
    address('d')
}


// ---------------------------------------------------------------------------
// A country to act in.

fn lot(owner: &str, price: Option<u64>, put: u64, floors: u64) -> String {
    let price = price.map(|price| format!("@{price}")).unwrap_or_default();
    format!("{owner}{price} {put} {floors} brick")
}

fn lots(x: u64, y: u64) -> Vec<String> {
    At { city: b"harbor", x, y }.lots().map(|at| format!("lot/harbor/{},{}", at.x, at.y)).collect()
}

/// `who` opens block `x`,`y` from block `from`, putting `put` into each lot.
fn block(mut tx: Tx, who: &str, x: u64, y: u64, from: &str, put: u64) -> Tx {
    tx = tx.write(&format!("land/harbor/{x},{y}"), None, Some(from));
    lots(x, y).iter().fold(tx, |tx, key| tx.write(key, None, Some(&lot(who, None, put, 0))))
}

fn founding() -> Tx {
    block(Tx::by(&[alice()]).write("city/harbor", None, Some(alice())), alice(), 8, 8, "8,8", 58)
}

/// Names a lot as it stands.
fn name(tx: Tx, key: &str, value: &str) -> Tx {
    tx.write(key, Some(value), Some(value))
}

/// The transaction without the write to `key`.
fn without(mut tx: Tx, key: &str) -> Tx {
    let before = tx.writes.len();
    tx.writes.retain(|write| write.key != key);
    assert_eq!(tx.writes.len(), before - 1, "{key}");
    tx
}

/// The transaction with `key` left holding `new`.
fn with(mut tx: Tx, key: &str, new: &str) -> Tx {
    tx.writes.iter_mut().find(|write| write.key == key).expect(key).new = Some(new.into());
    tx
}

const MID: &str = "lot/harbor/34,34";

/// The owner changes the middle lot from `old` to `new`, burning `burn`.
fn change(old: &str, new: &str, burn: i64) -> bool {
    Tx::by(&[alice()]).write(MID, Some(old), Some(new)).burn(burn).ok()
}

// ---------------------------------------------------------------------------
// Prices.

#[test]
fn prices_are_the_games() {
    assert_eq!((lot_price(34, 34), lot_price(1, 1), lot_price(63, 63)), (65, 18, 18));
    let middle = At { city: b"harbor", x: 8, y: 8 };
    assert_eq!(middle.price(), FOUND);
    assert!(PRICES.windows(2).all(|pair| pair[0] >= pair[1]));
    for (n, price) in PRICES.iter().enumerate() {
        let near = 1.0 - (n as f64).sqrt() / 128f64.sqrt();
        assert_eq!(*price, (18.0 * (1.0 + 2.6 * near.max(0.0).powf(1.5))).round() as u64, "{n}");
    }
}

#[test]
fn floors_double() {
    assert_eq!([0, 1, 2, 3, 4].map(spent), [0, 0, 14, 42, 98]);
    assert_eq!(spent(MAX_FLOORS), 14 * ((1 << 29) - 1));
}

// ---------------------------------------------------------------------------
// Founding.

#[test]
fn anyone_founds_a_city_under_an_unused_name() {
    assert!(founding().burn(525).ok());
    assert!(!founding().burn(524).ok());
    assert!(!founding().pay(bob(), 525).ok());
    // The name is taken: the chain holds a founder already.
    let mut taken = founding().burn(525);
    taken.writes[0].old = Some(bob().into());
    assert!(!taken.ok());
    // Nobody is made a founder without signing.
    assert!(!with(founding(), "city/harbor", bob()).burn(525).ok());
}

#[test]
fn a_city_starts_as_all_of_its_middle_block_and_nothing_else() {
    for key in ["city/harbor", "land/harbor/8,8"].into_iter().map(String::from).chain(lots(8, 8)) {
        assert!(!without(founding(), &key).burn(525).ok(), "{key}");
    }
    let elsewhere = block(Tx::by(&[alice()]).write("city/harbor", None, Some(alice())), alice(), 3, 3, "3,3", 58);
    assert!(!elsewhere.burn(9999).ok());
    // One price is not two blocks.
    assert!(!block(founding(), alice(), 3, 3, "3,3", 58).burn(9999).ok());
    // Nothing that founding creates may be there already.
    for (index, write) in founding().writes.iter().enumerate() {
        let mut tx = founding().burn(9999);
        tx.writes[index].old = Some(if write.key.starts_with("lot/") { lot(alice(), None, 58, 0) } else { "8,8".into() });
        assert!(!tx.ok(), "{}", write.key);
    }
    let mut again = founding().burn(9999);
    again.writes[0].old = Some(alice().into());
    assert!(!again.ok());
    for wrong in [lot(bob(), None, 58, 0), lot(alice(), None, 59, 0), lot(alice(), None, 58, 1)] {
        assert!(!with(founding(), MID, &wrong).burn(9999).ok(), "{wrong}");
    }
    // It may be put up for sale at once.
    assert!(with(founding(), MID, &lot(alice(), Some(90), 58, 0)).burn(525).ok());
}

#[test]
fn a_city_name_has_one_spelling() {
    let named = |name: &str| {
        let mut tx = founding();
        for write in &mut tx.writes {
            write.key = write.key.replace("harbor", name);
        }
        tx.burn(525).ok()
    };
    for good in ["a", "port-vell", "2nd-city", "abcdefghijklmnopqrst"] {
        assert!(named(good), "{good}");
    }
    for bad in ["", "Harbor", "port vell", "-port", "port-", "port--vell", "h\u{e4}fen", "abcdefghijklmnopqrstu", "a/b"] {
        assert!(!named(bad), "{bad}");
    }
}

#[test]
fn only_its_founder_hands_a_city_on() {
    let hand = |signer, new| Tx::by(&[signer]).write("city/harbor", Some(alice()), new).ok();
    assert!(hand(alice(), Some(bob())));
    assert!(!hand(bob(), Some(bob())));
    assert!(!hand(alice(), None));
    assert!(!hand(alice(), Some("bob")));
}

// ---------------------------------------------------------------------------
// Opening land.

#[test]
fn open_costs_both_prices_over_what_was_built_and_never_more_than_founding() {
    let price = At { city: b"harbor", x: 9, y: 8 }.price();
    let open = |floors: u64, burn: u128| {
        let cost = (price * 525).checked_div(spent(floors)).unwrap_or(525).clamp(1, 525);
        let tx = block(Tx::by(&[alice()]), alice(), 9, 8, "8,8", (cost / 9) as u64);
        (cost, name(tx, MID, &lot(alice(), None, 58, floors)).burn(burn as i64).ok())
    };
    assert_eq!(open(0, 525), (525, true));
    assert_eq!(open(0, 524), (525, false));
    assert_eq!(open(2, 525), (525, true)); // and not price × 525 ÷ 14
    assert_eq!(open(2, 524), (525, false));
    let (cost, _) = open(10, 0);
    assert!(cost > 1 && cost < 525, "{cost}");
    assert!(open(10, cost).1);
    assert!(!open(10, cost - 1).1);
    assert_eq!(open(30, 1), (1, true));
    assert_eq!(open(30, 0), (1, false));
}

#[test]
fn a_neighbours_building_counts_when_it_is_named() {
    let price = At { city: b"harbor", x: 8, y: 9 }.price();
    let cost = price * 525 / (spent(9) * 2);
    let tx = block(Tx::by(&[alice()]), alice(), 8, 9, "8,8", (cost / 9) as u64);
    let tx = name(tx, MID, &lot(alice(), None, 58, 9));
    assert!(!tx.clone().burn(cost as i64).ok());
    assert!(name(tx.clone(), "lot/harbor/33,33", &lot(bob(), None, 58, 9)).burn(cost as i64).ok());
    // Building in some other block doesn't.
    assert!(!name(tx, "lot/harbor/37,33", &lot(bob(), None, 58, 9)).burn(cost as i64).ok());
}

#[test]
fn only_someone_with_land_there_opens_the_next_block() {
    let open = |tx: Tx| tx.burn(525).ok();
    let next = || block(Tx::by(&[alice()]), alice(), 9, 8, "8,8", 58);
    assert!(open(name(next(), MID, &lot(alice(), None, 58, 0))));
    assert!(!open(next()));
    assert!(!open(name(next(), MID, &lot(bob(), None, 58, 0))));
    assert!(!open(name(next(), "lot/harbor/45,34", &lot(alice(), None, 58, 0))));
    // Holding land in another city is no help.
    assert!(!open(name(next(), "lot/alta/34,34", &lot(alice(), None, 58, 0))));
}

#[test]
fn the_middle_leads_eight_ways_and_every_other_block_four() {
    let open = |x: u64, y: u64, from: (u64, u64)| {
        let tx = block(Tx::by(&[alice()]), alice(), x, y, &format!("{},{}", from.0, from.1), 58);
        name(tx, &lots(from.0, from.1)[4], &lot(alice(), None, 58, 0)).burn(525).ok()
    };
    for (x, y) in [(7, 7), (8, 7), (9, 7), (7, 8), (9, 8), (7, 9), (8, 9), (9, 9)] {
        assert!(open(x, y, (8, 8)), "{x},{y}");
    }
    assert!(!open(10, 8, (8, 8)));
    for (x, y, leads) in [(10, 8, true), (9, 9, true), (9, 7, true), (10, 9, false), (10, 7, false)] {
        assert_eq!(open(x, y, (9, 8)), leads, "{x},{y}");
    }
    assert!(open(15, 14, (15, 15)));
    assert!(!open(16, 15, (15, 15)));
}

#[test]
fn land_opens_once_with_all_nine_lots_and_never_closes() {
    let open = || name(block(Tx::by(&[alice()]), alice(), 9, 8, "8,8", 58), MID, &lot(alice(), None, 58, 0)).burn(525);
    for key in lots(9, 8) {
        assert!(!without(open(), &key).ok(), "{key}");
    }
    assert!(!without(open(), "land/harbor/9,8").ok());
    let land = |new| Tx::by(&[alice()]).write("land/harbor/9,8", Some("8,8"), new).ok();
    assert!(land(Some("8,8")));
    assert!(!land(Some("9,7")));
    assert!(!land(None));
    // Not by opening it a second time, nor a lot at a time.
    for new in ["8,8", "9,7"] {
        let mut twice = open();
        let land = twice.writes.iter_mut().find(|write| write.key == "land/harbor/9,8").unwrap();
        (land.old, land.new) = (Some("8,8".into()), Some(new.into()));
        assert!(!twice.ok(), "{new}");
        for key in lots(9, 8) {
            twice.writes.retain(|write| write.key != key);
            assert!(!twice.ok(), "{new} {key}");
            if twice.writes.len() == 3 { break }
        }
    }
}

#[test]
fn two_blocks_burn_for_both() {
    let tx = block(Tx::by(&[alice()]), alice(), 9, 8, "8,8", 58);
    let tx = name(block(tx, alice(), 7, 8, "8,8", 58), MID, &lot(alice(), None, 58, 0));
    assert!(tx.clone().burn(1050).ok());
    assert!(!tx.burn(1049).ok());
}

// ---------------------------------------------------------------------------
// Building, pricing, giving.

#[test]
fn only_the_owner_builds_and_each_floor_burns_its_cost() {
    let floors = |n, put| lot(alice(), None, put, n);
    assert!(change(&floors(0, 58), &floors(1, 58), 0));
    assert!(change(&floors(1, 58), &floors(2, 72), 14));
    assert!(!change(&floors(1, 58), &floors(2, 72), 13));
    assert!(change(&floors(0, 58), &floors(3, 100), 42));
    // What was put in is what was put in.
    assert!(!change(&floors(1, 58), &floors(2, 58), 14));
    assert!(!change(&floors(1, 58), &floors(1, 90), 32));
    assert!(!change(&floors(2, 72), &floors(1, 72), 0));
    assert!(!change(&floors(1, 58), &floors(0, 58), 0));
    assert!(!change(&floors(30, 58), &floors(31, 58), i64::MAX));
    assert!(!Tx::by(&[bob()]).write(MID, Some(&floors(0, 58)), Some(&floors(1, 58))).ok());
}

#[test]
fn an_owner_prices_restyles_and_gives_but_cannot_delete() {
    let old = lot(alice(), None, 58, 1);
    assert!(change(&old, &lot(alice(), Some(200), 58, 1), 0));
    assert!(change(&lot(alice(), Some(200), 58, 1), &old, 0));
    assert!(change(&old, &old.replace("brick", "glass"), 0));
    assert!(!change(&old, &old.replace("brick", "gold"), 0));
    assert!(change(&old, &lot(bob(), None, 58, 1), 0));
    assert!(!change(&old, &lot("bob", None, 58, 1), 0));
    // A gift keeps what the giver put in, so the gain is shared at the next sale.
    assert!(!change(&old, &lot(bob(), None, 500, 1), 0));
    assert!(!change(&old, &lot(alice(), Some(0), 58, 1), 0));
    assert!(!Tx::by(&[alice()]).write(MID, Some(&old), None).ok());
}

// ---------------------------------------------------------------------------
// Selling.

/// Bob buys Alice's middle lot, for sale at 458 with 58 put in, from a block
/// where `others` hold the first lots with these floors, and Alice the rest.
fn sale(others: &[(&str, u64)]) -> Tx {
    let tx = Tx::by(&[bob()]).write(MID, Some(&lot(alice(), Some(458), 58, 1)), Some(&lot(bob(), None, 458, 1)));
    let rest = lots(8, 8).into_iter().filter(|key| key != MID);
    rest.enumerate().fold(tx, |tx, (index, key)| {
        let (owner, floors) = others.get(index).copied().unwrap_or((alice(), 0));
        name(tx, &key, &lot(owner, None, 58, floors))
    })
}

#[test]
fn a_sale_shares_a_quarter_of_the_gain_by_what_each_neighbour_built() {
    // Nobody built: all to the seller.
    assert!(sale(&[]).pay(alice(), 458).ok());
    assert!(!sale(&[]).pay(alice(), 457).ok());
    // The gain is 400, so the block shares 100.
    let one = || sale(&[(carol(), 2)]);
    assert!(one().pay(alice(), 358).pay(carol(), 100).ok());
    assert!(!one().pay(alice(), 458).ok());
    assert!(!one().pay(alice(), 358).pay(carol(), 99).ok());
    assert!(!one().pay(alice(), 357).pay(carol(), 101).ok());
    // By what each spent, 42 to 14, and once for each person.
    let dave = address('e');
    assert!(sale(&[(carol(), 3), (dave, 2)]).pay(alice(), 358).pay(carol(), 75).pay(dave, 25).ok());
    assert!(!sale(&[(carol(), 3), (dave, 2)]).pay(alice(), 358).pay(carol(), 50).pay(dave, 50).ok());
    assert!(sale(&[(carol(), 3), (carol(), 2)]).pay(alice(), 358).pay(carol(), 100).ok());
    assert!(!sale(&[(carol(), 3), (carol(), 2)]).pay(alice(), 358).pay(carol(), 75).ok());
    // The seller's own building beside it counts, and earns them their part.
    assert!(sale(&[(alice(), 2), (carol(), 2)]).pay(alice(), 408).pay(carol(), 50).ok());
    // A buyer who built there keeps their own share.
    assert!(sale(&[(bob(), 2)]).pay(alice(), 358).ok());
    // What doesn't divide goes to the seller.
    let three = || sale(&[(carol(), 2), (dave, 2), (address('f'), 2)]).pay(carol(), 33).pay(dave, 33).pay(address('f'), 33);
    assert!(three().pay(alice(), 359).ok());
    assert!(!three().pay(alice(), 358).ok());
}

#[test]
fn a_sale_at_a_loss_shares_nothing() {
    let lose = with(sale(&[(carol(), 5)]), MID, &lot(bob(), None, 20, 1));
    let mut lose = lose;
    lose.writes[0].old = Some(lot(alice(), Some(20), 58, 1));
    assert!(lose.clone().pay(alice(), 20).ok());
    assert!(!lose.pay(alice(), 19).ok());
}

#[test]
fn a_sale_names_the_whole_block() {
    for key in lots(8, 8).into_iter().filter(|key| key != MID) {
        assert!(!without(sale(&[(carol(), 2)]), &key).pay(alice(), 458).pay(carol(), 100).ok(), "{key}");
    }
}

#[test]
fn land_without_a_price_cannot_be_bought() {
    let mut tx = sale(&[]);
    tx.writes[0].old = Some(lot(alice(), None, 58, 1));
    assert!(!tx.pay(alice(), i64::MAX).ok());
}

#[test]
fn a_buyer_takes_the_lot_as_it_is() {
    let take = |new: String| with(sale(&[]), MID, &new).pay(alice(), 458).burn(9999).ok();
    assert!(take(lot(bob(), Some(900), 458, 1)));
    assert!(!take(lot(bob(), None, 58, 1)));
    assert!(!take(lot(bob(), None, 472, 2)));
    assert!(!take(lot(bob(), None, 458, 2)));
    assert!(!take(lot(bob(), None, 458, 1).replace("brick", "glass")));
}

#[test]
fn a_transaction_carries_one_sale() {
    let mut tx = sale(&[]);
    tx.writes[1].old = Some(lot(alice(), Some(58), 58, 0));
    tx.writes[1].new = Some(lot(bob(), None, 58, 0));
    assert!(!tx.pay(alice(), 9999).ok());
}

#[test]
fn a_share_owed_to_the_burn_address_is_not_also_another_burn() {
    let road = "road/harbor/v,8,8";
    let tx = with(sale(&[(BURN_ADDRESS, 2)]), MID, &lot(bob(), None, 458, 1)).pay(alice(), 358);
    assert!(tx.clone().burn(100).ok());
    // The new owner's lot is not beside it, so the road needs one that is.
    let beside = name(tx, "lot/harbor/31,34", &lot(bob(), None, 58, 0)).write(road, None, Some(bob()));
    assert!(!beside.clone().burn(100).ok());
    assert!(beside.burn(118).ok());
}

// ---------------------------------------------------------------------------
// Roads.

#[test]
fn a_road_needs_a_lot_beside_it() {
    let lay = |road: &str, held: &str, owner: &str, burn| {
        name(Tx::by(&[alice()]), held, &lot(owner, None, 58, 0)).write(road, None, Some(alice())).burn(burn).ok()
    };
    for held in ["lot/harbor/33,33", "lot/harbor/33,35", "lot/harbor/31,34"] {
        assert!(lay("road/harbor/v,8,8", held, alice(), 18), "{held}");
        assert!(!lay("road/harbor/v,8,8", held, alice(), 17));
        assert!(!lay("road/harbor/v,8,8", held, bob(), 18));
    }
    for held in ["lot/harbor/34,34", "lot/harbor/33,37", "lot/harbor/35,33", "lot/alta/33,33"] {
        assert!(!lay("road/harbor/v,8,8", held, alice(), 18), "{held}");
    }
    assert!(lay("road/harbor/h,8,8", "lot/harbor/34,33", alice(), 18));
    assert!(!lay("road/harbor/h,8,8", "lot/harbor/33,34", alice(), 18));
    // Along the far edge, but not past it.
    assert!(lay("road/harbor/v,16,15", "lot/harbor/63,62", alice(), 18));
    assert!(!lay("road/harbor/v,15,16", "lot/harbor/61,63", alice(), 18));
    assert!(!lay("road/harbor/d,8,8", "lot/harbor/33,33", alice(), 18));
    let as_bob = name(Tx::by(&[alice()]), "lot/harbor/33,33", &lot(alice(), None, 58, 0));
    assert!(!as_bob.write("road/harbor/v,8,8", None, Some(bob())).burn(18).ok());
}

#[test]
fn only_its_builder_says_where_a_road_leads() {
    let to = |end: &str, city: &str| format!("{} {end} {city}", alice());
    let sign = |signer, new: Option<&str>| Tx::by(&[signer]).write("road/harbor/v,8,8", Some(alice()), new).ok();
    assert!(sign(alice(), Some(&to("0", "alta"))));
    assert!(sign(alice(), Some(&to("1", "port-vell"))));
    assert!(!sign(bob(), Some(&to("0", "alta"))));
    for bad in [to("2", "alta"), to("0", "Alta"), to("0", "harbor"), to("0", "alta x"), format!("{} 0", alice())] {
        assert!(!sign(alice(), Some(&bad)), "{bad}");
    }
    assert!(!sign(alice(), None));
}

// ---------------------------------------------------------------------------
// Sharing a building, and using one.

fn shared(price: u64, at: u64, is: &str) -> String {
    format!("{} {price} {at} {is}", alice())
}

#[test]
fn a_design_says_whose_it_is_and_when() {
    let key = format!("user/{}/design/old-mill", alice());
    let share = |by, old: Option<&str>, new: Option<&str>| Tx::by(&[by]).write(&key, old, new).ok();
    for (at, ok) in [(HEIGHT, true), (HEIGHT - FRESH, true), (HEIGHT + 1, false), (HEIGHT - FRESH - 1, false), (1, false)] {
        assert_eq!(share(alice(), None, Some(&shared(5, at, "mill"))), ok, "{at}");
    }
    let old = shared(5, 7, "mill");
    assert!(share(alice(), Some(&old), Some(&shared(9, 7, "mill"))), "a new price keeps its height");
    assert!(!share(alice(), Some(&old), Some(&shared(5, 7, "windmill"))), "another building can't keep it");
    assert!(!share(alice(), Some(&old), Some(&shared(5, HEIGHT, "mill"))));
    assert!(share(alice(), Some(&old), Some(&shared(5, HEIGHT, "windmill"))));
    assert!(share(alice(), Some(&old), Some(&format!("{} - 7 mill", alice()))), "no longer for others");
    assert!(share(alice(), None, Some(&format!("{} - {HEIGHT} mill", alice()))));
    assert!(share(alice(), Some(&old), None));
    assert!(!share(bob(), None, Some(&shared(5, HEIGHT, "mill"))));
    assert!(!share(alice(), None, Some(&format!("{} 5 {HEIGHT} mill", bob()))));
    for bad in ["", "mill", &shared(DESIGN_PRICE_MAX + 1, HEIGHT, "mill"), &shared(5, HEIGHT, ""), &shared(5, HEIGHT, &"a".repeat(USER_MAX))] {
        assert!(!share(alice(), None, Some(bad)), "{}", &bad[..bad.len().min(80)]);
    }
    assert!(!Tx::by(&[alice()]).write(&format!("user/{}/design/Old", alice()), None, Some(&shared(5, HEIGHT, "mill"))).ok());
}

#[test]
fn using_a_design_pays_whoever_made_it_once() {
    let (mill, tag) = (format!("user/{}/design/old-mill", alice()), format!("f:AB;;;d:{}/old-mill", alice()));
    let build = |by, old: Option<&str>, new: &str| name(Tx::by(&[by]), MID, &lot(by, None, 58, 1)).write("art/harbor/34,34", old, Some(new));
    let priced = |tx, price| name(tx, &mill, &shared(price, 7, "mill"));
    assert!(priced(build(bob(), None, &tag), 30).pay(alice(), 30).ok());
    assert!(!priced(build(bob(), None, &tag), 30).pay(alice(), 29).ok(), "short");
    assert!(!priced(build(bob(), None, &tag), 30).pay(carol(), 30).ok(), "to somebody else");
    assert!(!priced(build(bob(), None, &tag), 30).ok(), "unpaid");
    assert!(!build(bob(), None, &tag).pay(alice(), 30).ok(), "the design isn't named");
    assert!(!build(bob(), None, "f:AB;;").ok(), "small blocks say whose they are");
    assert!(build(bob(), None, "12;;").ok(), "the usual ones needn't");
    assert!(!build(bob(), None, "12;;;d:x").ok());
    assert!(priced(build(bob(), None, &tag), 0).ok(), "free");
    assert!(priced(build(alice(), None, &tag), 30).ok(), "her own");
    // Kept to herself: nobody else may, whatever they pay.
    let kept = |tx| name(tx, &mill, &format!("{} - 7 mill", alice()));
    assert!(kept(build(alice(), None, &tag)).ok());
    assert!(!kept(build(bob(), None, &tag)).pay(alice(), 1_000).ok());
    assert!(build(bob(), Some(&tag), &tag.replace("AB", "AC")).ok(), "what stood before she did stays");
    // Changed, and still hers: paid already. Another design is not.
    let changed = tag.replace("AB", "ABC");
    assert!(build(bob(), Some(&tag), &changed).ok());
    assert!(!build(bob(), Some(&tag), "f:AB;;").ok());
    assert!(!build(bob(), Some("f:AB;;;d:x/y"), &tag).ok());
    // Two lots at once can't share one payment.
    let two = name(priced(build(bob(), None, &tag), 30), "lot/harbor/34,35", &lot(bob(), None, 58, 1)).write("art/harbor/34,35", None, Some(&tag));
    assert!(!two.pay(alice(), 30).ok());
}

// Designs, doors, characters, the rest.

#[test]
fn only_the_owner_designs() {
    let paint = |owner: &str, new: Option<&str>| {
        name(Tx::by(&[alice()]), MID, &lot(owner, None, 58, 1)).write("art/harbor/34,34", None, new).ok()
    };
    assert!(paint(alice(), Some("a1;B2,c-3_4.5:6+/=")));
    assert!(paint(alice(), Some(&"a".repeat(ART_MAX))));
    assert!(!paint(alice(), Some(&"a".repeat(ART_MAX + 1))));
    assert!(!paint(alice(), Some("<svg>")));
    assert!(!paint(bob(), Some("a")));
    assert!(!Tx::by(&[alice()]).write("art/harbor/34,34", None, Some("a")).ok());
    let clear = name(Tx::by(&[alice()]), MID, &lot(alice(), None, 58, 1)).write("art/harbor/34,34", Some("a"), None);
    assert!(clear.ok());
}

#[test]
fn a_door_is_its_owners_and_opens_only_https() {
    let hang = |holder: &str, value: &str| {
        name(Tx::by(&[alice()]), MID, &lot(holder, None, 58, 1)).write("door/harbor/34,34", None, Some(value)).ok()
    };
    let door = |url: &str, name: &str| format!("{} {url} {name}", alice());
    assert!(hang(alice(), &door("https://riposte.page/", "Riposte")));
    assert!(hang(alice(), &door("https://a.b/c?d=e#f", "Caf\u{e9} by the sea")));
    assert!(!hang(bob(), &door("https://riposte.page/", "Riposte")));
    assert!(!hang(bob(), &door("https://riposte.page/", "Riposte").replace(alice(), bob())));
    assert!(!hang(alice(), &door("https://riposte.page/", "Riposte").replace(alice(), bob())));
    for url in ["http://a.b", "javascript:alert(1)", "https://", "https:///a", "https://a\"b", "https://a<b", "HTTPS://a.b"] {
        assert!(!hang(alice(), &door(url, "x")), "{url}");
    }
    assert!(!hang(alice(), &door("https://a.b", "")));
    assert!(!hang(alice(), &door("https://a.b", "a\nb")));
    assert!(!hang(alice(), &door("https://a.b", &"n".repeat(41))));
    assert!(!hang(alice(), &door(&format!("https://{}", "a".repeat(200)), "x")));
}

#[test]
fn a_character_burns_fifty_once() {
    let key = format!("res/{}/fox", alice());
    let bring = |signer, old, new, burn| Tx::by(&[signer]).write(&key, old, new).burn(burn).ok();
    assert!(bring(alice(), None, Some("red"), 50));
    assert!(!bring(alice(), None, Some("red"), 49));
    assert!(bring(alice(), Some("red"), Some("blue"), 0));
    assert!(bring(alice(), Some("red"), None, 0));
    assert!(!bring(bob(), Some("red"), Some("blue"), 0));
    assert!(!bring(alice(), None, Some(&"a".repeat(257)), 50));
    assert!(!Tx::by(&[alice()]).write(&format!("{key}/x"), None, Some("a")).burn(50).ok());
}

#[test]
fn people_keep_their_own_records() {
    let key = format!("user/{}/look", alice());
    let keep = |signer, new: Option<&str>| Tx::by(&[signer]).write(&key, Some("old"), new).ok();
    assert!(keep(alice(), Some(&"a".repeat(USER_MAX))));
    assert!(!keep(alice(), Some(&"a".repeat(USER_MAX + 1))));
    assert!(keep(alice(), None));
    assert!(!keep(bob(), Some("a")));
}

// ---------------------------------------------------------------------------
// Everything together, and everything malformed.

#[test]
fn burns_add_up() {
    let tx = founding().write("road/harbor/h,8,8", None, Some(alice())).write("road/harbor/h,7,8", None, Some(alice()));
    // Only the first of those two is beside the new land.
    assert!(!tx.burn(999).ok());
    let tx = founding().write("road/harbor/h,8,8", None, Some(&format!("{} 0 skylot", alice())));
    assert!(tx.clone().burn(543).ok());
    assert!(tx.clone().burn(525).burn(18).ok());
    assert!(!tx.burn(542).ok());
}

#[test]
fn coin_alone_moves_freely() {
    assert!(Tx::by(&[alice()]).pay(alice(), -5).pay(bob(), 5).ok());
}

#[test]
fn a_key_has_one_spelling() {
    let old = lot(alice(), None, 58, 0);
    assert!(name(Tx::by(&[alice()]), MID, &old).ok());
    for key in [
        "lot/harbor/034,34", "lot/harbor/34,34,", "lot/harbor/34", "lot/harbor/32,34", "lot/harbor/34,64", "lot/34,34",
        "lot/harbor/+34,34", "lot/harbor/ 34,34", "lot/Harbor/34,34", "lot//34,34", "land/harbor/16,0", "land/harbor/8,8/",
        "city/", "city/a/b", "road/harbor/8,8", "open/1,1", "bld/1,1", "", "lot", "res/x", "user/x/",
    ] {
        assert!(!name(Tx::by(&[alice()]), key, &old).ok(), "{key}");
    }
}

#[test]
fn a_lot_has_one_spelling() {
    let at = |value: &str| change(value, &lot(alice(), None, 58, 0), 0);
    assert!(at(&lot(alice(), Some(9), 58, 0)));
    for bad in ["", " 58 0 brick", "x 58 0 brick"] {
        assert!(!at(bad), "{bad}");
    }
    for bad in ["058 0 brick", "58 0", "58 0 brick ", "58  0 brick", "58 0 Brick", "-1 0 brick", "58 31 brick"] {
        assert!(!at(&format!("{} {bad}", alice())), "{bad}");
    }
}

#[test]
fn a_transaction_has_a_limit() {
    let many = |count: u64| {
        (0..count).fold(Tx::by(&[alice()]), |tx, n| tx.write(&format!("user/{}/{n}", alice()), None, Some("a"))).ok()
    };
    assert!(many(64));
    assert!(!many(65));
}

#[test]
fn malformed_contexts_are_refused_at_every_length() {
    let whole = context(Some(&sale(&[(carol(), 2)]).pay(alice(), 358).pay(carol(), 100).body(Absent::Omitted)), NOW, 2);
    assert!(validate(&whole));
    // The last two bytes say there is no action; the body ends before them.
    for length in 0..whole.len() - 2 {
        assert!(!validate(&whole[..length]), "{length}");
    }
    assert!(!validate(&context(None, NOW, 2)));
    assert!(!validate(&context(Some(&founding().burn(525).body(Absent::Null)), NOW, 1)));
}
