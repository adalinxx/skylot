// Designs people share: a building of small blocks, sixteen to a side and four to a floor, in the page's
// fifteen colours. Each is one record of its designer's, `user/<designer>/design/<name>`, so the shelf is
// read from the chain and searched here, with nobody in between.
export const N = 16, LAYER = N * N, HIGH = 128, GLASS = 9, LAMP = 5, RECORD_MAX = 4096, PRICE_MAX = 1e6;
export const COLOURS = ["", "#f6f3ea", "#22252e", "#e5484d", "#f2924a", "#f5d25a", "#9fd85b", "#3fa66b", "#3cc0b4", "#7cc4f2", "#4a6ee0", "#9b6ae0", "#ef7fb4", "#8a5a3c", "#e8c3a0", "#8c93a3"];
const WORDS = ["", "white", "black", "red", "orange", "yellow", "lime", "green", "teal", "glass", "blue", "purple", "pink", "brown", "sand", "grey"];

// ---- packing: runs of a colour, or of "the same as the block below", which is most of a building
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", BELOW = 16;
export const topOf = (v) => { let i = v.length; while (i && !v[i - 1]) i--; return Math.ceil(i / LAYER); };
export function pack(v) {
  const end = topOf(v) * LAYER, below = (i) => (i < LAYER ? 0 : v[i - LAYER]); let out = "";
  for (let i = 0; i < end; ) {
    let same = 0, run = 1; while (i + same < end && v[i + same] === below(i + same)) same++; while (i + run < end && v[i + run] === v[i]) run++;
    const [symbol, n] = same >= run ? [BELOW, same] : [v[i], run]; i += n;
    if (n < 3) out += A[symbol * 3 + n - 1]; else { out += A[symbol * 3 + 2]; let r = n - 3; do { out += A[(r & 31) | (r > 31 ? 32 : 0)]; r >>= 5; } while (r); }
  }
  return out;
}
/** The blocks, or undefined for anything that isn't a packed design. */
export function unpack(text) {
  const v = new Uint8Array(LAYER * HIGH); let i = 0, at = 0;
  const next = () => A.indexOf(text[at++]);
  while (at < text.length) {
    const c = next(); if (c < 0 || c >= 51) return undefined; const symbol = Math.floor(c / 3); let n = (c % 3) + 1;
    if (n === 3) for (let shift = 0, more = true; more; shift += 5) { const d = at < text.length ? next() : -1; if (d < 0 || shift > 15) return undefined; n += (d & 31) << shift; more = d > 31; }
    if (i + n > v.length) return undefined;
    for (; n--; i++) v[i] = symbol === BELOW ? (i < LAYER ? 0 : v[i - LAYER]) : symbol;
  }
  return v;
}
/** Blocks nobody can see take the colour of what is below them, which packs smaller. */
export function settle(v) {
  const r = v.slice(), full = (i) => v[i] && v[i] !== GLASS;
  for (let i = LAYER; i < v.length - LAYER; i++) { const a = i % N, b = Math.floor(i / N) % N; if (full(i) && a && b && a < N - 1 && b < N - 1 && [i - 1, i + 1, i - N, i + N, i - LAYER, i + LAYER].every(full)) r[i] = r[i - LAYER]; }
  return r;
}
/** The floors a design needs to stand on a lot: it may rise two floors above them, and a door needs one. */
export const floorsFor = (v) => Math.max(1, Math.ceil((topOf(v) - 8) / 4));

