// Nothing but the keyboard: walk, claim, design, add a floor, price, leave, talk.
import { open, BASE, CITY, REAL } from "./drive.mjs"; import assert from "node:assert/strict";
const b = await open({ url: CITY }), js = b.js, k = async (q, x) => { await b.key(q, x); await b.sleep(120); }, said = () => js("$('tell').textContent");
try {
  await js("window.__q=setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job)l.job.done=Math.max(l.job.done,l.job.need)},20)");
  const at0 = await js("[state.me.x,state.me.y].join()"); await k("s", { code: "KeyS" }); await b.sleep(1300); assert.equal(await js("PLAY.P.line"), null, "S walks, it does not open a chat"); assert.notEqual(await js("[state.me.x,state.me.y].join()"), at0);
  await k("Enter"); await b.until("[...state.lots.values()].some(l=>l.owner==='you')&&!PLAY.P.jobs.length&&PLAY.P.close", 9); await b.sleep(600);
  await k("Enter"); assert.match(await said(), /Designing/); await k("Enter"); await k("Enter"); await k("ArrowRight"); await k("]"); await k(" "); const L = "[...state.lots.values()].find(l=>l.owner==='you')"; assert.equal(await js(L + ".vox.filter(v=>v).length"), 3); await b.shot("k1-design");
  await k("2"); await k("Enter"); assert.equal(await js(L + ".vox.filter(v=>v).length"), 2); await k("+"); await b.until(L + ".floors===1&&!" + L + ".job", 6);
  await k("ArrowUp", { modifiers: 8 }); assert.ok(await js(L + ".ask") > 0); await k("Escape"); assert.equal(await js("PLAY.P.cur"), null); await k("t"); await b.type("hi"); await k("Enter"); assert.equal(await js("state.me.say.text"), "hi");
  // a road's end, by keyboard: say where it leads, found it, take the road
  await b.key("Escape"); await js("PLAY.P.did.walk=true;PLAY.walkGround(28,32)"); await b.until("Math.hypot(curioPos(state.me).x-28,curioPos(state.me).y-32)<.65&&!state.me.goal", 20); await b.sleep(300); assert.match(await said(), /end of the road/i); await k("Enter"); assert.equal(await js("PLAY.P.line.kind"), "exit"); await b.type("Harbor"); await b.key("Enter"); await b.sleep(200); assert.match(await said(), /Enter founds Harbor/); await k("Enter"); await b.until("PLAY.EXITS.get('28,32')==='Harbor'", 6); await b.sleep(400); await k("Enter"); await b.until("typeof PLAY!=='undefined'&&PLAY.city().here==='Harbor'", 12);
  assert.deepEqual(b.errors, []); console.log("k ALL PASS");
} catch (e) { console.log("k FAIL", e.message, e.stack.split("\n").find(l => l.includes("keys")), await said()); await b.shot("k-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
