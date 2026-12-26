// A shared country on a private Lattice: one node mines Nexus, Nexus/testnet and
// a chain launched from country/chain/ with the built rules, and a second node
// follows it. Three people found cities, join them by road, build, trade a
// building, share the gain, and open land. What the rules forbid is tried too.
//
//   LATTICE=<lattice> node e2e/country.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import * as sdk from "../app/vendor/lattice-sdk.js";
import * as C from "../client/country.mjs";
import { tip, view, volumeLoader } from "../client/state.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const SPEC = { ...JSON.parse(readFileSync(here("../country/chain/spec.json"), "utf8")), premine: 10000 };   // the real chain has none: this one pays the test people
const MODULE = here("../country/chain/skylot_country.wasm");
const CHAIN = ["Nexus", "testnet", "country-e2e"];
const FEE = 1n;

function host(name, ports) {
  const root = mkdtempSync(`${tmpdir()}/skylot-${name}-`);
  const lattice = (...args) => execFileSync(process.env.LATTICE, [...args, "--root", root], { encoding: "utf8" });
  // The node runs in the foreground: keep it as a child, started again when it asks to be (75).
  const up = () => {
    const log = openSync(`${root}/up.log`, "a"), node = spawn(process.env.LATTICE, ["up", "--root", root], { stdio: ["ignore", log, log] });
    node.on("exit", (code) => { if (code === 75) up(); });
  };
  const configure = (change) => {
    const file = `${root}/lattice.json`, t = JSON.parse(readFileSync(file, "utf8"));
    change(t); writeFileSync(file, JSON.stringify(t, null, 2));
  };
  return { name, root, lattice, up, configure, ...ports, url: `http://127.0.0.1:${ports.publicRead}` };
}
const A = host("a", { listen: 25141, rpc: 29490, publicRead: 29491 });
const B = host("b", { listen: 25142, rpc: 29492, publicRead: 29493 });

const account = () => sdk.accountFromPrivateKey(sdk.generatePrivateKey());
const [miner, faucet, ada, ben] = [account(), account(), account(), account()];

