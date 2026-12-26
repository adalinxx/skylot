import { open, BASE } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "xp" : "xd", b = await open({ url: BASE + "?alone", touch, ...(touch && { w: 390, h: 760 }) });
const at = (x, y) => b.js(`(()=>{const p=iso(${x}+24,${y}+24);return [p.x,p.y]})()`), view = (x, y) => b.js(`(()=>{PLAY.P.view=null;const p=iso(${x}+24,${y}+24);cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y})()`), jobs = () => b.js("PLAY.P.jobs.length");
try {
  assert.deepEqual(await b.js("[[...state.lots.values()].filter(l=>l.open).length,[...state.lots.values()].filter(l=>l.open&&!l.owner).length,isStreet(32,38),isStreet(32,26),isStreet(36,30)]"), [36, 33, false, true, false]); await b.shot(n + "1");
  assert.equal(await b.js("[...beaconSet()].length"), 3);
  await view(10, 14); await b.sleep(400); await b.shot(n + "2-sale");
  assert.equal(await b.js("PLAY.forSale().length"), 12); assert.equal(await b.js("PLAY.forSale().filter(PLAY.canOpen).length"), 0);
  await b.tap(...await at(10, 14)); await b.sleep(900); await b.shot(n + "2b-refused"); assert.equal(await b.tagAt("Open 9"), null); assert.equal(await jobs(), 0, "not without land beside it"); await b.sleep(200);
  await b.js("Object.assign(lot(34,34),{owner:'you',ask:80,put:40,built:0})"); assert.equal(await b.js("PLAY.forSale().filter(PLAY.canOpen).length"), 5, "a corner block leads on five ways"); assert.ok(await b.js("(b=>PLAY.landPrice(b)===PLAY.foundPrice(b))(PLAY.blockId(lot(34,38)))"), "nothing built beside it: as much as founding a city"); await b.js("lot(34,34).built=PLAY.landOf(PLAY.blockId(lot(34,34)))"); await view(10, 14); await b.sleep(400); await b.shot(n + "2c-open");
  const roads = await b.js("streets.length"); await b.tap(...await at(10, 14)); await b.act("Open 9 lots"); assert.equal(await jobs(), 1, "buying");
  await b.sleep(300); await view(10, 14); await b.sleep(400); await b.tap(...await at(9, 13)); assert.equal(await jobs(), 1, "looking at it does not stop it"); await b.sleep(500); await b.act("Working"); assert.equal(await jobs(), 0, "its tag stops it"); await b.sleep(300); await view(10, 14); await b.sleep(300); assert.equal(await b.js("streets.length"), roads);
  await b.tap(...await at(10, 14)); await b.act("Open 9 lots"); await b.sleep(500); await view(10, 14); await b.sleep(300); await b.shot(n + "3-work"); await b.js("PLAY.P.jobs[0].job.done=1e6"); await b.until("CITY.size===5&&!PLAY.P.jobs.length", 10); await b.sleep(400);
  assert.equal(await b.js("[...state.lots.values()].filter(l=>l.owner==='you').length"), 10); assert.equal(await b.js("streets.length"), roads, "it opens green"); await b.js("[[32,38],[34,36]].forEach(([x,y])=>{const v=x%4===0;layRoad(v?{v,x,y:y-y%4}:{v,x:x-x%4,y})})"); assert.ok(await b.js("isStreet(32,38)")); assert.equal(await b.js("state.coin"), 0);
  await view(10, 12); await b.sleep(500); await b.shot(n + "4-grown");
  // it is reachable, buildable, and traffic and people stay on roads
  await b.js("state.speed=6"); await view(8,14); await b.sleep(200); await b.tap(...await at(8, 14)); await b.until("Math.hypot(curioPos(state.me).x-32,curioPos(state.me).y-38)<.6", 15);
  await b.sleep(2500); assert.equal(await b.js("[...allVehicles()].filter(c=>!c.off&&inGrid(c.tx,c.ty)&&!isStreet(c.tx,c.ty)).length+state.curios.filter(c=>!c.off&&!c.roam&&!isStreet(c.fx,c.fy)).length"), 0, "off road");
  // corner to corner
  await b.js("state.speed=8;state.me.roam=null;standAt(state.me,28,32);state.me.idle=true"); const t = await b.js("state.time"); await b.js("walkTo(state.me,36,36,()=>{window.__at=state.time})"); await b.until("window.__at", 10); console.log(n, "corner to corner", (await b.js("__at") - t).toFixed(1), "s");
  // on every side, and on past each block sold
  await b.js("window.__q=setInterval(()=>{for(const m of state.lots.values())if(m.owner==='you'&&!m.built)m.built=60;const l=PLAY.P.jobs[0];if(l&&l.job)l.job.done=1e6},20)");
  for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) if (x || y) for (let k = 0; k < 2; k++) { const size = await b.js(`(()=>{const v=PLAY.forSale().filter(PLAY.canOpen).map(k=>k.split(',').map(Number)),f=v=>v[0]*${x}+v[1]*${y}-Math.abs((v[0]-7.5)*${y}-(v[1]-7.5)*${x})*.1;v.sort((p,q)=>f(q)-f(p));PLAY.buyLand(v[0].join());return CITY.size})()`); await b.until(`CITY.size===${size + 1}&&!PLAY.P.jobs.length`, 6); }
  // alone in the wild, a first block leads on eight ways and a later one four
  const ways = first => b.js(`(()=>{const k=[...CITY],o=lot(13,13).owner;CITY.clear();CITY.add('3,3');${first}&&PLAY.FIRST.add('3,3');lot(13,13).owner='you';const n=PLAY.forSale().filter(PLAY.canOpen).length;lot(13,13).owner=o;PLAY.FIRST.delete('3,3');CITY.clear();k.forEach(x=>CITY.add(x));return n})()`);
  assert.deepEqual([await ways(true), await ways(false)], [8, 4]); assert.deepEqual(await b.js("['8,8','7,7','9,8','8,6','0,15'].map(PLAY.address)"), ["E1 S1", "W1 N1", "E2 S1", "E1 N2", "W8 S8"]);
  assert.ok(await b.js("(()=>{const d=distTo(32,32);return streets.every(([x,y])=>d[x*N+y]>=0)})()"), "all roads join");
  console.log(n, "blocks", await b.js("CITY.size"), "for sale", await b.js("PLAY.forSale().length"), "fps", await b.js("new Promise(r=>{let k=0,t=performance.now();(function f(){k++;performance.now()-t>1500?r(Math.round(k/1.5)):requestAnimationFrame(f)})()})"), "draw ms", await b.js("JSON.stringify(benchDraw(60))"));
  await b.js("(()=>{PLAY.P.view=null;cam.z=.5;const p=iso(32,32);cam.x+=innerWidth/2-p.x;cam.y+=innerHeight/2-p.y})()"); await b.sleep(500); await b.shot(n + "6-far"); await b.js("cam.z=2.1810154653305154");
  // a visited door loses its beam
  await b.js("window.open=()=>null; state.speed=6;state.me.roam=null; standAt(state.me,32,33);state.me.idle=true"); await b.js("0"); await b.sleep(200); await view(7, 9);
  const D = () => b.js("(()=>{const q=PLAY.doorBox(lot(31,33));return [q.x+q.w/2,q.y+q.h/2]})()"); await b.sleep(200); await b.tap(...await D()); await b.until("PLAY.P.near===lot(31,33)", 10); await b.sleep(500); await b.tap(...await D()); assert.equal(await b.js("[...beaconSet()].length"), 2); await b.sleep(1500); await b.shot(n + "5-seen");
  if (!touch) { const r = await b.js("ROT"); await b.key("ArrowRight", { modifiers: 8 }); assert.notEqual(await b.js("ROT"), r, "turns"); }
  assert.deepEqual(b.errors, []); console.log(n, "ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("expand"))); await b.shot(n + "-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); }
