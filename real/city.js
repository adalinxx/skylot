// The whole city in real light: index.html's rules and play.js's controls, drawn as a place. It reads the same
// lots, roads, people and traffic the plain drawing does, and answers three things for the controls (window VIEW):
//   at(x, y, h)   where a point on the map, h floors up, is on the screen
//   ray(sx, sy)   what your line of sight passes through there
//   draw()        this moment's picture
// ?q=high|mid|low picks the quality, ?webgl the older graphics, ?perf shows the speed.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { vxgi } from 'three/addons/lighting/vxgi/VXGINode.js';
import { ao as gtao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VG, VA, C, H, FLOOR, TILE, Quads, blocksOf, construct, grow, car, wheel, rnd } from './build.js';
import { scan, picture, pictured } from './scan.js';
import { cast } from './people.js';
import { loader, tex, load, uni, surface, mats, M, glass, glassMat, wood, foliage, leaves, matOf, bulb, carM, skin, year, meadow, SNOW } from './look.js';
year.is = SEASON(); const cold = year.is === 'winter';   // a city keeps one season, so its trees and ground are made for it

const Q = new URLSearchParams(location.search), phone = matchMedia('(pointer:coarse)').matches, LIFT = 0.15, EV = CFG.streetEvery;
const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: Q.has('webgl'), powerPreference: 'high-performance' }); await renderer.init();
const GPU = !!renderer.backend.isWebGPUBackend, LEVEL = Q.get('q') || (!GPU ? 'low' : phone ? 'mid' : 'high'), hi = LEVEL === 'high', low = LEVEL === 'low';
renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 1.5 : 1.25) * (low ? 0.9 : 1)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 4, 1400), GI = 1, tmp = new THREE.Object3D(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const X = x => (x - MID) * TILE, near2 = (a, b, r) => a * a + b * b < r * r;
const mesh = (g, m, o = {}) => { const x = new THREE.Mesh(g, m); x.castShadow = o.cast !== false; x.receiveShadow = true; if (o.gi) x.layers.enable(GI); (o.on || scene).add(x); return x; };
const drop = o => { o.traverse(q => { if (q.isMesh && !q.userData.shared) q.geometry.dispose(); }); o.removeFromParent(); };

// ---- where you look from. The game keeps a plain map camera (cam); this one looks at the same spot from as near.
const V = { yaw: Math.PI / 4, pitch: 0.52, f: 1, d: 80, tx: 0, tz: 0, p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], n: [0, 0, -1] };
function aim(dt) {
  const [mx, my] = unflat(innerWidth / 2, innerHeight / 2), want = Math.PI / 4 + ROT * Math.PI / 2, turn = Math.atan2(Math.sin(want - V.yaw), Math.cos(want - V.yaw)); V.yaw += REDUCED ? turn : turn * Math.min(1, dt * 7);
  const z = cam.z, near = clamp((z - 8) / 16, 0, 1), away = clamp((5 - z) / 3.5, 0, 1); V.pitch = 0.52 - near * 0.3 + away * 0.2;
  const fov = innerWidth < innerHeight ? 34 : 30; V.f = innerHeight / 2 / Math.tan(fov * Math.PI / 360); V.d = V.f / (CFG.tileW / 2 * z * Math.SQRT2 / TILE); V.tx = X(mx); V.tz = X(my);
  const c = Math.cos(V.pitch), s = Math.sin(V.pitch), cx = Math.cos(V.yaw), cz = Math.sin(V.yaw); V.p = [V.tx + cx * c * V.d, s * V.d, V.tz + cz * c * V.d]; V.n = [-cx * c, -s, -cz * c]; V.r = [cz, 0, -cx]; V.u = [-cx * s, c, -cz * s];
  if (camera.fov !== fov || camera.aspect !== innerWidth / innerHeight) { camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
  camera.position.set(...V.p); camera.lookAt(V.tx, 0, V.tz); camera.updateMatrixWorld();
}
function at(x, y, h = 0) {
  const a = X(x) - V.p[0], b = h * FLOOR + LIFT - V.p[1], c = X(y) - V.p[2], z = a * V.n[0] + b * V.n[1] + c * V.n[2]; if (z < 1) return { x: -1e5, y: -1e5, of: [x, y] };
  return { x: innerWidth / 2 + V.f * (a * V.r[0] + c * V.r[2]) / z, y: innerHeight / 2 - V.f * (a * V.u[0] + b * V.u[1] + c * V.u[2]) / z, of: [x, y] };
}
function ray(sx, sy) {
  const a = sx - innerWidth / 2, b = innerHeight / 2 - sy, d = [0, 1, 2].map(i => V.n[i] * V.f + V.r[i] * a + V.u[i] * b);
  return { o: { x: V.p[0] / TILE + MID, y: V.p[2] / TILE + MID, h: (V.p[1] - LIFT) / FLOOR }, d: { x: d[0] / TILE, y: d[2] / TILE, h: d[1] / FLOOR } };
}
// The first building along it. One that has sunk out of the way lets you through.
function meets(sx, sy, lots) {
  const { o, d } = ray(sx, sy); let best = null, t0 = Infinity;
  for (const l of lots) { let a = 0, b = Infinity; const top = l.veil > 0.5 ? 0.3 : Math.max(l.floors, (l.vtop || 0) / 2);
    for (const [p, r, u, v] of [[o.x, d.x, l.x - 0.39, l.x + 0.39], [o.y, d.y, l.y - 0.39, l.y + 0.39], [o.h, d.h, 0, top]]) { const m = (u - p) / (r || 1e-9), n = (v - p) / (r || 1e-9); a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)); }
    if (a <= b && a < t0) { t0 = a; best = l; } }
  return best;
}
// Does what stands on l, this many floors high, stand between you and the spot q?
function hides(l, q, floors) {
  const c = Math.cos(V.yaw), s = Math.sin(V.yaw), a = (l.x - q.x) * c + (l.y - q.y) * s, b = Math.abs((l.y - q.y) * c - (l.x - q.x) * s), lot_ = PLAY.P.view === 'close' || state.lots.has(key(q.x, q.y));
  return a > 0.2 && b < (lot_ ? 0.95 : 0.6) && floors * FLOOR > (a - 0.95) * TILE * Math.tan(V.pitch);
}

// Can you see a sign standing here, or is there a building in front?
const clear = (x, y) => { const p = at(x, y, 0.5), l = meets(p.x, p.y, state.lots.values()); return !l || (l.x - x) * Math.cos(V.yaw) + (l.y - y) * Math.sin(V.yaw) < 0.3; };

