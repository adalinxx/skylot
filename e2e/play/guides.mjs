// The published guides as checks: size, modes shown twice, no drag needed, feedback at once, reasons for refusals, undo in sight.
import { open, BASE } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "hp" : "hd", b = await open({ url: BASE + "?alone", touch, ...(touch && { w: 390, h: 760 }) }), js = b.js, L = "lot(31,34)";
const xy = e => js(`(()=>{const p=${e};return p?[p.x,p.y]:null})()`), pot = t => xy(`PLAY.P.pots.find(o=>o.tool==='${t}'||o.i===${+t || -1})`), ground = (a, c) => xy(`(()=>{const q=PLAY.frameOf(${L});return {x:q.p.x+(${a}-${c})/8*q.w,y:q.p.y+((${a}+${c}+1)/8-1)*q.h}})()`);
try {
  await js("window.__q=setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job)l.job.done=Math.max(l.job.done,l.job.need)},20)");
  await b.tap(...await xy("iso(31,34)")); await b.act("Make it yours"); await b.until(`PLAY.P.close===${L}`, 6); await b.sleep(1500);
  const pots = JSON.parse(await js("JSON.stringify(PLAY.P.pots)")); for (const p of pots) { assert.ok(2 * (p.r + 3) >= 60, "small " + JSON.stringify(p)); assert.ok(p.x - 15 > 0 && p.x + 15 < await js("innerWidth") && p.y + 15 < await js("innerHeight"), "off screen " + JSON.stringify(p)); }
  let near = 1e9; pots.forEach((p, i) => pots.slice(i + 1).forEach(q => near = Math.min(near, Math.hypot(p.x - q.x, p.y - q.y)))); assert.ok(near >= 60, "too close " + near);
  assert.equal(await pot("undo"), null, "nothing to undo, nothing shown"); await b.shot(n + "1-start");
  { const at = await js("[state.me.x,state.me.y].join()"), q = await pot("9"), z = await pot("1"); await b.tap(z[0] - 6, q[1] + 28); await b.sleep(500); assert.equal(await js("[state.me.x,state.me.y].join()"), at, "a near miss does not walk you off"); assert.ok(await js("!!PLAY.P.close")); }
  await b.tap(...await pot("hammer")); await b.tap(...await ground(3, 3)); assert.match(await js("PLAY.P.oops.text"), /Nothing here/); assert.equal(await js("PLAY.P.heard"), "no"); await b.sleep(80); assert.equal(await pot("undo"), null, "a refusal is not a step"); await b.shot(n + "2-refused");
  await b.tap(...await pot("3")); assert.equal(await js("PLAY.P.tool"), "block"); const t0 = await js("performance.now()"); await b.tap(...await ground(3, 3)); assert.equal(await js(L + ".vtop"), 1); assert.equal(await js("PLAY.P.heard"), "lay"); await b.sleep(80); assert.ok(await pot("undo"), "undo in sight"); await b.shot(n + "3-block");
  await b.tap(...await pot("undo")); assert.equal(await js(`${L}.vox?${L}.vox.filter(v=>v).length:0`), 0); await b.tap(...await pot("brush")); await b.sleep(200); await b.shot(n + "4-brush");
  { const m = () => xy("PLAY.P.pots.find(o=>o.more)"), m0 = await m(); await b.tap(...m0); await b.sleep(80); assert.ok(await pot("12"), "pink"); assert.deepEqual(await m(), m0, "More stays put"); await b.shot(n + "5-more"); await b.tap(...await pot("12")); await b.sleep(80); assert.equal(await js("PLAY.P.pen"), 12); }
  assert.deepEqual(b.errors, []); console.log(n, "nearest pair", near.toFixed(0), "px. ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("guides"))); await b.shot(n + "-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
