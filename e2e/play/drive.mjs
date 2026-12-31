import { createServer } from "node:net"; import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os";
// The hands-on city in a headless Chrome of its own. Serve the repo (python3 -m http.server 8000), then
//   node e2e/play/newcomer.mjs phone      (or desk; each test says what it checks)
// BASE is the page, CHROME the browser, SHOTS where screenshots go.
// Tests play in the plain drawing (?flat); REAL=1 plays the same test in real light (REAL=high for its best quality).
export const BASE = process.env.BASE ?? "http://127.0.0.1:8000/", REAL = process.env.REAL, CITY = BASE + "?alone" + (REAL ? "&real&q=" + (REAL === "1" ? "low" : REAL) : "&flat");
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function open({ w = 1280, h = 800, touch = false, url, dpr = 1, before }) {
  const dir = mkdtempSync(tmpdir() + "/sky-"), port = await new Promise(r => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });   // a free one: two runs must never share a browser
  const ch = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=" + port, "--user-data-dir=" + dir, "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
  let t; for (let i = 0; i < 60 && !t; i++) { await sleep(200); t = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(a => a.find(x => x.type === "page")).catch(() => 0); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d.result ?? d); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); };
  const cdp = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: touch }); if (touch) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  if (before) await cdp("Page.addScriptToEvaluateOnNewDocument", { source: before });
  await cdp("Page.navigate", { url }); await sleep(2500);
  const js = async e => { const r = await cdp("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const P = async (k, x, y, button = "left") => touch ? cdp("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd" }[k], touchPoints: k === "up" ? [] : [{ x, y }] })
    : cdp("Input.dispatchMouseEvent", { type: { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[k], x, y, button: k === "move" ? (P.dn ? button : "none") : button, clickCount: 1 }).then(r => (P.dn = k === "down" ? true : k === "up" ? false : P.dn, r));
  const o = { cdp, js, sleep, errors, P, ready: () => !/[?&]flat\b/.test(url) && /[?&]real\b/.test(url) ? o.until("!!document.querySelector('#trip .b')||typeof VIEW!=='undefined'&&!!VIEW&&VIEW.S.frames>20&&document.getElementById('trip').style.opacity==='0'", 40) : null,
    tap: async (x, y) => { if (!touch) await P("move", x, y); await P("down", x, y); await sleep(40); await P("up", x, y); },
    hold: async (x, y, ms = 800) => { await P("down", x, y); await sleep(ms); await P("up", x, y); },
    drag: async (a, b, n = 12) => { await P("down", ...a); for (let i = 1; i <= n; i++) { await P("move", a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await sleep(16); } return () => P("up", ...b); },
    tagAt: t => js(`(()=>{const q=PLAY.P.tags.find(q=>q.text.startsWith(${JSON.stringify(t)}));return q?[q.x+q.w/2,q.y+q.h/2]:null})()`),
    act: async t => { await o.until(`PLAY.P.tags.some(q=>q.text.startsWith(${JSON.stringify(t)}))`, 8); let p = await o.tagAt(t); for (let i = 0; i < 20; i++) { await sleep(80); const q = await o.tagAt(t); if (p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) break; p = q; } await o.tap(...await o.tagAt(t)); await sleep(60); },
    type: t => cdp("Input.insertText", { text: t }),
    key: async (key, extra = {}) => { const v = { key, code: extra.code ?? key, windowsVirtualKeyCode: { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 }[key] ?? key.toUpperCase().charCodeAt(0), ...(key.length === 1 && { text: key }), ...extra }; await cdp("Input.dispatchKeyEvent", { type: key.length === 1 ? "keyDown" : "rawKeyDown", ...v }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...v, text: undefined }); },
    shot: async n => { const r = await Promise.race([cdp("Page.captureScreenshot", { format: "jpeg", quality: 85 }), sleep(8000)]); if (r?.data) writeFileSync(`${process.env.SHOTS ?? tmpdir()}/${n}.jpg`, Buffer.from(r.data, "base64")); },
    until: async (e, s = 30) => { for (let i = 0; i < s * 5; i++) { if (await Promise.race([js(e), sleep(5000)])) return true; await sleep(200); } throw new Error("never: " + e); },
    close: () => { ws.close(); ch.kill(); } };
  try { await o.ready(); } catch (e) { o.close(); throw e; } return o;
}