// ---- the land: one green plain, with roads laid in it, water, stones and woods
const box = (q, x0, z0, x1, z1, y0, y1, skip = 'b') => q.box(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), skip);
{ const g = new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i), -p.getZ(i)); const m = mats.grass = surface('leafy_grass', 3.4, { color: 0x7f9a58, vary: 0.6 }), w = T.positionWorld, b = m.colorNode; m.roughnessNode = null; const q = T.mx_noise_float(w.mul(0.9)); m.colorNode = T.vec4(b.rgb.mul(meadow(w)).mul(q.mul(cold ? 0.08 : 0.28).add(1)), 1); mesh(g, m, { cast: false }).position.y = -0.12; }
mats.walk = surface('concrete_pavement', 2.8, { color: 0xe4e0d8 }); mats.curb = surface('concrete_wall_008', 3, { color: 0xcfccc4 }); mats.stone = surface('concrete_wall_008', 1.5, { color: 0x9c968a }); mats.peg = new THREE.MeshStandardNodeMaterial({ color: 0xb98a5c, roughness: 0.8 });
const water = mats.water = new THREE.MeshPhysicalNodeMaterial({ color: cold ? 0x9fb6c2 : 0x14261f, roughness: cold ? 0.22 : 0.06, metalness: 0 }); if (!cold) { const p = T.positionWorld.xz, wv = k => T.mx_noise_vec3(T.vec3(p.mul(k), T.time.mul(0.35))); water.normalNode = T.transformNormalToView(T.vec3(0, 1, 0).add(wv(1.6).mul(0.045)).add(wv(5).mul(0.018))).normalize(); } water.envMapIntensity = 0.55;
const under = T.uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4())), shade = p => { let k = T.float(1); for (let i = 0; i < 8; i++) { const c = under.element(i), d = p.xz.sub(c.xy), co = T.cos(c.z), si = T.sin(c.z), a = T.abs(d.x.mul(co).add(d.y.mul(si))), b = T.abs(d.y.mul(co).sub(d.x.mul(si))); k = k.mul(T.float(1).sub(T.smoothstep(0.28, -0.3, a.sub(c.w.mul(0.5))).mul(T.smoothstep(0.25, -0.35, b.sub(0.88))).mul(T.step(0.1, c.w)).mul(0.88))); } return k; };   // the dark a car sits in
const ROADW = TILE * 0.34, EDGE = TILE / 2, asphalt = surface('asphalt_02', 4.2, { color: 0x9a9da2, vary: 0.3, rough: 0.95, bare: 1 });
{ // Each stretch says how far you are across it, on which side, and how far from the next crossing: the paint follows from that.
  const p = T.positionWorld, base = asphalt.colorNode, w = T.attribute('way', 'vec3'), side = w.x, across = T.abs(side), start = w.y, any = w.z;
  const line = (v, r) => T.smoothstep(r, r * 0.8, T.abs(across.sub(v))), worn = T.smoothstep(-0.35, 0.25, T.mx_noise_float(p.mul(2.3)).add(T.mx_noise_float(p.mul(11)).mul(0.6))), open = T.step(EDGE + 1.2, start), yellow = line(0.14, 0.055).mul(open).mul(any), zebra = T.step(0.5, T.fract(across.div(1.08).add(0.25))).mul(T.step(ROADW + 0.7, start)).mul(T.step(start, ROADW + 3.1)).mul(any).mul(T.step(across, ROADW - 0.5)), stop = T.step(ROADW + 3.7, start).mul(T.step(start, ROADW + 4.1)).mul(any).mul(T.step(0.3, side)), edge = line(ROADW - 0.42, 0.05).mul(open).mul(any);
  const white = T.max(zebra, stop, edge.mul(0.8)).mul(worn).mul(0.86), track = T.smoothstep(0.75, 0, T.abs(T.abs(across.sub(2.7)).sub(0.78))).mul(0.16).mul(any);
  const kerb = cold ? T.smoothstep(ROADW - 1.5, ROADW - 0.2, across.add(T.mx_noise_float(p.mul(0.9)).mul(0.9))).mul(T.max(any, 0.4)).add(T.smoothstep(0.35, 0.75, T.mx_noise_float(p.mul(1.7))).mul(0.25)).saturate() : T.float(0);   // ploughed to the sides
  asphalt.colorNode = T.vec4(T.mix(T.mix(T.mix(base.rgb.mul(T.float(1).sub(track)), T.vec3(0.78, 0.77, 0.73), white), T.vec3(0.78, 0.5, 0.1), yellow.mul(worn).mul(0.9)), SNOW, kerb.mul(0.9)).mul(shade(p)), 1); }
const inCity = (x, y) => besideBlock(x).some(a => besideBlock(y).some(b => CITY.has(a + ',' + b))), runs = (x, y) => isStreet(x, y) || isHighway(x, y);
let roads = null, roadsFor = '', lamps = [], poles = [];
function layRoads() {
  const sig = streets.length + ',' + CITY.size + ',' + streets.reduce((s, [x, y]) => (s * 31 + x * 65 + y) % 1e9, 7); if (sig === roadsFor) return; roadsFor = sig; if (roads) drop(roads); roads = new THREE.Group(); scene.add(roads); lamps = []; poles = []; dirty = true;
  const road = new Quads(), walk = new Quads(), curb = new Quads(), way = [], a = ROADW, b = EDGE, c = 0.16, y0 = -0.2, all = [...streets]; for (let i = 0; i < HWY_LEN; i++) all.push([N + i, MID], [MID, -1 - i]);
  const flat_ = (x0, z0, x1, z1, w) => { const [p, q] = [Math.min(x0, x1), Math.max(x0, x1)], [r, s] = [Math.min(z0, z1), Math.max(z0, z1)]; road.quad([p, 0, s], [q, 0, s], [q, 0, r], [p, 0, r], [0, 1, 0], [p, -s, q, -s, q, -r, p, -r]); for (const [x, z] of [[p, s], [q, s], [q, r], [p, r]]) way.push(...w(x, z)); };
  for (const [x, y] of all) {
    const cx = X(x), cz = X(y), on = DIRS.map(([p, q]) => runs(x + p, y + q)), town = inGrid(x, y) && inCity(x, y), cross = isCross(x, y) && inGrid(x, y), many = on.filter(Boolean).length; flat_(cx - a, cz - a, cx + a, cz + a, (() => {
      if (many === 2 && on[0] === on[1]) { const v = !on[0]; return (u, w) => [v ? u - cx : w - cz, 99, 1]; } return () => [0, 99, 0]; })());
    DIRS.forEach(([p, q], i) => {
      const s = p ? [cx + p * a, cz - a, cx + p * b, cz + a] : [cx - a, cz + q * a, cx + a, cz + q * b];   // the arm, or the sidewalk that closes it
      if (on[i]) { const lead = cross && many > 2 ? 1 : isCross(x + p, y + q) && inGrid(x + p, y + q) && DIRS.filter(([m, n]) => runs(x + p + m, y + q + n)).length > 2 ? -1 : 0, [dx, dz] = lead > 0 ? [-p, -q] : [p, q];
        flat_(...s, (u, w) => [((u - cx) * -dz + (w - cz) * dx), !lead ? 99 : lead > 0 ? Math.abs((u - cx) * p + (w - cz) * q) : TILE - Math.abs((u - cx) * p + (w - cz) * q), 1]); }
      else if (town) { box(walk, ...s, y0, LIFT); const k = p ? [cx + p * a, cz - a, cx + p * (a + c), cz + a] : [cx - a, cz + q * a, cx + a, cz + q * (a + c)]; box(curb, ...k, y0, LIFT + 0.012); } });
    if (town) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box(walk, cx + sx * a, cz + sz * a, cx + sx * b, cz + sz * b, y0, LIFT); const ex = on[sx > 0 ? 0 : 1], ez = on[sz > 0 ? 2 : 3]; if (ex) box(curb, cx + sx * a, cz + sz * a, cx + sx * b, cz + sz * (a + c), y0, LIFT + 0.012); if (ez) box(curb, cx + sx * a, cz + sz * a, cx + sx * (a + c), cz + sz * b, y0, LIFT + 0.012); }
    if (town && cross) for (const [sx, sz] of [[1, 1], [-1, -1]]) lamps.push([cx + sx * (a + 0.75), LIFT, cz + sz * (a + 0.75), sx > 0 ? -Math.PI / 4 : Math.PI * 0.75, 1.15]);
    else if (town && (x + y) % 2 === 0 && many === 2 && on[0] === on[1]) { const v = !on[0], s = (x + y) % 4 ? 1 : -1; lamps.push([cx + (v ? s * (a + 0.75) : 0), LIFT, cz + (v ? 0 : s * (a + 0.75)), v ? 0 : Math.PI / 2, 1.15]); }
    if (SIGNALS.has(key(x, y)) && inGrid(x, y)) DIRS.forEach(([p, q], i) => { if (on[i]) poles.push({ x, y, ax: p ? 0 : 1, at: [cx + p * (a + 1.1) - q * (a + 0.55), cz + q * (a + 1.1) + p * (a + 0.55)], r: Math.atan2(p, q) }); });
  }
  const g = road.geometry(); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 3)); mesh(g, asphalt, { cast: false, gi: true, on: roads }); if (walk.i.length) { mesh(walk.geometry(), mats.walk, { gi: true, on: roads }); mesh(curb.geometry(), mats.curb, { gi: true, on: roads }); }
  // the lights at a crossing: a post at the right of each way in, three lamps in a black case
  if (poles.length) { const q = new Quads(), l = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 18), signalM, poles.length * 3); for (const [i, p] of poles.entries()) { const [x, z] = p.at, s = Math.sin(p.r), c = Math.cos(p.r); q.box(x - 0.06, 0, z - 0.06, x + 0.06, 3.5, z + 0.06, 'b'); q.box(x - 0.2, 2.55, z - 0.2, x + 0.2, 3.62, z + 0.2, ''); for (let k = 0; k < 3; k++) { tmp.position.set(x + s * 0.21, 3.42 - k * 0.33, z + c * 0.21); tmp.rotation.set(0, p.r, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); l.setMatrixAt(i * 3 + k, tmp.matrix); } } l.geometry.setAttribute('glow', new THREE.InstancedBufferAttribute(new Float32Array(poles.length * 9), 3)); mesh(q.geometry(), carM.black, { on: roads }); l.frustumCulled = false; roads.add(l); roads.userData.lights = l; }
}
const signalM = new THREE.MeshStandardNodeMaterial({ color: 0x0a0a0a, roughness: 0.4 }); signalM.emissiveNode = T.attribute('glow', 'vec3'); const RED = [2.4, 0.09, 0.05], AMB = [2.2, 0.9, 0.06], GRN = [0.1, 1.9, 0.7];
function signals() { const l = roads.userData.lights; if (!l) return; poles.forEach((p, i) => { const s = signalState(p.x, p.y, p.ax); [['r', RED], ['y', AMB], ['g', GRN]].forEach(([k, c], j) => { const f = s === k ? 1 : 0.02; l.geometry.attributes.glow.setXYZ(i * 3 + j, c[0] * f, c[1] * f, c[2] * f); }); }); l.geometry.attributes.glow.needsUpdate = true; }

