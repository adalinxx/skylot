// When the city can't be drawn, the sign says so, and a tap tries again. Run: node e2e/play/stuck.mjs (with the folder served)
import { open, CITY } from "./drive.mjs"; import assert from "node:assert/strict";
const sign = "[...document.querySelectorAll('#trip .b text')].map(t=>t.textContent).join(' / ')", drawn = "typeof VIEW!=='undefined'&&!!VIEW&&VIEW.S.frames>20";
const open1 = async (before) => { const b = await open({ url: CITY, touch: true, w: 390, h: 760, before }); return { ...b, tapSign: async () => { const [x, y] = await b.js("(()=>{const r=document.querySelector('#trip .b rect').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"); await b.tap(x, y); } }; };
// A device where drawing it has failed again and again: two tries make it lighter, four say so.
let b = await open1("if(!sessionStorage.getItem('t')){sessionStorage.setItem('t',1);localStorage.setItem('skylot.real','4')}");
try { assert.equal(await b.js(sign), "This device can’t draw Skylot / Tap to try again"); await b.shot("sk1-cannot"); await b.tapSign(); await b.until(drawn, 40); assert.equal(await b.js("!!document.querySelector('#trip .b')"), false); console.log("✓ it says so, and a tap tries again"); } finally { b.close(); }
// The line drops while it loads.
b = await open1();
try {
  await b.cdp("Network.enable"); await b.cdp("Network.setCacheDisabled", { cacheDisabled: true }); await b.cdp("Network.setBlockedURLs", { urls: ["*real/look.js*"] }); await b.cdp("Page.reload"); await b.sleep(1500); await b.until(`${sign}==='Skylot didn’t load / Tap to try again'`, 15);
  await b.cdp("Network.setBlockedURLs", { urls: [] }); await b.tapSign(); await b.sleep(800); await b.until(drawn, 40); console.log("✓ a load that failed says so, and a tap loads it");
} finally { b.close(); }
console.log("STUCK PASSED"); process.exit();
