import { open, BASE, CITY, REAL } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "p" : "d";
const b = await open({ url: CITY, touch, ...(touch && { w: 390, h: 760 }) });
const at = (x, y) => b.js(`(()=>{const p=iso(${x}+24,${y}+24);return [p.x,p.y]})()`), pt = e => b.js(`(()=>{const p=${e};return [p.x,p.y]})()`), L = "lot(31,34)";
try {
  await b.js("window.__opened=[];window.open=(u,t,f)=>{__opened.push([u,t,f]);return null}");
  await b.shot(n + "1-start"); console.log("fps", await b.js("new Promise(r=>{let k=0,t=performance.now();(function f(){k++;performance.now()-t>1500?r(Math.round(k/1.5)):requestAnimationFrame(f)})()})"));
  // walk
  await b.js("state.speed=3"); const m0 = await b.js("JSON.stringify(curioPos(state.me))"); await b.tap(...await at(8.1, 10.9)); await b.sleep(2500);
  assert.notEqual(await b.js("JSON.stringify(curioPos(state.me))"), m0, "walks"); await b.shot(n + "2-walk");
  // a drag is not a claim, a short press is not a claim
  assert.equal(await b.js(L + ".owner"), null);
  // hold to claim
  await b.tap(...await at(7, 10)); await b.sleep(900); assert.equal(await b.js(L + ".job"), undefined, "a tap only goes there"); await b.shot(n + "3-tag"); await b.act("Make it yours");
  assert.ok(await b.js(L + ".job")); await b.sleep(700); await b.shot(n + "4-work"); await b.until(L + ".owner==='you' && !" + L + ".job && !" + L + ".pending");
  assert.equal(await b.js("state.coin"), 0);
  // close, paint ground
  await b.until("PLAY.P.close===" + L, 5); await b.sleep(1500); await b.shot(n + "5-close");   // it moves in by itself
  await b.tap(...await pt("PLAY.P.pots.find(o=>o.tool==='brush')")); await b.tap(...await pt("PLAY.P.pots.find(o=>o.i===3)")); assert.equal(await b.js("PLAY.P.pen"), 3);
  await (await b.drag(await at(6.7, 10.2), await at(7.3, 10.3)))(); assert.ok(await b.js(L + ".ground.filter(v=>v===3).length") > 5); await b.sleep(300); await b.shot(n + "6-ground");
  // pull up 4
  let g = await pt(`PLAY.grab(${L})`), step = await b.js("14"); let up = await b.drag(g, [g[0], g[1] - 4 * step]); await b.sleep(200); await b.shot(n + "7-pull"); await up();
  await b.until(L + ".floors===4 && !" + L + ".job", 60); await b.sleep(1800); await b.shot(n + "8-built");
  // paint the wall
  await b.tap(...await pt("PLAY.P.pots.find(o=>o.more)")); await b.sleep(80); await b.tap(...await pt("PLAY.P.pots.find(o=>o.i===12)")); const f = await b.js(`(()=>{const p=iso(31,34),f=CFG.floorPx*cam.z;return [p.x,p.y,f,TW()*.78]})()`);
  await (await b.drag([f[0] - f[3] * .7, f[1] - f[2] * 1.2], [f[0] + f[3] * .7, f[1] - f[2] * 2.6]))(); assert.ok(await b.js(`(${L}.vox||${L}.lights&&${L}.lights.a||[]).some(v=>v===12)`)); await b.sleep(300); await b.shot(n + "9-wall");
  // name the door
  const door = () => pt(`(b=>({x:b.x+b.w/2,y:b.y+b.h/2}))(PLAY.doorBox(${L}))`); await b.tap(...await door()); await b.sleep(200); assert.equal(await b.js("PLAY.P.line&&PLAY.P.line.kind"), "door");
  await b.type("Pixel Parlor http://bad.example"); await b.key("Enter"); assert.equal(await b.js(L + ".door"), undefined, "http refused");
  await b.type("Pixel Parlor example.com/play"); await b.shot(n + "10-line"); await b.key("Enter");
  assert.deepEqual(await b.js(`[${L}.name,${L}.door]`), ["Pixel Parlor", "https://example.com/play"]); await b.sleep(400); await b.shot(n + "11-door");
  // visit a neighbour: first tap walks, second steps in
  await b.tap(...await at(8, REAL ? 10 : 9.2)); await b.sleep(1500);
  const D = () => pt("(b=>({x:b.x+b.w/2,y:b.y+b.h/2}))(PLAY.doorBox(lot(31,33)))"); await b.tap(...await D()); assert.deepEqual(await b.js("__opened"), []); await b.until("PLAY.P.near===lot(31,33)", 25); await b.sleep(900); await b.shot(n + "12-near");
  await b.tap(...await D()); assert.deepEqual(await b.js("__opened"), [["https://app.moniker.bio/", "_blank", "noopener,noreferrer"]]); await b.sleep(2600); assert.equal(await b.js("state.me.off"), false, "back out");
  // talk
  if (!touch) { await b.key("t"); await b.type("hello"); } else { await b.tap(...await at(8, 10.2)); await b.sleep(2200); await b.tap(...await pt("up(iso(curioPos(state.me).x,curioPos(state.me).y),7*cam.z)")); await b.type("hello"); }
  await b.key("Enter"); await b.sleep(300); assert.equal(await b.js("state.me.say.text"), "hello"); await b.shot(n + "13-talk");
  if (!touch) { // keyboard only
    await b.key("Escape"); for (let i = 0; i < 3; i++) { await b.key("ArrowRight"); await b.sleep(1300); } console.log("tell:", await b.js("$('tell').textContent"));
    const k = await b.js("JSON.stringify([...state.lots.values()].filter(l=>l.job||l.owner==='you').length)"); await b.key("Enter"); await b.sleep(300); console.log("after Enter:", await b.js("$('tell').textContent"), k); }
  assert.equal(await b.js("document.querySelectorAll('body.play button').length && [...document.querySelectorAll('button')].filter(e=>e.offsetParent).length"), 0, "no buttons");
  assert.deepEqual(b.errors, []); console.log(n, "ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("play-test"))); await b.shot(n + "-fail"); console.log(b.errors, await b.js("JSON.stringify({close:PLAY.P.close&&[PLAY.P.close.x,PLAY.P.close.y],view:PLAY.P.view,z:cam.z,me:curioPos(state.me),off:state.me.off,line:PLAY.P.line&&PLAY.P.line.kind,job:lot(31,34).job})")); } finally { b.close(); }
