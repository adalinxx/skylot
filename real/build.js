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
// Returns { material key: Quads }: 'c<colour>', 'glass', 'lamp', 'frame', 'trim', 'roof'.
export function construct(v, { seed = 1, drawn = false, brick = false } = {}) {
  const top = Math.floor(v.length / VA), at = (a, b, k) => a < 0 || b < 0 || a >= VG || b >= VG || k < 0 || k >= top ? 0 : v[k * VA + b * VG + a], out = {}, q = m => out[m] ??= new Quads(), O = -VG / 2 * C;
  for (let k = 0; k < top; k++) for (let a = 0; a < VG; a++) for (let b = 0; b < VG; b++) {
    const m = at(a, b, k); if (!m) continue;
    const x0 = O + a * C, x1 = x0 + C, z0 = O + b * C, z1 = z0 + C, y0 = k * H, y1 = y0 + H, pane = m === GLASS, body = q(pane ? 'glass' : m === LAMP ? 'lamp' : 'c' + m);
    for (const [da, db] of SIDES) { const nb = at(a + da, b + db, k); if (nb && (nb !== GLASS || pane)) continue;
      const px = da > 0 ? x1 : x0, pz = db > 0 ? z1 : z0, IN = pane ? 0.16 : 0, X = px - da * IN, Z = pz - db * IN, n = [da, 0, db];
      // left to right as seen from outside
      const L = da ? [X, z0 + (da > 0 ? C : 0)] : [db > 0 ? x0 : x1, Z], R = da ? [X, z0 + (da > 0 ? 0 : C)] : [db > 0 ? x1 : x0, Z], s = p => da ? p[1] * -da : p[0] * db;
      body.quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], y1, R[1]], [L[0], y1, L[1]], n, [s(L), y0, s(R), y0, s(R), y1, s(L), y1]);
      if (!pane) continue;
      // a window: posts where it meets a wall, thin mullions between panes, a slab line at each floor
      const strip = (u0, u1, v0, v1, d0, d1, key) => { const f = u => [L[0] + (R[0] - L[0]) * u / C, L[1] + (R[1] - L[1]) * u / C], [ax, az] = f(u0), [bx, bz] = f(u1); q(key).box(Math.min(ax, bx) + Math.min(da * d0, da * d1), v0, Math.min(az, bz) + Math.min(db * d0, db * d1), Math.max(ax, bx) + Math.max(da * d0, da * d1), v1, Math.max(az, bz) + Math.max(db * d0, db * d1)); };
      const [ta, tb] = da ? [0, -da] : [db, 0], lw = at(a - ta, b - tb, k) !== GLASS, rw = at(a + ta, b + tb, k) !== GLASS, below = at(a, b, k - 1), above = at(a, b, k + 1);
      strip(0, lw ? 0.09 : 0.028, y0, y1, 0, lw ? 0.12 : 0.07, 'frame'); strip(C - (rw ? 0.09 : 0.028), C, y0, y1, 0, rw ? 0.12 : 0.07, 'frame');
      if (below !== GLASS) { strip(0, C, y0, y0 + 0.08, 0, 0.1, 'frame'); if (below) strip(-0.02, C + 0.02, y0 - 0.02, y0 + 0.05, 0.05, IN + 0.09, 'trim'); }
      else if (k % 2 === 0) strip(0, C, y0 - 0.16, y0 + 0.16, 0, 0.09, 'frame');
      else strip(0, C, y0 - 0.02, y0 + 0.02, 0, 0.05, 'frame');
      if (above !== GLASS) { strip(0, C, y1 - 0.08, y1, 0, 0.1, 'frame'); if (above && brick) strip(-0.04, C + 0.04, y1, y1 + 0.24, IN - 0.02, IN + 0.045, 'trim'); }
    }
    if (!at(a, b, k + 1) || at(a, b, k + 1) === GLASS) if (!at(a, b, k + 1)) {
      const wide = [-1, 0, 1].reduce((s, i) => s + [-1, 0, 1].filter(j => at(a + i, b + j, k)).length, 0), roof = !drawn && wide > 3;
      (roof ? q('roof') : body).quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0]);
      if (roof) for (const [da, db] of SIDES) if (!at(a + da, b + db, k)) {   // a parapet with a coping, all round
        const T = 0.24, h = 0.62, bx0 = da > 0 ? x1 - T : x0, bx1 = da < 0 ? x0 + T : x1, bz0 = db > 0 ? z1 - T : z0, bz1 = db < 0 ? z0 + T : z1;
        q('c' + (pane ? 1 : m)).box(bx0, y1, bz0, bx1, y1 + h, bz1, 'bt'); q('trim').box(bx0 - 0.05, y1 + h, bz0 - 0.05, bx1 + 0.05, y1 + h + 0.09, bz1 + 0.05); }
    }
    if (k && !at(a, b, k - 1)) body.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1]);
  }
  // plant on a flat roof: only where nobody has drawn
  let hi = 0; for (let i = v.length; i--;) if (v[i]) { hi = Math.floor(i / VA) + 1; break; }
  if (!drawn && hi > 3) { const r = seeded(seed), y = hi * H, m = q('metal'), n = tier(hi / 2, hi / 2 - 1), w = (VG / 2 - n) * C - 1.4;
    for (let i = 0; i < 3 + r() * 3; i++) { const x = (r() * 2 - 1) * w, z = (r() * 2 - 1) * w, s = 0.5 + r() * 0.5; m.box(x - s, y + 0.15, z - s * 0.7, x + s, y + 0.9 + r() * 0.6, z + s * 0.7); }
    q('c' + (brick ? 2 : 1)).box(-1.5, y, -1.5, 0.9, y + 2.5, 0.8); q('trim').box(-1.6, y + 2.5, -1.6, 1, y + 2.62, 0.9); }
  return out;
}
export const columns = v => { const r = []; for (let c = 0; c < VA; c++) { let t = 0; for (let i = v.length - VA + c; i >= 0; i -= VA) if (v[i]) { t = Math.floor(i / VA) + 1; break; } if (t) r.push([-VG / 2 * C + (c % VG + 0.5) * C, -VG / 2 * C + (Math.floor(c / VG) + 0.5) * C, t * H]); } return r; };

