// Skylot's records on its chain: the values, the reads and the writes, as
// docs/chain.md specifies them. The chain's policy checks every write; this
// module builds writes the policy accepts, and reads state defensively,
// because anyone can write anything the policy lets through.
import RULES from "../chain/rules.json" with { type: "json" };

export { RULES };
export const BURN = RULES.burn;
export const STYLES = ["glass", "brick", "stone"];

const DECIMAL = /^(0|[1-9][0-9]*)$/;
const ADDRESS = /^bafyrei[a-z2-7]{52}$/;

/** True when `x,y` is a lot: inside the grid and on no street. */
export const isLot = (x, y) =>
  Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 && x < RULES.grid && y < RULES.grid &&
  x % RULES.streetEvery !== 0 && y % RULES.streetEvery !== 0;
export const lotKey = (x, y) => `lot/${x},${y}`;
export const bldKey = (x, y) => `bld/${x},${y}`;
export const holdKey = (x, y) => `hold/${x},${y}`;
export const artKey = (x, y) => `art/${x},${y}`;
export const resKey = (who, name) => `res/${who}/${name}`;
/** Millionths of a coin: the unit of a holding balance. */
export const MICRO = 1_000_000n;
export const brandKey = (who) => `user/${who}/brand`;

/** The burn to claim the lot at x,y. */
export function lotPrice(x, y) {
  const price = RULES.lotPrices[`${x},${y}`];
  if (price === undefined) throw new Error(`(${x},${y}) is not a lot`);
  return BigInt(price);
}
/** The burn to raise a building from `floors` to `floors + 1`: 14, 28, 56 … (doubling). */
export function floorCost(floors) {
  if (!Number.isInteger(floors) || floors < 1 || floors >= RULES.maxFloors) throw new Error(`no floor above ${floors}`);
  return BigInt(RULES.floorBase) * BigInt(RULES.floorGrowth) ** BigInt(floors - 1);
}

// ---- values

export function parseLot(value) {
  const m = typeof value === "string" && /^([a-z0-9]+)@([0-9]+)$/.exec(value);
  if (!m || !ADDRESS.test(m[1]) || !DECIMAL.test(m[2]) || m[2] === "0") return undefined;
  return { owner: m[1], price: BigInt(m[2]), value };
}
export const lotValue = (owner, price) => {
  if (typeof price !== "bigint" || price < 1n || price >= 2n ** 64n) throw new Error(`bad price: ${price}`);
  return `${owner}@${price}`;
};
export function parseBld(value) {
  const m = typeof value === "string" && /^([0-9]+) ([a-z]+) ([0-9]+)$/.exec(value);
  if (!m || !DECIMAL.test(m[1]) || !DECIMAL.test(m[3]) || !STYLES.includes(m[2])) return undefined;
  const floors = Number(m[1]);
  if (floors < 1 || floors > RULES.maxFloors) return undefined;
  return { floors, style: m[2], at: Number(m[3]), value };
}
export const bldValue = (floors, style, at) => `${floors} ${style} ${Math.round(at)}`;

/** A lot's holding record: its prepaid balance in millionths of a coin, settled up to `at` (ms). */
export function parseHold(value) {
  const m = typeof value === "string" && /^([0-9]+) ([0-9]+)$/.exec(value);
  if (!m || !DECIMAL.test(m[1]) || !DECIMAL.test(m[2])) return undefined;
  return { paid: BigInt(m[1]), at: Number(m[2]), value };
}
export const holdValue = (paid, at) => `${paid} ${Math.round(at)}`;
/**
 * What holding a lot priced at `price` cost between `from` and `to` (ms), in
 * millionths of a coin: the policy's own arithmetic. The charge is on the
 * posted price, or on the lot's claim price `base` if that is more.
 */
export function holdingDue(price, base, from, to) {
  if (to < from) throw new Error("Time does not run backwards");
  return (price > base ? price : base) * BigInt(RULES.holdPpmPerDay) * BigInt(Math.round(to) - Math.round(from)) / BigInt(RULES.dayMs);
}
/** A lot's holding at `now`: what is due, what is left, and whether its balance has run out. */
export function holding(lot, now) {
  const base = lotPrice(lot.x, lot.y), perDay = (lot.price > base ? lot.price : base) * BigInt(RULES.holdPpmPerDay);
  if (!lot.hold) return { due: 0n, left: 0n, lapsed: true, perDay };
  const due = holdingDue(lot.price, base, lot.hold.at, Math.max(now, lot.hold.at));
  return { due, left: lot.hold.paid > due ? lot.hold.paid - due : 0n, lapsed: lot.hold.paid < due, perDay };
}

