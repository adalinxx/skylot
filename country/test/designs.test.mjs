import assert from "node:assert/strict";
import { test } from "node:test";
import * as D from "../../client/designs.mjs";

const chunk = (id, body) => { const h = Buffer.alloc(12); h.write(id); h.writeInt32LE(body.length, 4); return Buffer.concat([h, body]); }, ints = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeInt32LE(v, i * 4)); return b; }, str = (t) => Buffer.concat([ints(t.length), Buffer.from(t)]), dict = (o) => Buffer.concat([ints(Object.keys(o).length), ...Object.entries(o).flatMap(([k, v]) => [str(k), str(v)])]);
const vox = (...chunks) => { const b = Buffer.concat([Buffer.from("VOX "), ints(150), chunk("MAIN", Buffer.alloc(0)), ...chunks]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const model = (size, cells) => [chunk("SIZE", ints(...size)), chunk("XYZI", Buffer.concat([ints(cells.length), Buffer.from(cells.flat())]))];
const palette = (o) => { const b = Buffer.alloc(1024, 255); for (const [i, c] of Object.entries(o)) c.forEach((v, k) => (b[(i - 1) * 4 + k] = v)); return chunk("RGBA", b); };
const house = () => { const v = new Uint8Array(D.LAYER * D.HIGH); for (let k = 0; k < 20; k++) for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) v[k * 256 + b * 16 + a] = k % 4 > 1 && (a % 5 === 2 || b % 5 === 2) ? 9 : k > 15 ? 13 : 3; return v; };

test("a design comes back from its record as it was, and fits", () => {
  const value = D.sign("abc", 12, 700, D.record({ name: "Corner House", words: "home brick", by: "Ada", blocks: house() })), d = D.parse(D.recordKey("abc", D.slug("Corner House")), value);
  assert.ok(value.length < D.RECORD_MAX, `${value.length}`); assert.equal(d.name, "Corner House"); assert.equal(d.price, 12); assert.equal(d.floors, 3); assert.equal(D.topOf(d.blocks), 20);
  const v = new Uint8Array(D.LAYER * D.HIGH).map((_, i) => (i < 9000 ? (i * 7919) % 16 : 0)); assert.deepEqual(D.unpack(D.pack(v)), v);
});
test("what isn't a design is left out", () => {
  const key = D.recordKey("abc", "x"), is = D.record({ name: "x", blocks: house() }), good = JSON.parse(is), put = (o) => "abc 5 7 " + JSON.stringify({ ...good, ...o }); assert.ok(D.parse(key, put({})));
  for (const bad of ["", "{}", "abc 5 7 null", "abc 5 7 [1]", "abc -1 7 " + is, "abc 1.5 7 " + is, "abc 05 7 " + is, "abd 5 7 " + is, "abc 9999999 7 " + is, put({ blocks: "~~" }), put({ blocks: "C______" }), put({ blocks: good.blocks + ".123" }), put({ name: "\u202e " })]) assert.equal(D.parse(key, bad), undefined, bad.slice(0, 60));
  assert.equal(D.parse("user/abc/look", put({})), undefined); assert.throws(() => D.record({ name: "!!", blocks: house() }), /name/); assert.throws(() => D.record({ name: "a", blocks: new Uint8Array(32768) }), /nothing/);
  let r = 1; const noise = new Uint8Array(32768).map(() => (r = (r * 48271) % 2147483647) % 16); assert.throws(() => D.record({ name: "a", blocks: noise }), /detailed/);
});
test("a MagicaVoxel file keeps its shape, colours, glass and lamps", () => {
  const { blocks: v } = D.readVox(vox(...model([2, 1, 3], [[0, 0, 0, 1], [1, 0, 0, 2], [0, 0, 1, 3], [0, 0, 2, 4]]), palette({ 1: [230, 70, 75], 2: [60, 165, 105], 3: [10, 10, 10], 4: [9, 9, 9] }), chunk("MATL", Buffer.concat([ints(3), dict({ _type: "_glass" })])), chunk("MATL", Buffer.concat([ints(4), dict({ _type: "_emit" })]))));
  const at = v.findIndex(Boolean); assert.deepEqual([v[at], v[at + 1], v[at + 256], v[at + 512]], [3, 7, 9, 5]); assert.equal(v.filter(Boolean).length, 4);
});
test("one too big is made smaller, and a scene is put together", () => {
  const cube = []; for (let x = 0; x < 32; x++) for (let y = 0; y < 32; y++) for (let z = 0; z < 8; z++) cube.push([x, y, z, 1]);
  const big = D.readVox(vox(...model([32, 32, 8], cube), palette({ 1: [230, 70, 75] }))); assert.equal(big.smaller, 2); assert.equal(D.topOf(big.blocks), 4); assert.equal(big.blocks.filter((c) => c === 3).length, 1024);
  const trn = (id, child, t) => chunk("nTRN", Buffer.concat([ints(id), dict({}), ints(child, -1, 0, 1), dict({ _t: t })])), shp = (id, m) => chunk("nSHP", Buffer.concat([ints(id), dict({}), ints(1, m), dict({})]));
  const two = D.readVox(vox(...model([1, 1, 1], [[0, 0, 0, 1]]), ...model([1, 1, 1], [[0, 0, 0, 1]]), trn(0, 1, "0 0 0"), chunk("nGRP", Buffer.concat([ints(1), dict({}), ints(2, 2, 4)])), trn(2, 3, "0 0 0"), shp(3, 0), trn(4, 5, "3 0 5"), shp(5, 1)));
  assert.equal(two.blocks.filter(Boolean).length, 2); assert.equal(D.topOf(two.blocks), 6);
  for (const bad of [new ArrayBuffer(4), Buffer.alloc(64).buffer, vox(chunk("XYZI", ints(9)))]) assert.throws(() => D.readVox(bad), /MagicaVoxel/); assert.throws(() => D.readVox(vox(...model([1, 1, 1], []))), /nothing/);
});
test("search finds it by name, word, designer, colour, size, a slip or half a word", () => {
  const make = (name, words, by, price, used) => ({ ...D.parse(D.recordKey("abc", D.slug(name)), D.sign("abc", price, 7, D.record({ name, words, by, blocks: house() }))), used }), all = [make("Old Mill", "farm water", "Ben", 5, 1), make("Rose Cottage", "garden", "Ada", 0, 2), make("Corner Store", "corner food", "Ada", 9, 7)], find = (q) => D.search(all, q).map((d) => d.name);
  assert.deepEqual(find(""), ["Corner Store", "Rose Cottage", "Old Mill"]); assert.deepEqual(find("mill"), ["Old Mill"]); assert.deepEqual(find("ada red"), ["Corner Store", "Rose Cottage"]); assert.deepEqual(find("free"), ["Rose Cottage"]); assert.deepEqual(find("shop"), ["Corner Store"]);
  assert.deepEqual(find("cotage"), ["Rose Cottage"]); assert.deepEqual(find("gard"), ["Rose Cottage"]); assert.deepEqual(find("house"), ["Rose Cottage"]); assert.deepEqual(find("castle"), []); assert.ok(D.topics(all).includes("garden"));
});
test("the shelf counts the people who use a design, not its designer", async () => {
  const value = D.sign("ada", 0, 7, D.record({ name: "Mill", blocks: house() })), rows = { "user/ada/design/mill": value, "user/ada/look": "x", "lot/a/1,1": "ben 58 3 brick", "lot/a/1,2": "ben@9 58 3 brick", "lot/a/1,3": "ada 58 3 brick", "art/a/1,1": "f:A;;;d:ada/mill", "art/a/1,2": "f:A;;;d:ada/mill", "art/a/1,3": "f:A;;;d:ada/mill" };
  const [d, ...rest] = await D.shelf({ async *list(p) { for (const e of Object.entries(rows)) if (e[0].startsWith(p)) yield e; } }); assert.equal(rest.length, 0); assert.equal(d.used, 1);
});
test("a new price keeps when it was shared; another building doesn't", () => {
  const is = D.record({ name: "Mill", blocks: house() }), was = D.sign("ada", 5, 7, is), at = (v) => D.parse(D.recordKey("ada", "mill"), v).at; assert.equal(at(D.sign("ada", 9, 900, is, was)), 7); assert.equal(at(D.sign("ada", 9, 900, D.record({ name: "Mills", blocks: house() }), was)), 900);
});
test("colours of its own come through; the page's stay the page's", () => {
  const four = (o) => D.readVox(vox(...model([4, 1, 1], [0, 1, 2, 3].map((x) => [x, 0, 0, x + 1])), palette(o))), own = four({ 1: [12, 90, 80], 2: [250, 120, 200], 3: [77, 20, 10], 4: [12, 90, 80] }), i = own.blocks.findIndex(Boolean);
  assert.deepEqual([0, 1, 2, 3].map((n) => own.colours[own.blocks[i + n]]), ["#0c5a50", "#fa78c8", "#4d140a", "#0c5a50"]); assert.deepEqual(D.decode(D.code(own.blocks, own.colours)), { blocks: own.blocks, colours: own.colours });
  assert.equal(four({ 1: [229, 72, 77], 2: [63, 166, 107], 3: [246, 243, 234], 4: [34, 37, 46] }).colours, null);
  const cells = [], o = {}; for (let x = 0; x < 16; x++) { cells.push([x, 0, 0, x + 1]); o[x + 1] = [x * 16, 255 - x * 16, (x * 53) % 256]; } const many = D.readVox(vox(...model([16, 1, 1], cells), palette(o))); assert.ok(many.blocks.every((c) => c !== 5 && c !== 9)); assert.equal(many.blocks.filter(Boolean).length, 16);
});
test("a copy is said to be like the one shared first, turned or touched up", () => {
  const make = (owner, at, blocks) => D.parse(D.recordKey(owner, "mill"), D.sign(owner, 0, at, D.record({ name: "Mill", blocks }))), a = house(); a[20 * 256 + 3] = 4; const turned = new Uint8Array(a.length), other = new Uint8Array(a.length).fill(3, 0, 1500); for (let k = 0; k < 128; k++) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) turned[k * 256 + x * 16 + 15 - y] = a[k * 256 + y * 16 + x]; turned[5 * 256] = 7;
  const [first, copy, own] = D.alike([make("ada", 50, a), make("ben", 90, turned), make("cat", 10, other)]); assert.equal(first.like, undefined); assert.equal(copy.like, first); assert.equal(own.like, undefined); assert.equal(D.search([copy, first], "")[0], first);
});
test("a design can be kept to its designer, and turned to face a street", () => {
  const is = D.record({ name: "Mill", blocks: house() }), d = D.parse(D.recordKey("ada", "mill"), D.sign("ada", null, 7, is)); assert.equal(d.price, null); assert.deepEqual(D.search([d], "free"), []);
  const near = new Uint8Array(D.LAYER * D.HIGH); near[15 * 16 + 4] = 3; for (const [way, on] of [[[0, 1], (x, y) => y === 15], [[0, -1], (x, y) => y === 0], [[1, 0], (x) => x === 15], [[-1, 0], (x) => x === 0]]) { const t = D.turn(near, D.towards(way)), i = t.findIndex(Boolean); assert.ok(on(i % 16, Math.floor(i / 16)), way.join()); assert.deepEqual(D.turn(t, 4 - D.towards(way)), near); }
  const file = D.readVox(vox(...model([4, 4, 1], [[1, 0, 0, 1], [1, 3, 0, 2]]), palette({ 1: [229, 72, 77], 2: [63, 166, 107] }))), i = file.blocks.indexOf(3); assert.ok(Math.floor(i / 16) > Math.floor(file.blocks.indexOf(7) / 16), "a file's near side is its front");
});
