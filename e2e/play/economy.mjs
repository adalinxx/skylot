import { open, BASE } from "./drive.mjs"; import assert from "node:assert/strict";
const touch = process.argv[2] === "phone", n = touch ? "ep" : "ed", o = { touch, ...(touch && { w: 390, h: 760 }) };
const b = await open({ url: BASE + "?alone", ...o }), js = b.js, xy = e => js(`(()=>{const p=${e};return [p.x,p.y]})()`);
const L = "lot(31,34)", M = "lot(30,33)", total = "PLAY.P.coin+state.rivals.reduce((n,r)=>n+r.coin,0)"; let live;
try {
  // rule 2, on paper: 40 + 60 put in, sold at 300, neighbours built 75 and 25
  const paper = await js(`(()=>{const k=PLAY.lotsIn('2,2');Object.assign(k[0],{owner:'you',put:100,built:60});Object.assign(k[1],{owner:'you',built:75});Object.assign(k[2],{owner:'you',built:25});Object.assign(k[3],{owner:'you',built:0});const f=p=>{const s=PLAY.split(k[0],p);return [s.seller,...s.parts.map(q=>q[1])]};const r=[f(300),f(100),f(60)];let bad=0;for(let i=0;i<3000;i++){k[0].put=Math.random()*500|0;k[1].built=Math.random()*400|0;k[2].built=Math.random()*400|0;const p=1+Math.random()*2000|0,s=PLAY.split(k[0],p),sum=s.seller+s.parts.reduce((n,q)=>n+q[1],0);if(sum!==p||s.seller<Math.min(p,k[0].put)||s.parts.some(q=>q[1]<0))bad++}for(const l of k)Object.assign(l,{owner:null,put:0,built:0});return [r,bad]})()`);
  assert.deepEqual(paper, [[[251, 37, 12], [100], [60]], 0]);
  // rule 3: spend as much as the land cost and the next costs the same; twice as much, half
  const land = await js(`(()=>{const l=lot(34,34),k=PLAY.blockId(l),nx=PLAY.blockId(lot(34,38)),o=l.owner;l.owner='you';const A=PLAY.landOf(k),C=PLAY.landOf(nx,PLAY.OF.get(k)),F=PLAY.foundPrice(nx),r=[.5,1,2].map(m=>{l.built=A*m;return PLAY.landPrice(nx)/Math.min(F,C/m)});l.built=0;l.owner=o;return r})()`);
  land.forEach((v, i) => assert.ok(Math.abs(v - 1) < .02, "land " + land));
  // claim, build, and the price keeps up with what went in
  await js(`PLAY.P.did.claim=true;Object.assign(${L},{owner:'you',put:40,built:0,ask:80,open:true});staticSig='';sigT=0`); await b.sleep(300);
  await b.tap(...await xy("iso(31,34)")); await b.sleep(1600);
  const g = await xy(`PLAY.grab(${L})`), st = await js("14"); await (await b.drag(g, [g[0], g[1] - 2 * st]))(); await js("window.__q=setInterval(()=>{const l=PLAY.P.jobs[0];if(l&&l.job&&l.job.kind==='raise')l.job.done=Math.max(l.job.done,l.job.need)},20)"); await b.until(`${L}.floors===2&&!${L}.job`, 15); await js("clearInterval(__q)");
  assert.ok(await js(`${L}.built>0&&${L}.put===40+${L}.built&&${L}.ask===80+2*${L}.built`), "price keeps up");
  // rule 1: not for sale until you say so; building leaves it so; a tap on the tag flips it, both ways
  await b.sleep(1500); await js(`${L}.ask=0`); await b.sleep(200); await b.shot(n + "0-notforsale"); const T = () => xy(`PLAY.tagAt(${L})`);
  assert.equal(await js(`(()=>{const l=lot(33,33),o=l.owner;PLAY.settleSale(l,'buyer1');return l.owner===o&&!l.ask})()`), true, "cannot be bought");
  await b.tap(...await T()); await b.sleep(150); assert.equal(await js("PLAY.P.line.kind"), "price"); await b.type("150"); await b.shot(n + "0b-line"); await b.key("Enter"); assert.equal(await js(L + ".ask"), 150, "written"); await b.sleep(200); await b.tap(...await T()); await b.sleep(150); await js("document.getElementById('line').value=''"); await b.key("Enter"); assert.equal(await js(L + ".ask"), 0, "empty: not for sale"); await b.sleep(200);
  assert.equal(await js(`(()=>{const l=${L};state.coin=9999;raiseLot(l,'you');l.pending.until=state.time;state.coin=0;return 1})()`), 1); await b.until(`${L}.floors===3&&!${L}.pending`, 5); assert.equal(await js(L + ".ask"), 0, "building does not put it up for sale");
  await js(`${L}.ask=240`); await b.sleep(400); const t = await xy(`PLAY.tagAt(${L})`), a0 = await js(L + ".ask"); const up = await b.drag(t, [t[0], t[1] - 70]); await b.sleep(150); await b.shot(n + "1-price"); await up(); assert.ok(await js(L + ".ask") > a0 * 1.8, "dragged"); assert.equal(await js(L + ".floors"), 3);
  // someone buys it: coin only moves, the seller and the block share it
  const ask = await js(L + ".ask"), c0 = await js(total), s = await js(`PLAY.split(${L},${ask}).seller`); await js(`PLAY.settleSale(${L},'buyer1')`); assert.equal(await js(total), c0 + ask); assert.equal(await js("PLAY.P.coin"), s); assert.equal(await js(L + ".owner"), "buyer1"); await b.sleep(900); await b.shot(n + "2-sold");
  // a neighbour's sale pays you
  await js(`Object.assign(${M},{owner:'buyer2',put:40,built:0,ask:240});Object.assign(lot(30,34),{owner:'you',put:100,built:60,ask:9999})`); const c1 = await js("PLAY.P.coin"); await js(`PLAY.settleSale(${M},'buyer3')`); assert.ok(await js("PLAY.P.coin") > c1, "share"); await b.sleep(300); await b.shot(n + "3-share");
  // somebody's place that is not for sale: holding does nothing
  await js(`${L}.ask=0`); await b.tap(...await xy("(p=>({x:p.x,y:p.y-CFG.floorPx*cam.z*1.6}))(iso(31,34))")); await b.sleep(400); assert.equal(await b.tagAt("Buy"), null); assert.equal(await js(`!!${L}.job`), false, "refused"); await b.sleep(300);
  // hold somebody's place to buy it, coin first; stopping gives it back
  await js(`${L}.ask=PLAY.P.coin+500`); const c2 = await js("PLAY.P.coin"); await b.tap(...await xy("(p=>({x:p.x,y:p.y-CFG.floorPx*cam.z*1.6}))(iso(31,34))")); await b.sleep(1600); await b.shot(n + "4-for-sale");
  const H = await xy("(p=>({x:p.x-TW()*.3,y:p.y-CFG.floorPx*cam.z*1.6}))(iso(31,34))"); await b.act("Buy"); assert.equal(await js(`${L}.job&&${L}.job.kind`), "buy", "its tag buys"); await b.sleep(800); assert.equal(await js("PLAY.P.coin"), 0); await b.act("Working"); assert.equal(await js(L + ".job"), null); assert.equal(await js("PLAY.P.coin"), c2, "coin back");
  await js(`${L}.ask=PLAY.P.coin`); await b.sleep(300); await b.act("Buy"); await b.until(`${L}.owner==='you'&&!${L}.job`, 5); assert.equal(await js(L + '.ask'), 0, 'yours now, and not for sale'); assert.ok(await js("PLAY.P.coin") < c2);
  assert.deepEqual(b.errors, []);
  // with test buyers about: ten minutes of city, no coin from nowhere, nothing sold under what its owner asked
  live = await open({ url: BASE, ...o });
  // an hour of city time, called step by step so it does not hang on the clock; minutes until your first sale
  await live.js(`(()=>{PLAY.P.did.claim=true;for(const [x,y,f] of [[33,34,3],[34,33,0],[34,34,0]]){const l=lot(x,y),bu=f*18;Object.assign(l,{owner:'you',floors:f,df:f,built:bu,put:40+bu,ask:(40+bu)*1.3|0})}Object.assign(lot(33,35),{owner:'you',floors:0,built:0,put:40,ask:0});staticSig='';sigT=0;window.__first=0;for(let s=0;s<3600;s++){PLAY.stepBuyers(1);if(!__first&&PLAY.P.coin)__first=s/60}})()`);
  const r = await live.js(`({you:[...state.lots.values()].filter(l=>l.owner==='you').length,coin:PLAY.P.coin,firstSaleMin:+__first.toFixed(1),open:[...state.lots.values()].filter(l=>l.open&&!l.owner).length,buyers:[...state.lots.values()].filter(l=>/^buyer/.test(l.owner)).length,under:[...state.lots.values()].filter(l=>/^buyer/.test(l.owner)&&l.ask&&l.ask<l.put).length,keep:[...state.lots.values()].filter(l=>/^buyer/.test(l.owner)&&!l.ask).length,kept:lot(33,35).owner==='you',doors:[...state.lots.values()].filter(l=>l.owner&&l.door).length})`);
  console.log(n, JSON.stringify(r)); assert.ok(r.buyers > 3 && r.coin > 0 && !r.under && r.doors === 3 && r.you === 1 && r.kept); await live.sleep(400); await live.shot(n + "5-lived"); assert.deepEqual(live.errors, []); console.log(n, "ALL PASS");
} catch (e) { console.log(n, "FAIL", e.message, e.stack.split("\n").find(l => l.includes("economy"))); await b.shot(n + "-fail"); console.log(b.errors.slice(0, 2)); } finally { b.close(); live && live.close(); }
