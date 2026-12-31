// Whatever you did is there after a refresh; a broken save, a full store, a second tab and a floor half paid do no harm.
import { open, BASE, CITY, REAL } from "./drive.mjs"; import assert from "node:assert/strict";
const U = CITY, b = await open({ url: U }), js = b.js, L = "lot(31,34)"; const go = async u => { await b.cdp("Page.navigate", { url: "about:blank" }); await b.cdp("Page.navigate", { url: u }); await b.sleep(1800); await b.ready(); };
const fast = "window.__q=setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job)l.job.done=Math.max(l.job.done,l.job.need)},20)";
const view = `JSON.stringify({city:[...CITY].sort(),coin:PLAY.P.coin,did:PLAY.P.did,lots:[...state.lots.values()].filter(l=>l.owner).map(l=>[l.x,l.y,l.owner,l.floors,l.ask||0,l.door||'',l.name||'',l.built||0,l.put||0,l.vox?l.vox.join(''):'',l.vtop||0,l.ground?[...l.ground].join(''):'',l.lights?[...l.lights.a].join('').replace(/0+$/,''):''])})`;
try {
  await js(fast); await js(`PLAY.claim?PLAY.claim(${L}):0`); const xy = e => js(`(()=>{const p=${e};return [p.x,p.y]})()`);
  if (!await js(L + ".job")) { await b.tap(...await xy("iso(31,34)")); await b.act("Make it yours"); } await b.until(`PLAY.P.close===${L}&&!PLAY.P.jobs.length`, 6); await b.sleep(1300);
  await b.tap(...await xy("iso(31,34)")); await b.tap(...await xy("PLAY.grab(PLAY.P.close)")); await b.until(L + ".floors===1&&!" + L + ".job", 6); await b.sleep(800);
  await js(`${L}.door='https://example.com/';${L}.name='My shop';${L}.ask=321;PLAY.P.coin=5000`); const at = await js(`(()=>{const f=[...CITY];return f[0]})()`);
  await b.key("Escape"); await b.sleep(900); const land = await js("(()=>{const q=PLAY.forSale?PLAY.forSale():null;return q&&q.length})()");
  const p = await js("(()=>{const t=PLAY.P.tags.map(q=>q.text);return t})()"); await b.sleep(1700); const a = await js(view); await go(U); assert.deepEqual(JSON.parse(await js(view)), JSON.parse(a), "the same city"); await b.shot("s1-back"); assert.ok(await js(`!!${L}.vox&&${L}.owner==='you'`));
  // half-paid work goes on
  const sz = await js("localStorage.getItem('skylot.play').length"); await js("clearInterval(window.__q)"); await js("PLAY.P.coin=0"); await b.tap(...await xy(L.replace("lot", "iso"))); await b.sleep(1600); await b.tap(...await xy("PLAY.grab(PLAY.P.close)")); await b.sleep(700); assert.ok(await js("PLAY.P.jobs.length"), "building"); await b.sleep(600); const f = await js("PLAY.P.jobs[0].job.done"); await b.sleep(300);
  await go(U); assert.ok(await js("PLAY.P.jobs.length") && await js("PLAY.P.jobs[0].job.done") >= f - .1 || await js(L + ".floors") === 2, "work goes on"); await b.until(L + ".floors===2", 8);
  // a grown city
  await b.sleep(1700); await js("growCity([...CITY].map(b=>b.split(',').map(Number)).sort((a,b)=>b[0]-a[0])[0].map((v,i)=>i?v:v+1).join())"); await b.sleep(1800); const c = await js("CITY.size"); await go(U); assert.equal(await js("CITY.size"), c); assert.equal(c, 5);
  // another tab wrote
  await js("(()=>{const d=JSON.parse(localStorage.getItem('skylot.play'));d.coin=777;window.__old=1;localStorage.setItem('skylot.play',JSON.stringify(d));document.dispatchEvent(new Event('visibilitychange'))})()"); await b.sleep(2500); assert.equal(await js("window.__old"), undefined); assert.equal(await js("PLAY.P.coin"), 777, "the newer one");
  // blank and unkept
  const before = await js("localStorage.getItem('skylot.play')"); await go(U + "&fresh"); await b.sleep(1700); assert.equal(await js(L + ".owner"), null); assert.equal(await js("localStorage.getItem('skylot.play')"), before, "fresh leaves the kept one alone");
  // unreadable, then a full store
  await js("localStorage.setItem('skylot.play','{oops')"); await go(U); await b.sleep(1800); assert.equal(await js(L + ".owner"), null); assert.equal(await js("localStorage.getItem('skylot.play.unread')"), "{oops", "kept aside");
  await js("Storage.prototype.setItem=()=>{throw new Error('full')};PLAY.P.coin=9"); await b.sleep(1800); assert.match(await js("PLAY.P.news.t"), /cannot keep/);
  assert.deepEqual(b.errors, []); console.log("s", sz, "bytes. ALL PASS");
} catch (e) { console.log("s FAIL", e.message.slice(0, 700), e.stack.split("\n").find(l => l.includes("save.mjs"))); await b.shot("s-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