async function until(label, condition, seconds = Number(process.env.E2E_SECONDS ?? 300)) {
  const deadline = Date.now() + seconds * 1000;
  let failure;
  for (;;) {
    const value = await condition().catch((e) => void (failure = e));
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`, { cause: failure });
    await new Promise((r) => setTimeout(r, 500));
  }
}
async function api(node, path, chain = CHAIN) {
  const url = new URL(path, node.url); url.searchParams.set("chainPath", chain.join("/"));
  const r = await fetch(url, { cache: "no-store" });
  return r.ok ? r.json() : undefined;
}
const accountState = (who, node = A) => api(node, `/api/state/account/${who.address ?? who}`);
const balance = async (who, node = A) => BigInt((await accountState(who, node))?.balance ?? 0);
const volumes = (node) => new sdk.VolumeClient(new sdk.HTTPVolumeTransport(`${node.url}/volumes`, { chainPath: CHAIN }));
async function state(node = A) {
  const client = volumes(node), { generalStateCID } = await tip(sdk, node.url, CHAIN, client);
  return view(volumeLoader(client, sdk.decodeDagCbor), generalStateCID);
}
const city = async (name = "port-vell", node = A) => C.city(await state(node), name);
const height = async () => Number((await api(A, "/api/chain/info"))?.height ?? 0);

/** Sign `act` by `who` as the wallet would, and submit. Resolves to { ok, text }. */
async function send(who, act) {
  const request = C.writeRequest(CHAIN, act, FEE);
  const body = C.transaction({
    owner: who.address, actions: request.actions,
    payments: (request.payments ?? []).map(({ to, amount }) => ({ to, amount: BigInt(amount) })),
    fee: FEE, nonce: BigInt((await accountState(who))?.nonce ?? 0), chainPath: request.chainPath,
  });
  const { publicKey, signature } = sdk.signTransactionBody(body, who.privateKey);
  const r = await fetch(new URL("/transactions", A.url), { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sdk.transactionPayload({ [publicKey]: signature }, body)) });
  return { ok: r.ok, text: await r.text() };
}
async function lands(label, who, act, landed) {
  const r = await send(who, act);
  assert.ok(r.ok, `${label}: ${r.text}`);
  await until(label, landed);
  console.log(`✓ ${label}`);
}
/** A write the chain must not apply: refused at submit, or never lands within 4 blocks. */
async function refused(label, who, act, applied) {
  const r = await send(who, act);
  if (r.ok) {
    const h0 = await height();
    await until(`${label} (blocks pass)`, async () => (await height()) >= h0 + 4, 120);
    assert.ok(!(await applied()), `${label}: the chain applied it`);
  }
  console.log(`✓ refused: ${label}${r.ok ? "" : ` (${r.text.slice(0, 80)})`}`);
}

const pay = (to, amount) => ({ actions: [], payments: [{ to: to.address, amount }] });

try {
  A.lattice("init");
  A.configure((t) => {
    Object.assign(t, { listen: A.listen, rpc: A.rpc, publicRead: A.publicRead, webSocket: 0, publicSubmit: true, minRelayFee: Number(FEE) });
    t.publicReadExpensiveRate = 1000; t.peers = [];
    t.mine = { worker: "cpu", workers: 1, batchSize: 100000 };
  });
  A.lattice("child", "create", "Nexus/testnet");
  writeFileSync(`${A.root}/skylot.json`, JSON.stringify(SPEC));
  A.lattice("child", "create", CHAIN.join("/"), "--spec", `${A.root}/skylot.json`, "--policy-module", MODULE, "--premine-to", faucet.address);
  A.configure((t) => { t.mine.recipients = { Nexus: miner.address, "Nexus/testnet": miner.address, [CHAIN.join("/")]: miner.address }; });
  A.up();
  await until("the node answers", () => api(A, "/api/chain/info", ["Nexus"]), 60);
  A.lattice("mine", "start");
  await until("the country's genesis pays the faucet", async () => (await balance(faucet)) > 0n);
  console.log(`✓ launched ${CHAIN.join("/")}; faucet holds ${await balance(faucet)}`);

  await lands("the faucet pays Ada 3000", faucet, pay(ada, 3000n), async () => (await balance(ada)) === 3000n);
  await lands("the faucet pays Ben 3000", faucet, pay(ben, 3000n), async () => (await balance(ben)) === 3000n);

  const spentBy = async () => (await balance(C.BURN)), lot = async (x, y, name) => (await city(name))?.lots.get(`${x},${y}`);
  const less = (act) => ({ ...act, payments: act.payments.map((p) => ({ ...p, amount: p.amount - 1n })) });
  const founding = C.found("port-vell", ada.address, [{ way: "h", x: 8, y: 8 }]);
  await refused("Ada founds a city for a coin less than it costs", ada, less(founding), async () => !!(await city()));
  await lands("Ada founds Port Vell, with a road, burning 543", ada, founding, async () => (await city())?.founder === ada.address);
  assert.equal(await spentBy(), 543n);
  await refused("Ben founds another Port Vell", ben, C.found("port-vell", ben.address), async () => (await city()).founder === ben.address);
  assert.match(await C.explain(await state(), C.found("port-vell", ben.address)), /that name first/);
  await lands("Ben founds Alta", ben, C.found("alta", ben.address), async () => (await city("alta"))?.founder === ben.address);
  let c = await city();
  await lands("Ada's road leads to Alta", ada, C.lead(c, c.roads.get("h,8,8"), 0, "alta"), async () => (await city()).roads.get("h,8,8").to === "alta");

  await lands("Ada builds three floors", ada, C.build(c, c.lots.get("34,34"), 3), async () => (await lot(34, 34)).floors === 3); c = await city();
  await refused("Ben builds on Ada's lot", ben, C.build(c, c.lots.get("33,33")), async () => (await lot(33, 33)).floors > 0);
  await lands("Ada puts a lot beside it up for sale at 100", ada, C.price(c, c.lots.get("33,33"), 100n), async () => (await lot(33, 33)).price === 100n); c = await city();
  await lands("Ben buys it", ben, C.buy(c, c.lots.get("33,33"), ben.address), async () => (await lot(33, 33)).owner === ben.address); c = await city();
  await lands("Ben builds three floors too", ben, C.build(c, c.lots.get("33,33"), 3), async () => (await lot(33, 33)).floors === 3); c = await city();

  // Ada sells to someone who isn't in the block, and Ben, who built beside her, earns his share of her gain.
  const cam = account(); await lands("the faucet pays Cam 3000", faucet, pay(cam, 3000n), async () => (await balance(cam)) === 3000n);
  await lands("Ada asks 500 for her tower", ada, C.price(c, c.lots.get("34,34"), 500n), async () => (await lot(34, 34)).price === 500n); c = await city();
  const tower = c.lots.get("34,34"), had = await Promise.all([ada, ben].map((who) => balance(who))), due = C.shares(c, tower);
  assert.deepEqual([due.get(ben.address), due.get(ada.address)], [100n, 400n]);
  const keep = C.buy(c, tower, cam.address); keep.payments = [{ to: ada.address, amount: 500n }];
  await refused("Cam pays only Ada, not her neighbour", cam, keep, async () => (await lot(34, 34)).owner === cam.address);
  await lands("Cam buys it for 500", cam, C.buy(c, tower, cam.address), async () => (await lot(34, 34)).owner === cam.address);
  assert.deepEqual((await Promise.all([ada, ben].map((who) => balance(who)))).map((now, i) => now - had[i]), [400n, 100n]); console.log("✓ Ada got 400 and Ben 100");
  c = await city(); await lands("Cam gives it to Ben", cam, C.give(c, c.lots.get("34,34"), ben.address), async () => (await lot(34, 34)).owner === ben.address);

  c = await city(); const way = C.opening(c, 9, 8, ada.address), burnt = await spentBy(); assert.ok(way.cost > 1n);
  await lands(`Ada opens the next block for ${way.cost}`, ada, C.open(c, 9, 8, ada.address), async () => (await city()).blocks.has("9,8"));
  assert.equal(await spentBy(), burnt + way.cost);
  c = await city(); const own = c.lots.get("33,33");
  await lands("Ben designs his building", ben, C.design(c, own, "12ab".repeat(1000)), async () => (await lot(33, 33)).art?.length === 4000);
  c = await city(); await lands("Ben hangs a door", ben, C.door(c, c.lots.get("33,33"), "https://riposte.page/", "Riposte"), async () => (await lot(33, 33)).door?.name === "Riposte");

  // A second node follows the chain and reads the same city.
  B.lattice("init");
  B.configure((t) => {
    Object.assign(t, { listen: B.listen, rpc: B.rpc, publicRead: B.publicRead, webSocket: 0, hostedChains: ["Nexus/testnet", CHAIN.join("/")] });
    t.publicReadExpensiveRate = 1000;
    t.peers = [`${A.lattice("identity").match(/([0-9a-f]{64})@/)[1]}@127.0.0.1:${A.listen}`];
  });
  B.up();
  const seen = await until("a second node reads both cities", async () => { const c = await city("port-vell", B); return c?.lots.get("34,34")?.owner === ben.address && (await city("alta", B)) && c; });
  assert.deepEqual([seen.lots.get("34,34").floors, seen.roads.get("h,8,8").to], [3, "alta"]);
  console.log("✓ a second node serves the same country");
  console.log("\nE2E PASSED");
} finally {
  for (const node of [B, A]) { try { node.lattice("mine", "stop"); } catch {} try { node.lattice("down"); } catch {} }
}