// ---- what stands on the lots. Each is built again only when something about it changes.
const VHIGH = LMAX * 2 + 4; let dirty = true, raised = 0;
function blocks(l, high) { const v = new Uint8Array(high * VA); v.set(blocksOf(l.floors, l.style).subarray(0, high * VA)); return v; }
// The windows somebody painted, block by block.
function stains(l, v) { const s = new Uint8Array(v.length); for (let i = 2 * VA; i < v.length; i++) { if (v[i] !== 9) continue; const a = i % VG, b = Math.floor(i / VG) % VG, side = b > a || b === VG - 1; s[i] = l.lights.a[((i / VA >> 1) - 1) * LW + (side ? a >> 1 : 4 + (VG - 1 - b >> 1))]; } return s; }
function board(text, color) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#14171c'; g.fillRect(0, 0, 512, 96); g.fillStyle = color; g.font = '700 58px ui-sans-serif,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50, 480); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; }
const door = (() => { const f = VG / 2 * C, d = new Quads(), leaf = new Quads(), pane = new Quads(), w = 1.15, b = (q, u0, u1, a, c, e0, e1) => q.box(u0, a, f + e0, u1, c, f + e1, ''); b(d, -w, w, 0, 0.1, 0, 0.5); b(d, -w - 0.12, -w, 0, 2.7, 0, 0.22); b(d, w, w + 0.12, 0, 2.7, 0, 0.22); b(d, -w - 0.12, w + 0.12, 2.6, 2.75, 0, 0.22); b(d, -2.3, 2.3, 3.55, 3.68, 0, 1.6); b(d, -2.18, 2.18, 2.72, 3.56, 0, 0.18);
  for (const [q, u0, u1, a, c] of [[leaf, 0, 0.07, 0, 2.5], [leaf, w - 0.07, w - 0.02, 0, 2.5], [leaf, 0.07, w - 0.07, 0, 0.12], [leaf, 0.07, w - 0.07, 2.4, 2.5], [leaf, w - 0.16, w - 0.12, 0.8, 1.5], [pane, 0.07, w - 0.07, 0.12, 2.4]]) q.box(u0, a, -0.02, u1, c, q === leaf ? 0.05 : 0.02, '');
  return { f, w, frame: d.geometry(), leaf: leaf.geometry(), pane: pane.geometry(), room: new THREE.PlaneGeometry(2 * w, 2.5).translate(0, 1.35, f + 0.03), sign: new THREE.PlaneGeometry(4.2, 0.78).translate(0, 3.14, f + 0.2) }; })();
const paneM = new THREE.MeshPhysicalNodeMaterial({ color: 0x9fb4b8, roughness: 0.05, transparent: true, opacity: 0.25 }), built = new Map();
function raise(l) {
  const g = new THREE.Group(), on = g; g.position.set(X(l.x), 0, X(l.y)); scene.add(g); const base = l.floors ? blocks(l, VHIGH) : null, v = l.vox || base, e = { g, l, cut: [] };
  if (v) for (const [k, q] of Object.entries(construct(v, { base: l.fine ? null : base, fine: l.fine, brick: l.style === 'brick', stain: !l.vox && l.lights ? stains(l, v) : null }))) { const own = l.fine && l.pal && k[0] === 'c', geo = q.geometry(); if (own) { const c = new THREE.Color(l.pal[+k.slice(1)]), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('ink', new THREE.BufferAttribute(a, 3)); } const o = mesh(geo, M(own ? 'own' : k, l.style), { gi: true, on }); o.position.y = LIFT; e.cut.push(o); }
  const pad = new Quads(); if (l.floors) { pad.box(-EDGE, -0.2, -EDGE, EDGE, LIFT - 0.01, EDGE, 'b'); mesh(pad.geometry(), mats.walk, { gi: true, on }); }
  else if (v || l.ground) { pad.box(-EDGE, -0.2, -EDGE, EDGE, LIFT - 0.03, EDGE, 'b'); const p = pad.geometry(), u = p.attributes.uv, w = p.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, w.getX(i) + g.position.x, -w.getZ(i) - g.position.z); mesh(p, mats.grass, { gi: true, on });
    const by = {}, s = TILE / GW; if (l.ground) l.ground.forEach((c, i) => { if (!c) return; const x = -EDGE + i % GW * s, z = -EDGE + Math.floor(i / GW) * s; (by[c] ??= new Quads()).box(x, LIFT - 0.05, z, x + s, LIFT + 0.012, z + s, 'b'); }); for (const c in by) mesh(by[c].geometry(), +c >= 8 && +c <= 10 ? water : M('c' + c, 'glass'), { on, cast: false }); }   // blue ground is water
  if (l.floors) { const d = PLAY.doorOn(l).d, o = new THREE.Group(); o.rotation.y = Math.atan2(d[0], d[1]); o.position.y = LIFT; g.add(o); e.door = d; const put = (geo, m, p = o) => { const x = mesh(geo, m, { on: p }); x.userData.shared = 1; e.cut.push(x); return x; };
    put(door.frame, M('frame')); e.glow = new THREE.MeshStandardNodeMaterial({ color: 0x1a1612, emissive: 0xffb866, emissiveIntensity: 0, roughness: 1 }); put(door.room, e.glow).castShadow = false; e.leaves = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(s * door.w, 0.1, door.f + 0.1); o.add(h); put(door.leaf, M('frame'), h); put(door.pane, paneM, h).castShadow = false; return h; });
    if (l.name && !isHidden(l.owner)) { const t = board(l.name, signOf(l)?.color || '#fff2d8'); e.sign = new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t }); put(door.sign, e.sign).castShadow = false; } }
  return e;
}
function standing() {
  const seen = new Set();
  for (const l of state.lots.values()) { if (!l.floors && !l.vox && !l.ground) continue; const k = key(l.x, l.y), d = l.floors ? PLAY.doorOn(l).d.join() : ''; seen.add(k);
    const sig = [l.floors, l.style, l.vox ? l.vv : -1, l.gv, l.name, l.owner, d, l.sign?.color, !l.vox && l.lights ? l.lights.a.reduce((s, c, i) => (s * 17 + c + i) % 1e9, 1) : ''].join('|'), e = built.get(k);
    if (e && e.sig === sig) continue; if (e) { drop(e.g); e.sign?.map.dispose(); } const n = raise(l); n.sig = sig; built.set(k, n); dirty = true; raised++; landFor = ''; }
  for (const [k, e] of built) if (!seen.has(k)) { drop(e.g); built.delete(k); dirty = true; raised++; landFor = ''; }
}
const mark = (() => { const q = new Quads(), w = VG / 2 * C, e = 0.07; for (const s of [-1, 1]) { box(q, -w - e, s * w - e, w + e, s * w + e, 0, 0.05); box(q, s * w - e, -w, s * w + e, w, 0, 0.05); } const m = mesh(q.geometry(), new THREE.MeshStandardNodeMaterial(cold ? { color: 0xe8842a, emissive: 0xe8842a, emissiveIntensity: 0.4 } : { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }), { cast: false }); m.position.y = LIFT - 0.03; return m; })();   // where your blocks can go
const amber = new THREE.MeshStandardNodeMaterial({ color: 0xffb84a, emissive: 0xffa52e, emissiveIntensity: 0.55 }); let dashes = null, dashFor = '';
function pegged() {   // a dashed line round land you could open next
  const list = PLAY.forSale().filter(PLAY.canOpen), sig = list.join('|'); if (sig === dashFor) return; dashFor = sig; if (dashes) drop(dashes); dashes = null; if (!list.length) return;
  const q = new Quads(), w = 1.45 * TILE, n = 22, s = w * 2 / n; for (const b of list) { const ls = PLAY.lotsIn(b), cx = X(ls.reduce((s, l) => s + l.x, 0) / ls.length), cz = X(ls.reduce((s, l) => s + l.y, 0) / ls.length); for (let i = 0; i < n; i++) for (const e of [-w, w]) { const u = -w + i * s; box(q, cx + u, cz + e - 0.1, cx + u + s * 0.55, cz + e + 0.1, -0.1, 0.02); box(q, cx + e - 0.1, cz + u, cx + e + 0.1, cz + u + s * 0.55, -0.1, 0.02); } }
  dashes = mesh(q.geometry(), amber, { cast: false });
}
function moving() {   // floors going up, buildings sinking out of your way, doors opening
  const own = PLAY.P.close; mark.visible = !!own && own.owner === 'you' && !own.floors; if (mark.visible) { mark.position.x = X(own.x); mark.position.z = X(own.y); }
  for (const { l, cut, leaves, glow, sign } of built.values()) { const top = Math.max(l.floors, (l.vtop || 0) / 2) * FLOOR + 3.4, up = l.df < l.floors - 0.01 ? LIFT + top * l.df / l.floors : 1e3, veil = (l.veil || 0) / 0.86, y = veil > 0.01 ? Math.min(up, LIFT + 0.9 + (top - 0.9) * (1 - veil) ** 2) : up; for (const o of cut) o.userData.cut = y;
    if (leaves) { const k = l.swing || 0, a = k * 1.35, there = !!l.door && !isHidden(l.owner); leaves[0].rotation.y = -a; leaves[1].rotation.y = Math.PI + a; for (const o of leaves) o.visible = veil < 0.5; glow.emissiveIntensity = there ? (PLAY.P.seen.has(l.door) || l.owner === 'you' ? 0.25 : 1.1) + k * 2 + uni.night.value * 0.8 : 0.02; } if (sign) sign.emissiveIntensity = 0.12 + 1.5 * uni.night.value; }
}