// ---- a MagicaVoxel file
const lab = (r, g, b) => { const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), [R, G, B] = [f(r), f(g), f(b)], l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0515 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
const LABS = COLOURS.map((c) => c && lab(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))));
// Glass and lamps are what they are made of, not a colour, so nothing becomes one by its colour alone.
export function nearest(r, g, b) { const q = lab(r, g, b); let best = 1, d = Infinity; LABS.forEach((c, i) => { if (!c || i === GLASS || i === LAMP) return; const e = (c[0] - q[0]) ** 2 + 2 * ((c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2); if (e < d) { d = e; best = i; } }); return best; }
export function readVox(buffer) {
  const d = new DataView(buffer), bad = () => new Error("That isn't a MagicaVoxel file"), tag = (at) => String.fromCharCode(...new Uint8Array(buffer, at, 4)); let at = 8;
  if (buffer.byteLength < 20 || tag(0) !== "VOX ") throw bad();
  const int = () => { const n = d.getInt32(at, true); at += 4; return n; }, count = () => { const n = int(); if (n < 0 || n > 1e6) throw bad(); return n; }, text = () => { const n = count(), t = new TextDecoder().decode(new Uint8Array(buffer, at, n)); at += n; return t; }, dict = () => { const o = {}; for (let n = count(); n--; ) { const k = text(); o[k] = text(); } return o; };
  const models = [], nodes = new Map(), glass = new Set(), lamps = new Set(), colour = Array.from({ length: 256 }, (_, i) => { const n = Math.max(0, i - 1), s = [255, 204, 153, 102, 51, 0]; return n < 215 ? [s[Math.floor(n / 36)], s[Math.floor(n / 6) % 6], s[n % 6]] : [128, 128, 128]; }); let size;
  try {
    while (at + 12 <= buffer.byteLength) {
      const id = tag(at); at += 4; const n = count(); at += 4; const end = at + n; if (end > buffer.byteLength) throw bad();
      if (id === "SIZE") size = [int(), int(), int()];
      else if (id === "XYZI") { const m = count(); if (!size || m * 4 + 4 > n) throw bad(); models.push({ size, at: new Uint8Array(buffer, at, m * 4) }); }
      else if (id === "RGBA") for (let i = 0; i < 255; i++) colour[i + 1] = [0, 1, 2].map((k) => d.getUint8(at + i * 4 + k));
      else if (id === "MATL") { const i = int() & 255, { _type } = dict(); if (_type === "_glass") glass.add(i); if (_type === "_emit") lamps.add(i); }
      else if (id === "nTRN") { const key = int(), hidden = dict()._hidden === "1", child = int(); at += 8; count(); const f = dict(); nodes.set(key, { hidden, kids: [child], t: (f._t ?? "0 0 0").split(" ").map(Number), r: f._r === undefined ? 4 : Number(f._r) }); }
      else if (id === "nGRP") { const key = int(); dict(); nodes.set(key, { kids: Array.from({ length: count() }, int) }); }
      else if (id === "nSHP") { const key = int(); dict(); count(); nodes.set(key, { model: int() }); }
      at = end;
    }
  } catch { throw bad(); }
  // Every model where its scene puts it; without a scene, the first as it is.
  const all = [], turn = (r, [x, y, z]) => { const p = [x, y, z], i = r & 3, j = (r >> 2) & 3, k = 3 - i - j; return [i, j, k].map((c, n) => p[c] * ((r >> (4 + n)) & 1 ? -1 : 1)); };
  const put = (model, move) => { const m = models[model]; if (!m) return; const half = m.size.map((s) => Math.floor(s / 2)); for (let i = 0; i < m.at.length; i += 4) { const p = move([0, 1, 2].map((k) => m.at[i + k] + 0.5 - half[k])); all.push([...p.map(Math.floor), m.at[i + 3]]); } };
  const walk = (key, move, deep) => { const o = nodes.get(key); if (!o || o.hidden || deep > 32 || all.length > 4e6) return; if (o.model !== undefined) { put(o.model, move); return; } const on = o.t ? (p) => move(turn(o.r, p).map((v, i) => v + o.t[i])) : move; for (const kid of o.kids) walk(kid, on, deep + 1); };
  if (nodes.has(0)) walk(0, (p) => p, 0); else put(0, (p) => p);
  if (!all.length) throw new Error("There is nothing in that file");
  const lo = [0, 1, 2].map((k) => all.reduce((m, p) => Math.min(m, p[k]), Infinity)), hi = [0, 1, 2].map((k) => all.reduce((m, p) => Math.max(m, p[k]), -Infinity)), wide = hi.map((h, k) => h - lo[k] + 1), scale = Math.max(1, Math.ceil(Math.max(wide[0], wide[1]) / N), Math.ceil(wide[2] / HIGH));
  const cells = new Map(), pad = [0, 1].map((k) => Math.floor((N - Math.ceil(wide[k] / scale)) / 2)), kind = colour.map((c, i) => (glass.has(i) ? GLASS : lamps.has(i) ? LAMP : nearest(...c)));
  for (const p of all) { const [x, y, z] = [0, 1, 2].map((k) => Math.floor((p[k] - lo[k]) / scale)), i = z * LAYER + (N - 1 - y - pad[1]) * N + x + pad[0]; let c = cells.get(i); if (!c) cells.set(i, (c = new Uint32Array(17))); c[kind[p[3]]]++; c[16]++; }
  const v = new Uint8Array(LAYER * HIGH), enough = scale === 1 ? 1 : scale ** 3 / 4;   // when it is made smaller, a cell a quarter full is a block
  for (const [i, c] of cells) if (c[16] >= enough) { let m = 1; for (let k = 2; k < 16; k++) if (c[k] > c[m]) m = k; v[i] = m; }
  return { blocks: settle(v), smaller: scale };
}

// ---- the record
const clean = (t, n) => String(t ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
export const slug = (name) => clean(name, 40).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
export const recordKey = (owner, name) => `user/${owner}/design/${name}`;
export function record({ name, words = "", by = "", price = 0, blocks }) {
  const value = JSON.stringify({ v: 1, name: clean(name, 32), words: clean(words, 80), by: clean(by, 20), price: Math.max(0, Math.min(PRICE_MAX, Math.round(price) || 0)), blocks: pack(settle(blocks)) });
  if (!slug(name)) throw new Error("Give it a name, in letters or numbers"); if (!topOf(blocks)) throw new Error("There is nothing to share yet");
  if (new TextEncoder().encode(value).length > RECORD_MAX) throw new Error("Too detailed to keep. Use fewer colours or simpler walls");
  return value;
}
/** A record as a design, or undefined: anyone may write anything under their own name. */
export function parse(key, value) {
  const m = /^user\/([a-z0-9]+)\/design\/([a-z0-9-]{1,32})$/.exec(key); if (!m) return undefined;
  try {
    const o = JSON.parse(value), blocks = o?.v === 1 && typeof o.blocks === "string" && unpack(o.blocks), name = clean(o?.name, 32); if (!blocks || !topOf(blocks) || !name) return undefined;
    const price = Number.isSafeInteger(o.price) && o.price >= 0 && o.price <= PRICE_MAX ? o.price : undefined; if (price === undefined) return undefined;
    return { id: `${m[1]}/${m[2]}`, key, value, owner: m[1], name, words: clean(o.words, 80), by: clean(o.by, 20), price, blocks, floors: floorsFor(blocks), used: 0 };
  } catch { return undefined; }
}
/** Every design there is, each with how many people besides its designer have it standing. */
export async function shelf(state) {
  const all = new Map(), users = new Map();
  const [,] = await Promise.all([
    (async () => { for await (const [key, value] of state.list("user/")) { const is = parse(key, value); if (is) all.set(is.id, is); } })(),
    (async () => { const owners = new Map(), arts = []; await Promise.all([(async () => { for await (const [key, value] of state.list("lot/")) owners.set(key.slice(4), value.split(/[@ ]/)[0]); })(), (async () => { for await (const [key, value] of state.list("art/")) { const id = madeBy(value); if (id) arts.push([key.slice(4), id]); } })()]); for (const [at, id] of arts) { const who = owners.get(at); if (who && !id.startsWith(who + "/")) { if (!users.has(id)) users.set(id, new Set()); users.get(id).add(who); } } })(),
  ]);
  for (const [id, who] of users) if (all.has(id)) all.get(id).used = who.size;
  return [...all.values()];
}
/** The design a lot's art says it came from: its last part, `d:<designer>/<name>`. */
export const madeBy = (art) => /;d:([a-z0-9]+\/[a-z0-9-]{1,32})$/.exec(art ?? "")?.[1];

// ---- search: every word you type has to be about it. A word may be unfinished, or one letter wrong.
const SAME = [["home", "house", "cottage", "cabin", "villa"], ["shop", "store", "market"], ["cafe", "coffee", "restaurant", "diner"], ["tower", "skyscraper", "highrise"], ["garden", "park", "plants"], ["castle", "fort", "palace"], ["office", "studio", "work"], ["church", "temple", "chapel"]];
const words = (t) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function near(a, b) { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const [p, q] = [a.slice(i), b.slice(i)]; return p.slice(1) === q.slice(1) || p.slice(1) === q || p === q.slice(1) || (p[0] === q[1] && p[1] === q[0] && p.slice(2) === q.slice(2)); }
function about(d) {
  if (d.about) return d.about; const seen = new Array(16).fill(0); let n = 0; for (const c of d.blocks) if (c) { seen[c]++; n++; }
  const looks = [d.floors < 3 ? "small" : d.floors > 5 ? "tall" : "medium", ...(d.price ? [] : ["free"]), ...seen.flatMap((c, i) => (c > n * 0.12 ? [WORDS[i]] : []))], said = [...words(d.name), ...words(d.words)];
  return (d.about = [[words(d.name), 8], [words(d.words), 5], [words(d.by), 4], [SAME.filter((s) => s.some((w) => said.includes(w))).flat(), 3], [looks, 2]]);
}
export function search(all, text) {
  const asked = words(text), score = (d) => { let sum = 0; for (const w of asked) { let best = 0; for (const [have, weight] of about(d)) for (const h of have) best = Math.max(best, h === w ? weight : h.startsWith(w) ? weight * 0.8 : w.length > 3 && near(w, h) ? weight * 0.5 : 0); if (!best) return 0; sum += best; } return sum || 1; };
  return all.map((d) => [score(d), d]).filter(([s]) => s).sort(([a, p], [b, q]) => b - a || q.used - p.used || p.name.localeCompare(q.name)).map(([, d]) => d);
}
/** Words worth offering: what the most designs here are about. */
export function topics(all, n = 8) { const c = new Map(); for (const d of all) for (const w of new Set([...words(d.words), ...about(d)[4][0].filter((w) => ["small", "tall", "free"].includes(w))])) c.set(w, (c.get(w) ?? 0) + 1); return [...c].filter(([w]) => w.length > 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([w]) => w); }