/**
 * A lot's painting: `<motion>;<windows>;<ground>;<based on>`. Windows are 8
 * palette digits (hex) per floor above the first, lowest floor first; ground
 * is 12 rows of 12. Anything unexpected is dropped.
 */
export function parseArt(value) {
  if (typeof value !== "string" || value.length > RULES.artMaxBytes || !/^[0-9a-z;,]*$/.test(value)) return undefined;
  const [motion = "", windows = "", ground = "", from = ""] = value.split(";"), hex = /^[0-9a-f]*$/, m = /^([0-9]+),([0-9]+)$/.exec(from);
  return { motion: /^[a-z]{0,12}$/.test(motion) ? motion : "", windows: hex.test(windows) ? windows : "", ground: hex.test(ground) ? ground : "", basedOn: m ? [Number(m[1]), Number(m[2])] : undefined, value };
}
export function artValue({ motion = "still", windows = "", ground = "", basedOn } = {}) {
  const value = [motion, windows, ground, basedOn ? basedOn.join(",") : ""].join(";");
  if (value.length > RULES.artMaxBytes || !/^[0-9a-z;,]*$/.test(value)) throw new Error("That painting doesn't fit the record");
  return value;
}

/**
 * A brand as anyone may have written it, reduced to what the page will draw:
 * a name, pixel art, an inline PNG/JPEG/WebP image, and an https link.
 * Anything else is dropped. The page still decodes the image into a bitmap
 * before drawing it, and shows the link's domain before opening it.
 */
export function parseBrand(value) {
  let raw;
  try { raw = JSON.parse(value); } catch { return undefined; }
  if (!raw || typeof raw !== "object") return undefined;
  const brand = { name: typeof raw.name === "string" ? raw.name.slice(0, 24) : "" };
  if (typeof raw.art === "string" && /^[0-9a-zA-Z_-]{1,2048}$/.test(raw.art)) brand.art = raw.art;
  if (typeof raw.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color)) brand.color = raw.color;
  if (typeof raw.image === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.image)) brand.image = raw.image;
  const link = safeLink(raw.link);
  if (link) brand.link = link;
  return brand;
}
/** An https URL with a host and no credentials, or undefined. */
export function safeLink(text) {
  if (typeof text !== "string" || text.length > 300) return undefined;
  let url;
  try { url = new URL(text); } catch { return undefined; }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return undefined;
  return url.href;
}
export function brandValue({ name, art, color, image, link }) {
  const value = JSON.stringify({ name, ...(art && { art }), ...(color && { color }), ...(image && { image }), ...(link && { link: safeLink(link) }) });
  if (new TextEncoder().encode(value).length > RULES.brandMaxBytes) throw new Error("Brand is too large: use a smaller image");
  if (value.includes("image/svg")) throw new Error("SVG images aren't allowed");
  return value;
}

// ---- reads (state is a view from state.mjs: { get, list })

/** The whole city: every lot with its owner, price and building, and each owner's brand. */
export async function city(state) {
  const lots = new Map();
  for await (const [key, value] of state.list("lot/")) {
    const m = /^lot\/([0-9]+),([0-9]+)$/.exec(key), lot = parseLot(value);
    if (!m || !lot) continue;
    const x = Number(m[1]), y = Number(m[2]);
    if (isLot(x, y)) lots.set(`${x},${y}`, { x, y, ...lot, bld: undefined, hold: undefined, art: undefined });
  }
  for (const [prefix, field, parse] of [["hold/", "hold", parseHold], ["art/", "art", parseArt]]) {
    for await (const [key, value] of state.list(prefix)) {
      const m = /^[a-z]+\/([0-9]+),([0-9]+)$/.exec(key), lot = m && lots.get(`${m[1]},${m[2]}`);
      if (lot) lot[field] = parse(value);
    }
  }
  for await (const [key, value] of state.list("bld/")) {
    const m = /^bld\/([0-9]+),([0-9]+)$/.exec(key), lot = m && lots.get(`${m[1]},${m[2]}`);
    if (lot) lot.bld = parseBld(value);
  }
  const brands = new Map();
  for (const owner of new Set([...lots.values()].map((l) => l.owner))) {
    const value = await state.get(brandKey(owner));
    if (value !== undefined) { const b = parseBrand(value); if (b) brands.set(owner, b); }
  }
  return { lots, brands };
}