// ---- woods, water and stones: what the land is until somebody builds on it. Only what is about you is laid out.
await Promise.all(['trunk', 'twig', 'leaf', 'firbark', 'sprig'].map(m => loader.loadAsync(new URL(`./tex/${m}_diff.webp`, import.meta.url).href)).concat(loader.loadAsync(new URL('./tex/sprig_alpha.webp', import.meta.url).href))).then(l => ['trunk', 'twig', 'leaf', 'firbark', 'sprig', 'sprig'].forEach((m, i) => { const x = l[i]; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (i < 5) x.colorSpace = THREE.SRGBColorSpace; tex[m + (i < 5 ? 'diff' : 'alpha')] = x; }));
const SC = Object.fromEntries(await Promise.all(['tree0', 'tree1', 'fira0', 'fira1', 'firb0', 'firb1', 'lamp', 'bench', 'aircon', 'grassc', 'grasse', 'dandelionc', 'dandelione'].map(async n => [n, await scan(n)])));
function strew(parts, cap) { const os = parts.map(p => { const o = new THREE.InstancedMesh(p.geo, p.mat || matOf(p.m), cap); o.castShadow = p.cast !== false && !String(p.m).endsWith('_glass'); o.receiveShadow = true; o.frustumCulled = false; o.count = 0; scene.add(o); return o; });
  return list => { const n = Math.min(cap, list.length); for (let i = 0; i < n; i++) { const [x, y, z, r = 0, s = 1] = list[i]; tmp.position.set(x, y, z); tmp.rotation.set(0, r, 0); tmp.scale.setScalar(s); tmp.updateMatrix(); for (const o of os) o.setMatrixAt(i, tmp.matrix); } for (const o of os) { o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true; } }; }
const stone = i => { const e = new THREE.IcosahedronGeometry(1, 2), v = e.attributes.position; for (let j = 0; j < v.count; j++) { const f = 0.8 + rnd(Math.round(v.getX(j) * 9), Math.round(v.getY(j) * 9), i + Math.round(v.getZ(j) * 9)) * 0.28; v.setXYZ(j, v.getX(j) * f * 1.3, v.getY(j) * f * 0.75, v.getZ(j) * f); } e.computeVertexNormals(); return e; };
const shore = a => 3.9 + Math.sin(a * 2 + 1) * 0.7 + Math.sin(a * 3) * 0.35, pondG = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, d = shore(a); i ? s.lineTo(Math.cos(a) * d * 1.15, Math.sin(a) * d) : s.moveTo(d * 1.15, 0); } return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2); })();
const bankG = mergeGeometries(Array.from({ length: 46 }, (_, i) => { const a = i / 46 * 6.2832, k = 0.2 + rnd(i, 3) * 0.3; return stone(i).scale(k, k, k).translate(Math.cos(a) * (shore(a) + 0.05) * 1.15, 0.02, -Math.sin(a) * (shore(a) + 0.05)); }));
const lay = { lamp: strew(SC.lamp, 260), bench: strew(SC.bench, 80), air: strew(SC.aircon, 400), pond: strew([{ geo: pondG, mat: water, cast: false }], 60), bank: strew([{ geo: bankG, mat: mats.stone }], 60), rock: [0, 1].map(i => strew([{ geo: stone(i + 60), mat: mats.stone }], 300)), peg: strew([{ geo: new THREE.BoxGeometry(0.09, 0.9, 0.09).translate(0, 0.3, 0), mat: mats.peg }], 500), g0: strew(SC.grassc.map(p => ({ ...p, cast: false })), 900), g1: strew(SC.grasse.map(p => ({ ...p, cast: false })), 500), d0: strew(SC.dandelionc.map(p => ({ ...p, cast: false })), 400), d1: strew(SC.dandelione.map(p => ({ ...p, cast: false })), 400) };
{ const q = new Quads(), W = 2.7; for (let i = 0; i < STREAM.length - 1; i++) { const [a, b, c] = [STREAM[Math.max(0, i - 1)], STREAM[i], STREAM[i + 1]], e = STREAM[Math.min(STREAM.length - 1, i + 2)], nrm = (p, r) => { const x = r[0] - p[0], y = r[1] - p[1], l = Math.hypot(x, y) || 1; return [-y / l * W, x / l * W]; }, m = nrm(a, c), n = nrm(b, e); q.quad([X(b[0]) + m[0], -0.05, X(b[1]) + m[1]], [X(c[0]) + n[0], -0.05, X(c[1]) + n[1]], [X(c[0]) - n[0], -0.05, X(c[1]) - n[1]], [X(b[0]) - m[0], -0.05, X(b[1]) - m[1]], [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1]); } const s = q.geometry(); water.side = THREE.DoubleSide; mesh(s, water, { cast: false }); }

const leafGeo = SC.tree0.find(p => p.m === 'leaf').geo, sorts = [[1, 2, 3].map(k => [grow(k * 7, leafGeo, { height: 9.6, leaves: hi ? 10500 : 6000 }), grow(k * 7, leafGeo, { height: 9.6, leaves: 3000, big: 1.9 })]), [[SC.tree0, SC.tree1]], [[SC.fira0, SC.fira1], [SC.firb0, SC.firb1]]].flat().map(lods => cold ? lods.map(ps => ps.filter(p => p.m !== 'leaf')) : lods), FULL = [1, 1, 1, 2.35, 1.55, 1.75];
const CAP = [hi ? 14 : low ? 4 : 8, hi ? 150 : low ? 40 : 80], NEAR = [hi ? 34 : low ? 16 : 24, hi ? 105 : low ? 55 : 80], FAR = 3000;
const forest = sorts.map((lods, k) => { const hued = {}, hue = m => hued[m] ??= leaves(m, T.attribute('hue', 'float'), k < 3), pic = picture(renderer, lods[0], m => ({ map: load(m, 'diff'), alpha: m === 'sprig' && load(m, 'alpha'), wood: wood.has(m) })), far = pictured(pic, FAR, (m, rgb, tint, leafy) => { foliage(m, rgb, tint, leafy, k > 3, k < 3); const n = m.normalNode_, sh = T.mix(T.float(0.34), T.float(0.92), T.smoothstep(-0.5, 0.95, T.dot(n, uni.sun))); m.colorNode = T.vec4(T.mix(rgb, m.colorNode.rgb, leafy).mul(sh), 1); m.emissiveNode = m.emissiveNode.mul(0.4); }); scene.add(far.o);
  return { near: lods.map((ps, l) => { const hues = new THREE.InstancedBufferAttribute(new Float32Array(CAP[l]), 1); return ps.map(p => { const own = p.m === 'leaf' || p.m === 'sprig', g = own ? new THREE.BufferGeometry() : p.geo; if (own) { for (const n in p.geo.attributes) g.setAttribute(n, p.geo.attributes[n]); g.setIndex(p.geo.index); g.setAttribute('hue', hues); } const o = new THREE.InstancedMesh(g, own ? hue(p.m) : matOf(p.m), CAP[l]); o.userData.hues = hues; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; scene.add(o); return o; }); }), far }; });
