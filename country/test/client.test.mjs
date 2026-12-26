// The page's client against the built rules: two people live in a country held
// in memory, and the module judges every act as a node would. Bodies are
// encoded by the SDK the page ships.
//
//   node --test country/test/
import assert from "node:assert/strict";
import { test } from "node:test";
import * as sdk from "../../app/vendor/lattice-sdk.js";
import * as C from "../../client/country.mjs";
import { context, validate } from "./host.mjs";

const PATH = ["Nexus", "testnet", "skylot"], who = (name) => sdk.cidV1DagCbor(sdk.utf8(name));
const [ada, ben, cy] = ["ada", "ben", "cy"].map(who);

function country() {
  const records = new Map(), coin = new Map();
  const state = { get: async (key) => records.get(key), async *list(prefix) { for (const key of [...records.keys()].sort()) if (key.startsWith(prefix)) yield [key, records.get(key)]; } };
  /** What a node does with an act: old values must match, then the rules decide. */
  const send = (owner, act) => {
    if (act.actions.some(({ key, oldValue }) => records.get(key) !== oldValue)) return "stale";
    const body = sdk.encodeTransactionBody(C.transaction({ owner, ...act, fee: 1n, nonce: 0n, chainPath: PATH }));
    if (!validate(context(body.bytes, { path: PATH }))) return "refused";
    for (const { key, newValue } of act.actions) if (newValue === undefined) records.delete(key); else records.set(key, newValue);
    for (const { to, amount } of act.payments) { coin.set(to, (coin.get(to) ?? 0n) + amount); coin.set(owner, (coin.get(owner) ?? 0n) - amount); }
    return "ok";
  };
  const less = (act, to) => ({ ...act, payments: act.payments.map((p) => (p.to === to ? { ...p, amount: p.amount - 1n } : p)) });
  /** Accepted, and refused for one coin less to anyone it pays. */
  const pays = (owner, act) => { for (const { to } of act.payments) assert.equal(send(owner, less(act, to)), "refused", `one less to ${to}`); assert.equal(send(owner, act), "ok"); };
  return { state, send, pays, coin, city: (name = "port-vell") => C.city(state, name) };
}
const at = (city, x, y) => city.lots.get(`${x},${y}`);

test("names", () => {
  assert.equal(C.slug("Port Vell"), "port-vell"); assert.equal(C.title("port-vell"), "Port Vell");
  assert.equal(C.slug("São Paulo"), "sao-paulo"); assert.equal(C.slug("St. John's"), "st-johns");
  assert.equal(C.slug("東京"), undefined); assert.equal(C.slug("-"), undefined); assert.equal(C.slug("a".repeat(21)), undefined);
});

