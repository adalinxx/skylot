// A Skylot country on its chain: reading a city, and building each thing a
// person can do so that the rules (country/policy) accept it. Reads are
// defensive, because anyone may write anything the rules let through.
export { transaction, writeRequest } from "./skylot.mjs";

export const BURN = "bafyreidpifgzf5xtcgjeeruxls2cjah74as3q72wni7yyigzjjc5272d54";
export const BLOCKS = 16, MIDDLE = 8, EVERY = 4, FOUND = 525n, ROAD = 18n, MAX_FLOORS = 30, RESIDENT = 50n;
export const STYLES = ["glass", "brick", "stone"];
const ADDRESS = /^bafyrei[a-z2-7]{52}$/, NAME = /^(?=.{1,20}$)[a-z0-9]+(-[a-z0-9]+)*$/, NUMBER = /^(0|[1-9][0-9]*)$/;

// ---- names and prices

/** A city's name as its record spells it: "Port Vell" is `port-vell`. Undefined if nothing is left of it. */
export function slug(name) {
  const s = String(name).normalize("NFKD").replace(/[\u0300-\u036f'’.]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return NAME.test(s) ? s : undefined;
}
/** A city's name as people read it. */
export const title = (city) => city.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");

const on = (n) => Number.isInteger(n) && n > 0 && n < BLOCKS * EVERY && n % EVERY !== 0;
export const isLot = (x, y) => on(x) && on(y);
/** A lot's price, by how far it is from the middle of its city. */
export function lotPrice(x, y) {
  const middle = MIDDLE * EVERY + EVERY / 2, d = Math.min(1, Math.hypot(x - middle, y - middle) / Math.hypot(8, 8));
  return BigInt(Math.round(18 * (1 + 2.6 * (1 - d) ** 1.5)));
}
/** The nine lots of block `bx,by`, as [x, y]. */
export const lotsOf = (bx, by) => Array.from({ length: 9 }, (_, n) => [bx * EVERY + 1 + (n % 3), by * EVERY + 1 + Math.floor(n / 3)]);
export const blockOf = (x, y) => [Math.floor(x / EVERY), Math.floor(y / EVERY)];
export const landPrice = (bx, by) => lotsOf(bx, by).reduce((sum, [x, y]) => sum + lotPrice(x, y), 0n);
/** What building this many floors burned: the first is free, then 14, 28, 56 … */
export const spent = (floors) => (floors < 2 ? 0n : 14n * (2n ** BigInt(floors - 1) - 1n));

// ---- values

export function parseLot(value) {
  const m = /^([a-z0-9]+)(?:@([0-9]+))? ([0-9]+) ([0-9]+) ([a-z]+)$/.exec(value ?? "");
  if (!m || !ADDRESS.test(m[1]) || ![m[2] ?? "1", m[3], m[4]].every((n) => NUMBER.test(n)) || m[2] === "0") return undefined;
  if (Number(m[4]) > MAX_FLOORS || !STYLES.includes(m[5])) return undefined;
  return { owner: m[1], price: m[2] === undefined ? undefined : BigInt(m[2]), put: BigInt(m[3]), floors: Number(m[4]), style: m[5], value };
}
export const lotValue = ({ owner, price, put, floors, style }) => `${owner}${price === undefined ? "" : `@${price}`} ${put} ${floors} ${style}`;
/** A road's builder, and the city its start (0) or end (1) leads to. */
export function parseRoad(value) {
  const [builder, end, to, more] = String(value).split(" ");
  if (!ADDRESS.test(builder) || more !== undefined) return undefined;
  if (end === undefined) return { builder, value };
  return /^[01]$/.test(end) && NAME.test(to ?? "") ? { builder, end: Number(end), to, value } : undefined;
}
/** A door, only while the lot is still its owner's, and only to a plain https address. */
export function parseDoor(value, owner) {
  const m = /^([a-z0-9]+) (https:\/\/\S+) (.{1,40})$/u.exec(value ?? "");
  if (!m || m[1] !== owner) return undefined;
  let url;
  try { url = new URL(m[2]); } catch { return undefined; }
  return url.protocol === "https:" && url.hostname && !url.username && !url.password ? { url: url.href, name: m[3], value } : undefined;
}

// ---- reading (state is a view from state.mjs: { get, list })

const keyOf = { lot: (c, x, y) => `lot/${c}/${x},${y}`, land: (c, x, y) => `land/${c}/${x},${y}`, art: (c, x, y) => `art/${c}/${x},${y}`, door: (c, x, y) => `door/${c}/${x},${y}`, road: (c, way, x, y) => `road/${c}/${way},${x},${y}` };

/** The founder of `name`, or undefined if nobody has founded it. */
export const founder = (state, name) => state.get(`city/${name}`);

/** Everything in one city, or undefined if there is no such city. */
export async function city(state, name) {
  const under = async (kind, read) => {
    const found = new Map(), prefix = `${kind}/${name}/`;
    for await (const [key, value] of state.list(prefix)) { const place = key.slice(prefix.length), is = read(place, value); if (is !== undefined) found.set(place, is); }
    return found;
  };
  const by = await founder(state, name);
  if (by === undefined) return undefined;
  const [blocks, lots, roads, art, doors] = await Promise.all([
    under("land", (place, from) => from),
    under("lot", (place, value) => { const [x, y] = place.split(",").map(Number), is = parseLot(value); return is && isLot(x, y) ? { x, y, ...is } : undefined; }),
    under("road", (place, value) => { const [way, x, y] = place.split(","), is = parseRoad(value); return is && { way, x: Number(x), y: Number(y), ...is }; }),
    under("art", (place, value) => value),
    under("door", (place, value) => value),
  ]);
  for (const [place, lot] of lots) { lot.art = art.get(place); lot.doorValue = doors.get(place); lot.door = parseDoor(lot.doorValue, lot.owner); }
  return { name, founder: by, blocks, lots, roads };
}

// ---- what someone may do, and what it costs

const block = (city, bx, by) => lotsOf(bx, by).map(([x, y]) => city.lots.get(`${x},${y}`)).filter(Boolean);
/** The cheapest way for `who` to open block `bx,by`: { from, cost, names }, or undefined if no land of theirs leads there. */
export function opening(city, bx, by, who) {
  if (![bx, by].every((n) => Number.isInteger(n) && n >= 0 && n < BLOCKS) || city.blocks.has(`${bx},${by}`)) return undefined;
  let best;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const x = bx + dx, y = by + dy;
    if ((!dx && !dy) || (dx && dy && (x !== MIDDLE || y !== MIDDLE)) || !city.blocks.has(`${x},${y}`)) continue;
    const lots = block(city, x, y), mine = lots.find((lot) => lot.owner === who);
    if (!mine) continue;
    const built = lots.reduce((sum, lot) => sum + spent(lot.floors), 0n), raw = built ? (landPrice(bx, by) * landPrice(x, y)) / built : FOUND, cost = raw < 1n ? 1n : raw > FOUND ? FOUND : raw;
    if (!best || cost < best.cost) best = { from: `${x},${y}`, cost, names: lots.filter((lot) => lot === mine || lot.floors > 1) };
  }
  return best;
}
/** The two lots-wide sides of a stretch of road: the six lots beside it. */
export const besideRoad = (way, x, y) => [-1, 1].flatMap((side) => [1, 2, 3].map((n) => (way === "v" ? [x * EVERY + side, y * EVERY + n] : [x * EVERY + n, y * EVERY + side])));
/** Who a sale of `lot` pays: a quarter of the gain to the block by what each built, the rest to the seller. */
export function shares(city, lot) {
  const rest = block(city, ...blockOf(lot.x, lot.y)).filter((other) => other !== lot), built = rest.reduce((sum, other) => sum + spent(other.floors), 0n);
  const gain = lot.price > lot.put ? lot.price - lot.put : 0n, due = new Map();
  let left = lot.price;
  for (const other of rest) { const share = built ? ((gain / 4n) * spent(other.floors)) / built : 0n; left -= share; if (share) due.set(other.owner, (due.get(other.owner) ?? 0n) + share); }
  if (left) due.set(lot.owner, (due.get(lot.owner) ?? 0n) + left);
  return due;
}

// ---- acts: each { actions, payments }, named against what was read, so a
// stale view is refused by the chain and never misapplied.

const burn = (amount) => (amount > 0n ? [{ to: BURN, amount }] : []);
const name = (city, lot) => ({ key: keyOf.lot(city, lot.x, lot.y), oldValue: lot.value, newValue: lot.value });
const set = (city, lot, to) => ({ key: keyOf.lot(city, lot.x, lot.y), oldValue: lot.value, newValue: lotValue({ ...lot, ...to }) });
const opened = (city, bx, by, from, who, cost) => [
  { key: keyOf.land(city, bx, by), newValue: from },
  ...lotsOf(bx, by).map(([x, y]) => ({ key: keyOf.lot(city, x, y), newValue: lotValue({ owner: who, put: cost / 9n, floors: 0, style: "brick" }) })),
];
const roadValue = (who, end, to) => (to === undefined ? who : `${who} ${end} ${to}`);

/** Found the city `name`, with roads beside its middle block: [{ way, x, y, end, to }]. */
export const found = (name, who, roads = []) => ({
  actions: [{ key: `city/${name}`, newValue: who }, ...opened(name, MIDDLE, MIDDLE, `${MIDDLE},${MIDDLE}`, who, FOUND), ...roads.map((r) => ({ key: keyOf.road(name, r.way, r.x, r.y), newValue: roadValue(who, r.end, r.to) }))],
  payments: burn(FOUND + ROAD * BigInt(roads.length)),
});
export function open(city, bx, by, who) {
  const way = opening(city, bx, by, who);
  if (!way) throw new Error("No land of yours leads there");
  return { actions: [...opened(city.name, bx, by, way.from, who, way.cost), ...way.names.map((lot) => name(city.name, lot))], payments: burn(way.cost) };
}
/** Build `n` more floors. */
export const build = (city, lot, n = 1) => change(city, lot, { floors: lot.floors + n });
/**
 * Everything an owner may change about a lot, in one act: `to` is any of
 * { floors, price, style, owner }, `art` a design and `door` { url, name }.
 * A null clears; what is left out stays.
 */
export function change(city, lot, { art, door: hung, ...to }) {
  const cost = to.floors === undefined ? 0n : spent(to.floors) - spent(lot.floors), key = (kind) => keyOf[kind](city.name, lot.x, lot.y), write = (kind, was, now) => (now === undefined || (now ?? undefined) === was ? [] : [{ key: key(kind), ...(was !== undefined && { oldValue: was }), ...(now !== null && { newValue: now }) }]);
  return {
    actions: [set(city.name, lot, { ...to, ...("price" in to && { price: to.price ?? undefined }), put: lot.put + cost }), ...write("art", lot.art, art), ...write("door", lot.doorValue, hung && doorValue(to.owner ?? lot.owner, hung))],
    payments: burn(cost),
  };
}
/** Set a price; undefined takes it off sale. */
export const price = (city, lot, amount) => change(city, lot, { price: amount ?? null });
export const give = (city, lot, to) => change(city, lot, { owner: to, price: null });
/** Buy a lot at its price; it is then not for sale. */
export function buy(city, lot, who) {
  if (lot.price === undefined) throw new Error("It isn't for sale");
  const rest = block(city, ...blockOf(lot.x, lot.y)).filter((other) => other !== lot);
  return {
    actions: [set(city.name, lot, { owner: who, price: undefined, put: lot.price }), ...rest.map((other) => name(city.name, other))],
    payments: [...shares(city, lot)].filter(([to]) => to !== who).map(([to, amount]) => ({ to, amount })),
  };
}
export function layRoad(city, way, x, y, who) {
  const beside = besideRoad(way, x, y).map((at) => city.lots.get(at.join())).find((lot) => lot?.owner === who);
  if (!beside) throw new Error("You need a lot beside the road");
  return { actions: [{ key: keyOf.road(city.name, way, x, y), newValue: who }, name(city.name, beside)], payments: burn(ROAD) };
}
/** Say that the start (0) or end (1) of your road leads to another city. */
export const lead = (city, road, end, to) => ({ actions: [{ key: keyOf.road(city.name, road.way, road.x, road.y), oldValue: road.value, newValue: roadValue(road.builder, end, to) }], payments: [] });
/** Save a lot's design, or clear it with null. */
export const design = (city, lot, art) => change(city, lot, { art });
export const door = (city, lot, url, name) => change(city, lot, { door: url === undefined ? null : { url, name } });
const doorValue = (owner, { url, name }) => `${owner} ${new URL(url).href} ${name}`;

/** Why an act didn't land, from a fresh read of what it named. Undefined if nothing it named has changed. */
export async function explain(state, act) {
  const now = await Promise.all(act.actions.map(({ key }) => state.get(key)));
  for (const [i, { key, oldValue, newValue }] of act.actions.entries()) {
    if (now[i] === oldValue || (now[i] === newValue && oldValue === undefined && key.startsWith("lot/"))) continue;
    if (key.startsWith("city/")) return "Someone founded a city of that name first.";
    if (key.startsWith("land/")) return "Someone opened this land first.";
    if (key.startsWith("road/")) return oldValue === undefined ? "Someone laid this road first." : "This road changed. Try again.";
    if (key.startsWith("lot/")) {
      const was = parseLot(oldValue), is = parseLot(now[i]);
      if (oldValue === newValue) return "Something changed in this block. Try again.";
      if (was && is && was.owner !== is.owner) return "Someone else got it first.";
      if (was && is && was.price !== is.price) return is.price === undefined ? "It is no longer for sale." : `Its price is now ${is.price}.`;
    }
    return "Something changed. Try again.";
  }
  return undefined;
}