const trees = new Map(), treeOf = (t, street) => { const k = t.x.toFixed(2) + ',' + t.y.toFixed(2); let o = trees.get(k); if (!o) { const q = rnd(Math.round(t.x * 61), Math.round(t.y * 61)), kind = street ? Math.floor(q * 3) : t.con ? (q < 0.6 ? 4 : 5) : q < 0.5 ? 3 : Math.floor(q * 6) % 3; o = { x: X(t.x), z: X(t.y), kind, s: FULL[kind] * (street ? 0.72 + q * 0.16 : (t.s || 1) * 0.82), r: q * 40, tint: rnd(Math.round(t.y * 91), 3), k: 1 }; trees.set(k, o); } return o; };
let spots = [], landFor = '';
function land() {
  const r = clamp(Math.ceil(V.d * 2.3 / TILE), 9, 26), cx = Math.round(V.tx / TILE + MID), cy = Math.round(V.tz / TILE + MID), sig = [cx >> 1, cy >> 1, r >> 2, worldSig, roadsFor].join(); if (sig === landFor) return; landFor = sig;
  const L = Object.fromEntries(['bench', 'air', 'pond', 'bank', 'r0', 'r1', 'peg', 'g0', 'g1', 'd0', 'd1'].map(k => [k, []])), S = []; spots = [];
  for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) {
    const l = state.lots.get(key(x, y)), wx = X(x), wz = X(y), close = Math.max(Math.abs(x - cx), Math.abs(y - cy)) < 5; if (!l) {
      if (inGrid(x, y) && isStreet(x, y)) { if (!isCross(x, y) && inCity(x, y)) { const v = x % EV === 0; for (const s of [-1, 1]) { const p = v ? { x: x + s * 0.445, y: y + 0.5 } : { x: x + 0.5, y: y + s * 0.445 }, e = v ? y : x; if (e % EV < EV - 1) spots.push(treeOf(p, 1)); } } } continue; }
    if (l.floors) { if (!l.vox && l.floors > 1) for (let i = 0; i < 4; i++) { const n = l.floors >= 10 ? 2 : l.floors >= 5 ? 1 : 0, w = (VG / 2 - n) * C - 1.3; L.air.push([wx + (rnd(i, x, 4) * 2 - 1) * w, l.floors * FLOOR + 0.62, wz + (i & 1 ? w : -w) * (0.6 + rnd(i, y, 9) * 0.4), i * 1.571, 1.5]); } continue; }
    if (l.open || l.owner) for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) L.peg.push([wx + a * TILE, 0, wz + b * TILE, 0]);
    if (!isNature(l)) continue; const k = natureOf(l), q = i => rnd(x * 7 + i, y * 13, 5); for (const t of LOT_TREES.get(l)) spots.push(treeOf(t));
    if (k === 'pond') { const a = q(1) * 6.283; L.pond.push([wx, -0.06, wz, a]); L.bank.push([wx, -0.06, wz, a]); } else if (k === 'rocks') for (let i = 0; i < 5; i++) L['r' + (i & 1)].push([wx + (q(i) - 0.5) * 10, -0.15, wz + (q(i + 9) - 0.5) * 10, q(i + 20) * 6, 0.5 + q(i + 30) * 1.1]);
    if (close && !low && !cold) for (let i = 0, n = k === 'meadow' ? 26 : k === 'pond' ? 0 : 12; i < n; i++) L[i % 4 ? i % 3 ? 'g0' : 'g1' : i % 8 ? 'd0' : 'd1'].push([wx + (q(i + 40) - 0.5) * 15, -0.1, wz + (q(i + 80) - 0.5) * 15, q(i) * 6, 0.9 + q(i + 60) * 0.7]);
  }
  for (const b of BENCHES) { const l = lot(Math.round(b.x - b.dx * 0.58), Math.round(b.y - b.dy * 0.58)); if (l && isStreet(l.x + b.dx, l.y + b.dy) && inCity(l.x + b.dx, l.y + b.dy) && near2(b.x - cx, b.y - cy, r)) { const a = Math.atan2(b.dx, b.dy); L.bench.push([X(l.x + b.dx * 0.53) + Math.cos(a) * 1.16, LIFT, X(l.y + b.dy * 0.53) - Math.sin(a) * 1.16, a]); } }
  for (const k of ['bench', 'air', 'pond', 'bank', 'peg', 'g0', 'g1', 'd0', 'd1']) lay[k](L[k]); lay.rock[0](L.r0); lay.rock[1](L.r1); lay.lamp(lamps); eye.set(1e9, 0, 0);
}
const eye = new THREE.Vector3(1e9, 0, 0); let restless = false, lookFor = '';
function dress(dt) {   // whole trees near you, thinner ones further off, pictures of trees beyond, and none in front of what you look at
  const P = PLAY.P, q = P.look, me = state.me, lf = q ? [q.x.toFixed(1), q.y.toFixed(1), ROT, P.view].join() : ''; if (!restless && lf === lookFor && eye.distanceTo(camera.position) < 2.5) return; lookFor = lf; eye.copy(camera.position); restless = false;
  const c = Math.cos(V.yaw), s = Math.sin(V.yaw), fx = q ? X(q.x) : 0, fz = q ? X(q.y) : 0, wide = P.view === 'close' || P.pick ? 10.5 : 4, reach = 10 / Math.tan(V.pitch), n = sorts.map(() => [0, 0, 0]);
  for (const t of spots) { t.d = Math.hypot(t.x - eye.x, 5 - eye.y, t.z - eye.z); const a = (t.x - fx) * c + (t.z - fz) * s, b = Math.abs((t.z - fz) * c - (t.x - fx) * s), to = q && a > (wide > 5 ? -2 : 0.8) && a < reach + (wide > 5 ? 7 : 0) && b < wide ? 0 : 1; if (t.k !== to) { t.k = REDUCED ? to : to > t.k ? Math.min(to, t.k + dt * 4) : Math.max(to, t.k - dt * 5); restless ||= t.k !== to; } }
  spots.sort((a, b) => a.d - b.d);
  for (const t of spots) { if (t.k < 0.02) continue; const m = n[t.kind], l = t.d < NEAR[0] && m[0] < CAP[0] ? 0 : t.d < NEAR[1] && m[1] < CAP[1] ? 1 : 2, F = forest[t.kind], i = m[l]; if (i >= FAR) continue; m[l]++; if (l < 2) { tmp.position.set(t.x, -0.1, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(t.s * t.k); tmp.updateMatrix(); for (const o of F.near[l]) o.setMatrixAt(i, tmp.matrix); F.near[l][0].userData.hues.setX(i, t.tint); } else { F.far.A.setXYZW(i, t.x, -0.1, t.z, t.s * t.k); F.far.B.setXY(i, t.r, t.tint); } }
  forest.forEach((F, k) => { F.near.forEach((g, l) => g.forEach(o => { o.count = n[k][l]; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = o.userData.hues.needsUpdate = true; })); F.far.g.instanceCount = n[k][2]; F.far.o.visible = n[k][2] > 0; F.far.A.needsUpdate = F.far.B.needsUpdate = true; });
}

// ---- grass that stands up. The blades are a square that goes along with you, each growing in the same spot of ground
// however you move; a map of the city, twelve cells to a tile, says where there is any.
const CELL = 12, MOWN = N * CELL, lawn = new Uint8Array(MOWN * MOWN), lawnT = new THREE.DataTexture(lawn, MOWN, MOWN, THREE.RedFormat), here_ = T.uniform(new THREE.Vector2()), WIDE = 84; let sward = null, mownFor = '';
if (!low && !cold) {
  const P = [], U = [], I = []; for (let i = 0; i < 5; i++) { const a = i * 1.9, r = 0.05 + i * 0.022, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.017, lx = Math.cos(a * 2) * 0.08, lz = Math.sin(a * 2) * 0.08, k = P.length / 3; P.push(x - w, 0, z, x + w, 0, z, x - w * 0.7 + lx * 0.35, 0.1, z + lz * 0.35, x + w * 0.7 + lx * 0.35, 0.1, z + lz * 0.35, x + lx, 0.2, z + lz); U.push(0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const g = new THREE.InstancedBufferGeometry(), m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 1, specularIntensity: 0 }); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.instanceCount = hi ? 42000 : 18000;
  const i = T.float(T.instanceIndex), h = T.vec2(T.hash(i), T.hash(i.add(91000.5))), off = h.mul(WIDE).sub(here_), rel = off.sub(T.floor(off.div(WIDE)).mul(WIDE)).sub(WIDE / 2), root = here_.add(rel).toVar(), uv = root.div(TILE).add(MID + 0.5).div(N), grows = T.textureLevel(lawnT, uv, 0).r, tall = T.hash(i.add(500.5)), edge = T.smoothstep(WIDE / 2, WIDE * 0.34, T.max(T.abs(rel.x), T.abs(rel.y))), s = grows.mul(edge).mul(tall.mul(0.9).add(0.55)), a = tall.mul(40), p = T.positionLocal, up = T.uv().y, gust = T.sin(T.time.mul(1.9).add(root.x.mul(0.5)).add(root.y.mul(0.35))).mul(0.05).mul(up).mul(uni.wind);
  m.positionNode = T.vec3(root.x.add(p.x.mul(T.cos(a)).sub(p.z.mul(T.sin(a))).mul(s).mul(1.35)).add(gust.mul(s)), p.y.mul(s).sub(0.125), root.y.add(p.x.mul(T.sin(a)).add(p.z.mul(T.cos(a))).mul(s).mul(1.35)));
  const tone = T.varying(meadow(T.vec3(root.x, -0.12, root.y))), dry = T.varying(tall); m.colorNode = T.vec4(T.vec3(0.082, 0.108, 0.032).mul(tone).mul(T.mix(0.7, 1.25, T.uv().y)).mul(dry.mul(0.4).add(0.8)), 1); m.normalNode = T.transformNormalToView(T.vec3(0, 1, 0));
  sward = new THREE.Mesh(g, m); sward.frustumCulled = false; sward.receiveShadow = true; scene.add(sward);
}
function mow() {
  if (!sward) return; sward.visible = V.d < 135; here_.value.set(V.tx, V.tz); const sig = roadsFor + '|' + raised; if (sig === mownFor) return; mownFor = sig; lawn.fill(255);
  const tile = (x, y, f) => { for (let r = 0; r < CELL; r++) for (let c = 0; c < CELL; c++) if (f((c + 0.5) / CELL - 0.5, (r + 0.5) / CELL - 0.5)) lawn[(y * CELL + r) * MOWN + x * CELL + c] = 0; };
  for (const [x, y] of streets) { const town = inCity(x, y), [e, w, s, n] = DIRS.map(([p, q]) => runs(x + p, y + q)); tile(x, y, (a, b) => town || Math.abs(a) < 0.38 && (Math.abs(b) < 0.38 || (b > 0 ? s : n)) || Math.abs(b) < 0.38 && (a > 0 ? e : w)); }
  for (const l of state.lots.values()) { if (l.floors) tile(l.x, l.y, () => true); else if (l.vox || l.ground) tile(l.x, l.y, (a, b) => l.ground && l.ground[Math.floor((b + 0.5) * GW) * GW + Math.floor((a + 0.5) * GW)] || l.vox && Math.max(Math.abs(a), Math.abs(b)) < 0.39 && l.vox[Math.floor((b + 0.39) / 0.78 * (l.fine ? 16 : VG)) * (l.fine ? 16 : VG) + Math.floor((a + 0.39) / 0.78 * (l.fine ? 16 : VG))]); else if (isNature(l) && natureOf(l) === 'pond') tile(l.x, l.y, (a, b) => a * a + b * b < 0.095); }
  for (let i = 0; i < STREAM.length - 1; i++) { const [a, b] = [STREAM[i], STREAM[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * CELL * 2); for (let k = 0; k <= n; k++) { const x = (a[0] + (b[0] - a[0]) * k / n + 0.5) * CELL, y = (a[1] + (b[1] - a[1]) * k / n + 0.5) * CELL; for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) { const c = Math.floor(x + p), r = Math.floor(y + q); if (c >= 0 && r >= 0 && c < MOWN && r < MOWN) lawn[r * MOWN + c] = 0; } } }
  lawnT.needsUpdate = true;
}

// ---- traffic: the game drives, this draws
const wheelG = wheel(), shapes = { sedan: car('sedan'), van: car('van') }, paints = {}, fleet = new Map(), hexOf = c => c.kind === 'taxi' ? 0xd9a514 : c.kind === 'van' ? [0xb9b8b2, 0x2f5d50][c.id & 1] : c.kind === 'police' ? 0xdfe3e6 : [0xb4b8b8, 0x9d1c1a, 0x23272b, 0x1d3557, 0x7f8a90, 0x5b2a2a][c.id % 6];
function carFor(c) { const kind = c.kind === 'van' ? 'van' : 'sedan', s = shapes[kind], g = new THREE.Group(), col = hexOf(c), put = (q, m, on = g) => { const o = mesh(q, m, { on }); o.userData.shared = 1; return o; }; put(s.body, paints[kind + col] ??= skin(col, s)); put(s.under, carM.black); const W = [1.38, -1.38].flatMap(x => [-0.78, 0.78].map(z => { const o = new THREE.Group(); o.position.set(x, 0.34, z); put(wheelG.tyre, carM.rubber, o); put(wheelG.rim, carM.rim, o).castShadow = false; put(wheelG.disc, carM.disc, o).castShadow = false; g.add(o); return o; })); scene.add(g); return { g, W, L: s.L, yaw: null, spin: 0 }; }
function traffic(dt) {
  const near = []; for (const c of allVehicles()) { let v = fleet.get(c); const show = !c.off && c.kind !== 'bike' && c.kind !== 'bus', q = show && taxiPos(c), x = show && X(q.x), z = show && X(q.y); if (!show || !near2(x - V.tx, z - V.tz, 260)) { if (v) v.g.visible = false; continue; } if (!v) fleet.set(c, v = carFor(c));
    const dx = x - v.g.position.x, dz = z - v.g.position.z, went = Math.hypot(dx, dz), fresh = !v.g.visible || went > 6 || v.yaw === null; v.g.visible = true; v.g.position.set(x, 0, z); const to = fresh || went < 0.004 ? v.yaw ?? Math.atan2(c.dy, c.dx) : Math.atan2(dz, dx), turn = Math.atan2(Math.sin(to - v.yaw), Math.cos(to - v.yaw)); v.yaw = fresh ? Math.atan2(c.dy, c.dx) : v.yaw + turn * Math.min(1, dt * 8); v.g.rotation.y = -v.yaw; if (!fresh) v.spin -= went / 0.34; v.W.forEach((o, i) => { o.children.forEach(k => k.rotation.z = v.spin); o.rotation.y = i < 2 ? clamp(-turn * 2, -0.5, 0.5) : 0; }); near.push([near2(x - V.tx, z - V.tz, 1) ? 0 : (x - V.tx) ** 2 + (z - V.tz) ** 2, x, z, v]); }
  near.sort((a, b) => a[0] - b[0]); for (let i = 0; i < 8; i++) { const n = near[i]; n ? under.array[i].set(n[1], n[2], n[3].yaw, n[3].L) : under.array[i].set(0, 0, 0, 0); }
}

// ---- people: whoever is about, nearest first. You are always one of them.
const folk = await cast({ scene, loader, rnd }), MANY = +(Q.get('people') ?? (hi ? 26 : low ? 9 : 15)); for (let i = 0; i < MANY; i++) { const p = folk.make(i); p.o.visible = false; p.c = null; }
function people(dt) {
  const me = state.me, list = state.curios.filter(c => !c.off || c === me).map(c => { const q = curioPos(c); return { c, x: X(q.x), z: X(q.y) }; }).map(o => ({ ...o, d: o.c === me ? -1 : (o.x - V.tx) ** 2 + (o.z - V.tz) ** 2 })).filter(o => o.d < 130 * 130).sort((a, b) => a.d - b.d).slice(0, MANY), has = new Map(folk.all.filter(p => p.c).map(p => [p.c, p])), keep = new Set(list.map(o => o.c));
  for (const p of folk.all) if (p.c && !keep.has(p.c)) { p.c = null; p.o.visible = false; }
  for (const { c, x, z } of list) { let p = has.get(c), fresh = false; if (!p) { p = c === me ? folk.all[0] : folk.all.find((p, i) => i && !p.c); if (!p) continue; p.c = c; fresh = true; } const off = c.off || c.leaving; p.o.visible = !off; if (off) continue;
    const dx = x - p.x, dz = z - p.z, went = Math.hypot(dx, dz); fresh ||= went > 8; p.x = x; p.z = z; const v = fresh ? 0 : went / Math.max(dt, 1e-3); p.speed += (v - p.speed) * Math.min(1, dt * 10);
    const pace = folk.clip[p.K.sex + (p.now === 'run' ? 'run' : 'walk')], stride = pace.step * p.K.k * p.size; const run = c === me && p.speed > (p.now === 'run' ? 2.3 : 2.9); folk.become(p, run ? 'run' : p.speed > 0.25 ? 'walk' : p.speed < 0.12 ? 'stand' : p.now); if (p.now !== 'stand') p.at += Math.min(fresh ? 0 : went / stride, dt * 2.4);
    if (went > 0.004 && !fresh) { const to = Math.atan2(dx, dz), t = Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)); p.yaw += t * Math.min(1, dt * 9); } else if (fresh) p.yaw = rnd(c.id || 1, 4) * 6; const mx = x / TILE + MID, my = z / TILE + MID, rx = Math.round(mx), ry = Math.round(my), a = Math.abs(mx - rx) * TILE, b = Math.abs(my - ry) * TILE, street = isStreet(rx, ry), onRoad_ = street && (a < ROADW && b < ROADW || a < ROADW && isStreet(rx, ry + Math.sign(my - ry)) || b < ROADW && isStreet(rx + Math.sign(mx - rx), ry)), y = street ? onRoad_ ? 0 : inCity(rx, ry) ? LIFT : -0.1 : lot(rx, ry) && !isNature(lot(rx, ry)) ? LIFT : -0.1; p.y += (y - p.y) * Math.min(1, dt * 9); }
  // you hurry when there is a way to go, and arrive at a walk
  const p = folk.all[0], end = me.roam ? me.roam.pts[me.roam.pts.length - 1] : me.goal, left = end ? Math.hypot(X(end.x) - p.x, X(end.y) - p.z) : 0, want = clamp(left * 2, 2.2, 7.5) / TILE; me.sp += clamp(want - me.sp, -dt, dt * 0.9); folk.pose(dt);
}