// ---- trees: a branching trunk, and sprays of leaves at the twigs, lit as one rounded crown
export function tree(seed, { height = 9, pine = false, cards = 420, size = 1 } = {}) {
  const r = seeded(seed), wood = [], P = [], N = [], U = [], I = [], V3 = THREE.Vector3, tips = [];
  const limb = (from, dir, len, rad, depth) => { const pts = [from.clone()]; let d = dir.clone(), p = from.clone(); for (let i = 0; i < 4; i++) { d.add(new V3((r() - 0.5) * 0.3, 0.05, (r() - 0.5) * 0.3)).normalize(); p = p.clone().addScaledVector(d, len / 4); pts.push(p); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 5, 1, depth ? 5 : 9, false), a = g.attributes.position, seg = depth ? 6 : 10, u = g.attributes.uv; for (let i = 0; i < a.count; i++) { const ring = Math.floor(i / seg), c = new THREE.CatmullRomCurve3(pts).getPointAt(ring / 5), k = rad * (1 - ring / 5 * 0.55) * (!depth && !ring ? 1.5 : 1); a.setXYZ(i, c.x + (a.getX(i) - c.x) * k, c.y + (a.getY(i) - c.y) * k, c.z + (a.getZ(i) - c.z) * k); u.setXY(i, u.getY(i) * 1, u.getX(i) * len * 0.6); }
    wood.push(g); if (depth >= 1) tips.push(...pts.slice(2)); if (depth < 2) for (let i = 0, n = depth ? 3 : 6; i < n; i++) { const s = pts[depth ? 2 + i % 3 : 2 + i % 3], t = i / n * 6.283 + r(), e = new V3(Math.cos(t), 0.45 + r() * 0.6, Math.sin(t)).normalize(); limb(s, e, len * (depth ? 0.55 : 0.62) * (0.8 + r() * 0.4), rad * 0.42, depth + 1); } };
  if (pine) { wood.push(new THREE.CylinderGeometry(0.03, height * 0.024, height, 7).translate(0, height / 2, 0)); } else limb(new V3(0, -0.1, 0), new V3(0, 1, 0), height * 0.5, height * 0.026, 0);
  const mid = new V3(0, height * (pine ? 0.4 : 0.64), 0);
  for (let i = 0; i < cards; i++) { let c, s, out;
    if (pine) { const t = Math.pow(r(), 0.7), y = height * (0.12 + 0.86 * t), rad = height * 0.24 * (1 - t) * Math.sqrt(r()) + 0.1, a = r() * 6.283; c = new V3(Math.cos(a) * rad, y - rad * 0.25, Math.sin(a) * rad); s = size * (0.55 + (1 - t) * 0.75); out = new V3(Math.cos(a), 0.35, Math.sin(a)).normalize(); }
    else { const t = tips[Math.floor(r() * tips.length)], o = new V3(r() - 0.5, r() - 0.4, r() - 0.5).normalize(); c = t.clone().addScaledVector(o, height * 0.13 * Math.cbrt(r())); s = size * (0.7 + r() * 0.6); out = c.clone().sub(mid).normalize(); out.y += 0.25; out.normalize(); }
    const f = new V3(r() - 0.5, r() - 0.5 + (pine ? 0.8 : 0.2), r() - 0.5).add(out.clone().multiplyScalar(0.5)).normalize(), t = new V3(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize(), b = f.clone().cross(t), k = P.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(t, x * s / 2).addScaledVector(b, y * s / 2); P.push(p.x, p.y, p.z); const n = out.clone().multiplyScalar(0.8).add(p.sub(mid).normalize().multiplyScalar(0.35)).normalize(); N.push(n.x, n.y, n.z); U.push((x + 1) / 2, (y + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const leaves = new THREE.BufferGeometry(); leaves.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); leaves.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); leaves.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); leaves.setIndex(I);
  for (const g of wood) g.deleteAttribute('uv1'); return { wood: mergeGeometries(wood), leaves };
}
export function leafTexture(pine) {
  const c = document.createElement('canvas'), S = c.width = c.height = 256, g = c.getContext('2d'), r = seeded(pine ? 9 : 4);
  g.fillStyle = pine ? 'rgba(38,62,34,0.004)' : 'rgba(70,100,36,0.004)'; g.fillRect(0, 0, S, S);
  if (pine) for (let i = 0; i < 520; i++) { const t = r(), side = r() < 0.5 ? -1 : 1, x = S / 2 + side * r() * S * 0.08, y = S * (0.96 - t * 0.9), l = S * 0.34 * (1 - t * 0.6), a = -Math.PI / 2 + side * (0.65 + r() * 0.4); g.strokeStyle = `hsl(${105 + r() * 25},${28 + r() * 16}%,${15 + r() * 15}%)`; g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  else for (let i = 0; i < 125; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * S * 0.41; g.save(); g.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); g.rotate(r() * 6.283); const w = 7 + r() * 5, h = w * 1.9, l = 21 + r() * 17; g.fillStyle = `hsl(${78 + r() * 26},${40 + r() * 18}%,${l}%)`; g.beginPath(); g.moveTo(0, -h); g.quadraticCurveTo(w, -h * 0.2, 0, h); g.quadraticCurveTo(-w, -h * 0.2, 0, -h); g.fill(); g.strokeStyle = `hsla(75,45%,${l + 16}%,.55)`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---- a car: two bevelled profiles, dark glass, wheels apart so the physics can turn them
export function car(kind) {
  const L = kind === 'van' ? 5.2 : 4.5, W = 1.84, low = kind === 'van' ? [[-2.55, 0.35], [2.5, 0.35], [2.6, 0.6], [2.55, 0.95], [1.95, 1.12], [1.2, 1.9], [0.9, 2.02], [-2.45, 2.05], [-2.6, 1.9]] : [[-2.2, 0.36], [2.15, 0.33], [2.27, 0.5], [2.22, 0.74], [1.9, 0.87], [0.95, 0.99], [-1.55, 1.02], [-2.15, 0.96], [-2.27, 0.7]];
  const cab = kind === 'van' ? [[1.12, 1.18], [1.93, 1.15], [1.24, 1.86], [0.95, 1.94], [-0.4, 1.94], [-0.4, 1.18]] : [[-1.75, 0.98], [1.08, 0.95], [0.34, 1.4], [-0.1, 1.46], [-0.85, 1.45], [-1.2, 1.36]];
  const ex = (pts, w, bevel, r = 0.16) => { const s = new THREE.Shape(), n = pts.length, V = p => new THREE.Vector2(...p); for (let i = 0; i < n; i++) { const p = V(pts[i]), a = V(pts[(i + n - 1) % n]).sub(p), b = V(pts[(i + 1) % n]).sub(p), k = Math.min(r, a.length() / 2.2, b.length() / 2.2), s0 = p.clone().add(a.setLength(k)), s1 = p.clone().add(b.setLength(k)); i ? s.lineTo(s0.x, s0.y) : s.moveTo(s0.x, s0.y); s.quadraticCurveTo(p.x, p.y, s1.x, s1.y); } s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 5, steps: 1 }); g.translate(0, 0, -w / 2 + bevel); return g; };
  const body = ex(low, W, 0.12), glass = ex(cab, W - (kind === 'van' ? -0.012 : 0.24), kind === 'van' ? 0.02 : 0.13), extra = new Quads(), lamps = new Quads(), tail = new Quads(), black = new Quads();
  if (kind !== 'van') { const roof = ex([[-0.98, 1.41], [0.2, 1.41], [0.05, 1.49], [-0.8, 1.49]], W - 0.42, 0.05, 0.05); body.dispose; return finish([body, roof]); } return finish([body]);
  function finish(b) { const f = L / 2 - (kind === 'van' ? 0.02 : 0.02);
    for (const s of [-1, 1]) { lamps.box(f - 0.14, 0.58, s * 0.66 - 0.2, f + 0.01, 0.72, s * 0.66 + 0.2); tail.box(-f - 0.01, 0.68, s * 0.68 - 0.18, -f + 0.12, 0.84, s * 0.68 + 0.18); black.box(0.55, 1.0, s * 0.98 - 0.1, 0.72, 1.12, s * 0.98 + 0.1); for (const x of [-1.38, 1.38]) { const g = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 22).rotateX(Math.PI / 2).translate(x, 0.36, s * (W / 2 - 0.045)); b.arch ??= []; b.arch.push(g); } }
    black.box(f - 0.1, 0.4, -0.5, f + 0.015, 0.54, 0.5); black.box(-f - 0.015, 0.4, -0.7, -f + 0.1, 0.52, 0.7); lamps.box(-f - 0.02, 0.56, -0.26, -f + 0.05, 0.66, 0.26);
    const g = b.map(x => { x = x.index ? x.toNonIndexed() : x; return x; }), a = b.arch.map(x => x.toNonIndexed()); return { body: mergeGeometries(g), glass, lamps: lamps.geometry(), tail: tail.geometry(), black: mergeGeometries([black.geometry().toNonIndexed(), ...a]), L, W }; }
}
export function wheel() { const s = [[0.0, 0.1], [0.2, 0.1], [0.23, 0.115], [0.3, 0.12], [0.335, 0.09], [0.34, 0], [0.335, -0.09], [0.3, -0.12], [0, -0.12]].map(p => new THREE.Vector2(...p)); const tyre = new THREE.LatheGeometry(s, 28).rotateX(Math.PI / 2), rim = []; for (let i = 0; i < 5; i++) rim.push(new THREE.BoxGeometry(0.2, 0.05, 0.03).translate(0.115, 0, 0).rotateZ(i * 1.2566).translate(0, 0, 0.115), new THREE.BoxGeometry(0.2, 0.05, 0.03).translate(0.115, 0, 0).rotateZ(i * 1.2566).translate(0, 0, -0.125)); rim.push(new THREE.TorusGeometry(0.215, 0.016, 6, 24).translate(0, 0, 0.115), new THREE.TorusGeometry(0.215, 0.016, 6, 24).translate(0, 0, -0.122)); return { tyre, rim: mergeGeometries(rim.map(g => g.toNonIndexed())) }; }
