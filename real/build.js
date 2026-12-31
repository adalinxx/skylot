// Skylot's blocks as real construction. A lot is 8 by 8 cells of coloured blocks, two blocks to a floor, as the
// game keeps it; what surrounds a block decides what it becomes: a wall, a window with a sill, a parapet.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const VG = 8, VA = 64, FLOOR = 3.2, H = FLOOR / 2, TILE = 16, C = TILE * 0.78 / VG, GLASS = 9, LAMP = 5;
export const rnd = (a, b = 0, c = 0) => { let h = Math.imul(a * 374761393 + b * 668265263 + c * 2147483647 | 0, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function seeded(s) { let i = 0; return () => rnd(s, ++i, 17); }

// The game's own rule for a building nobody has drawn on.
const tier = (n, f) => n >= 10 && f >= n - 2 ? 2 : n >= 5 && f >= 2 ? 1 : 0;
export function blocksOf(floors, style) {
  const v = new Uint8Array(VA * Math.max(2, floors * 2 + 4)), wall = style === 'brick' ? 2 : 1;
  for (let k = 0; k < floors * 2; k++) { const n = tier(floors, k >> 1);
    for (let a = n; a < VG - n; a++) for (let b = n; b < VG - n; b++) { const ea = a === n || a === VG - 1 - n, eb = b === n || b === VG - 1 - n, corner = ea && eb;
      v[k * VA + b * VG + a] = (style === 'glass' ? (ea || eb) && !corner && k < floors * 2 - 1 : k & 1 && (ea || eb) && !corner && (ea ? b : a) % 3 !== 2) ? GLASS : wall; } }
  return v;
}

class Quads { constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  quad(a, b, c, d, n, uv) { const k = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) this.n.push(...n); this.u.push(...uv); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // An upright box or slab, textured in metres.
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (!skip.includes('x')) { this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [-z1, y0, -z0, y0, -z0, y1, -z1, y1]); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [z0, y0, z1, y0, z1, y1, z0, y1]); }
    if (!skip.includes('z')) { this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [x0, y0, x1, y0, x1, y1, x0, y1]); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [-x1, y0, -x0, y0, -x0, y1, -x1, y1]); }
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1]);
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; } }
export { Quads };

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Returns { material key: Quads }: 'c<colour>', 'glass', 't<colour>' (stained glass), 'lamp', 'frame', 'trim', 'roof'.
export function construct(v, { base = null, brick = false, stain = null, fine = false } = {}) {
  const [VG, VA, C, H, U] = fine ? [16, 256, TILE * 0.78 / 16, FLOOR / 4, 2] : [8, 64, TILE * 0.78 / 8, FLOOR / 2, 1];   // an uploaded design has blocks half the size
  const top = Math.floor(v.length / VA), at = (a, b, k) => a < 0 || b < 0 || a >= VG || b >= VG || k < 0 || k >= top ? 0 : v[k * VA + b * VG + a], out = {}, q = m => out[m] ??= new Quads(), O = -VG / 2 * C;
  for (let k = 0; k < top; k++) for (let a = 0; a < VG; a++) for (let b = 0; b < VG; b++) {
    const m = at(a, b, k); if (!m) continue;
    const x0 = O + a * C, x1 = x0 + C, z0 = O + b * C, z1 = z0 + C, y0 = k * H, y1 = y0 + H, pane = m === GLASS, body = q(pane ? stain && stain[k * VA + b * VG + a] ? 't' + stain[k * VA + b * VG + a] : 'glass' : m === LAMP ? 'lamp' : 'c' + m);
    for (const [da, db] of SIDES) { const nb = at(a + da, b + db, k); if (nb && (nb !== GLASS || pane)) continue;
      const px = da > 0 ? x1 : x0, pz = db > 0 ? z1 : z0, IN = pane ? 0.24 : 0, X = px - da * IN, Z = pz - db * IN, n = [da, 0, db];
      // left to right as seen from outside
      const L = da ? [X, z0 + (da > 0 ? C : 0)] : [db > 0 ? x0 : x1, Z], R = da ? [X, z0 + (da > 0 ? 0 : C)] : [db > 0 ? x1 : x0, Z], s = p => da ? p[1] * -da : p[0] * db;
      body.quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], y1, R[1]], [L[0], y1, L[1]], n, [s(L), y0, s(R), y0, s(R), y1, s(L), y1]);
      if (!pane) continue;
      // a window: posts where it meets a wall, thin mullions between panes, a slab line at each floor
      const strip = (u0, u1, v0, v1, d0, d1, key) => { const f = u => [L[0] + (R[0] - L[0]) * u / C, L[1] + (R[1] - L[1]) * u / C], [ax, az] = f(u0), [bx, bz] = f(u1); q(key).box(Math.min(ax, bx) + Math.min(da * d0, da * d1), v0, Math.min(az, bz) + Math.min(db * d0, db * d1), Math.max(ax, bx) + Math.max(da * d0, da * d1), v1, Math.max(az, bz) + Math.max(db * d0, db * d1)); };
      const [ta, tb] = da ? [0, -da] : [db, 0], lw = at(a - ta, b - tb, k) !== GLASS, rw = at(a + ta, b + tb, k) !== GLASS, below = at(a, b, k - 1), above = at(a, b, k + 1);
      strip(0, lw ? 0.09 : 0.028, y0, y1, 0, lw ? 0.12 : 0.07, 'frame'); strip(C - (rw ? 0.09 : 0.028), C, y0, y1, 0, rw ? 0.12 : 0.07, 'frame');
      if (below !== GLASS) { strip(0, C, y0, y0 + 0.08, 0, 0.1, 'frame'); if (below) strip(-0.02, C + 0.02, y0 - 0.02, y0 + 0.05, 0.05, IN + 0.09, 'trim'); }
      else if (k % (2 * U) === 0) strip(0, C, y0 - 0.16, y0 + 0.16, 0, 0.09, 'frame');
      else strip(0, C, y0 - 0.02, y0 + 0.02, 0, 0.05, 'frame');
      if (above !== GLASS) { strip(0, C, y1 - 0.08, y1, 0, 0.1, 'frame'); if (above && brick) strip(-0.04, C + 0.04, y1, y1 + 0.24, IN - 0.02, IN + 0.045, 'trim'); }
    }
    if (!at(a, b, k + 1) || at(a, b, k + 1) === GLASS) if (!at(a, b, k + 1)) {
      const wide = [-1, 0, 1].reduce((s, i) => s + [-1, 0, 1].filter(j => at(a + i, b + j, k)).length, 0), roof = base && base[k * VA + b * VG + a] === m && wide > 3;
      (roof ? q('roof') : body).quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0]);
      if (roof) for (const [da, db] of SIDES) if (!at(a + da, b + db, k)) { const px = da > 0 ? x1 : x0, pz = db > 0 ? z1 : z0;   // a parapet with a coping, all round
        const T = 0.24, h = 0.62, bx0 = da > 0 ? x1 - T : x0, bx1 = da < 0 ? x0 + T : x1, bz0 = db > 0 ? z1 - T : z0, bz1 = db < 0 ? z0 + T : z1;
        q('c' + (pane ? 1 : m)).box(bx0, y1, bz0, bx1, y1 + h, bz1, 'bt'); q('trim').box(bx0 - 0.05, y1 + h, bz0 - 0.05, bx1 + 0.05, y1 + h + 0.09, bz1 + 0.05);
        if (!pane && m <= 2) { const e = (o, d) => da ? [Math.min(px, px + da * o), Math.max(px, px + da * o)] : [Math.min(pz, pz + db * o), Math.max(pz, pz + db * o)], cor = (u0, u1, v0, v1, o) => { const [p, r] = e(o); da ? q('trim').box(p, v0, z0 + u0, r, v1, z0 + u1) : q('trim').box(x0 + u0, v0, p, x0 + u1, v1, r); }; cor(0, C, y1 + 0.18, y1 + 0.3, 0.2); cor(0, C, y1 - 0.18, y1 - 0.1, 0.07); if (brick) for (let i = 0; i < 4; i++) cor(i * C / 4 + 0.1, i * C / 4 + 0.24, y1 - 0.02, y1 + 0.18, 0.15); } }
    }
    if (k && !at(a, b, k - 1)) body.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1]);
  }
  // plant on a flat roof: only where nobody has drawn. base is the building as it was put up; what still matches it keeps its roof
  let hi = 0; for (let i = v.length; i--;) if (v[i]) { hi = Math.floor(i / VA) + 1; break; }
  if (base && hi > 3 && v.subarray((hi - 1) * VA).every((m, i) => m === (base[(hi - 1) * VA + i] || 0))) { const y = hi * H;
    q('c' + (brick ? 2 : 1)).box(-1.5, y, -1.5, 0.9, y + 2.5, 0.8); q('trim').box(-1.6, y + 2.5, -1.6, 1, y + 2.62, 0.9); }
  return out;
}
export const columns = v => { const r = []; for (let c = 0; c < VA; c++) { let t = 0; for (let i = v.length - VA + c; i >= 0; i -= VA) if (v[i]) { t = Math.floor(i / VA) + 1; break; } if (t) r.push([-VG / 2 * C + (c % VG + 0.5) * C, -VG / 2 * C + (Math.floor(c / VG) + 0.5) * C, t * H]); } return r; };