// ---- sun, sky and the light they give
const sun = new THREE.DirectionalLight(0xffffff, 4), skyUp = new THREE.HemisphereLight(0x5c78b8, 0x1a1c24, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(hi ? 4096 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2; sun.shadow.autoUpdate = false; Object.assign(sun.shadow.camera, { near: 10, far: 520 }); scene.add(sun, sun.target, skyUp);
const lampLights = Array.from({ length: low ? 3 : 8 }, () => { const s = new THREE.SpotLight(0xffc386, 0, 24, 1.25, 0.8, 1.7); scene.add(s, s.target); return s; });
const sky2 = new SkyMesh(), skyScene = new THREE.Scene(); sky2.scale.setScalar(1200); sky2.rayleigh.value = 1.5; sky2.mieCoefficient.value = 0.006; sky2.cloudCoverage.value = 0.46; sky2.cloudDensity.value = 0.5; sky2.cloudElevation.value = 0.5; sky2.showSunDisc.value = 0; skyScene.add(sky2, new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -6, 0), mats.skyFloor = new THREE.MeshBasicNodeMaterial({ color: 0x2b3322 })));
const pm = new THREE.PMREMGenerator(renderer), fogC = T.uniform(new THREE.Color(0.6, 0.7, 0.8)), haze = T.uniform(0.00105); let envRT, cityRT; scene.fogNode = T.fog(fogC, T.densityFogFactor(haze).mul(0.92)); scene.backgroundNode = fogC;
const ramp = (x, a, b) => clamp((x - a) / (b - a), 0, 1), dir = new THREE.Vector3(), warm = new THREE.Color(1, 0.42, 0.16), noon = new THREE.Color(1, 0.955, 0.88), moon = new THREE.Color(0.42, 0.55, 0.9); let envAt = null, stale = 0, probe = [1e9, 0], span = 0;
function daylight(h) {
  const a = (h - 6) / 12 * Math.PI, el = Math.sin(a) * 0.98; dir.set(-Math.cos(a) * 0.95, el * 0.92, 0.34 + 0.12 * Math.abs(Math.cos(a))).normalize(); const day = ramp(dir.y, -0.03, 0.16), night = 1 - ramp(dir.y, -0.12, 0.1); sky2.sunPosition.value.copy(dir);
  const L = dir.y > -0.03 ? dir : new THREE.Vector3(-0.4, 0.75, 0.5).normalize(), w = clamp(V.d * 0.72, 46, 170); if (Math.abs(w - span) > span * 0.12) { span = w; Object.assign(sun.shadow.camera, { left: -w, right: w, top: w, bottom: -w }); sun.shadow.camera.updateProjectionMatrix(); }
  sun.target.position.set(Math.round(V.tx / 4) * 4, 0, Math.round(V.tz / 4) * 4); sun.target.updateMatrixWorld(); sun.position.copy(L).multiplyScalar(230).add(sun.target.position); if (dir.y > -0.03) { sun.color.copy(warm).lerp(noon, ramp(dir.y, 0, 0.42)); sun.intensity = 8.2 * day * (0.72 + 0.28 * ramp(dir.y, 0, 0.3)); } else { sun.color.copy(moon); sun.intensity = 1.1; }
  skyUp.intensity = 2.1 * Math.max(night, 1 - ramp(dir.y, 0.04, 0.3)); uni.night.value = night; uni.occ.value = 0.1 + night * 0.34; uni.inside.value = 0.08 + day * 0.75; uni.sun.value.copy(L); uni.sunC.value.copy(sun.color).multiplyScalar(sun.intensity * 0.22);
  fogC.value.setRGB(0.52, 0.63, 0.78).lerp(new THREE.Color(0.86, 0.55, 0.36), (1 - ramp(dir.y, 0.02, 0.32)) * 0.75).lerp(new THREE.Color(0.1, 0.13, 0.24), night).multiplyScalar(0.12 + 0.66 * day); mats.skyFloor.color.setRGB(0.12, 0.14, 0.08).multiplyScalar(0.05 + day); bulb.emissiveIntensity = 9 * night; renderer.toneMappingExposure = 0.84 + night * 0.6 + 0.42 * day * (1 - ramp(dir.y, 0.06, 0.4));
  if (night > 0.01) { const n = lamps.map(p => [(p[0] - V.tx) ** 2 + (p[2] - V.tz) ** 2, p]).sort((a, b) => a[0] - b[0]); lampLights.forEach((s, i) => { const p = n[i]; s.intensity = p ? 420 * night : 0; if (p) { s.position.set(p[1][0], 4.2, p[1][2]); s.target.position.set(p[1][0], 0, p[1][2]); s.target.updateMatrixWorld(); } }); } else for (const s of lampLights) s.intensity = 0;
  const wet = s => s === 'storm' ? 1 : s === 'rain' ? 0.7 : s === 'fog' ? 0.45 : 0, k = state.wxK ?? 1, grey = wet(state.weather) * k + (state.wxPrev ? wet(state.wxPrev) * (1 - k) : 0);   // clouds take the sun, mist takes the distance
  sun.intensity *= 1 - 0.78 * grey; skyUp.intensity += 1.1 * grey * day; const f = fogC.value, m = (f.r + f.g + f.b) / 3; f.lerp(new THREE.Color(m, m, m * 1.04), grey * 0.8); haze.value = 0.00105 + 0.0012 * grey + 0.0052 * (state.fogK || 0); uni.wet.value = state.wet || 0; uni.sunC.value.multiplyScalar(1 - 0.78 * grey); uni.wind.value = 0.5 + WIND.s; if (cold) renderer.toneMappingExposure *= 0.8;
  const dh = Math.abs(h - envAt); if (envAt === null || Math.min(dh, 24 - dh) > (Math.abs(dir.y) < 0.35 ? 0.2 : 0.5)) { envAt = h; stale = 2; } else if (!stale && !near2(V.tx - probe[0], V.tz - probe[1], 48)) stale = 1;
}
function reflect() {   // the sky for everything, and the street itself for glass and paint
  if (stale === 2) { envRT = pm.fromScene(skyScene, 0, 0.1, 3000, { size: 256, renderTarget: envRT }); scene.environment = envRT.texture; scene.environmentIntensity = 0.5; stale = 1; return; }
  if (stale === 1) { probe = [V.tx, V.tz]; const c = streets.reduce((m, s) => near2(X(s[0]) - V.tx, X(s[1]) - V.tz, Math.hypot(X(m[0]) - V.tx, X(m[1]) - V.tz)) ? s : m, streets[0]), hide = [...[...fleet.values()].map(v => v.g), ...folk.all.map(p => p.o)].filter(o => o.visible); hide.forEach(o => o.visible = false); const tm = renderer.toneMapping; cityRT = pm.fromScene(scene, 0, 0.5, 1300, { size: hi ? 512 : 256, position: new THREE.Vector3(X(c[0]), 5, X(c[1])), renderTarget: cityRT }); renderer.toneMapping = tm; hide.forEach(o => o.visible = true); for (const m of [glassMat, carM.rim, water, ...Object.values(paints)]) if (m && m.envMap !== cityRT.texture) { m.envMap = cityRT.texture; m.needsUpdate = true; } stale = 0; }
}

