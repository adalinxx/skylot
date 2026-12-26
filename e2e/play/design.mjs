import { open, BASE } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "gp" : "gd", b = await open({ url: BASE + "?alone", touch, ...(touch && { w: 390, h: 760 }) }), js = b.js;
const xy = e => js(`(()=>{const p=${e};return [p.x,p.y]})()`), tool = async t => (await b.sleep(80), xy(`PLAY.P.pots.find(o=>o.tool==='${t}'||o.i===${+t || -1})`)).then(p => b.tap(...p)), M = "lot(31,34)";
// middle of a face: cell a,b as seen, block k; k=-1 is the ground
const at = (l, a, bb, k, f = "top") => xy(`(()=>{const q=PLAY.frameOf(${l}),A=${a}+${f === "right" ? 1 : .5},B=${bb}+${f === "left" ? 1 : .5};return {x:q.p.x+(A-B)/8*q.w,y:q.p.y+((A+B)/8-1)*q.h-(${k}+${f === "top" ? 1 : .5})*q.bh}})()`), count = (l = M) => js(`${l}.vox?${l}.vox.filter(v=>v).length:0`);
const fast = () => js("window.__q=window.__q||setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job)l.job.done=Math.max(l.job.done,l.job.need)},20)");
try {
  await js(`PLAY.P.did.claim=PLAY.P.did.walk=true;for(const l of [${M},lot(34,31)])Object.assign(l,{owner:'you',put:40,built:0});staticSig='';sigT=0`); await b.sleep(200);
  await b.tap(...await xy("iso(31,34)")); await b.sleep(1800); await b.shot(n + "1-empty");
  // land: a block, a row, on top, no higher than four
  await b.tap(...await at(M, 1, 1, -1)); assert.equal(await count(), 1);
  await (await b.drag(await at(M, 0, 6, -1), await at(M, 7, 6, -1), 20))(); assert.equal(await count(), 9, "a row"); await b.shot(n + "2-row");
  for (const k of [0, 1, 2, 3, 3]) { await b.tap(...await at(M, 1, 1, k)); await b.sleep(60); } assert.equal(await count(), 12, "four high");
  await tool("hammer"); await b.tap(...await at(M, 1, 1, 3)); assert.equal(await count(), 11); await tool("undo"); assert.equal(await count(), 12);
  await tool("brush"); await tool("3"); await b.tap(...await at(M, 3, 6, 0)); assert.equal(await js(`${M}.vox.filter(v=>v===3).length`), 1); assert.equal(await count(), 12);
  await b.tap(...await at(M, 4, 3, -1)); assert.ok(await js(`${M}.ground.some(v=>v===3)`), "ground paint"); await b.sleep(200); await b.shot(n + "3-garden");
  // what you laid stays the right way round when the view turns
  const seen = () => js(`(()=>{const l=${M};let s=[];for(let i=0;i<4*64;i++)if(l.vox[i])s.push(i);return s.join()})()`), s0 = await seen(); await js("turnView(1)"); await b.sleep(1200); assert.equal(await seen(), s0); await tool("hammer"); await b.tap(...await at(M, 1, 6, 3)); assert.equal(await count(), 11, "acts on what you see"); await tool("undo"); await js("turnView(-1)"); await b.sleep(1500); assert.equal(await seen(), s0);
  // build under it: the garden rides up to the roof
  await fast(); const g = await xy(`PLAY.grab(${M})`), st = await js("14"); await (await b.drag(g, [g[0], g[1] - 2 * st]))(); await b.until(`${M}.floors===2&&!${M}.job`, 15); assert.equal(await count(), 12 + 256); assert.equal(await js(`${M}.vtop`), 8); await b.sleep(1500); await b.shot(n + "4-roof-garden");
  // a standing building: the first knock turns it to blocks, looking the same; then carve it and add a floor
  const T = "lot(34,31)"; await js(`Object.assign(${T},{floors:6,df:6,style:'glass',built:200,put:240,sign:{...state.you.brand}});staticSig='';sigT=0`); await js("PLAY.P.close=null;PLAY.P.view=null;(()=>{const p=iso(34,31);cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y})()"); await b.sleep(300); await b.tap(...await xy("iso(34,31)")); await b.sleep(2000); await b.shot(n + "5-tower");
  await tool("hammer"); const x0 = await at(T, 6, 6, 11); await b.tap(...x0); const c1 = await count(T); assert.ok(c1 > 500); await tool("undo"); assert.equal(await js(`!!${T}.vox`), false, "undo brings the old one back"); await b.tap(...x0);
  await (await b.drag(await at(T, 1, 6, 11), await at(T, 6, 6, 11), 20))(); await tool("block"); await tool("4"); await (await b.drag(await at(T, 1, 3, 11), await at(T, 6, 3, 11), 20))(); await b.sleep(300); await b.shot(n + "6-carved"); assert.notEqual(await count(T), c1);
  const g2 = await xy(`PLAY.grab(${T})`); await (await b.drag(g2, [g2[0], g2[1] - st]))(); await b.until(`${T}.floors===7&&!${T}.job`, 15); await b.sleep(1200);
  // selling: the building goes with the lot, as made
  const c2 = await count(T); await js(`${T}.ask=900;PLAY.settleSale(${T},'buyer1')`); assert.equal(await count(T), c2);
  // night, and a street of full towers in blocks at speed
  await js("state.dayT=.92*CFG.dayLengthSec"); await b.sleep(1500); await b.shot(n + "7-night");
  // yellow is a lamp and shines at night: read it off the building's own picture
  const lum = k => js(`(()=>{const l=lot(31,34),o=l.vox.slice();l.vox.fill(0);l.vox.fill(${k},0,64);l.vv++;l.vtop=1;const q=l._spr;l._spr=null;PLAY.drawBlocks(l,new Set());const s=l._spr,d=s.c.getContext('2d').getImageData(s.ax*s.d,(s.ay-6)*s.d,1,1).data;l.vox=o;l.vv++;l.vtop=8;l._spr=q;return d[0]+d[1]+d[2]})()`);
  await js("PLAY.P.close=null;PLAY.P.view=null;(()=>{const p=iso(31,34);cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y})()"); await b.sleep(300);
  const lamp = await lum(5), stone = await lum(1); assert.ok(lamp > stone * 1.5, "lamps shine: " + lamp + " " + stone);
  await js(`for(const l of [...state.lots.values()].filter(l=>l.open&&!l.owner)){Object.assign(l,{owner:'you',floors:8,df:8,style:'stone'});PLAY.toBlocks(l)}staticSig='';sigT=0;PLAY.P.close=null;PLAY.P.view=null;cam.z=innerWidth<500?.7:1.2;(()=>{const p=iso(32,32);cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y})()`); await b.sleep(2500);
  console.log(n, "36 block towers: fps", await js("new Promise(r=>{let k=0,t=performance.now();(function f(){k++;performance.now()-t>1500?r(Math.round(k/1.5)):requestAnimationFrame(f)})()})"), await js("JSON.stringify(benchDraw(60))")); await b.shot(n + "8-many");
  assert.deepEqual(b.errors, []); console.log(n, "ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("design"))); await b.shot(n + "-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
