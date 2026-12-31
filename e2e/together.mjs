// Two people in one shared country, each in a browser of their own, on a private Lattice: one node mines Nexus,
// Nexus/testnet and the country. Ada (desk) and Ben (phone) come to Skylot, buy, build, save, open land, lay a
// road and found a city, and each sees what the other did. Their wallets are stand-ins that sign with throwaway keys.
//
//   LATTICE=<lattice> LATTICE_SPONSOR=<lattice-sponsor> [SHOTS=<dir>] node e2e/together.mjs        (KEEP=1 leaves the chain up to look at)
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as sdk from "../app/vendor/lattice-sdk.js";
import * as C from "../client/country.mjs";
import { tip, view, volumeLoader } from "../client/state.mjs";
import { open } from "./play/drive.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), CHAIN = ["Nexus", "testnet", "country-page"], path = CHAIN.join("/");
const ports = { listen: 25151, rpc: 29500, publicRead: 29501, web: 28766, sponsor: 29502 }, node = `http://127.0.0.1:${ports.publicRead}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = mkdtempSync(`${tmpdir()}/skylot-together-`), lattice = (...args) => execFileSync(process.env.LATTICE, [...args, "--root", root], { encoding: "utf8" });
const configure = (change) => { const f = `${root}/lattice.json`, t = JSON.parse(readFileSync(f, "utf8")); change(t); writeFileSync(f, JSON.stringify(t, null, 2)); };
const up = () => { const log = openSync(`${root}/up.log`, "a"); spawn(process.env.LATTICE, ["up", "--root", root], { stdio: ["ignore", log, log] }).on("exit", (code) => { if (code === 75) up(); }); };
const account = () => sdk.accountFromPrivateKey(sdk.generatePrivateKey()), [miner, faucet, fay, ada, ben] = Array.from({ length: 5 }, account);
async function until(label, condition, seconds = 60) { let failure; for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(400)) { const v = await condition().catch((e) => void (failure = e)); if (v) return v; } throw new Error(`timed out waiting for ${label}`, { cause: failure }); }
async function api(p, chain = path) { const r = await fetch(`${node}${p}?chainPath=${encodeURIComponent(chain)}`, { cache: "no-store" }); return r.ok ? r.json() : undefined; }
const balance = async (who) => BigInt((await api(`/api/state/account/${who.address}`))?.balance ?? 0), client = new sdk.VolumeClient(new sdk.HTTPVolumeTransport(`${node}/volumes`, { chainPath: CHAIN }));
const city = async (name = "skylot") => C.city(view(volumeLoader(client, sdk.decodeDagCbor), (await tip(sdk, node, CHAIN, client)).generalStateCID), name);
async function send(who, act) {
  const { fee: _, ...q } = C.writeRequest(CHAIN, act, 1n), body = C.transaction({ owner: who.address, actions: q.actions, payments: (q.payments ?? []).map((p) => ({ to: p.to, amount: BigInt(p.amount) })), fee: 1n, nonce: BigInt((await api(`/api/state/account/${who.address}`))?.nonce ?? 0), chainPath: CHAIN });
  const { publicKey, signature } = sdk.signTransactionBody(body, who.privateKey), r = await fetch(node + "/transactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sdk.transactionPayload({ [publicKey]: signature }, body)) });
  if (!r.ok) throw new Error(await r.text());
}
// Selfhold for Chrome's provider, signing with a throwaway key.
const wallet = (who) => `(() => { const KEY = ${JSON.stringify(sdk.bytesToHex(who.privateKey))}, ME = ${JSON.stringify(who.address)}, on = () => localStorage.getItem('w') === '1';
  window.lattice = { isLatticeWallet: true, connect: async () => { localStorage.setItem('w', '1'); return ME; }, address: async () => on() ? ME : null, disconnect: async () => localStorage.removeItem('w'), signMessage: async () => { throw new Error('no'); },
    writeRecords: async p => { const sdk = await import('/app/vendor/lattice-sdk.js'), C = await import('/client/country.mjs'), q = '?chainPath=' + encodeURIComponent(p.chainPath.join('/')), a = await (await fetch(${JSON.stringify(node)} + '/api/state/account/' + ME + q, { cache: 'no-store' })).json();
      const body = C.transaction({ owner: ME, actions: p.actions, payments: (p.payments || []).map(x => ({ to: x.to, amount: BigInt(x.amount) })), fee: 1n, nonce: BigInt(a.nonce || 0), chainPath: p.chainPath }), { publicKey, signature } = sdk.signTransactionBody(body, sdk.hexToBytes(KEY));
      const r = await fetch(${JSON.stringify(node)} + '/transactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sdk.transactionPayload({ [publicKey]: signature }, body)) }), t = await r.text(); if (!r.ok) throw new Error(t); return { transactionCID: JSON.parse(t).transactionCID || 'unknown', nonce: '0', host: ${JSON.stringify(node)} }; } };
  dispatchEvent(new Event('lattice#initialized')); })();`;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".svg": "image/svg+xml" };
const web = createServer((q, r) => { const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, ""); try { const b = readFileSync(join(ROOT, p === "/" ? "index.html" : p)); r.writeHead(200, { "Content-Type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(ports.web);

let A, B, F, failed, helper;
try {
  lattice("init"); configure((t) => { Object.assign(t, { listen: ports.listen, rpc: ports.rpc, publicRead: ports.publicRead, webSocket: 0, publicSubmit: true, minRelayFee: 1 }); t.publicReadExpensiveRate = 1000; t.peers = []; t.mine = { worker: "cpu", workers: 1, batchSize: 100000 }; });
  lattice("child", "create", "Nexus/testnet"); writeFileSync(`${root}/s.json`, JSON.stringify({ ...JSON.parse(readFileSync(join(ROOT, "country/chain/spec.json"), "utf8")), premine: 10000 }));   // the real chain has none: this one pays the test people
  lattice("child", "create", path, "--spec", `${root}/s.json`, "--policy-module", join(ROOT, "country/chain/skylot_country.wasm"), "--premine-to", faucet.address);
  configure((t) => { t.mine.recipients = { Nexus: miner.address, "Nexus/testnet": miner.address, [path]: miner.address }; }); up(); await until("the node", () => api("/api/chain/info", "Nexus")); lattice("mine", "start");
  await until("the faucet", async () => (await balance(faucet)) > 0n, 120);
  // The sponsor that pays people for their device's work, and its float.
  const key = `${root}/sponsor.json`; execFileSync(process.env.LATTICE, ["key", "generate", "--out", key]); const log = openSync(`${root}/sponsor.log`, "a");
  helper = spawn(process.env.LATTICE_SPONSOR, ["--node", `http://127.0.0.1:${ports.rpc}`, "--cookie-file", `${root}/chains/Nexus/.cookie`, "--key", key, "--share-work", "2^16", "--fee", "1", "--payout-at", "40", "--storage-file", `${root}/storage.json`, "--port", String(ports.sponsor)], { stdio: ["ignore", log, log] });
  await send(faucet, { actions: [], payments: [fay, ada, ben, JSON.parse(readFileSync(key, "utf8"))].map((w) => ({ to: w.address, amount: 3000n })) }); await until("coin", async () => (await balance(ben)) === 3000n);
  // Nobody lives in the country yet. Fay, on a phone, founds Skylot at its sign: the first tap signs her in, the second founds it.
  const url = `http://127.0.0.1:${ports.web}/index.html?country=${path}&host=${encodeURIComponent(node)}&sponsor=${encodeURIComponent(`http://127.0.0.1:${ports.sponsor}`)}${process.env.REAL ? "&real&q=" + (process.env.REAL === "1" ? "low" : process.env.REAL) : "&flat"}`, sign = "[...document.querySelectorAll('#trip .b text')].map(t=>t.textContent).join(' / ')";
  F = await open({ url, before: wallet(fay), touch: true, w: 390, h: 760 }); await F.until(`${sign}.startsWith('Nobody lives here yet')`, 20); await F.sleep(1600); await F.shot("t0-first");
  const tapSign = async () => F.tap(...await F.js("(()=>{const r=document.querySelector('#trip .b rect').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")), edge = await F.js("(()=>{const r=document.querySelector('#trip .b rect').getBoundingClientRect();return [r.left,innerWidth-r.right]})()"); assert.ok(Math.min(...edge) >= 0, `the board fits a phone: ${edge}`);
  await tapSign(); await F.until(`${sign}.startsWith('You are signed in')`, 10); assert.equal(await city(), undefined); await tapSign(); await F.until("typeof PLAY!=='undefined'&&!PLAY.P.away&&!!PLAY.seen()", 60); await F.sleep(1800); await F.shot("t0-founded");
  assert.equal((await city()).founder, fay.address); assert.equal(await balance(fay), 3000n - 525n - 18n - 1n); assert.equal(await F.js("[...state.lots.values()].filter(l=>l.owner==='you').length"), 9); console.log("✓ Fay founds the country's first city at its sign");
  // She picks a building to start from, adds floors, changes it, and pays for all of it once.
  const pot = async (e) => { await F.until(`PLAY.P.pots.some(o=>${e})`, 8); await F.sleep(100); const [x, y] = await F.js(`(()=>{const o=PLAY.P.pots.find(o=>${e});return [o.x,o.y]})()`); await F.tap(x, y); await F.sleep(250); }, plot = "lot(33,35)", coin0 = await balance(fay);
  await F.js(`PLAY.getClose(${plot})`); await F.sleep(1500); await F.shot("t0a-pick"); for (const p of JSON.parse(await F.js("JSON.stringify(PLAY.P.pots)"))) assert.ok(p.x - 24 > 0 && p.x + 24 < 390 && p.y + 40 < 760, "off screen " + JSON.stringify(p));
  await pot("o.model&&o.model.name==='Cafe'"); await F.sleep(1300); await F.shot("t0b-cafe"); assert.equal(await F.js(`${plot}.floors`), 1); await pot("o.tool==='undo'"); assert.equal(await F.js(`${plot}.floors`), 0); await pot("o.model&&o.model.name==='House'"); assert.equal(await F.js(`${plot}.floors`), 2);
  { const g = await F.js(`(()=>{const p=PLAY.grab(${plot});return [p.x,p.y]})()`); await F.tap(...g); await F.sleep(300); } assert.equal(await F.js(`${plot}.floors`), 3); assert.equal((await city()).lots.get("33,35").floors, 0, "nothing is sent before Save");
  const roofAt = await F.js(`(()=>{const p=PLAY.spot(${plot},4,4,6);return [p.x,p.y]})()`); await F.tap(...roofAt); await F.sleep(300); const solid = `(${plot}.vox?${plot}.vox.filter(Boolean).length:0)`, big = await F.js(solid); await pot("o.tool==='block'"); await F.sleep(200); await pot("o.tool==='undo'"); assert.equal(big - 6 * 64, 8, "one tap lays a big block, two by two by two"); await F.tap(...roofAt); await F.sleep(300); assert.equal(await F.js(solid) - 6 * 64, 1, "and a small one after a second tap on the tool");
  await F.sleep(500); await F.shot("t0c-changed"); await F.act("Save · 42 coin"); await F.until("PLAY.P.jobs.length===0", 60); { const q = (await city()).lots.get("33,35"); assert.equal(q.floors, 3); assert.ok(q.art); assert.equal(coin0 - await balance(fay), 43n, "one act, one fee"); } await F.sleep(900); assert.equal(await F.js("PLAY.drafts().length"), 0); await F.shot("t0d-saved");
  assert.deepEqual(F.errors, []); F.close(); F = null; console.log("✓ she stands up a house, adds a floor and a block, and one Save pays for it all");
  let c = await city(); await send(fay, C.layRoad(c, "v", 8, 8, fay.address)); await until("a second road", async () => (await city()).roads.size === 2); c = await city(); for (const [k, act] of [["34,34", (q) => C.change(c, q, { floors: 5, style: "glass" })], ["33,33", (q) => C.change(c, q, { floors: 2, price: 90n })], ["35,33", (q) => C.change(c, q, { price: 60n })], ["35,35", (q) => C.change(c, q, { floors: 3, style: "brick", door: { url: "https://riposte.page/", name: "Riposte" } })]]) { const was = c.lots.get(k).value; await send(fay, act(c.lots.get(k))); await until(k, async () => (await city()).lots.get(k).value !== was); c = await city(); }
  console.log("✓ a country with Skylot in it");

  [A, B] = await Promise.all([open({ url, before: wallet(ada) }), open({ url, before: wallet(ben), touch: true, w: 390, h: 760 })]);
  const ready = (b, name = "Skylot") => b.until(`typeof PLAY!=='undefined'&&PLAY.city().here==='${name}'&&!PLAY.P.away&&!!PLAY.seen()`, 30), idle = (b) => b.until("PLAY.P.jobs.length===0", 60), news = (b) => b.js("PLAY.P.news&&PLAY.P.news.t");
  const show = async (b, k) => { await b.js(`(()=>{const p=iso(${k});cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y;PLAY.P.view=null})()`); await b.sleep(300); };
  await Promise.all([ready(A), ready(B)]); await sleep(1800); await Promise.all([A.shot("t1-ada"), B.shot("t1-ben")]);
  assert.deepEqual(await A.js("[...state.lots.values()].filter(l=>l.owner).length+' '+[...CITY]"), "9 8,8"); assert.equal(await A.js("lot(34,34).floors"), 5); console.log("✓ both arrive in the same Skylot");

  // Ada buys: the first tap signs her in, the second buys.
  const buy = async (b, k, price) => { await show(b, k); await b.act(`For sale ${price}`); await b.sleep(900); await b.act(`Buy · ${price}`); await idle(b); };
  await buy(A, "33,33", 90); assert.match(await news(A), /signed in/); await A.act("Buy · 90"); await A.sleep(700); await A.shot("t2-waiting"); await idle(A); assert.equal(await A.js("lot(33,33).owner"), "you"); assert.equal((await city()).lots.get("33,33").owner, ada.address); console.log("✓ Ada buys a building");
  await B.until("lot(33,33).owner!=='you'&&!lot(33,33).ask", 15); console.log("✓ Ben sees it is no longer for sale");

  // What she draws is hers until she saves it.
  await A.js("PLAY.getClose(lot(33,33))"); await A.sleep(1200); const top = await A.js("(()=>{const l=lot(33,33),p=iso(33,33);return [p.x,p.y-l.floors*CFG.floorPx*cam.z]})()"); await A.tap(...top); await A.sleep(600); await A.shot("t3-draft");
  assert.equal((await city()).lots.get("33,33").art, undefined); await A.sleep(1600); await A.cdp("Page.reload"); await ready(A); await A.sleep(1500); assert.equal(await A.js("PLAY.drafts().length"), 1, "a draft outlives a refresh"); await A.act("Save"); await idle(A); assert.match(await news(A), /Everyone sees it/); assert.ok((await city()).lots.get("33,33").art); await B.until("!!lot(33,33).vox", 15); assert.equal(await A.js("PLAY.drafts().length"), 0); console.log("✓ Ada draws a block and saves it, and Ben sees it");
  await A.js("PLAY.build(lot(33,33),1)"); await A.act("Save · 28 coin"); await A.sleep(200); await idle(A); assert.equal((await city()).lots.get("33,33").floors, 3); assert.equal(await A.js("PLAY.drafts().length"), 0); await A.shot("t4-raised"); console.log("✓ she adds a floor under it");

  // Ben is too late for a price: it changed under his thumb.
  await B.js("PLAY.link().connect()"); c = await city(); await show(B, "35,33"); await B.act("For sale 60"); await B.sleep(900); await send(fay, C.price(c, c.lots.get("35,33"), 75n)); await B.until("lot(35,33).ask===75", 15); await B.js("lot(35,33).ask=60;PLAY.buyLot(lot(35,33))"); await idle(B); assert.match(await news(B), /Its price is now 75/); assert.equal(await balance(ben), 3000n); console.log("✓ an old price buys nothing, and says why"); await B.shot("t5-price"); await B.act("Buy · 75"); await idle(B); assert.equal(await B.js("lot(35,33).owner"), "you"); console.log("✓ Ben gets the new price, and buys");

  // Land beside his own, then a road, then a city at the road's end.
  await B.js("PLAY.buyLand('9,8')"); await idle(B); assert.ok((await city()).blocks.has("9,8"), await news(B)); await A.until("CITY.has('9,8')", 15); console.log("✓ Ben opens land, and Ada sees it");
  await B.js("PLAY.buyRoad(PLAY.roadAt(36,34))"); await idle(B); assert.equal((await city()).roads.size, 3, await news(B)); await A.until("isStreet(36,34)", 15); console.log("✓ he lays a road, and Ada sees it");
  const end = await A.js("PLAY.roadEnds()[0].k"); await A.js(`PLAY.tapEnd(PLAY.roadEnds().find(e=>e.k==='${end}'))`); await A.act("Write where"); await A.type("Harbor"); await A.key("Enter"); await A.act("Found Harbor"); await A.sleep(500); await A.shot("t6-founding"); await idle(A); assert.equal((await city("harbor"))?.founder, ada.address, await news(A)); console.log("✓ Ada founds Harbor");
  await A.act("Go to Harbor"); await A.until("PLAY.P.away", 12); await A.sleep(700); await A.shot("t7-road"); await ready(A, "Harbor"); await A.sleep(1700); await A.shot("t8-harbor"); assert.equal(await A.js("[...state.lots.values()].filter(l=>l.owner==='you').length"), 9); assert.equal(await A.js("[...CITY].join()"), "8,8"); console.log("✓ and is in it, alone, with nine lots");
  // Ben writes Harbor at the end of the road he laid: a sign for everyone.
  await B.js("PLAY.tapEnd(PLAY.roadEnds().find(e=>e.k==='36,36'))"); await B.act("Write where"); await B.type("harbor"); await B.key("Enter"); await B.act("Put up a sign to Harbor"); await idle(B); assert.equal((await city()).roads.get("v,9,8").to, "harbor", await news(B)); await B.shot("t9-sign"); await B.act("Go to Harbor"); await ready(B, "Harbor"); await B.sleep(1700); await B.shot("t10-ben-harbor"); assert.equal(await B.js("[...state.lots.values()].filter(l=>l.owner==='you').length"), 0); console.log("✓ Ben signs his road to Harbor, and takes it");
  // Coin runs short: his device earns some.
  const before = await balance(ben); await B.act(`${before} coin`); await B.until("PLAY.link().earned&&PLAY.link().earned.shares>0", 40); await B.sleep(500); await B.shot("t11-earning"); await until("coin earned", async () => (await balance(ben)) > before); await B.until(`PLAY.P.coin>${before}`, 15); await B.js("PLAY.link().earn(false)"); console.log("✓ Ben's device earns him coin");
  await B.js("PLAY.tapEnd(PLAY.roadEnds().find(e=>PLAY.EXITS.get(e.k)==='Skylot'))"); await B.act("Go to Skylot"); await ready(B); await B.sleep(1500); await B.shot("t12-back"); assert.equal(await B.js("lot(33,33).floors+' '+lot(35,33).owner"), "3 you"); console.log("✓ and Skylot is as they left it");
  // The country out of reach says so, and comes back.
  await B.js("window.__c=PLAY.link().city;PLAY.link().city=async()=>{throw new Error('x')};0"); for (let i = 0; i < 4; i++) await B.js("PLAY.sync()"); await B.sleep(300); assert.ok(await B.js("PLAY.P.lost>2")); await B.shot("t13-lost"); await B.js("PLAY.link().city=window.__c;0"); await B.until("PLAY.P.lost===0", 12); console.log("✓ a lost line is said, and found again");
  assert.deepEqual([A.errors, B.errors], [[], []]); console.log("\nTOGETHER PASSED");
} catch (e) { failed = e; console.log("FAIL", String(e.stack).slice(0, 900)); for (const [n, b] of [["fay", F], ["ada", A], ["ben", B]]) if (b) { await b.shot("t-fail-" + n); console.log(n, await b.js("JSON.stringify([PLAY.P.news,PLAY.P.tags.map(t=>t.text),PLAY.P.jobs.map(l=>l.job)])").catch(String), b.errors.slice(0, 2)); } }
finally { F?.close(); A?.close(); B?.close(); helper?.kill(); if (!process.env.KEEP) { web.close(); try { lattice("mine", "stop"); } catch {} try { lattice("down"); } catch {} } process.exitCode = failed ? 1 : 0; }