// ---- the picture
glass(); const pipe = new THREE.RenderPipeline(renderer), pass = T.pass(scene, camera); let gi, final;
if (low) final = pass.add(bloom(pass, 0.12, 0.5, 1));
else {
  // One look at the scene gives the light, the surfaces and how they moved; corners darken and light bounces from that.
  pass.setMRT(T.mrt({ output: T.output, normal: T.normalView, velocity: T.velocity, diffuseColor: T.diffuseColor })); const [col, nrm, vel, alb] = ['output', 'normal', 'velocity', 'diffuseColor'].map(k => pass.getTextureNode(k)), dep = pass.getTextureNode('depth'); let dark, c;
  if (hi) { gi = vxgi(dep, nrm, scene, camera, 192); gi.volume.layers.set(GI); { const full = gi.setSize.bind(gi); gi.setSize = (w, h) => full(Math.ceil(w * 0.6), Math.ceil(h * 0.6)); } gi.coneCount.value = 3; gi.aoDistance.value = 5; gi.aoIntensity.value = 1.15; gi.giIntensity.value = 1.25; dark = gi.getAONode().sample(T.screenUV).r; }
  else { const a = gtao(dep, nrm, camera); a.resolutionScale = 0.5; a.radius.value = 2.4; a.samples.value = 12; dark = a.getTextureNode().sample(T.screenUV).r; }
  c = col.rgb.mul(T.mix(1, dark, 0.8)); if (hi) c = c.add(alb.rgb.mul(gi.getGINode().rgb)); c = traa(T.vec4(c, 1), dep, vel, camera); final = c.add(bloom(c, 0.1, 0.55, 1.05)); }
{ const v = T.length(T.screenUV.sub(0.5)), g = final.mul(T.float(1).sub(v.mul(v).mul(0.42))); pipe.outputColorTransform = false; const e = T.renderOutput(T.vec4(g.rgb, 1)).rgb, k = T.pow(T.mix(e, T.smoothstep(0.02, 0.97, e), 0.85), T.vec3(1.04)); pipe.outputNode = T.vec4(T.mix(T.vec3(T.luminance(k)), k, 1.12).add(T.hash(T.screenCoordinate.x.add(T.screenCoordinate.y.mul(4099)).add(T.time.mul(60).floor().mul(77))).sub(0.5).mul(0.014)), 1); }
let bounceAt = [1e9, 0], bounceT = 0;
function bounce() {   // bounced light is worked out again when something is built, and when you have gone some way
  if (!gi) return; const t = performance.now(), moved = !near2(V.tx - bounceAt[0], V.tz - bounceAt[1], 14); if (!moved && !dirty || t < bounceT) return; bounceT = t + 700; dirty = false; const x = Math.round(V.tx / 8) * 8, z = Math.round(V.tz / 8) * 8; bounceAt = [x, z]; gi.volume.bounds.set(new THREE.Vector3(x - 40, -1, z - 40), new THREE.Vector3(x + 40, 50, z + 40)); gi.volume.needsUpdate = true;
}