// ---- writes: each returns { actions, payments } for one act, named against
// what the writer read, so a stale view is refused, never misapplied.

/**
 * The holding action a change to `lot` carries, settled at `now`, and the burn
 * it owes. The holder may add `topUp` coin; a holder whose balance has run out
 * pays what is owed. Someone else taking a lot whose balance has run out burns
 * its claim price, which becomes the new balance.
 */
function settlement(lot, now, { topUp = 0n, holderSigns = true } = {}) {
  if (!lot.hold) throw new Error("This lot has no holding record");
  const base = lotPrice(lot.x, lot.y), old = lot.hold, at = Math.max(Math.round(now), old.at), due = holdingDue(lot.price, base, old.at, at);
  const action = (paid) => ({ key: holdKey(lot.x, lot.y), oldValue: old.value, newValue: holdValue(paid, at) });
  if (!holderSigns && old.paid < due) return { action: action((base + topUp) * MICRO), burn: base + topUp, lapsed: true };
  const burn = topUp + (old.paid < due ? (due - old.paid + MICRO - 1n) / MICRO : 0n);
  return { action: action(old.paid + burn * MICRO - due), burn, lapsed: false };
}
const burns = (...amounts) => { const total = amounts.reduce((sum, amount) => sum + amount, 0n); return total > 0n ? [{ to: BURN, amount: total }] : []; };

/**
 * Claim an empty lot: burn its price, which is also its first holding
 * balance, and list it at `price`. With a `style` the claim also puts up a
 * 1-floor building; without one the lot stays bare. `prepay` adds to the balance.
 */
export function claim(x, y, owner, price, style, now, prepay = 0n) {
  return {
    actions: [
      { key: lotKey(x, y), newValue: lotValue(owner, price) },
      { key: holdKey(x, y), newValue: holdValue((lotPrice(x, y) + prepay) * MICRO, now) },
      ...(style ? [{ key: bldKey(x, y), newValue: bldValue(1, style, now) }] : []),
    ],
    payments: burns(lotPrice(x, y), prepay),
  };
}
/**
 * Build: the first floor on a bare lot is free; each later floor burns its
 * cost. Names the lot (unchanged, or at a new `price`, which settles its
 * holding) to prove ownership.
 */
export function raise(lot, now, price, style = "glass") {
  const { bld } = lot, relist = price !== undefined && price !== lot.price, s = relist ? settlement(lot, now) : undefined;
  return {
    actions: [
      { key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: relist ? lotValue(lot.owner, price) : lot.value },
      ...(s ? [s.action] : []),
      bld ? { key: bldKey(lot.x, lot.y), oldValue: bld.value, newValue: bldValue(bld.floors + 1, bld.style, now) }
        : { key: bldKey(lot.x, lot.y), newValue: bldValue(1, style, now) },
    ],
    payments: burns(bld ? floorCost(bld.floors) : 0n, s ? s.burn : 0n),
  };
}
/** Change a building's style, at no cost. */
export const restyle = (lot, style) => ({
  actions: [
    { key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: lot.value },
    { key: bldKey(lot.x, lot.y), oldValue: lot.bld.value, newValue: bldValue(lot.bld.floors, style, lot.bld.at) },
  ],
  payments: [],
});
/** The owner sets a new price, settling the holding up to `now` at the old one. */
export function reprice(lot, price, now) {
  const s = settlement(lot, now);
  return { actions: [{ key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: lotValue(lot.owner, price) }, s.action], payments: burns(s.burn) };
}
/** The owner burns `coin` into the lot's holding balance. */
export function topUp(lot, now, coin) {
  const s = settlement(lot, now, { topUp: coin });
  return { actions: [{ key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: lot.value }, s.action], payments: burns(s.burn) };
}
/**
 * `buyer` takes the lot and lists it at `price`: paying its owner the listed
 * price and inheriting the holding balance, or, if the balance has run out,
 * burning the lot's claim price and paying the owner nothing.
 */
