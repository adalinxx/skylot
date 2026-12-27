// People: they keep to the sidewalks, wait for the light, walk round what is in the way, sit, talk, and go in at the doors.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const open_ = n => fetch(new URL(`./people/${n}.bin`, import.meta.url)).then(r => r.arrayBuffer()).then(b => { const h = new Uint32Array(b, 0, 1)[0], d = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))); d.get = (k, A) => new A(b, 4 + h + d.at[k][0], d.at[k][1]); return d; });
const WHO = { ada: 'f', mei: 'f', ruth: 'f', theo: 'm', sam: 'm', omar: 'm' }, WAIST = { ada: 1, mei: 0.985, ruth: 0.905, theo: 0.93, sam: 0.93, omar: 0.8 }, SHOE = { mei: 0.05, ruth: 0.13, theo: 0.09, sam: 0.08, omar: 0.06 }, SIDE = 7.6, LONG = 58, tmpV = new THREE.Vector3();

// The people themselves: make one, say what it is doing, and pose moves everybody's bones.
export async function cast({ scene, loader, rnd, bodyOf = () => null }) {
  const C = await open_('clips'), NB = C.names.length, clip = {}; for (const k in C.clips) clip[k] = { ...C.clips[k], q: C.get(k, Int16Array), y: C.get(k + '_y', Float32Array), s: C.get(k + '_s', Float32Array) };
  const pic = (n, srgb) => { const t = loader.load(new URL(`./people/${n}.webp`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const own = k => T.uniform(new THREE.Color()).onObjectUpdate(({ object }) => object.userData[k]), topC = own('top'), legC = own('leg'), dyed = T.uniform(0).onObjectUpdate(({ object }) => object.userData.dyed);
  const kinds = Object.fromEntries(await Promise.all(Object.entries(WHO).map(async ([id, sex]) => {
    const d = await open_(id), g = new THREE.BufferGeometry(); for (const [n, k, A, s, u] of [['position', 'P', Float32Array, 3], ['normal', 'N', Int8Array, 3, 1], ['uv', 'U', Float32Array, 2]]) { let a = d.get(k, A); if (u) a = Float32Array.from(a, v => v / 127); g.setAttribute(n, new THREE.BufferAttribute(a, s)); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(d.get('J', Uint8Array)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(d.get('W', Uint8Array), v => v / 255), 4)); g.setIndex(new THREE.BufferAttribute(d.get('I', Uint16Array), 1)); d.parts.forEach(([, a, n], i) => g.addGroup(a, n, i));
    const inv = d.get('inv', Float32Array), wrist = new THREE.Matrix4().fromArray(inv, C.names.indexOf('Bip01_L_Hand') * 16).invert().elements[12], mats = d.parts.map(([k]) => { const hair = k === 'opacity', n = id + '_' + (hair ? 'hair' : k), m = new THREE.MeshPhysicalNodeMaterial({ roughness: hair ? 0.6 : k === 'head' ? 0.56 : 0.86, specularIntensity: k === 'body' ? 0.5 : 0.8 }), c = T.texture(pic(n, 1)).rgb;
      if (hair) { m.side = THREE.DoubleSide; m.opacityNode = T.texture(pic(n + '_a')).r; m.alphaTest = 0.3; m.colorNode = T.vec4(c, 1); } else { m.normalMap = pic(n + '_n'); let col = c;
        if (k === 'body') { const p = T.positionGeometry, x = T.abs(p.x), arm = T.step(0.27, x), up = T.max(arm, T.smoothstep(WAIST[id] - 0.012, WAIST[id] + 0.012, p.y)), hand = T.smoothstep(wrist + 0.012, wrist + 0.03, x), bare = id === 'ada' ? T.smoothstep(0.56, 0.54, p.y) : T.smoothstep(SHOE[id], SHOE[id] - 0.015, p.y), collar = id === 'omar' ? T.smoothstep(0.1, 0.2, T.luminance(c)) : T.smoothstep(0.1, 0.07, x).mul(T.smoothstep(1.2, 1.27, p.y)).mul(T.step(0, p.z)), cloth = T.float(1).sub(T.max(hand, bare.mul(T.float(1).sub(arm)), collar)), l = T.sqrt(T.luminance(c)); col = T.mix(c, T.mix(legC, topC, up).mul(l.mul(1.25).add(0.12)), cloth.mul(dyed)); }   // the same coat in another cloth
        m.colorNode = T.vec4(col, 1); } return m; });
    const B = d.get('bones', Float32Array); return [id, { id, sex, g, mats, B, inv: Array.from({ length: NB }, (_, i) => new THREE.Matrix4().fromArray(inv, i * 16)), k: B[2] / clip[sex + 'stand'].y[0] }]; })));

  const TOPS = [0x3d5a80, 0x8a3b32, 0x51624a, 0xb8a98c, 0x2e3440, 0x7a6a86, 0xc9c5ba, 0x9b6b3f, 0x5d7f86], LEGS = [0x3a4658, 0x2b2d31, 0x6b6250, 0x4a3c33, 0x7d7a72], all = [], ids = Object.keys(WHO), Qa = new Float32Array(NB * 4), Qb = new Float32Array(NB * 4);
  function make(i) {
    const K = kinds[ids[i % 6]], bones = C.names.map((n, j) => { const b = new THREE.Bone(), o = j * 8, p = K.B[o]; b.position.set(K.B[o + 1], K.B[o + 2], K.B[o + 3]); b.quaternion.set(K.B[o + 4], K.B[o + 5], K.B[o + 6], K.B[o + 7]); b.matrixAutoUpdate = true; return b; }); bones.forEach((b, j) => { const p = K.B[j * 8]; if (p >= 0) bones[p].add(b); });
    const o = new THREE.SkinnedMesh(K.g, K.mats), size = 0.965 + rnd(i, 7) * 0.07; o.add(bones[0]); o.bind(new THREE.Skeleton(bones, K.inv), new THREE.Matrix4()); o.scale.setScalar(size); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const copy = Math.floor(i / 6); Object.assign(o.userData, { dyed: copy ? 0.92 : 0, top: new THREE.Color(TOPS[(i * 4 + copy) % 9]), leg: new THREE.Color(K.id === 'omar' ? TOPS[(i * 4 + copy) % 9] : LEGS[(i + copy * 2) % 5]) }); scene.add(o);
    const body = bodyOf();
    const p = { o, K, bones, size, body, x: 0, z: 0, y: 0.15, yaw: 0, at: rnd(i, 1), now: 'stand', was: 'stand', wasAt: 0, mix: 1, go: [], pace: rnd(i, 5) < 0.6 ? 'walk' : 'stroll', wait: 0, i, seed: i * 17 + 3, speed: 0, stuck: 0 }; all.push(p); return p; }
  const become = (p, k) => { if (p.now === k) return; p.was = p.now; p.wasAt = p.at; p.mix = 0; if (k === 'stand' || p.now === 'stand') p.at = k === 'stand' ? rnd(p.seed++, 8) : 0; p.now = k; };
  const sample = (c, at, out) => { const f = ((at % 1) + 1) % 1 * c.n, i = Math.floor(f) % c.n, j = (i + 1) % c.n, w = f - Math.floor(f), a = i * NB * 4, b = j * NB * 4, q = c.q; for (let k = 0; k < NB * 4; k += 4) { const s = q[a + k] * q[b + k] + q[a + k + 1] * q[b + k + 1] + q[a + k + 2] * q[b + k + 2] + q[a + k + 3] * q[b + k + 3] < 0 ? -w : w; for (let e = 0; e < 4; e++) out[k + e] = (q[a + k + e] * (1 - w) + q[b + k + e] * s) / 32767; } return [c.y[i] * (1 - w) + c.y[j] * w, c.s[i * 2] * (1 - w) + c.s[j * 2] * w, c.s[i * 2 + 1] * (1 - w) + c.s[j * 2 + 1] * w]; };
  function pose(dt) {
    for (const p of all) { if (!p.o.visible) continue; const c = clip[p.K.sex + p.now]; if (p.now === 'stand' || p.now === 'sit') p.at += dt / c.secs; const r = sample(c, p.at, Qa);
      if (p.mix < 1) { p.mix = Math.min(1, p.mix + dt / 0.35); const e = clip[p.K.sex + p.was], w = 1 - p.mix * p.mix * (3 - 2 * p.mix); if (p.was !== 'stand') p.wasAt += p.speed * dt / (e.step || 1); const z = sample(e, p.wasAt, Qb); for (let k = 0; k < NB * 4; k += 4) { const s = Qa[k] * Qb[k] + Qa[k + 1] * Qb[k + 1] + Qa[k + 2] * Qb[k + 2] + Qa[k + 3] * Qb[k + 3] < 0 ? -w : w; for (let j = 0; j < 4; j++) Qa[k + j] = Qa[k + j] * (1 - w) + Qb[k + j] * s; } for (let j = 0; j < 3; j++) r[j] = r[j] * (1 - w) + z[j] * w; }
      p.bones.forEach((b, j) => b.quaternion.set(Qa[j * 4], Qa[j * 4 + 1], Qa[j * 4 + 2], Qa[j * 4 + 3]).normalize()); p.bones[0].position.set(p.K.B[1] + r[1] * p.K.k, r[0] * p.K.k, p.K.B[3] + r[2] * p.K.k); p.o.position.set(p.x, p.y, p.z); p.o.rotation.y = p.yaw; } }
  return { all, make, become, pose, clip, kinds };
}

export async function crowd({ scene, world, RAPIER, loader, AX, road, doors, seats, chats, solid, drops, cars, light, many, rnd }) {
  const { all, make, become, pose, clip, kinds } = await cast({ scene, loader, rnd, bodyOf: () => { const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -20, 0)); world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.26).setFriction(0.3), body); return body; } });
  const pick = (p, n) => Math.floor(rnd(p.seed++, p.i, 5) * n);

  // ---- where to: from corner to corner, up a street and back, or to a door
  const nook = (sx, sz) => [AX + sx * SIDE, AX + sz * SIDE], ok = doors.filter(d => d.x > AX - 11 && d.z < AX || d.z > AX - 11 && d.x < AX);
  function route(p) {
    const c = p.corner, r = rnd(p.seed++, p.i, 2); p.go = [];
    if (r < 0.42) { const n = [...c]; n[pick(p, 2)] *= -1; const across = n[0] !== c[0] ? 0 : 1; p.go.push({ p: nook(...c) }, { p: nook(...n), cross: across }); p.corner = n; return; }
    const near = ok.filter(() => c[0] < 0 && c[1] < 0); if (near.length && r < 0.68) { const d = near[pick(p, near.length)], ns = d.x > AX - 11, line = AX - SIDE, on = ns ? [line, d.z] : [d.x, line], into = ns ? [d.x - 2.75, d.z] : [d.x, d.z - 2.75]; p.go.push({ p: nook(...c) }, { p: on }, { p: into, door: 1 }, { p: into, inside: 6 + rnd(p.seed++, 4) * 14 }, { p: on, out: 1 }, { p: nook(...c) }); return; }
    const a = pick(p, 2), far = 14 + rnd(p.seed++, p.i, 9) * LONG, e = nook(...c); e[a] = AX + c[a] * far; p.go.push({ p: nook(...c) }, { p: e }, { p: nook(...c) }); }
  const free = (p, x, z) => all.every(q => q === p || !q.o.visible || Math.hypot(q.x - x, q.z - z) > 0.7) && solid.every(([a, b, r]) => Math.hypot(a - x, b - z) > r + 0.3);

  for (const [x, z, yaw] of seats) { if (all.length >= many * 0.3) break; const p = make(all.length); Object.assign(p, { x, z, yaw, fixed: 1, now: 'sit', was: 'sit', y: 0.15 }); }
  for (const [x, z, yaw] of chats) { if (all.length >= many * 0.46) break; const p = make(all.length); Object.assign(p, { x, z, yaw, fixed: 1 }); solid.push([x, z, 0.25]); }
  while (all.length < many) { const p = make(all.length); p.corner = [pick(p, 3) ? -1 : 1, pick(p, 3) ? -1 : 1]; route(p); for (let n = 0; n < 60; n++) { const a = pick(p, 2), e = nook(...p.corner); e[a] = AX + p.corner[a] * (SIDE + 1 + rnd(p.seed++, n) * 42); e[1 - a] += (rnd(p.seed++, n, 4) - 0.5) * 0.5; if (free(p, ...e)) { [p.x, p.z] = e; p.go = [{ p: nook(...p.corner) }]; break; } } }

  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), maySet = (way, t) => way === 0 ? t > 20.3 || t < 0.8 : t > 9.3 && t < 11.2;   // long enough to get over before the cars go
  const busy = [0, 0];   // how many are out on each road
  function step(dt) {
    const t = light(); busy[0] = busy[1] = 0; for (const p of all) if (p.go[0]?.ok && Math.min(Math.abs(p.x - AX), Math.abs(p.z - AX)) < road + 0.1) busy[p.go[0].cross]++;
    for (const p of all) {
      if (p.fixed) continue; let s = p.go[0]; if (!s) { route(p); s = p.go[0]; }
      if (s.inside) { p.o.visible = false; if ((s.inside -= dt) < 0) { p.go.shift(); p.o.visible = true; } p.body.setNextKinematicTranslation({ x: p.x, y: -20, z: p.z }); continue; }
      const dx = s.p[0] - p.x, dz = s.p[1] - p.z, d = Math.hypot(dx, dz), inWay = Math.min(Math.abs(p.x - AX), Math.abs(p.z - AX)) < road;
      let want = 1, face = Math.atan2(dx, dz); if (s.cross != null && !s.ok) { if (maySet(s.cross, t)) { s.ok = 1; } else want = 0; }
      const pace = s.cross != null ? 'walk' : p.pace, c = clip[p.K.sex + pace], stride = c.step * p.K.k * p.size, v = stride / c.secs * (0.94 + rnd(p.i, 6) * 0.14) * (s.cross != null ? 1.2 : 1); let push = 0;
      if (want) { const ux = dx / (d || 1), uz = dz / (d || 1), sight = (x, z, r, vx = 0, vz = 0) => { const rx = x - p.x, rz = z - p.z, a = rx * ux + rz * uz, b = rx * uz - rz * ux, w = r + 0.32; if (a < -0.25 || a > 2.4 || a > d + 0.3 || Math.abs(b) > w) return; const same = vx * ux + vz * uz > 0.3; if (same && a < 0.9 && a > 0) want = Math.min(want, 0.75); push += (b > 0.03 ? -1 : b < -0.03 ? 1 : -1) * (1 - Math.abs(b) / w + 0.25) * (1.25 - Math.max(0, a) / 2.4) * (same ? 0.4 : 1.5); };
        for (const [x, z, r] of solid) if (Math.abs(x - p.x) < 4 && Math.abs(z - p.z) < 4) sight(x, z, r); for (const q of all) if (q !== p && q.o.visible && !q.fixed && Math.abs(q.x - p.x) < 3 && Math.abs(q.z - p.z) < 3) sight(q.x, q.z, 0.27, Math.sin(q.yaw) * q.speed, Math.cos(q.yaw) * q.speed); for (const b of drops) { const q = b.b.translation(); if (q.y < 2 && Math.abs(q.x - p.x) < 4 && Math.abs(q.z - p.z) < 4) sight(q.x, q.z, 0.72); }
        face += Math.max(-1.15, Math.min(1.15, push)); }
      if (want && inWay) for (const q of cars) { const a = q.b.translation(); if (q.speed > 1.5 && Math.hypot(a.x + Math.sign(q.way ? q.dir : 0) * 3 - p.x, a.z + Math.sign(q.way ? 0 : q.dir) * 3 - p.z) < 3) want = 0; }
      const turn = wrap(face - p.yaw); if (want || Math.abs(turn) > 0.5) p.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn * Math.min(1, dt * 7))); const slow = Math.abs(turn) > 1.2 ? 0.25 : 1; p.speed += (v * want * slow - p.speed) * Math.min(1, dt * 6);
      let nx = p.x + Math.sin(p.yaw) * p.speed * dt, nz = p.z + Math.cos(p.yaw) * p.speed * dt; for (const q of all) if (q !== p && q.o.visible) { const e = Math.hypot(nx - q.x, nz - q.z); if (e < 0.42 && e > 1e-4) { nx += (nx - q.x) / e * (0.42 - e) * 0.5; nz += (nz - q.z) / e * (0.42 - e) * 0.5; } } for (const [x, z, r] of solid) { const e = Math.hypot(nx - x, nz - z), w = r + 0.2; if (e < w && e > 1e-4) { nx = x + (nx - x) / e * w; nz = z + (nz - z) / e * w; } } if (!s.door && !s.out) { const ox = nx - AX, oz = nz - AX; if (Math.abs(ox) < Math.abs(oz) ? Math.abs(ox) > 9.35 : Math.abs(oz) > 9.35) { if (Math.abs(ox) < Math.abs(oz)) nx = AX + Math.sign(ox) * 9.35; else nz = AX + Math.sign(oz) * 9.35; } }
      const went = Math.hypot(nx - p.x, nz - p.z); p.x = nx; p.z = nz; const step_ = Math.min(Math.abs(p.x - AX), Math.abs(p.z - AX)) < road - 0.05 ? 0 : 0.15; p.y += (step_ - p.y) * Math.min(1, dt * 9);
      become(p, p.speed > 0.22 ? pace : p.speed < 0.12 ? 'stand' : p.now); if (p.now !== 'stand') p.at += went / stride;
      p.stuck = want && went < v * dt * 0.2 ? p.stuck + dt : 0; if (p.stuck > 4) { p.stuck = 0; if (s.cross == null && !s.door && !s.out) { p.go = [{ p: nook(...p.corner) }]; p.yaw += 2; } }
      if (d < (s.door ? 0.25 : 0.55)) p.go.shift(); p.body.setNextKinematicTranslation({ x: p.x, y: p.y + 0.83, z: p.z });
    } }
  for (const p of all) p.body.setTranslation({ x: p.x, y: p.y + 0.83, z: p.z }, true); pose(0);
  return { all, busy, step, pose, clip, kinds };
}