const S = { frames: 0, ms: [], cpu: 0, steps: {} }; let was = performance.now();
const part = (k, f) => { const a = performance.now(); f(); S.steps[k] = (S.steps[k] || 0) * 0.95 + (performance.now() - a) * 0.05; };
function draw() {
  const n = performance.now(), dt = Math.min(0.1, (n - was) / 1000); was = n; S.ms.push(dt * 1000); if (S.ms.length > 240) S.ms.shift();
  aim(dt); part('roads', layRoads); part('lots', standing); part('land', land); part('grass', mow); part('trees', () => dress(dt)); part('move', () => { moving(); pegged(); signals(); traffic(dt); }); part('people', () => people(dt)); daylight(clockH()); part('sky', reflect); bounce(); if (S.frames % 2 === 0) sun.shadow.needsUpdate = true; part('render', () => pipe.render()); S.cpu = S.cpu * 0.95 + (performance.now() - n) * 0.05; S.frames++;
  if (S.frames > 150 && S.frames % 90 === 0) { const m = S.ms.slice(-80).sort((x, y) => x - y)[40], r = renderer.getPixelRatio(); if (m > 21 && r > 0.75) { renderer.setPixelRatio(Math.max(0.75, r * 0.88)); renderer.setSize(innerWidth, innerHeight); } }   // behind: draw fewer pixels
}

// ---- hand the city over to this picture
for (const st of ['glass', 'stone', 'brick']) for (const k of ['c1', 'c2', 'c7', 'c13', 'lamp', 'trim', 'roof', 'frame', 'b']) M(k, st);   // every wall there can be, before the first picture
await new Promise(r => { const m = THREE.DefaultLoadingManager; let done = false; m.onLoad = () => { if (!done) { done = true; r(); } }; setTimeout(r, 12000); });
CFG.floorPx = FLOOR * Math.cos(0.52) * CFG.tileW / 2 * Math.SQRT2 / TILE;   // a floor's true height at the map camera's scale
for (const k in VK) { VK[k].vmax *= 0.38; VK[k].lane = 0.17; VK[k].len = 2.4 / TILE; } CFG.taxiAccel = 0.24; CFG.taxiBrake = 0.6; CFG.taxiTurnSpeed = 0.26; { const k = 0.085 / CFG.curioSpeed; CFG.curioSpeed = 0.085; CFG.curioLifeSec = CFG.curioLifeSec.map(v => v * 5); for (const c of state.curios) if (c !== state.me) { c.sp *= k; c.life *= 5; } } state.me.sp = 0.1;   // true sizes and paces
const P = PLAY.P; P.walkZ = innerWidth <= 760 ? 5.2 : 6.7; cam.z = P.view === 'close' ? cam.z : P.walkZ; { const m = curioPos(state.me), p = flat(m.x, m.y); cam.x += innerWidth / 2 - p.x; cam.y += innerHeight * 0.52 - p.y; }
renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; cv.before(renderer.domElement); for (const i of ['vignette', 'tilt']) { const e = document.getElementById(i); if (e) e.style.display = 'none'; }
staticSig = ''; worldSig = computeWorldSig(); VIEW = { pipe, final, pass, T, lampLights, mats, asphalt, at, ray, meets, clear, hides, blocks, draw, S, V, LEVEL, GPU, renderer, scene, camera, built, folk, fleet, gi, sun, forest, get spots() { return spots; }, THREE };
if (Q.has('perf')) { const e = document.createElement('pre'); e.style.cssText = 'position:fixed;left:10px;bottom:10px;margin:0;font:11px ui-monospace,monospace;color:#fff;z-index:20;pointer-events:none'; document.body.append(e); setInterval(() => { const m = S.ms.slice().sort((x, y) => x - y)[S.ms.length >> 1]; e.textContent = `${LEVEL} ${(1000 / m).toFixed(0)} fps, work ${S.cpu.toFixed(1)} ms, ${renderer.info.render.triangles.toLocaleString()} triangles\n` + Object.entries(S.steps).map(([k, v]) => k + ' ' + v.toFixed(1)).join('  '); }, 500); }
await new Promise(r => { const f = () => S.frames > 12 ? r() : setTimeout(f, 50); f(); });   // seen once it is all on the graphics card
