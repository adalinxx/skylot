// Somebody who has read nothing: taps only what the screen says to tap. How far do they get, and how big is what they must hit?
import { open, BASE, CITY, REAL } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "np" : "nd", b = await open({ url: CITY, touch, ...(touch && { w: 390, h: 760 }) }), js = b.js, log = [], small = [];
const seen = () => js("JSON.stringify(PLAY.P.tags.map(q=>[q.text,q.x+q.w/2,q.y+q.h/2,q.h,q.w,!!q.quiet]))").then(JSON.parse);
try {
  await js(`window.__said=[];(()=>{const f=ctx.fillText;CanvasRenderingContext2D.prototype.fillText=function(t){window.__now&&__now.add(String(t));return f.apply(this,arguments)}})();window.__opened=[];window.open=u=>{__opened.push(u);return null};window.__q=setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job&&now()-l.job.t>900)l.job.done=Math.max(l.job.done,l.job.need)},20)`);
  const text = async () => { await js("window.__now=new Set()"); await b.sleep(120); return js("[...__now]"); };
  // A slow machine draws fewer steps a second: judge where the walk ends, not how far it got.
  const still = async () => { let was = ""; for (let i = 0; i < 40; i++) { const is = await js("(()=>{const m=curioPos(state.me);return m.x.toFixed(2)+','+m.y.toFixed(2)})()"); if (is === was) return; was = is; await b.sleep(400); } };
  let last = "", same = 0;
  for (let i = 0; i < 40; i++) {
    await b.sleep(1100); await still(); const t = await text(), tags = await seen(), has = s => t.find(q => q.startsWith(s)), tap = s => { const q = tags.find(q => q[0].startsWith(s)); return q && b.tap(q[1], q[2]); };
    for (const q of tags) if (q[3] < 44) small.push(q[0]);
    const step = has("Tap ") || has("Make it yours") || has("Yours.") || has("Step in") || "";
    log.push(step); same = step === last ? same + 1 : 0; last = step; if (same > 3) break; { const h = await js("(()=>{const l=PLAY.P.close;return l&&l.owner==='you'&&!l.job?PLAY.grab(l).y:99})()"); assert.ok(h >= 40, "handle off the screen: " + h); } await b.shot(n + String(i + 1).padStart(2, "0"));
    if (has("Working")) continue;
    if (has("Make it yours")) await tap("Make it yours"); else if (has("Tap this")) await tap("Tap this"); else if (has("Tap the ground to walk")) await b.tap(...await js("(()=>{const m=curioPos(state.me),p=iso(m.x+.3,m.y+1);return [p.x,p.y]})()"));
    else if (has("Tap your ground")) { await b.sleep(900); await still(); assert.ok(await js("Math.max(Math.abs(curioPos(state.me).x-PLAY.P.close.x),Math.abs(curioPos(state.me).y-PLAY.P.close.y))>.4"), "standing on the building site"); const c = await js("(()=>{const q=PLAY.frameOf(PLAY.P.close);return [q.p.x,q.p.y+q.h/8,2*q.w/8]})()"); if (touch && c[2] < 40) small.push("block " + c[2].toFixed(0)); log.push("(block " + c[2].toFixed(0) + " px wide)"); await b.tap(c[0], c[1]); }
    else if (has("Tap for a floor")) await b.tap(...await js("(()=>{const p=PLAY.grab(PLAY.P.close);return [p.x,p.y]})()"));
    else if (has("Tap your door")) { await tap("Tap your door"); await b.sleep(200); await b.type("My shop example.com"); await b.key("Enter"); }
    else if (has("Tap to set a price")) { await tap("Tap to set a price"); await b.sleep(200); await b.type("200"); await b.key("Enter"); }
    else if (has("Tap the street")) await b.tap(...await js("(()=>{const l=PLAY.P.close,o=[[0,1],[0,-1],[1,0],[-1,0],[0,2],[0,-2],[2,0],[-2,0]].map(d=>[l.x+d[0],l.y+d[1]]).filter(q=>isStreet(...q)).map(q=>iso(...q)).filter(p=>p.x>10&&p.x<innerWidth-10&&p.y>50&&p.y<innerHeight-10&&!PLAY.P.pots.some(o=>Math.hypot(o.x-p.x,o.y-p.y)<60))[0];return o?[o.x,o.y]:[12,innerHeight-20]})()"));
    else if (has("Tap yourself")) { await b.sleep(900); await b.act("Tap yourself"); await b.sleep(200); await b.type("hello"); await b.key("Enter"); break; } else if (has("Step in")) { if (!await js("PLAY.P.did.visit")) await tap("Step in"); }   // once is enough: going in again and again would never let the walk end
    else if (has("Tap a door")) await tap("Tap a door");
    else if (has("Tap yourself")) { await b.sleep(900); await b.act("Tap yourself"); await b.sleep(200); await b.type("hello"); await b.key("Enter"); break; }
  }
  await js("PLAY.P.did.talk&&0"); await b.sleep(400); const d = await js("PLAY.P.did"); console.log(n, log.filter((q, i) => q && q !== log[i - 1]).join(" > ")); console.log(n, JSON.stringify(d), "too small:", [...new Set(small)].join(", ") || "none");
  for (const k of ["walk", "claim", "paint", "raise", "door", "price", "leave", "visit", "talk"]) assert.ok(d[k], "never got to: " + k); assert.equal(small.length, 0); assert.deepEqual(b.errors, []); console.log(n, "ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("newcomer"))); await b.shot(n + "-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