// ---- a street tree: our own trunk and limbs, wearing leaves cut from a scanned tree (six corners each, outline kept)
export function grow(seed, leaf, { height = 8.5, leaves = 9000, big = 1 } = {}) {
  const r = seeded(seed), V3 = THREE.Vector3, wood = [], tips = [], P = [], N = [], U = [], I = [];
  const limb = (from, dir, len, rad, depth) => { const n = 5, pts = [from.clone()]; let d = dir.clone(), p = from.clone(); for (let i = 0; i < n; i++) { d.add(new V3((r() - 0.5) * 0.34, depth ? 0.09 : 0.02, (r() - 0.5) * 0.34).multiplyScalar(depth ? 1 : 0.35)).normalize(); p = p.clone().addScaledVector(d, len / n); pts.push(p); }
    const sides = big > 1.5 ? [6, 4, 3, 3][depth] : [12, 7, 5, 3][depth], curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, 7, 1, sides, false), a = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < a.count; i++) { const ring = Math.floor(i / (sides + 1)), c = curve.getPointAt(ring / 7), k = rad * (1 - ring / 7 * 0.5) * (!depth && !ring ? 1.7 : !depth && ring === 1 ? 1.12 : 1); a.setXYZ(i, c.x + (a.getX(i) - c.x) * k, c.y + (a.getY(i) - c.y) * k, c.z + (a.getZ(i) - c.z) * k); u.setXY(i, u.getY(i) * Math.max(0.15, rad * 3), u.getX(i) * len * 0.35); }
    if (big < 1.5 || depth < 3) wood.push(g); if (depth >= 2) tips.push(...pts.slice(2)); if (depth === 3) return;
    for (let i = 0, k = [7, 5, 4][depth]; i < k; i++) { const at = depth ? 1.4 + i / k * 3.5 : 3 + i / k * 2, s = curve.getPointAt(Math.min(1, at / n)), t = i * 2.4 + r() * 0.9, side = new V3(Math.cos(t), 0, Math.sin(t)), e = d.clone().multiplyScalar(depth ? 0.55 : 0.5).add(side.multiplyScalar(0.8 + r() * 0.3)).add(new V3(0, 0.25 + r() * 0.3, 0)).normalize(); limb(s, e, len * [0.72, 0.52, 0.5][depth] * (0.75 + r() * 0.5), rad * [0.42, 0.45, 0.45][depth], depth + 1); } };
  limb(new V3(0, -0.1, 0), new V3(0, 1, 0), height * 0.46, height * 0.0185, 0);
  const mid = new V3(); for (const t of tips) mid.add(t); mid.divideScalar(tips.length); mid.y -= height * 0.08;
  const lp = leaf.attributes.position, lu = leaf.attributes.uv, count = lp.count / 6 | 0, c = new V3(), q = new V3(), qt = new THREE.Quaternion();
  for (let i = 0; i < leaves; i++) { const from = Math.floor(r() * count) * 6, t = tips[Math.floor(r() * tips.length)], k = P.length / 3, at = t.clone().add(new V3(r() + r() - 1, (r() + r() - 1) * 0.8 - 0.1, r() + r() - 1).multiplyScalar(0.62)), out = at.clone().sub(mid), l = out.length(); out.divideScalar(l); c.set(0, 0, 0); for (let j = 0; j < 6; j++) c.add(q.fromBufferAttribute(lp, from + j)); c.divideScalar(6); qt.setFromAxisAngle(q.set(0, 1, 0), r() * 6.283);
    const ring = big > 1.5 ? [0, 2, 3, 5] : [0, 1, 2, 3, 4, 5]; for (const j of ring) { q.fromBufferAttribute(lp, from + j).sub(c).applyQuaternion(qt).multiplyScalar(1.75 * big); P.push(at.x + q.x, at.y + q.y, at.z + q.z); q.normalize().multiplyScalar(0.35).add(out).setY(q.y + 0.15).normalize(); N.push(q.x, q.y, q.z); U.push(lu.getX(from + j), lu.getY(from + j)); } for (let j = 1; j < ring.length - 1; j++) I.push(k, k + j, k + j + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return [{ m: 'trunk', geo: mergeGeometries(wood) }, { m: 'leaf', geo: g }];
}

// ---- a car: one skin drawn over sections along its length. Paint, glass, lamps and gaps are told apart in the material.
const curve = pts => x => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t), k = 0.5; return a[1] + (b[1] - a[1]) * (t * k + s * (1 - k)); };
export function car(kind) {
  const van = kind === 'van', L = van ? 5.2 : 4.6, W = van ? 1.94 : 1.84, e = L / 2, P = [], X = [], I = [], NX = 72, NV = 44;
  const top = curve(van ? [[-e, 1.0], [-e + 0.06, 1.8], [-e + 0.3, 2.0], [0.7, 2.02], [1.15, 1.9], [1.85, 1.22], [2.3, 1.04], [e - 0.06, 0.85], [e, 0.6]] : [[-e, 0.68], [-e + 0.08, 0.92], [-1.75, 1.0], [-1.5, 1.03], [-0.85, 1.38], [-0.35, 1.445], [0.15, 1.42], [1.02, 0.98], [1.7, 0.88], [2.1, 0.77], [e - 0.05, 0.66], [e, 0.52]]);
  const belt = curve(van ? [[-e, 1.0], [e - 0.7, 1.08], [e, 0.6]] : [[-e, 0.68], [-e + 0.1, 0.88], [-1.5, 0.95], [0.9, 0.89], [1.7, 0.8], [e - 0.05, 0.62], [e, 0.5]]), wide = curve([[-e, 0.68], [-e + 0.12, 0.8], [-e + 0.5, 0.9], [-0.6, 0.92], [e - 0.8, 0.91], [e - 0.35, 0.84], [e - 0.08, 0.7], [e, 0.56]]), bottom = curve([[-e, 0.42], [-e + 0.3, 0.27], [0, 0.2], [e - 0.35, 0.22], [e, 0.3]]);
  for (let i = 0; i <= NX; i++) { const u = i / NX, x = -e * Math.cos(u * Math.PI) * 0.5 + (u * 2 - 1) * e * 0.5, t = top(x), b = Math.min(belt(x), t - 0.02), w = wide(x) * W / 1.84, cab = Math.max(0, Math.min(1, (t - b - 0.05) / 0.3)), rw = w * (0.9 + ((van ? 0.86 : 0.66) - 0.9) * cab), y0 = bottom(x);
    const c = new THREE.CatmullRomCurve3([[0, y0], [w * 0.5, y0], [w * 0.88, y0 + 0.01], [w * 0.97, y0 + (b - y0) * 0.22], [w * 1.0, y0 + (b - y0) * 0.55], [w * 0.985, y0 + (b - y0) * 0.86], [w * 0.95, b + 0.01], [rw + (w * 0.95 - rw) * 0.45, b + (t - b) * 0.52], [rw, t - 0.055 * cab - 0.012], [rw * 0.72, t - 0.008], [0, t + 0.012]].map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal');
    for (let j = 0; j <= NV; j++) { const s = j / NV * 2 - 1, p = c.getPoint(1 - Math.abs(s)); P.push(x, p.y, p.x * Math.sign(s)); X.push(b, t); } }
  const R = NV + 1; for (let i = 0; i < NX; i++) for (let j = 0; j < NV; j++) { const k = i * R + j; I.push(k, k + 1, k + R, k + 1, k + R + 1, k + R); }
  for (const i of [0, NX]) { const k = P.length / 3; let y = 0; for (let j = 0; j <= NV; j++) y += P[(i * R + j) * 3 + 1] / R; P.push(P[i * R * 3], y, 0); X.push(0.6, 0.6); for (let j = 0; j < NV; j++) i ? I.push(k, i * R + j, i * R + j + 1) : I.push(k, i * R + j + 1, i * R + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setIndex(I); g.computeVertexNormals();
  const under = [new THREE.BoxGeometry(L - 0.7, 0.3, W - 0.42).translate(0, 0.42, 0)]; for (const s of [-1, 1]) under.push(new THREE.SphereGeometry(0.1, 14, 10).scale(0.55, van ? 1.15 : 0.72, 1.05).translate(van ? 1.42 : 0.7, van ? 1.22 : 0.985, s * (W / 2 + 0.07)), new THREE.BoxGeometry(0.05, 0.03, 0.14).translate(van ? 1.42 : 0.72, van ? 1.14 : 0.94, s * (W / 2 - 0.02)));
  return { body: g, under: mergeGeometries(under), L, W, van };
}
export function wheel() { const s = [[0.2, 0.1], [0.225, 0.112], [0.3, 0.115], [0.328, 0.095], [0.338, 0.06], [0.33, 0.055], [0.338, 0.05], [0.338, 0.01], [0.33, 0], [0.338, -0.01], [0.338, -0.05], [0.328, -0.095], [0.3, -0.115], [0.2, -0.112]].map(p => new THREE.Vector2(...p)), tyre = new THREE.LatheGeometry(s, 36).rotateX(Math.PI / 2), rim = []; for (const f of [1, -1]) { for (let i = 0; i < 10; i++) rim.push(new THREE.BoxGeometry(0.165, 0.022, 0.026).translate(0.125, 0, 0).rotateZ(i * 0.6283 + (i & 1 ? 0.12 : -0.12)).translate(0, 0, f * 0.088)); rim.push(new THREE.TorusGeometry(0.208, 0.015, 8, 36).translate(0, 0, f * 0.102), new THREE.CylinderGeometry(0.045, 0.05, 0.03, 16).rotateX(Math.PI / 2).translate(0, 0, f * 0.092)); } rim.push(new THREE.CylinderGeometry(0.205, 0.205, 0.16, 28, 1, true).rotateX(Math.PI / 2)); return { tyre, disc: new THREE.CylinderGeometry(0.155, 0.155, 0.05, 24).rotateX(Math.PI / 2), rim: mergeGeometries(rim.map(g => g.toNonIndexed())) }; }