export function buy(lot, buyer, price, now) {
  if (lot.owner === buyer) throw new Error("You already own it");
  const s = settlement(lot, now, { holderSigns: false });
  return {
    actions: [{ key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: lotValue(buyer, price) }, s.action],
    payments: s.lapsed ? burns(s.burn) : [{ to: lot.owner, amount: lot.price }],
  };
}
/** The owner paints the lot: `art` is { motion, windows, ground, basedOn }. */
export const paint = (lot, art) => ({
  actions: [
    { key: lotKey(lot.x, lot.y), oldValue: lot.value, newValue: lot.value },
    { key: artKey(lot.x, lot.y), ...(lot.art && { oldValue: lot.art.value }), newValue: artValue(art) },
  ],
  payments: [],
});
/** Open a resident slot named `name` for `who`, burning its cost. `value` is up to 256 bytes the owner chooses. */
export function openResident(who, name, value) {
  if (!/^[a-z0-9-]{1,32}$/.test(name)) throw new Error("A slot's name is lowercase letters, digits and dashes");
  if (new TextEncoder().encode(value).length > RULES.residentMaxBytes) throw new Error("That value is too long for a slot");
  return { actions: [{ key: resKey(who, name), newValue: value }], payments: burns(BigInt(RULES.residentCost)) };
}
/** Write `who`'s brand; `old` is the value read (undefined if none). */
export const setBrand = (who, brand, old) => ({
  actions: [{ key: brandKey(who), ...(old !== undefined && { oldValue: old }), newValue: brandValue(brand) }],
  payments: [],
});

/**
 * A transaction body for `actions` signed by `owner`, who pays the fee and
 * each payment: the body the Lattice wallet builds for `writeRecords`.
 */
export function transaction({ owner, actions, payments = [], fee, nonce, chainPath }) {
  const credits = new Map();
  for (const { to, amount } of payments) credits.set(to, (credits.get(to) ?? 0n) + amount);
  const debit = fee + [...credits.values()].reduce((sum, amount) => sum + amount, 0n);
  return {
    accountActions: [
      ...(debit > 0n ? [{ owner, delta: -debit }] : []),
      ...[...credits].map(([to, amount]) => ({ owner: to, delta: amount })),
    ],
    actions,
    depositActions: [],
    receiptActions: [],
    withdrawalActions: [],
    signers: [owner],
    nonce,
    chainPath: [...chainPath],
  };
}

/** The `window.lattice.writeRecords` request for one act. */
export function writeRequest(chainPath, { actions, payments = [] }, fee = 1n) {
  const credits = new Map();
  for (const { to, amount } of payments) credits.set(to, (credits.get(to) ?? 0n) + amount);
  return {
    chainPath: [...chainPath],
    actions,
    ...(credits.size > 0 && { payments: [...credits].map(([to, amount]) => ({ to, amount: String(amount) })) }),
    fee: String(fee),
  };
}

/**
 * Why a write didn't land, from a fresh read of the keys it named: every
 * refusal comes back as the same `invalidState`, so the page explains it.
 */
export async function explain(state, act, balance) {
  for (const { key, oldValue } of act.actions) {
    const now = await state.get(key);
    if (now === oldValue) continue;
    if (key.startsWith("lot/")) {
      const was = oldValue && parseLot(oldValue), is = now && parseLot(now);
      if (!oldValue) return "Someone else claimed this lot first.";
      if (was && is && was.owner !== is.owner) return "Someone else bought it first.";
      if (was && is && was.price !== is.price) return `The price changed to ${is.price} before your write landed.`;
    }
    if (key.startsWith("bld/")) return "The building changed before your write landed.";
    if (key.startsWith("hold/")) return "The lot's holding was settled by another write first. Try again.";
    return "Something changed before your write landed. Try again.";
  }
  const owed = act.payments.reduce((s, p) => s + p.amount, 0n);
  if (balance !== undefined && balance < owed + 1n) return `Not enough coin: this needs ${owed + 1n}, you have ${balance}.`;
  return "The chain refused the write.";
}