test("two people build, trade and join cities", async () => {
  const w = country();
  assert.equal(await w.city(), undefined);
  w.pays(ada, C.found("port-vell", ada, [{ way: "h", x: 8, y: 8, end: 0, to: "skylot" }]));
  assert.equal(w.send(ben, C.found("port-vell", ben)), "stale");
  assert.equal(await C.explain(w.state, C.found("port-vell", ben)), "Someone founded a city of that name first.");
  let c = await w.city();
  assert.deepEqual([c.founder, c.lots.size, [...c.blocks.keys()], c.roads.get("h,8,8").to], [ada, 9, ["8,8"], "skylot"]);

  // Build, design and hang a door.
  for (const floors of [1, 2, 3, 4]) { w.pays(ada, C.build(c, at(c, 34, 34))); c = await w.city(); assert.equal(at(c, 34, 34).floors, floors); }
  assert.equal(at(c, 34, 34).put, 58n + 98n);
  assert.equal(w.send(ada, C.design(c, at(c, 34, 34), "1a2b;c")), "ok"); c = await w.city();
  assert.equal(w.send(ada, C.design(c, at(c, 34, 34), "ff")), "ok");
  assert.equal(w.send(ada, C.door(c, at(c, 34, 34), "https://riposte.page", "Riposte, the comments")), "ok"); c = await w.city();
  assert.deepEqual([at(c, 34, 34).art, at(c, 34, 34).door.url, at(c, 34, 34).door.name], ["ff", "https://riposte.page/", "Riposte, the comments"]);

  // Nobody else can, and nothing is for sale until its owner says so.
  assert.equal(w.send(ben, C.build(c, at(c, 33, 33))), "refused");
  assert.throws(() => C.buy(c, at(c, 34, 34), ben));
  assert.equal(w.send(ada, C.price(c, at(c, 33, 33), 200n)), "ok"); c = await w.city();
  w.pays(ben, C.buy(c, at(c, 33, 33), ben)); c = await w.city();
  assert.deepEqual([at(c, 33, 33).owner, at(c, 33, 33).put, at(c, 33, 33).price], [ben, 200n, undefined]);

  // Ben builds beside Ada's tower; Ada sells it, and he earns a share. The door shuts.
  for (let i = 0; i < 3; i++) { w.pays(ben, C.build(c, at(c, 33, 33))); c = await w.city(); }
  assert.equal(w.send(ada, C.price(c, at(c, 34, 34), 1156n)), "ok"); c = await w.city();
  const due = C.shares(c, at(c, 34, 34)); assert.deepEqual([due.get(ben), due.get(ada)], [250n, 906n]);
  const stale = C.buy(c, at(c, 34, 34), ben);
  w.pays(cy, C.buy(c, at(c, 34, 34), cy)); c = await w.city();
  assert.deepEqual([at(c, 34, 34).owner, at(c, 34, 34).door, at(c, 34, 34).art], [cy, undefined, "ff"]);
  assert.equal(w.send(ben, stale), "stale"); assert.equal(await C.explain(w.state, stale), "Someone else got it first.");
  assert.equal(w.send(cy, C.door(c, at(c, 34, 34), "https://a.example/x", "Mine now")), "ok");
  assert.equal(w.send(ben, C.give(c, at(c, 33, 33), ada)), "ok"); c = await w.city(); assert.equal(at(c, 33, 33).owner, ada);

  // Land: cheaper beside what is built, and only from land of one's own.
  const way = C.opening(c, 9, 9, ada); assert.equal(way.from, "8,8"); assert.equal(way.cost, C.landPrice(9, 9) * 525n / 140n > 525n ? 525n : C.landPrice(9, 9) * 525n / 140n);
  assert.equal(C.opening(c, 9, 9, ben), undefined); assert.equal(C.opening(c, 10, 8, ada), undefined);
  w.pays(ada, C.open(c, 9, 9, ada)); c = await w.city();
  assert.equal(C.opening(c, 10, 10, ada), undefined); assert.ok(C.opening(c, 10, 9, ada)); assert.equal(c.lots.size, 18);

  // A road, and where it leads.
  assert.throws(() => C.layRoad(c, "v", 9, 8, ben)); w.pays(ada, C.layRoad(c, "v", 9, 9, ada)); c = await w.city();
  assert.equal(w.send(ada, C.lead(c, c.roads.get("v,9,9"), 1, "alta")), "ok");
  assert.equal(w.send(ben, C.lead(c, c.roads.get("h,8,8"), 0, "alta")), "refused");
  assert.equal((await w.city()).roads.get("v,9,9").to, "alta");
});

test("random lives never build an act the rules refuse", async () => {
  let seed = 7; const pick = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 8) % n, people = [ada, ben, cy];
  const w = country(); w.pays(ada, C.found("port-vell", ada)); const done = {};
  for (let turn = 0; turn < 600; turn++) {
    const c = await w.city(), me = people[pick(3)], lots = [...c.lots.values()], lot = lots[pick(lots.length)], own = lot.owner === me, kind = pick(6);
    let act;
    if (kind === 0 && own && lot.floors < 12) act = C.build(c, lot, 1 + pick(2));
    if (kind === 1 && own) act = C.price(c, lot, pick(4) ? BigInt(1 + pick(5000)) : undefined);
    if (kind === 2 && !own && lot.price !== undefined) act = C.buy(c, lot, me);
    if (kind === 3) { const [bx, by] = [6 + pick(5), 6 + pick(5)]; if (C.opening(c, bx, by, me)) act = C.open(c, bx, by, me); }
    if (kind === 4 && own && !pick(4)) act = C.give(c, lot, people[pick(3)]);
    if (kind === 5) { const [way, x, y] = ["hv"[pick(2)], 6 + pick(5), 6 + pick(5)]; if (!c.roads.has(`${way},${x},${y}`) && C.besideRoad(way, x, y).some((p) => c.lots.get(p.join())?.owner === me)) act = C.layRoad(c, way, x, y, me); }
    if (!act) continue;
    w.pays(me, act); done[kind] = (done[kind] ?? 0) + 1;
  }
  assert.ok([0, 1, 2, 3, 4, 5].every((kind) => done[kind] >= 5), JSON.stringify(done));
});
