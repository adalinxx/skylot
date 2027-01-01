// The hands-on city: what index.html opens. No buttons and no panels: you are a person
// in the street. One rule: tap a thing to go to it, tap its amber tag to act on it.
//   your own lot: take a block, hammer or brush from the cloth and use it on the lot;
//   tap the handle for a floor, the price tag to set a price, the door to say where it leads
// The city is kept in this browser (see "kept" below); &fresh is a blank one that is not kept.
// It sits on index.html's rules and drawing (one shared script scope) and only
// replaces how you act. Offline: your device's work pays for each act (here a timer,
// WORK_PER_SEC), after any coin you have earned by selling.
//
// The economy is three rules:
//   1. Owners choose: a lot is not for sale until its owner puts a price on it; then anyone may buy at it.
//   2. Neighbours share the gain: when a lot sells for more than its owner put in, SHARE of
//      the gain goes to the rest of its block, by what has been built on each lot.
//   3. Building makes land cheaper: opening a block costs its nine lots' price, times the land
//      in the block it grows from, over what has been built there, and at most what founding a city costs.
// Simulated buyers stand in for other people, for testing only; &alone leaves them out.
if (PLAYING) window.PLAY = (() => {
  const WORK_PER_SEC = 10;       // placeholder: coin of work per second. Real devices will differ.
  const NEAR = 0.4;              // tiles from a door at which it opens
  // The one rule of the controls: tap a thing to go to it; tap its amber tag to act on it.
  const SHARE = 0.25;            // of a lot's gain, what goes to the rest of its block when it sells
  const P = { trail: [], page: 0, tags: [], pick: null, land: null, cur: null, tool: 'block', size: 2, scratch: null, coin: 0, news: null, view: null, walkZ: narrow() ? 1.83 : 2.18, close: null, press: null, grip: null, jobs: [], line: null, inside: null, near: null, pen: 5, pots: [], hot: null,
    did: { walk: false, claim: false, paint: false, raise: false, door: false, price: false, visit: false } };
  const me = state.me, FONT = 'ui-sans-serif, system-ui, -apple-system, sans-serif', AMBER = '#ffb84a';
  const blockId = l => Math.floor(l.x / CFG.streetEvery) + ',' + Math.floor(l.y / CFG.streetEvery);
  const mine = l => l.owner === 'you', free = l => !l.owner && l.open && !l.pending && !l.job;
  const host = u => { try { return new URL(u).hostname; } catch (_) { return ''; } };
  const doorLink = l => l.floors && !isHidden(l.owner) ? l.door || '' : '';

  // ---- the city it starts as: four blocks, 36 lots, three of them real projects with a door
  CFG.dayLengthSec = 480; state.dayT = +(new URLSearchParams(location.search).get('t') || (SAVED && SAVED.t) || 0.2) * CFG.dayLengthSec;   // eight minutes from one morning to the next
  state.grinding = false; state.coin = 0;
  for (const l of state.lots.values()) l.open = CITY.has(blockId(l));
  CFG.neighborFloorBonus = 0;   // land is priced by where it is; what neighbours build shows in what people pay
  const floorsCost = (l, n) => { if (COUNTRY) return spentOn(l.floors + n) - spentOn(l.floors); let s = 0; for (let i = 0; i < n; i++) s += floorCostAt(l.floors + i); return s; };   // the first floor costs too
  const spentOn = f => f < 2 ? 0 : 14 * (2 ** (f - 1) - 1);   // in a shared country the first floor is free
  const settle = (dx, dy, name, door, floors, style, color, pattern) => {
    const l = lot(MID + dx, MID + dy), id = name.toLowerCase(); RIVAL[id] = { name, color, icon: '', art: '' }; state.rivals.push({ id, coin: 0 });
    Object.assign(l, { owner: id, floors, df: floors, style, sign: { text: name, icon: '', color, art: '' }, name, door, lights: lightsFrom(pattern, 'still', floors - 1) });
    l.built = floorsCost({ floors: 0 }, floors); l.put = lotPrice(l) + l.built; l.ask = 0;
  };
  settle(-1, -1, 'Lattice', 'https://lattice.build/', 7, 'glass', '#7cc4f2', 'ice');
  settle(1, -1, 'Riposte', 'https://riposte.page/', 4, 'stone', '#ef7fb4', 'sunset');
  settle(-1, 1, 'Moniker', 'https://app.moniker.bio/', 3, 'brick', '#9fd85b', 'aurora');
  state.you.brand = { text: '', icon: '', color: '#f2b45a', art: '' };
  standAt(me, MID, MID + 2, { x: MID - 1, y: MID + 2 }); me.idle = true; me.sp = 1.5; staticSig = '';

  // ---- what the panels, boards and adverts did is not here
  for (const f of ['renderPanel', 'renderHud', 'renderBoard', 'renderGoals', 'drawRanks', 'drawFresh', 'drawTooltip', 'drawActSign', 'drawPlazaScreen', 'drawPlazaPylons', 'drawBlimp', 'drawPlanes', 'drawRunway', 'drawTaxiAds', 'stepPlanes', 'stepEvents', 'pendingLabel']) window[f] = () => {};
  window.drawBoards = () => { CTL.mktBox = CTL.flyBox = CTL.fwBox = CTL.hangar = null; };
  window.primaryAct = window.pickTaxi = window.pickSpecial = () => null;
  // Light is what you have not seen: a beam stands over each door you have yet to go through.
  P.seen = new Set(); const fresh = l => !!doorLink(l) && !mine(l) && !P.seen.has(l.door);
  window.beaconSet = () => new Set([...state.lots.values()].filter(fresh));
  document.body.classList.remove('sel', 'more'); document.body.classList.add('play');
  document.head.insertAdjacentHTML('beforeend', `<style>
    body.play :is(.hud, #side, #purse, #toastBox, .hint) { display: none !important; }
    #line { position: fixed; z-index: 9; width: min(300px, calc(100vw - 24px)); font-size: 16px; text-align: center; background: rgba(250,250,252,.97); color: #14171e; border-radius: 18px; padding: 9px 16px; box-shadow: 0 8px 30px rgba(0,0,0,.35); }
    #line[hidden] { display: none; } #line::placeholder { color: #6b7280; }
    #tell { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }</style>`);
  document.body.insertAdjacentHTML('beforeend', '<input id="line" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" hidden><div id="tell" role="status" aria-live="polite"></div>');
  const line = $('line'), tell = t => { if ($('tell').textContent !== t) $('tell').textContent = t; };
  cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.style.outline = 'none';
  cv.setAttribute('aria-label', 'Skylot, a city you walk through. Arrow keys walk. Enter acts on what is beside you. Shift Enter writes on your door. T talks.');

  // ---- doors: on a side you can see, facing a street where there is one
  function doorOn(l, any = VIEW) {   // `any`: whichever way you look
    const seen = (any ? [DIRS[2], DIRS[0], DIRS[3], DIRS[1]] : DIRS).map(d => ({ d, s: step({ x: 0, y: 0 }, d[0], d[1]) })).filter(o => any || o.s.y > 0), st = o => inGrid(l.x + o.d[0], l.y + o.d[1]) && isStreet(l.x + o.d[0], l.y + o.d[1]);
    const w = doorOf(l), d0 = w ? [Math.sign(w.x - l.x), Math.sign(w.y - l.y)] : [0, 1];
    const o = seen.find(st) || (!w || w.via) && seen.find(o => grassy(l.x + o.d[0], l.y + o.d[1])) || seen.find(o => o.d[0] * d0[0] + o.d[1] * d0[1] === 0) || seen[0];
    return { d: o.d, d0, right: o.s.x > 0, street: st(o), at: { x: l.x + o.d[0] * 0.5, y: l.y + o.d[1] * 0.5 } };
  }
  // In real light a door stays on the wall it is in: the view comes round to it when you go up to it.
  const LOOKS = [[1, 1], [-1, 1], [-1, -1], [1, -1]], facing = (l, r = ROT) => { const { d } = doorOn(l), v = LOOKS[r]; return d[0] * v[0] + d[1] * v[1] > 0; };
  function doorQuad(l, p = iso(l.x, l.y)) {
    if (VIEW) { const o = doorOn(l), [x, y] = o.d, at = (u, h) => iso(l.x + x * 0.4 - y * u, l.y + y * 0.4 + x * u, h), a = at(-0.1, 0); return { ...o, a, b: at(0.1, 0), H: a.y - at(-0.1, 0.84).y }; }
    const o = doorOn(l), w = TW() * 0.78, h = TH() * 0.78, B = { x: p.x, y: p.y + h };
    const P0 = o.right ? B : { x: p.x - w, y: p.y }, P1 = o.right ? { x: p.x + w, y: p.y } : B;
    return { ...o, a: lerpP(P0, P1, 0.36), b: lerpP(P0, P1, 0.64), H: CFG.floorPx * cam.z * 0.84 };
  }
  const doorBox = l => { if (VIEW && !facing(l)) { const p = iso(l.x, l.y); return { x: p.x, y: p.y, w: 0, h: 0 }; } const q = doorQuad(l), pad = 10, x = Math.min(q.a.x, q.b.x) - pad, y = Math.min(q.a.y, q.b.y) - q.H - pad; return { x, y, w: Math.abs(q.b.x - q.a.x) + pad * 2, h: Math.abs(q.b.y - q.a.y) + q.H + pad * 2 }; };
  const myPos = () => curioPos(me), nearDoor = l => { if (me.off) return false; const m = myPos(), a = doorOn(l).at, w = doorOf(l); return Math.hypot(m.x - a.x, m.y - a.y) < NEAR || !!(w && w.via && m.x === me.fx && Math.hypot(m.x - w.x, m.y - w.y) < 0.8); };
  function drawDoor(l, p) {
    if (!l.floors || l.df < 1) return;
    const q = doorQuad(l, p), { a, b, H } = q, link = doorLink(l), k = l.swing || 0, col = hex(signOf(l) ? signOf(l).color : '#8c93a3'), z = cam.z;
    const quad = (u0, u1, h, c) => { const m = lerpP(a, b, u0), n = lerpP(a, b, u1); poly([m, n, up(n, h), up(m, h)]); ctx.fillStyle = c; ctx.fill(); };
    quad(-0.12, 1.12, H * 1.08, L([34, 36, 44]));
    if (link) {   // light inside, spilling onto the step as the door swings
      quad(0, 1, H, fresh(l) || k > 0.05 ? `rgb(255,${222 - 30 * k | 0},${150 - 40 * k | 0})` : L([92, 98, 116]));
      const s = step({ x: 0, y: 0 }, q.d[0] * 0.3, q.d[1] * 0.3); ctx.globalAlpha = (fresh(l) ? 0.35 : 0) + 0.4 * k;
      poly([a, b, { x: b.x + s.x * 1.1, y: b.y + s.y }, { x: a.x + s.x * 0.9, y: a.y + s.y }]); ctx.fillStyle = '#ffd98a'; ctx.fill(); ctx.globalAlpha = 1;
    }
    quad(0, link ? 0.92 - 0.74 * k : 1, H, L(col, 0.7));
    if (k < 0.5) { const n = up(lerpP(a, b, 0.76), H * 0.45); ctx.beginPath(); ctx.arc(n.x, n.y, Math.max(1, 0.8 * z), 0, 7); ctx.fillStyle = '#ffe9b0'; ctx.fill(); }
  }
  const street0 = window.drawStreetLife; window.drawStreetLife = (l, p) => { drawDoor(l, p); street0(l, p); };

  // ---- a stake on ground anyone may claim, and names on roofs
  window.drawSaleSign = l => {
    if (l.job) return; const p = iso(l.x, l.y), z = cam.z; if (!onScreen(p, 40)) return;
    const m = myPos(), near = P.pick === l || Math.hypot(m.x - l.x, m.y - l.y) < 3.2; if (VIEW && !near) return;   // plain when you are by it, faint from afar
    const w = [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]].map(([a, b]) => step(p, a, b));
    ctx.setLineDash([3 * z, 3 * z]); ctx.strokeStyle = near ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.2)'; ctx.lineWidth = Math.max(1, 0.8 * z); poly(w); ctx.stroke(); ctx.setLineDash([]);
    if (near && !VIEW) for (const q of w) { ctx.fillStyle = L([214, 190, 150]); ctx.fillRect(q.x - 0.9 * z, q.y - 5 * z, 1.8 * z, 5.5 * z); }
  };
  window.drawSigns = () => {
    const boxes = []; P.names = [];
    for (const l of [...state.lots.values()].filter(l => l.name && l.df > 0.5 && !(l.veil > 0.3) && !isHidden(l.owner)).sort((a, b) => b.floors - a.floors)) {
      const p = iso(l.x, l.y, l.df), y0 = p.y - TH() * 0.35, s = Math.max(11, Math.min(20, 9 * cam.z)); if (!onScreen({ x: p.x, y: y0 }, 90)) continue;
      ctx.font = `700 ${s}px ${FONT}`; const w = ctx.measureText(l.name).width + s * 1.4, h = s * 1.75, b = { x: p.x - w / 2, y: y0 - h - 5 * cam.z, w, h };
      if (boxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)) continue; boxes.push(b); P.names.push({ l, ...b });
      const col = signOf(l) ? signOf(l).color : AMBER; ctx.strokeStyle = 'rgba(30,34,44,.9)'; ctx.lineWidth = 1.5;
      for (const k of [-0.25, 0.25]) line2(p.x + w * k, b.y + h, y0 + 3);
      ctx.fillStyle = 'rgba(12,14,22,.94)'; roundRect(b.x, b.y, w, h, 4); ctx.fill(); ctx.strokeStyle = col; ctx.stroke();
      ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l.name, p.x, b.y + h / 2 + 0.5);
    }
  };
  const line2 = (x, y0, y1) => { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); };

  // ---- expansions: land leads on to land, on a coordinate grid. The two main streets are the axes and
  // cross at the middle of the city, so every block has an address: E2 S1 is second east, first south.
  // The first city leads out in eight directions; every block opened after it leads on in four, north,
  // south, east and west. Whoever holds ground in a block may pay to open the next. They get its nine
  // lots, at the price nine lots cost anyone, to keep or sell. It opens green: roads are laid by whoever wants one.
  const EVERY = CFG.streetEvery, B = (N - 1) / EVERY, nums = b => b.split(',').map(Number), ROUND = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => [x, y])).filter(([x, y]) => x || y);
  const FIRST = new Set(CITY), leads = b => { const [x, y] = nums(b); return (FIRST.has(b) ? ROUND : DIRS).map(([dx, dy]) => [x + dx, y + dy]).filter(([a, c]) => a >= 0 && c >= 0 && a < B && c < B).map(v => v.join()); };
  const address = b => nums(b).map((v, i) => { const n = v - B / 2; return (i ? 'NS' : 'WE')[+(n >= 0)] + (n >= 0 ? n + 1 : -n); }).join(' ');
  const lotsIn = b => { const [x, y] = nums(b), a = []; for (let i = 1; i < EVERY; i++) for (let k = 1; k < EVERY; k++) a.push(lot(x * EVERY + i, y * EVERY + k)); return a; }, midOf = b => { const [x, y] = nums(b); return lot(x * EVERY + 2, y * EVERY + 2); };
  const forSale = () => [...new Set([...CITY].flatMap(leads))].filter(wildLand);
  const holds = n => lotsIn(n).some(l => mine(l) && !l.pending), linksTo = b => ROUND.map(([dx, dy]) => { const [x, y] = nums(b); return (x + dx) + ',' + (y + dy); }).filter(n => CITY.has(n) && leads(n).includes(b));
  const canOpen = b => COUNTRY ? !!opening(b) : linksTo(b).some(holds);
  // ---- cities: each has a map of its own, and you see one at a time. A road's end leads to another: its
  // sign says which. Write a name nobody has used and you can found a city there, for nine lots' price.
  let HERE = 'Skylot', CEN = { x: MID, y: MID }, WORLD = {}; const EXITS = new Map(), FOUND = 525, EXIT = /^[\p{L}\p{N}][\p{L}\p{N} '.-]{0,19}$/u;
  window.lotPrice = l => { const d = Math.min(1, Math.hypot(l.x - CEN.x, l.y - CEN.y) / Math.hypot(8, 8)); return Math.round(CFG.lotBasePrice * (1 + CFG.centerWeight * (1 - d) ** 1.5) * (facesMain(l) ? CFG.mainStreetBonus : 1)); };
  const landOf = b => lotsIn(b).reduce((n, l) => n + lotPrice(l), 0), wildLand = b => !CITY.has(b) && !lotsIn(b).some(l => l.job);
  let endsFor = -1, ENDS = [];
  function roadEnds() {   // where a road stops, and which way it was going
    if (endsFor === streets.length) return ENDS; endsFor = streets.length; ENDS = [];
    for (const [x, y] of streets) { if (!isCross(x, y)) continue; const on = DIRS.filter(([a, b]) => isStreet(x + a, y + b)); if (on.length === 1 || EXITS.has(key(x, y))) ENDS.push({ k: key(x, y), x, y, dx: on.length ? -on[0][0] : 1, dy: on.length ? -on[0][1] : 0 }); }
    return ENDS;
  }
  const endAt = (x, y) => roadEnds().find(e => e.x === x && e.y === y), nearEnd = () => { const m = myPos(); return roadEnds().find(e => Math.hypot(e.x - m.x, e.y - m.y) < 0.65); };
  const cityNamed = t => [HERE, ...Object.keys(WORLD)].find(n => n.toLowerCase() === t.toLowerCase());
  // A city as it is founded: nine lots, and the road you came by.
  const newCity = from => { const b = B / 2 + ',' + B / 2, roads = []; for (let x = MID - EVERY; x <= MID + EVERY; x++) roads.push(x * N + MID);
    return { city: [b], first: [b], cen: { x: MID + 2, y: MID + 2 }, roads, lots: lotsIn(b).map(l => ({ x: l.x, y: l.y, owner: 'you', put: Math.round(FOUND / 9) })), jobs: [], exits: [[key(MID - EVERY, MID), from]], me: [MID - EVERY, MID] }; };
  function tapEnd(e) { P.exit = e.k; walkGround(e.x, e.y); follow(); P.did.walk = true; }
  function go(k, to = EXITS.get(k)) { const [x, y] = nums(k); P.going = { k, to, t: now() }; P.exit = null; walkGround(x, y); follow(); }
  function foundCity(k, name) { if (waiting()) return; const [x, y] = nums(k), l = [...state.lots.values()].filter(q => !q.job && !q.pending).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; work(l, 'city', 1); Object.assign(l.job, { k, name, need: FOUND, all: FOUND }); P.last = P.wish = null; P.did.found = true; SFX.coin(); tell(`Founding ${name} for ${secsText(FOUND)}.`); }
  // What you can do at a road's end: go where it leads, or say where.
  function atEnd(e) {
    const to = EXITS.get(e.k), w = P.wish && P.wish.k === e.k && P.wish;
    if (to) return [`Go to ${to}`, () => go(e.k)]; if (!w) return ['Write where this road leads', () => openLine('exit', e)];
    if (w.known === null) return [`Looking for ${w.name}…`, () => {}];
    if (w.known) return laidByMe(e.k) ? [`Put up a sign to ${w.name}`, () => signRoad(e.k, w.name)] : [`Go to ${w.name}`, () => go(e.k, w.name)];
    return [`Found ${w.name} · ${secsText(COUNTRY ? FOUND + 18 : FOUND)}`, () => foundCity(e.k, w.name)];
  }
  function board(x, y, k, name, small) {   // a road sign on two posts
    ctx.font = `800 ${15 * k}px ${FONT}`; const w = ctx.measureText(name).width + 22 * k, h = 27 * k, t = y - h - 17 * k, a = x - w / 2;
    ctx.fillStyle = 'rgba(16,18,24,.22)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.5, 4 * k, 0, 0, 7); ctx.fill(); ctx.fillStyle = small ? '#7a5a3c' : '#5d6470'; for (const d of [-0.3, 0.3]) ctx.fillRect(x + w * d - 1.6 * k, t + h - 1, 3.2 * k, 18 * k);
    ctx.fillStyle = small ? '#b98a5c' : '#12704a'; roundRect(a, t, w, h, 5 * k); ctx.fill(); ctx.strokeStyle = small ? 'rgba(70,44,22,.55)' : '#f5f6f8'; ctx.lineWidth = 1.7 * k; roundRect(a + 2.2 * k, t + 2.2 * k, w - 4.4 * k, h - 4.4 * k, 3.4 * k); ctx.stroke();
    ctx.fillStyle = small ? '#3a2412' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, x, t + h / 2 + 0.5); return { x: a - 6, y: t - 6, w: w + 12, h: h + 18 * k + 10 };
  }
  function drawEnds() {
    P.signs = []; if (cam.z < 0.5) return; const k = Math.max(0.8, Math.min(1.35, cam.z * 0.52));
    for (const e of roadEnds()) { const x = e.x + e.dx * 0.35 - e.dy * 0.85, y = e.y + e.dy * 0.35 + e.dx * 0.85, p = iso(x, y); if (!onScreen(p, 120) || VIEW && !VIEW.clear(x, y)) continue; const to = EXITS.get(e.k), s = iso(e.x + e.dx, e.y + e.dy), o = iso(e.x, e.y);
      P.signs.push({ e, ...board(p.x, p.y, to ? k : k * 0.8, to ? (s.x < o.x ? '← ' + to : to + ' →') : '?', !to) }); }
  }
  // Between cities: the name of the next one, and nothing else of it until you are there.
  const trip = document.createElement('div'); trip.id = 'trip'; trip.setAttribute('aria-hidden', 'true'); trip.style.cssText = 'position:fixed;inset:0;z-index:60;overflow:hidden;opacity:0;pointer-events:none;transition:opacity .4s ease';
  function drawTrip(to) {   // the road there, in the light and colours of the place it leads to
    const s = climate(to), c = { spring: ['#7cc0f0', '#e4f3ee', '#6fae7c', '#83bd72'], summer: ['#6db4ee', '#fdf0cf', '#8aa85a', '#a3bb60'], autumn: ['#8fa9d8', '#ffd9ad', '#b0804a', '#c79a56'], winter: ['#a9c3e2', '#f3f1f7', '#b9c9da', '#e8eef5'] }[s], w = Math.max(190, to.length * 27 + 70), tree = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-4" y="-14" width="8" height="16" fill="#6b4a34"/>` + (s === 'winter' || x % 3 ? `<path d="M0-92 28-14H-28Z" fill="${s === 'winter' ? '#3f7668' : s === 'autumn' ? '#a8612f' : '#3f7d58'}"/>` + (s === 'winter' ? '<path d="M0-92 13-56 5-61 0-54-6-61-13-56Z" fill="#fff"/>' : '') : `<circle cy="-42" r="31" fill="${s === 'autumn' ? '#d98a3a' : '#4d9a5c'}"/>`) + '</g>';
    trip.innerHTML = `<style>#trip svg{width:100%;height:100%;display:block}#trip .d{transform-origin:600px 420px;animation:trip-d 1.2s cubic-bezier(.7,0,1,.6) infinite}#trip .s{transform-origin:600px 420px;animation:trip-s 1.5s cubic-bezier(.3,.1,.3,1) both}@keyframes trip-d{from{transform:scale(.02)}to{transform:scale(1.6)}}@keyframes trip-s{from{transform:scale(.35)}to{transform:scale(1)}}@media (prefers-reduced-motion:reduce){#trip .d,#trip .s{animation:none}}</style>
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="tripsky" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs>
      <rect width="1200" height="430" fill="url(#tripsky)"/><circle cx="820" cy="330" r="46" fill="#fff6d8" opacity=".9"/><path d="M0 420V340Q170 270 330 350T640 345 930 320 1200 360V420Z" fill="${c[2]}" opacity=".65"/><path d="M0 425V385Q240 330 470 392T900 380 1200 400V425Z" fill="${c[2]}"/><rect y="418" width="1200" height="382" fill="${c[3]}"/>
      <path d="M592 420H608L1010 800H190Z" fill="#454b59"/><path d="M592 420 190 800H226L594 420ZM608 420 1010 800H974L606 420Z" fill="#eef0f3"/>${[0, 1, 2, 3].map(i => `<path class="d" style="animation-delay:${-i * 0.3}s" d="M588 640H612L618 740H582Z" fill="#ffd36b"/>`).join('')}
      ${[[90, 560, 1.7], [270, 490, 1], [400, 450, .6], [805, 452, .62], [930, 492, 1.05], [1110, 565, 1.8]].map(a => tree(...a)).join('')}
      <g class="s"><rect x="${600 - w * .36}" y="300" width="9" height="140" fill="#5d6470"/><rect x="${591 + w * .36}" y="300" width="9" height="140" fill="#5d6470"/><rect x="${600 - w / 2}" y="212" width="${w}" height="96" rx="12" fill="#12704a"/><rect x="${606 - w / 2}" y="218" width="${w - 12}" height="84" rx="8" fill="none" stroke="#fff" stroke-width="4"/><text x="600" y="278" text-anchor="middle" fill="#fff" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="800" font-size="50" letter-spacing="-1"></text></g></svg>`;
    trip.querySelector('text').textContent = to;
  }
  document.body.append(trip);
  // A country starts with no city. Its first is founded where its name stands: tap the sign, and it is yours.
  function firstCity(to) {
    if (trip.querySelector('.b')) return; drawTrip(to); trip.style.pointerEvents = 'auto'; trip.removeAttribute('aria-hidden');
    const s = trip.querySelector('.s'), offer = `Tap to found it · ${FOUND + 18} coin`; let busy = false; s.style.cursor = 'pointer'; s.setAttribute('role', 'button'); s.setAttribute('tabindex', '0');
    s.insertAdjacentHTML('beforeend', '<g class="b" font-family="ui-sans-serif,system-ui,sans-serif" text-anchor="middle"><rect x="410" y="316" width="380" height="96" rx="10" fill="#f5f6f8"/><text x="600" y="356" fill="#14171e" font-size="25" font-weight="800"></text><text x="600" y="390" fill="#14171e" font-size="21" font-weight="600"></text></g>');
    const put = (a, b) => { [...s.querySelectorAll('.b text')].forEach((t, i) => { t.textContent = [a, b][i]; }); s.setAttribute('aria-label', `${to}. ${a}. ${b}`); tell(`${a}. ${b}`); };
    const go = async () => {
      if (busy) return; busy = true;
      try {
        if (!LINK.me) { put('Signing in', 'In Selfhold’s window'); await LINK.connect(); put('You are signed in', offer); busy = false; return; }
        put(`Founding ${to}`, 'Say yes in Selfhold’s window'); const r = await LINK.act(slugOf(to), c => { if (c) throw new Error('Someone has just founded it'); return LINK.C.found(slugOf(to), LINK.me, [{ way: 'h', x: 8, y: 8 }]); });
        if (r.ok) { put('It is yours', 'On the way in'); return; } put(...sayTwo(r.text));   // the next look finds it, and goes in
      } catch (e) { put(...sayTwo(e.message)); } busy = false;
    };
    const sayTwo = t => { const i = t.length > 30 ? t.lastIndexOf(' ', 30) : -1, [a, b] = i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [t, 'Tap to try again']; return [a, b.length > 36 ? b.slice(0, 35) + '…' : b]; };   // the board holds two short lines
    put('Nobody lives here yet', offer); s.addEventListener('click', go); s.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  }
  const builtIn = b => lotsIn(b).reduce((n, l) => n + (l.built || 0), 0);
  const growsFrom = b => { const k = n => landOf(n) / (builtIn(n) || 1e-9); return linksTo(b).filter(holds).sort((m, n) => k(m) - k(n))[0]; };   // whichever block of yours makes it cheapest
  function landPrice(b) {   // never more than founding a city, or people would leave rather than build
    if (COUNTRY) { const w = opening(b); return w ? Number(w.cost) : Infinity; } const n = growsFrom(b); return n ? Math.max(1, Math.round(Math.min(FOUND, landOf(b) * landOf(n) / (builtIn(n) || 1e-9)))) : Infinity;
  }
  const landAt = l => { const b = l && blockId(l); return b && forSale().includes(b) ? b : null; };
  const jobAt = l => l && (l.job ? l : (m => m.job && m.job.kind === 'land' ? m : null)(midOf(blockId(l))));
  function buyLand(b) { if (waiting()) return; if (!canOpen(b)) { tell('Only someone who holds land beside this can open it.'); return; } const l = midOf(b), c = landPrice(b); l.job = { kind: 'land', b, n: 1, done: 0, need: c, all: c, spent: 0, t: now() }; P.jobs.push(l); P.did.claim = true; SFX.coin(); tell(`Your device is working for this land: nine lots, about ${secsText(c)}.`); }
  function openLand(b, paid) {
    growCity(b); let ok = true; for (const l of lotsIn(b)) { l.open = true; state.coin = lotPrice(l); ok = claimLot(l, 'you') && ok; l.built = 0; l.put = Math.round(paid / 9); if (l.pending) l.pending.until = state.time; } SFX.build(); return ok; }
  // Tap work in progress to stop it. Floors already finished stay.
  function stopWork(l) { if (COUNTRY || !l.job || now() - l.job.t < 600) return; P.coin += l.job.coin || 0; l.job = null; P.jobs.splice(P.jobs.indexOf(l), 1); tell('Stopped.'); }
  function drawLand() {
    if (cam.z < 0.5) return;
    const m0 = myPos(), h = P.hot && !P.grip && pick(P.hot.x, P.hot.y), over = h && lot(...h) ? blockId(lot(...h)) : '';
    const next = forSale().filter(canOpen).map(b => ({ b, d: Math.hypot(midOf(b).x - m0.x, midOf(b).y - m0.y) })).sort((a, b) => a.d - b.d)[0];
    for (const b of forSale()) { const m = midOf(b), p = iso(m.x, m.y); if (!onScreen(p, 200)) continue; const can = canOpen(b); if (!can && b !== over || VIEW && !VIEW.clear(m.x, m.y)) continue; const near = b === over || !over && next && next.b === b && next.d < 5.5 && !P.exit && !P.jobs.length;   // up close the sign says what it is; from afar it is a tag
      if (!VIEW || !can) { ctx.setLineDash([7, 6]); ctx.strokeStyle = can ? 'rgba(255,184,74,.9)' : 'rgba(255,255,255,.3)'; ctx.lineWidth = can ? 2 : 1.5; poly(plot(m.x, m.y, 2.9)); ctx.stroke(); ctx.setLineDash([]); }
      if (near) signBoard(p, Math.max(1.25, Math.min(1.7, cam.z * 0.75)), address(b), can ? String(landPrice(b)) : '9 lots', can ? 'coin · 9 lots' : 'own beside it', can ? '#2fc98b' : '#8c93a3', 0); else signBoard(p, 0.9, '', '', '', can ? '#2fc98b' : '#8c93a3', 0); }
  }

  // ---- walking: along the streets where there are any, and over the grass everywhere else
  const grassy = (x, y) => { if (!inGrid(x, y) || isStreet(x, y)) return false; const l = lot(x, y); return !l || !l.floors && !(natureOf(l) === 'pond' && !painted(l)); };
  // From a tile over grass to where `end` says stop, by whichever way scores least. Straightened: people cut corners.
  function overGrass(sx, sy, end, roads) {
    const from = new Map([[key(sx, sy), null]]), q = [[sx, sy, 0]]; let best = null;
    for (let i = 0; i < q.length; i++) { const [x, y, n] = q[i]; if (best && n >= best.c) break; const e = end(x, y, n); if (e && (!best || e.c < best.c)) best = { ...e, x, y };
      for (const [dx, dy] of DIRS) { const a = x + dx, b = y + dy, k = key(a, b); if ((grassy(a, b) || roads && isStreet(a, b)) && !from.has(k)) { from.set(k, [x, y]); q.push([a, b, n + 1]); } } }
    if (!best) return null; const path = []; for (let t = [best.x, best.y]; t; t = from.get(key(...t))) path.unshift({ x: t[0], y: t[1] }); return { ...best, path };
  }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2); for (let i = 1; i < n; i++) for (const [u, v] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) if (!grassy(Math.round(a.x + (b.x - a.x) * i / n + u), Math.round(a.y + (b.y - a.y) * i / n + v))) return false; return true; };
  const straight = pts => { const out = [pts[0]]; for (let i = 0; i < pts.length - 1;) { let k = pts.length - 1; while (k > i + 1 && !clear(pts[i], pts[k])) k--; out.push(pts[k]); i = k; } return out; };
  const onto = d => (x, y, n) => { let b = null; for (const [dx, dy] of DIRS) if (isStreet(x + dx, y + dy)) { const s = d[(x + dx) * N + y + dy]; if (s >= 0 && (!b || n + 1 + s < b.c)) b = { c: n + 1 + s, dx, dy }; } return b; };   // the road that is nearest, counting the walk along it
  const roam = (pts, more) => { me.idle = true; me.goal = null; me.rx = pts[0].x; me.ry = pts[0].y; me.roam = { pts, i: 0, t: 0, wait: 0, ...more }; };
  const wildAt = () => ({ x: Math.round(me.rx), y: Math.round(me.ry) });
  function send(tile, pts) {
    const r = me.roam;
    if (r && r.wild) {   // out on the grass: over to the road first
      const h = wildAt(), here = { x: me.rx, y: me.ry }, w = overGrass(h.x, h.y, onto(distTo(tile.x, tile.y))); if (!w) return;
      const a = w.x + w.dx, b = w.y + w.dy; roam([...straight([here, ...w.path.slice(1)]), { x: a - w.dx * WALK_OFF, y: b - w.dy * WALK_OFF }], { wild: true, done: () => { standAt(me, a, b, { x: w.x, y: w.y }); me.idle = true; send(tile, pts); } }); return;
    }
    if (r) {   // off the street: retrace the way back to it first
      const back = r.back ? r.pts.slice(r.i + 1) : r.pts.slice(0, r.i + 1).reverse();
      me.roam = { pts: [{ x: me.rx, y: me.ry }, ...back.map(q => ({ x: q.x, y: q.y }))], i: 0, t: 0, wait: 0, back: true, done: () => send(tile, pts) }; return;
    }
    if (distTo(tile.x, tile.y)[me.fx * N + me.fy] < 0) {   // no road between: over the country on foot
      const w = overGrass(me.fx, me.fy, (x, y, n) => x === tile.x && y === tile.y ? { c: n } : null, true); if (!w) return;
      roam([curioPos(me), ...w.path.slice(1).map(q => ({ ...q }))], { wild: true, done: () => { standAt(me, tile.x, tile.y); me.idle = true; send(tile, pts); } }); return;
    }
    walkTo(me, tile.x, tile.y, () => {
      me.idle = true; if (!pts.length) return;
      roam([curioPos(me), ...pts.slice(0, -1), { ...pts[pts.length - 1], wait: Infinity }], { wild: pts.wild });
    });
  }
  // To a spot on the grass, straight there if you are on it already. False: no way there on foot.
  function walkGrass(tx, ty, q) {
    if (me.roam && me.roam.wild) { const h = wildAt(), w = overGrass(h.x, h.y, (x, y, n) => x === tx && y === ty ? { c: n } : null); if (w) { roam([...straight([{ x: me.rx, y: me.ry }, ...w.path.slice(1, -1), q]).slice(0, -1), { ...q, wait: Infinity }], { wild: true }); return true; } }
    const at = me.roam && me.roam.wild ? wildAt() : null, d = at ? null : distTo(me.fx, me.fy), w = overGrass(tx, ty, onto(d || distTo(MID, MID))); if (!w) return false;
    const pts = straight([...w.path].reverse().slice(0, -1).concat(q)); if (pts.length === 1 || w.path.length === 1) pts.splice(0, pts.length, q); pts.wild = true; send({ x: w.x + w.dx, y: w.y + w.dy }, pts); return true;
  }
  function walkGround(x, y) {
    const tx = Math.max(0, Math.min(N - 1, Math.round(x))), ty = Math.max(0, Math.min(N - 1, Math.round(y))), l = lot(tx, ty), q = { x: Math.max(tx - 0.45, Math.min(tx + 0.45, x)), y: Math.max(ty - 0.45, Math.min(ty + 0.45, y)) };
    if (!l && isStreet(tx, ty)) { send({ x: tx, y: ty }, [q]); return; }
    const w = l && l.open && doorOf(l), out = me.roam && me.roam.wild; if (w && !(w.via && w.via.floors) && !out) { send(w, [...(w.via ? [{ x: w.via.x, y: w.via.y }] : []), q]); return; }
    if (grassy(tx, ty) && walkGrass(tx, ty, q)) return;
    let near = null; for (let a = tx - 3; a <= tx + 3; a++) for (let b = ty - 3; b <= ty + 3; b++) if (grassy(a, b)) { const d = Math.hypot(a - x, b - y); if (!near || d < near.d) near = { a, b, d }; }   // water, or somebody's building: to its edge
    if (near && walkGrass(near.a, near.b, { x: Math.max(near.a - 0.45, Math.min(near.a + 0.45, x)), y: Math.max(near.b - 0.45, Math.min(near.b + 0.45, y)) })) return;
    const [a, b] = streets.reduce((m, s) => Math.hypot(s[0] - x, s[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? s : m); send({ x: a, y: b }, []);
  }
  function walkDoor(l) {
    const o = doorOn(l), w = doorOf(l), fx = l.x + o.d[0], fy = l.y + o.d[1], step1 = { x: l.x + o.d[0] * 0.56, y: l.y + o.d[1] * 0.56 };
    if (o.street) send({ x: fx, y: fy }, [o.at]);
    else if ((!w || w.via || me.roam && me.roam.wild) && grassy(fx, fy) && walkGrass(fx, fy, step1)) return;
    else if (!w) return;
    else if (w.via) send(w, []);
    else send(w, [{ x: l.x + o.d0[0] * 0.48, y: l.y + o.d0[1] * 0.48 }, { x: l.x + (o.d0[0] + o.d[0]) * 0.48, y: l.y + (o.d0[1] + o.d[1]) * 0.48 }, o.at]);   // round the corner
  }

  // ---- roads: laid by whoever wants one, a stretch at a time, along the grass between lots. It must join a
  // road there is. It costs what the lot it serves cost, and counts as built there, since that is what it does.
  function roadAt(x, y) {
    if (!inGrid(x, y) || !onRoad(x, y) || isCross(x, y) || isStreet(x, y)) return null; const v = x % EVERY === 0, e = v ? { v, x, y: y - y % EVERY } : { v, x: x - x % EVERY, y };
    const flank = roadTiles(e).slice(1, -1).flatMap(([a, b]) => v ? [lot(a - 1, b), lot(a + 1, b)] : [lot(a, b - 1), lot(a, b + 1)]).filter(Boolean), can = flank.filter(l => !l.job && !l.pending).sort((a, b) => lotPrice(a) - lotPrice(b));
    const own = can.filter(mine), l = own[0]; if (!l) return null;   // beside your land
    const ends = roadTiles(e); return { e, l, cost: COUNTRY ? 18 : lotPrice(l), joins: isStreet(...ends[0]) || isStreet(...ends[EVERY]) };
  }
  function buyRoad(q) { if (!q || !q.joins || q.l.job || waiting()) return; work(q.l, 'road', 1); Object.assign(q.l.job, { e: q.e, need: q.cost, all: q.cost }); P.last = null; P.did.road = true; SFX.coin(); tell(`Laying a road for ${secsText(q.cost)}.`); }

  // ---- the view: it follows you, or moves in on what you tapped
  const plot = (x, y, big) => LOOKS.map(([a, b]) => iso(x + a * big / 2, y + b * big / 2));   // a square of ground, by its corners
  const follow = () => { if (P.close && mine(P.close) && P.did.paint) P.did.leave = true; P.cur = P.close = null; P.view = 'me'; };
  function getClose(l) { if (P.close !== l) P.cur = null; P.pick = P.land = P.road = null; P.close = l;
    if (mine(l) && !l.floors) { const m = myPos(); if (Math.abs(m.x - l.x) < 0.41 && Math.abs(m.y - l.y) < 0.41) { const d = !doorOf(l) && DIRS.find(([a, b]) => grassy(l.x + a, l.y + b)); if (d) walkGrass(l.x + d[0], l.y + d[1], { x: l.x + d[0] * 0.6, y: l.y + d[1] * 0.6 }); else walkGround(l.x + 0.44, l.y - 0.1); } }   // step off the ground you are about to build on
    if (VIEW && l.floors && !facing(l)) { turnView(facing(l, (ROT + 1) % 4) ? 1 : -1); if (!facing(l)) turnView(1); }
    P.view = 'close'; }
  function closeZoom(l) { const fl = Math.max(1, room(l)); return Math.max(1, Math.min(VIEW ? (narrow() ? 6.7 : 10) : mine(l) ? (narrow() ? 6.7 : 4.4) : narrow() ? 2.6 : 3.1, (innerHeight - 364) / (fl * CFG.floorPx + 32), innerWidth * (mine(l) ? 0.96 / 0.78 : 0.8) / CFG.tileW)); }
  function moveView(dt) {
    if (drag && drag.moved || CTL.gest || CTL.zoomT || CTL.glide) { if (P.view === 'me' && (CTL.zoomT || CTL.gest)) P.walkZ = Math.max(0.9, CTL.zoomT ? CTL.zoomT.z : rungZ(cam.z)); P.view = null; }
    if (!P.view || P.grip) return;
    let q, z, sy = innerHeight * 0.52;
    if (P.view === 'me') { if (me.off) return; q = P.pick || P.site && P.site.job && P.site || P.exit && (t => ({ x: t[0], y: t[1] }))(nums(P.exit)) || P.land && midOf(P.land) || P.road && (t => ({ x: t[0], y: t[1] }))(roadTiles(P.road.e)[EVERY / 2]) || myPos();   // what you tapped, so its tag holds still while you walk over
      z = P.walkZ; } else { q = P.close; z = rungZ(closeZoom(q)); sy = innerHeight / 2 + (room(q) * CFG.floorPx * z + 90 - (CFG.tileH / 2 * z + 184)) / 2; }
    const e = REDUCED ? 1 : 1 - Math.exp(-dt / 0.22), lz = Math.log2(cam.z), tz = Math.log2(z), c = flat(q.x, q.y); P.look = q;
    const nz = Math.abs(tz - lz) < 0.01 ? z : Math.pow(2, lz + (tz - lz) * e), k = nz / cam.z;
    const px = c.x + (innerWidth / 2 - c.x) * e, py = c.y + (sy - c.y) * e;   // where the point should be now
    cam.x = px - (c.x - cam.x) * k; cam.y = py - (c.y - cam.y) * k; cam.z = nz;
  }

  // ---- work: your device pays for each act, one act at a time
  const secs = c => Math.max(1, Math.ceil(c / WORK_PER_SEC)), timeText = c => { const s = secs(c); return s < 90 ? s + ' s' : Math.round(s / 60) + ' min'; };
  const secsText = c => COUNTRY ? c ? `${c} coin` : 'free' : `${c} coin` + (c > P.coin ? ` · ${timeText(c - P.coin)} of work` : '');   // a price, and the work it takes beyond the coin you have
  const waiting = () => { if (COUNTRY && P.jobs.length) say2('One thing at a time. The chain is busy with your last one'); return COUNTRY && P.jobs.length > 0; };
  function work(l, kind, n) { P.last = kind === 'raise' ? null : l; l.job = { kind, n, t: now(), done: 0, need: kind === 'claim' ? lotPrice(l) : kind === 'buy' ? l.ask : floorsCost(l, 1), all: kind === 'claim' ? lotPrice(l) : kind === 'buy' ? l.ask : floorsCost(l, n), spent: 0 }; P.jobs.push(l); }
  function buyLot(l) { if (mine(l) || l.job || l.pending || waiting()) return; if (!l.ask) { tell('Not for sale.'); return; } work(l, 'buy', 1); SFX.coin(); tell(`Buying this for ${secsText(l.ask)}.`); }
  function claim(l) { work(l, 'claim', 1); P.did.claim = true; tell(`Your device is working for this ground: about ${secsText(lotPrice(l))}.`); SFX.coin(); try { navigator.vibrate && navigator.vibrate(20); } catch (_) { /* not allowed */ } }
  // In a shared country floors are drawn like the rest and cost nothing until you save, all in one act.
  function plan(l, floors, style = l.style) { l.floors = floors; l.style = style; l.sign = l.sign || { text: '', icon: '', color: state.you.brand.color, art: '' }; staticSig = ''; sigT = 0; }
  function build(l, n) { n = Math.min(n, LMAX - l.floors); if (n < 1 || l.job || l.pending || waiting()) return;
    if (COUNTRY) { keep(l); const h = l.hist; for (let i = 0; i < n; i++) { if (l.vox) liftBlocks(l); plan(l, l.floors + 1); } l.hist = h; P.did.raise = true; SFX.build(); tell(`${l.floors} floors. Save to keep them.`); return; } work(l, 'raise', n); P.did.raise = true; tell(`Building ${n} more. About ${secsText(floorsCost(l, n))}.`); }
  function stepWork(dt) {
    const l = P.jobs[0], j = l && l.job; if (!l || l.pending) return;
    if (COUNTRY) { if (!j.sent && LINK) { j.sent = true; act(l, j); } return; }
    if (j.n < 1) { l.job = null; P.jobs.shift(); if (P.close === l) P.view = 'close'; else if (j.kind !== 'land' && j.kind !== 'road' && j.kind !== 'city' && P.last === l) getClose(l); tell(j.kind === 'city' ? `${j.name} is founded. The road leads there now.` : j.kind === 'land' ? `The city has grown. Nine lots at ${address(j.b)} are yours, and lead on in four directions.` : j.kind === 'road' ? 'The road is laid.' : j.kind === 'claim' ? 'This ground is yours.' : j.kind === 'buy' ? 'It is yours.' : `Your building has ${l.floors} floors.`); return; }
    const c = Math.min(P.coin, Math.ceil(j.need - j.done)); P.coin -= c; j.coin = (j.coin || 0) + c;   // earned coin first, then work
    j.done += c + (c ? 0 : dt * WORK_PER_SEC); if (j.done < j.need) return;
    const over = Math.min(j.coin, Math.floor(j.done - j.need)); if (over > 0) P.coin += over; j.coin = 0;
    if (j.kind === 'buy') { settleSale(l, 'you'); j.spent = j.all; j.n = j.done = 0; return; }
    if (j.kind === 'city') { WORLD[j.name] = newCity(HERE); EXITS.set(j.k, j.name); endsFor = -1; P.exit = j.k; SFX.build(); j.spent = j.all; j.n = j.done = 0; return; }
    if (j.kind === 'road') { layRoad(j.e); if (mine(l)) { l.built = (l.built || 0) + j.all; l.put = (l.put || 0) + j.all; if (l.ask) l.ask += j.all; } SFX.build(); j.spent = j.all; j.n = j.done = 0; return; }
    state.coin += j.need;   // the work's worth, spent at once by the same rules the chain has
    const ok = j.kind === 'land' ? openLand(j.b, j.all) : j.kind === 'claim' ? claimLot(l, 'you') : raiseLot(l, 'you'); state.coin = 0;
    if (j.kind === 'land') { j.n = 0; j.done = 0; return; }
    if (ok && j.kind === 'raise' && l.vox) liftBlocks(l);
    if (!ok) { l.job = null; P.jobs.shift(); return; }
    if (j.kind === 'claim') { l.built = 0; l.put = j.need; } else { l.built = (l.built || 0) + j.need; l.put += j.need; if (!l.floors && l.ask) l.ask += j.need * CFG.askDefault; }   // the price rises with each floor, as the game already does from the second one up
    l.pending.until = state.time; j.spent += j.need; j.done = 0; j.n--;
    if (j.kind === 'raise') j.need = floorCostAt(l.floors + 1);
  }

  // ---- sales. One settlement, whoever buys: the seller gets back what they put in and most of the
  // gain; the rest of the gain goes to the block, by what is built on each other lot. No gain, or
  // nobody has built beside it: the seller keeps it all.
  const say2 = t => { P.news = { t, until: now() + 7000 }; tell(t); };
  function split(l, price) {
    const mates = lotsIn(blockId(l)).filter(m => m !== l && m.owner && m.built > 0), sum = mates.reduce((n, m) => n + m.built, 0), pool = sum ? Math.floor(Math.max(0, price - (l.put || 0)) * SHARE) : 0, parts = mates.map(m => [m, Math.floor(pool * m.built / sum)]).filter(q => q[1] > 0);
    return { seller: price - parts.reduce((n, q) => n + q[1], 0), parts };
  }
  const pay = (id, c, l) => { if (id === 'you') { P.coin += c; floatFx(l.x, l.y, '+' + c, '#ffd98a', l.floors * CFG.floorPx + 24); } else { const r = state.rivals.find(r => r.id === id); if (r) r.coin += c; } };
  function settleSale(l, buyer) {
    if (!l.ask) return;   // not for sale
    const price = l.ask, from = l.owner, s = split(l, price), share = s.parts.reduce((n, [m, c]) => n + (m.owner === 'you' ? c : 0), 0), others = price - s.seller;
    pay(from, s.seller, l); for (const [m, c] of s.parts) pay(m.owner, c, m);
    if (from === 'you') say2(`Sold for ${price}` + (others ? `, you keep ${s.seller}` : '')); else if (share && buyer !== 'you') say2(`+${share} from a neighbour's sale`);
    l.owner = buyer; l.put = price; l.ask = l.was = 0; l.door = ''; l.name = ''; l.sign = l.floors ? { text: '', icon: '', color: buyer === 'you' ? state.you.brand.color : RIVAL[buyer].color, art: '' } : null;   // the door led to the seller's place, so it goes with them
    logEvent('sale', l, buyer, { coin: price, from }); staticSig = ''; sigT = 0; SFX.coin(); if (P.close === l && from === 'you') follow();
  }

  // ---- buyers, for testing: a guess at what other people would pay, not a claim about them. A place
  // is worth its land and building, half of what is built around it, and more for each door nearby.
  const ALONE = !!COUNTRY || new URLSearchParams(location.search).has('alone'), BUYERS = ['#8aa8ff', '#6fc3a8', '#c58cff', '#e57b6b'].map((color, i) => { const id = 'buyer' + (i + 1); RIVAL[id] = { name: 'Test buyer ' + (i + 1), color, icon: '', art: '' }; state.rivals.push({ id, coin: 0 }); return id; });
  function worth(l) { let v = lotPrice(l) * (DIRS.some(([a, b]) => isStreet(l.x + a, l.y + b)) ? 1.2 : 1) + (l.built || 0) * 1.1; for (const m of lotsIn(blockId(l))) if (m !== l) v += (m.built || 0) * 0.5 + (m.floors && m.door ? 40 : 0); return Math.round(v); }
  let buyT = 8;
  function stepBuyers(dt) {
    if (ALONE || (buyT -= dt) > 0) return; buyT = 9 + Math.random() * 6; const id = BUYERS[Math.floor(Math.random() * BUYERS.length)], busy = l => l.job || l.pending || P.grip || P.line && P.line.l === l;
    const own = [...state.lots.values()].filter(l => l.owner === id && !busy(l)), low = own.filter(l => l.floors < 5).sort((a, b) => a.floors - b.floors)[0];
    if (low && Math.random() < 0.6) { const c = floorsCost(low, 1); low.floors++; low.built = (low.built || 0) + c; low.put += c; if (low.ask) low.ask = Math.max(low.put, Math.round(worth(low) * 1.15)); low.sign = low.sign || { text: '', icon: '', color: RIVAL[id].color, art: '' }; low.style = ['glass', 'brick', 'stone'][(low.x + low.y) % 3]; staticSig = ''; sigT = 0; return; }
    const all = [...state.lots.values()].filter(l => l.open && l.owner !== id && !busy(l) && !(l.door && l.owner !== 'you') && (l.owner ? l.ask : P.did.claim)).map(l => ({ l, gain: worth(l) - (l.owner ? l.ask : lotPrice(l)) })).filter(o => o.gain > 0).sort((a, b) => b.gain - a.gain), pick1 = all[Math.floor(Math.random() * Math.min(3, all.length))];
    if (!pick1) return; const l = pick1.l, sells = Math.random() < 0.6;   // some mean to stay
    if (l.owner) settleSale(l, id); else { l.owner = id; l.built = 0; l.put = lotPrice(l); staticSig = ''; sigT = 0; } l.ask = sells ? Math.max(l.put, Math.round(worth(l) * 1.15)) : 0;
  }
  // The tag hung at the side of a lot. Tap yours to flip it, for sale or not; drag it to set the price.
  const askStart = l => l.was || Math.max(1, Math.round((l.put || lotPrice(l)) * 1.5));
  function flipTag(l) { if (l.ask) { l.was = l.ask; l.ask = 0; tell('Not for sale.'); } else { l.ask = askStart(l); tell(`For sale at ${l.ask}.`); } P.did.price = true; }
  const tagW = l => l.ask || P.grip && P.grip.kind === 'price' && P.grip.y !== P.grip.y0 ? 66 : 104;
  const tagAt = l => { const p = iso(l.x, l.y); return { x: Math.max(tagW(l) / 2 + 12, p.x - TW() * 0.42 - 8 - tagW(l) / 2), y: p.y + TH() * 0.62 }; };
  const dragPrice = g => { const v = g.p0 * Math.pow(2, (g.y0 - g.y) / 70), u = v > 400 ? 10 : v > 60 ? 5 : 1; return Math.max(1, Math.min(1e6, Math.round(v / u) * u)); };
  function drawPrice(l) {
    const own = mine(l), g = P.grip && P.grip.kind === 'price' && Math.abs(P.grip.y - P.grip.y0) > 6 ? P.grip : null, t = tagAt(l), v = g ? dragPrice(g) : l.ask, y = t.y, w = tagW(l), h = 30;
    ctx.fillStyle = !v ? '#c9cdd6' : own ? AMBER : '#f5f6f8'; ctx.beginPath(); ctx.moveTo(t.x - w / 2, y - h / 2); ctx.lineTo(t.x + w / 2 - 9, y - h / 2); ctx.lineTo(t.x + w / 2 + 3, y); ctx.lineTo(t.x + w / 2 - 9, y + h / 2); ctx.lineTo(t.x - w / 2, y + h / 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = own && !v ? AMBER : 'rgba(20,23,30,.7)'; ctx.lineWidth = own && !v ? 2.5 : 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(t.x + w / 2 - 7, y, 2.6, 0, 7); ctx.fillStyle = '#14171e'; ctx.fill(); ctx.font = `700 ${v ? 15 : 13}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v || 'Not for sale', t.x - 6, y + 0.5);
    if (g) { const s = split(l, v), o = v - s.seller; tag(t.x, y - 22, o ? `You keep ${s.seller} · neighbours ${o}` : `You keep all ${v}`); }
    else if (!own && v) tag(t.x + 20, y + 58, `Buy · ${secsText(v)}`, () => buyLot(l));
  }

  // ---- blocks: a lot is 8 by 8 cells, two blocks to a floor, and its owner may fill them as they like,
  // up to the floors they have paid for and four blocks above, for roofs and gardens. Three tools: lay a
  // block, take one away, colour one. Pale blue is glass and yellow is a lamp; both light up at night.
  const VG = 8, VA = VG * VG, VH = LMAX * 2 + 4, TOOLS = ['block', 'hammer', 'brush', 'turn', 'undo'], NAMES = ['Block', 'Take away', 'Paint', 'Turn', 'Undo'], GLASS = 9, LAMP = 5;
  // A lot wearing an uploaded design has blocks half that size: sixteen to a side, four to a floor. U is how many
  // of a lot's blocks make one of the usual ones; l.vtop is always in the usual ones, so only this part needs to know.
  const COARSE = { VG, VA, VH, U: 1 }, FINE = { VG: 16, VA: 256, VH: VH * 2, U: 2 }, gridOf = l => l.fine ? FINE : COARSE;
  const inks = l => l && l.fine && l.pal || ART_PAL, inkOf = (l, m) => l.fine && l.pal ? hex(l.pal[m]) : PAL[m];   // a design may bring colours of its own
  let D = null; const later = []; import('./client/designs.mjs').then(m => { D = m; for (const f of later.splice(0)) f(); }, () => {});   // the reader of uploaded designs; a file on disk goes without
  const PAL = ART_PAL.map(c => c ? hex(c) : null), rot7 = (x, y, r, M = VG - 1) => { return r === 0 ? [x, y] : r === 1 ? [y, M - x] : r === 2 ? [M - x, M - y] : [M - y, x]; };
  const cellOf = (a, b, n = VG) => { const [x, y] = rot7(a, b, (4 - ROT) % 4, n - 1); return y * n + x; };   // from the cell as you see it to the cell as it is kept
  const high = l => l.vox ? Math.max(l.vtop / 2, l.floors) : l.floors, limit = l => Math.min(VH, l.floors * 2 + 4) * gridOf(l).U, room = l => mine(l) ? limit(l) / 2 / gridOf(l).U : high(l);   // the height a lot may fill: the view and the handle keep to it, so nothing moves as you build
  function changed(l) { const { VA, VH, U } = gridOf(l); let t = 0; for (let i = VH * VA - 1; i >= 0; i--) if (l.vox[i]) { t = Math.floor(i / VA) + 1; break; } l.vtop = t / U; l.vv = (l.vv || 0) + 1; if (!t) l.by = ''; if (!t && (l.fine || !l.floors)) { l.vox = null; l.fine = false; } l.gv = (l.gv || 0) + (l.floors ? 0 : 1); if (!l.floors) { sigT = 0; staticSig = ''; } }
  // The building as it stands, in blocks: the same shape, bands of glass, and the picture on its windows.
  function blocksOf(l) {
    if (VIEW) return VIEW.blocks(l, VH);
    const v = new Uint8Array(VH * VA), wall = l.style === 'brick' ? 2 : 1;
    for (let k = 0; k < l.floors * 2; k++) { const f = k >> 1, s = tierS(l, f), n = s === 1 ? 0 : s > 0.7 ? 1 : 2;
      for (let a = n; a < VG - n; a++) for (let b = n; b < VG - n; b++) { const edge = a === n || b === n || a === VG - 1 - n || b === VG - 1 - n, side = b === VG - 1 - n || b === n && a !== VG - 1 - n;
        const lit = l.lights && f ? l.lights.a[(f - 1) * LW + (side ? a >> 1 : 4 + (VG - 1 - b >> 1))] : 0; const corner = (a === n || a === VG - 1 - n) && (b === n || b === VG - 1 - n), pane = l.style === 'glass' ? edge && !corner && k < l.floors * 2 - 1 : k & 1 && edge;   // a glass tower is glass between its corners; the others have bands of it
        v[k * VA + cellOf(a, b)] = pane ? lit || GLASS : wall; } }
    return v;
  }
  const toBlocks = l => { l.fine = false; l.by = ''; l.vox = blocksOf(l); l.ghost = null; changed(l); };
  // What a tool would find there: the owner's blocks, or those the building would turn into.
  function solid(l) { if (l.vox || !l.floors) return l.vox; const k = l.floors + l.style; if (!l.ghost || l.ghost.k !== k) l.ghost = { k, v: blocksOf(l) }; return l.ghost.v; }
  // A new floor goes in under the roof and repeats the walls below it; what stood on bare ground rides up on top.
  function liftBlocks(l) {
    const { VG, VA, VH, U } = gridOf(l), F = 2 * U * VA, v = l.vox, at = l.floors * F, wall = l.style === 'brick' ? 2 : 1; v.copyWithin(at + F, at, VH * VA - F);
    for (let i = 0; i < F; i++) { const x = i % VG, y = Math.floor(i / VG) % VG; v[at + i] = at ? v[at - F + i] : i >= VA && (!x || !y || x === VG - 1 || y === VG - 1) ? GLASS : wall; }
    l.hist = []; changed(l);
  }
  const frameOf = (l, p = iso(l.x, l.y)) => ({ p, w: TW() * 0.78, h: TH() * 0.78, bh: CFG.floorPx * cam.z / 2 / gridOf(l).U });
  // A corner of the blocks as you see them, k blocks up, on the screen.
  const spot = (l, a, b, k) => { const { VG, U } = gridOf(l); k /= U; if (VIEW) { const [x, y] = rot7(a, b, (4 - ROT) % 4, VG); return iso(l.x + (x / VG - 0.5) * 0.78, l.y + (y / VG - 0.5) * 0.78, k / 2); }
    const { p, w, h, bh } = frameOf(l); return { x: p.x + (a - b) / VG * w, y: p.y + ((a + b) / VG - 1) * h - k * bh }; };
  // The same as blockAt below, by following your line of sight through the blocks.
  const SIDE = { right: [1, 0], left: [0, 1], farleft: [-1, 0], farright: [0, -1] };
  function sight(l, x, y, v) {
    const { VG, VA, VH, U } = gridOf(l), { o, d } = VIEW.ray(x, y), p = [(o.x - l.x) / 0.78 * VG + VG / 2, (o.y - l.y) / 0.78 * VG + VG / 2, o.h * 2 * U], r = [d.x / 0.78 * VG, d.y / 0.78 * VG, d.h * 2 * U], top = [VG, VG, VH]; let t = 0, out = Infinity, ax = 2;
    for (let i = 0; i < 3; i++) { const u = (0 - p[i]) / (r[i] || 1e-9), w = (top[i] - p[i]) / (r[i] || 1e-9), a = Math.min(u, w); if (a > t) { t = a; ax = i; } out = Math.min(out, Math.max(u, w)); }
    if (t > out) return null; const c = p.map((q, i) => Math.max(0, Math.min(top[i] - 1, Math.floor(q + r[i] * t + (i === ax ? Math.sign(r[i]) * 1e-6 : 0)))));
    for (let n = 0; n < 400; n++) {
      if (v && v[c[2] * VA + c[1] * VG + c[0]]) { const [a, b] = rot7(c[0], c[1], ROT, VG - 1); if (ax === 2) return { a, b, k: c[2], n: 'top' }; const q = [c[0], c[1]]; q[ax] -= Math.sign(r[ax]); const [e, f] = rot7(q[0], q[1], ROT, VG - 1); return { a, b, k: c[2], n: Object.keys(SIDE).find(s => SIDE[s][0] === e - a && SIDE[s][1] === f - b) }; }
      let best = Infinity; for (let i = 0; i < 3; i++) { const e = (c[i] + (r[i] > 0 ? 1 : 0) - p[i]) / (r[i] || 1e-9); if (e < best) { best = e; ax = i; } } c[ax] += Math.sign(r[ax]);
      if (c[2] < 0) { const [a, b] = rot7(c[0], c[1], ROT, VG - 1); return { a, b, k: -1, n: 'top' }; } if (c[ax] < 0 || c[ax] >= top[ax]) return null;
    } return null;
  }
  // The block under a point, and which of its faces; k is -1 for the bare lot.
  function blockAt(l, x, y, v) {
    if (VIEW) return sight(l, x, y, v);
    const { VG, VA, VH } = gridOf(l), { p, w, h, bh } = frameOf(l), u = (x - p.x) / w, fl = q => Math.floor(q * VG + 1e-6), on = z => { const s = (y + z - p.y) / h; return [fl((u + s) / 2 + 0.5), fl((s - u) / 2 + 0.5)]; };
    if (v) for (let s = 2 * VG - 2; s >= 0; s--) for (let a = Math.max(0, s - VG + 1); a <= Math.min(VG - 1, s); a++) { const b = s - a, c = cellOf(a, b, VG);
      for (let k = VH; k-- > 0;) { if (!v[k * VA + c]) continue;
        const t = on((k + 1) * bh); if (t[0] === a && t[1] === b) return { a, b, k, n: 'top' };
        const B = (b + 1) / VG - 0.5, A1 = u + B; if (fl(A1 + 0.5) === a && Math.floor((p.y + (A1 + B) * h - y) / bh) === k) return { a, b, k, n: 'left' };
        const A = (a + 1) / VG - 0.5, B1 = A - u; if (fl(B1 + 0.5) === b && Math.floor((p.y + (A + B1) * h - y) / bh) === k) return { a, b, k, n: 'right' }; } }
    const g = on(0); return g[0] >= 0 && g[1] >= 0 && g[0] < VG && g[1] < VG ? { a: g[0], b: g[1], k: -1, n: 'top' } : null;
  }
  // The cell a tool would act on there.
  function target(l, x, y, v, tool, n) {
    const { VG } = gridOf(l), h = blockAt(l, x, y, v); if (!h || n && h.n !== n) return null; if (tool !== 'block') return h.k < 0 ? null : h;
    const e = SIDE[h.n] || [0, 0], q = { a: h.a + e[0], b: h.b + e[1], k: h.k + (h.n === 'top' ? 1 : 0), n: h.n }; return q.a >= 0 && q.b >= 0 && q.a < VG && q.b < VG ? q : null;
  }
  function keep(l) { (l.hist = l.hist || []).push({ v: l.vox && l.vox.slice(), a: l.lights && { ...l.lights, a: l.lights.a.slice() }, g: l.ground && l.ground.slice(), f: l.floors, s: l.style, fine: l.fine, by: l.by, fee: l.fee, deed: l.deed, pal: l.pal }); if (l.hist.length > 40) l.hist.shift(); }
  function undo(l) { const o = l.hist && l.hist.pop(); if (!o) { const q = SEEN && l.draft && SEEN.lots.get(key(l.x, l.y)); if (q) { const b = l.base; place(lotFrom(q)); l.base = b; l.draft = false; l.gv = (l.gv || 0) + 1; staticSig = ''; sigT = 0; tell('As it was saved.'); return; } tell('Nothing to undo.'); return; }
    l.vox = o.v; l.lights = o.a; l.ground = o.g; l.fine = o.fine; l.by = o.by; l.fee = o.fee; l.deed = o.deed; l.pal = o.pal; if (COUNTRY) { l.floors = l.df = o.f; l.style = o.s; staticSig = ''; sigT = 0; } if (l.vox) changed(l); else { l.gv = (l.gv || 0) + 1; sigT = 0; staticSig = ''; } tell('Undone.'); }
  // The cells a tool works on at once: two by two by two, or a single one for detail.
  const piece = ({ a, b, k }, n = P.size) => { const t = [], f = v => v - v % n; for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) t.push([f(a) + x, f(b) + y, f(k) + z]); return t; };
  const sizes = l => l.fine ? [2, 1, 0.5] : [2, 1], sized = l => Math.max(1, P.size * gridOf(l).U), SIZE = { 2: 'Big', 1: 'Small', 0.5: 'Tiny' };
  // One stroke works from the lot as it was when you pressed, on the side you started on: it lays or takes a single layer.
  function strike(l, g, x, y) {
    if (P.tool === 'brush' && !l.vox) { dab(l, x, y); return; }
    const q = target(l, x, y, g.base, P.tool, g.n);
    if (!q && P.tool === 'hammer' && !l.floors && !g.n) { const i = cellAt(l, x, y); if (i >= 0 && !(l.ground && l.ground[i])) { why(x, y, 'Nothing here to take away'); return; } }
    if (!q) { if (!l.floors && P.tool !== 'block' && !g.n) dab(l, x, y, P.tool === 'hammer' ? 0 : P.pen); return; }
    if (P.tool === 'block' && q.k >= limit(l)) { why(x, y, l.floors < LMAX ? 'As high as your floors allow. Add a floor' : 'As high as it goes'); return; }
    const { VG, VA, VH } = gridOf(l); g.n = q.n; if (!l.vox) l.vox = new Uint8Array(VH * VA); const c = P.tool === 'hammer' ? 0 : P.pen; let did = false;
    for (const [a, b, k] of piece(q, sized(l))) { const i = k * VA + cellOf(a, b, VG), had = l.vox[i]; if (P.tool === 'block' ? had || k >= limit(l) : !had || had === c) continue; l.vox[i] = c; did = true; }
    if (!did) return; changed(l); P.did.paint = true; sound(P.tool === 'hammer' ? 'take' : P.tool === 'brush' ? 'paint' : 'lay');
  }
  function blockBody(l, p, grid) {
    const { VG, VA, VH, U } = gridOf(l), { w, h, bh } = frameOf(l, p), v = l.vox, occ = E.n > 0.04 ? occupancy(l) : 0, X = (A, B) => p.x + (A - B) / VG * w, Y = (A, B, k) => p.y + ((A + B) / VG - 1) * h - k * bh;
    ctx.lineWidth = 0.6; ctx.lineJoin = 'round';
    const quad = (x0, y0, x1, y1, x2, y2, x3, y3, col, edge) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = edge || col; ctx.stroke(); };
    for (let s = 0; s <= 2 * VG - 2; s++) for (let a = Math.max(0, s - VG + 1); a <= Math.min(VG - 1, s); a++) { const b = s - a, c = cellOf(a, b, VG), cl = b < VG - 1 ? cellOf(a, b + 1, VG) : -1, cr = a < VG - 1 ? cellOf(a + 1, b, VG) : -1;
      for (let k = 0; k < l.vtop * U; k++) { const m = v[k * VA + c]; if (!m) continue;
        const top = k + 1 >= VH || !v[(k + 1) * VA + c], left = cl < 0 || !v[k * VA + cl], right = cr < 0 || !v[k * VA + cr]; if (!top && !left && !right) continue;
        const r = hash(c, k, 7), glows = m === LAMP && E.n > 0.3 || m === GLASS && r < occ, tone = 0.96 + r * 0.08, col = f => glows ? (m === LAMP ? 'rgb(255,232,150)' : f > 0.8 ? 'rgb(255,214,140)' : 'rgb(240,192,116)') : L(m === 2 && l.style === 'brick' && !(l.fine && l.pal) ? BRICK : inkOf(l, m), f * tone), edge = grid ? 'rgba(20,24,34,.22)' : '';
        const x0 = X(a, b + 1), x1 = X(a + 1, b + 1), x2 = X(a + 1, b), y0 = Y(a, b + 1, k), y1 = Y(a + 1, b + 1, k), y2 = Y(a + 1, b, k);
        if (left) { quad(x0, y0, x1, y1, x1, y1 - bh, x0, y0 - bh, col(0.88), edge); if (m === GLASS && !glows) quad(x0, y0 - bh * 0.55, lerp1(x0, x1, 0.6), lerp1(y0, y1, 0.6) - bh * 0.95, lerp1(x0, x1, 0.3), lerp1(y0, y1, 0.3) - bh, x0, y0 - bh, 'rgba(255,255,255,.22)', 'transparent'); }
        if (right) quad(x1, y1, x2, y2, x2, y2 - bh, x1, y1 - bh, col(0.7), edge);
        if (top) quad(x0, y0 - bh, x1, y1 - bh, x2, y2 - bh, X(a, b), Y(a, b, k + 1), col(1.08), edge); } }
  }
  const BRICK = [176, 94, 72];   // black is brick in a brick building, as it is in real light
  const lerp1 = (a, b, k) => a + (b - a) * k;
  function drawBlocks(l, beacons) {
    const p = iso(l.x, l.y), { w, h, bh } = frameOf(l), H = l.vtop * CFG.floorPx * cam.z / 2; if (!onScreen({ x: p.x, y: p.y - H / 2 }, H + 60)) return;
    const grid = P.close === l && canPaint(l), key = ['v', l.vv, LK, cam.z.toFixed(3), E.n > 0.04 ? occupancy(l) : '-', E.n > 0.3, HZK(l), grid].join('|'), W2 = Math.ceil(w) + 3, top = Math.ceil(H + h) + 3, bot = Math.ceil(h) + 3;
    blit(sprite(l, key, W2 * 2, top + bot, W2, top, q => { HAZE = hazeOf(l); try { blockBody(l, q, grid); } finally { HAZE = 0; } }), p);
    if (l.veil > 0.01) return; drawDoor(l, p); if (beacons.has(l)) beam(up(p, H));
  }
  // Its shadow, from the tallest of every two by two cells.
  function blockShadow(l, sv) {
    const { VG, VA, U } = gridOf(l), { p, w, h, bh } = frameOf(l); if (!onScreen(p, l.vtop * U * bh + 60)) return;
    for (let a = 0; a < VG; a += 2) for (let b = 0; b < VG; b += 2) { let t = 0; for (const c of [cellOf(a, b, VG), cellOf(a + 1, b, VG), cellOf(a, b + 1, VG), cellOf(a + 1, b + 1, VG)]) for (let k = l.vtop * U - 1; k >= t; k--) if (l.vox[k * VA + c]) { t = k + 1; break; } if (!t) continue;
      const at = (A, B) => ({ x: p.x + (A - B) / VG * w, y: p.y + ((A + B) / VG - 1) * h }), base = [at(a, b), at(a + 2, b), at(a + 2, b + 2), at(a, b + 2)], x = t * bh * sv.x * sv.k, y = t * bh * sv.y * sv.k;
      hull(base.concat(base.map(q => ({ x: q.x + x, y: q.y + y })))).forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); }
  }
  // From the keyboard: the same tools, on top of the column under the cursor.
  function actCell(l) {
    keep(l); if (l.floors && !l.vox) toBlocks(l); const { VG, VA, VH } = gridOf(l), c = cellOf(P.cur.a, P.cur.b, VG), h = top1(l, c), k = P.tool === 'block' ? h : h - 1; if (k < 0 || k >= limit(l)) { tell(k < 0 ? 'Nothing there.' : 'As high as your floors allow. Plus adds a floor.'); return; }
    if (!l.vox) l.vox = new Uint8Array(VH * VA); l.vox[k * VA + c] = P.tool === 'hammer' ? 0 : P.pen; changed(l); P.did.paint = true; tell(`${P.tool === 'hammer' ? 'Taken' : COLOUR[P.pen]}, now ${l.vox ? top1(l, c) : 0} high.`);
  }
  const top1 = (l, c) => { const { VA, VH } = gridOf(l), v = solid(l); if (!v) return 0; for (let k = VH - 1; k >= 0; k--) if (v[k * VA + c]) return k + 1; return 0; };
  // Under the mouse: the block you would lay, or the one you would take or colour.
  function drawTarget(l) {
    let q; if (P.cur) { const h = top1(l, cellOf(P.cur.a, P.cur.b, gridOf(l).VG)); q = { ...P.cur, k: P.tool === 'block' ? h : Math.max(0, h - 1) }; }
    else { if (!P.hot || P.grip || P.tool === 'brush' && !l.vox && !(VIEW && l.floors)) return; const g = gripAt(P.hot.x, P.hot.y); if (!g || g.kind !== 'paint') return; q = target(l, P.hot.x, P.hot.y, solid(l), P.tool); if (!q) return; }
    const at = (A, B, k) => spot(l, A, B, k), n = P.cur ? 1 : sized(l), [a, b, k] = piece(q, n)[0];
    poly([at(a, b + n, k), at(a + n, b + n, k), at(a + n, b, k), at(a + n, b, k + n), at(a, b, k + n), at(a, b + n, k + n)]); if (P.tool !== 'hammer') { ctx.globalAlpha = 0.6; ctx.fillStyle = inks(l)[P.pen]; ctx.fill(); ctx.globalAlpha = 1; } ctx.strokeStyle = P.tool === 'hammer' ? '#ff5a4a' : '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }

  // ---- paint: straight onto the windows, or the bare ground
  function cellAt(l, sx, sy) {
    if (!l.floors) { const [x, y] = unproject(sx, sy), c = Math.floor((x - l.x + 0.5) * GW), r = Math.floor((y - l.y + 0.5) * GW); return c >= 0 && r >= 0 && c < GW && r < GW ? r * GW + c : -1; }
    const p = iso(l.x, l.y), fp = CFG.floorPx * cam.z;
    for (let f = l.floors - 1; f >= 1; f--) { const s = tierS(l, f), w = TW() * 0.78 * s, h = TH() * 0.78 * s, dx = sx - p.x; if (Math.abs(dx) >= w) continue;
      const base = p.y + h * (1 - Math.abs(dx) / w), v = base - sy; if (v >= f * fp && v < (f + 1) * fp) return (f - 1) * LW + Math.min(LW - 1, Math.floor((dx + w) / (2 * w) * LW)); }
    return -1;
  }
  function dab(l, x, y, pen = P.pen) {
    const i = cellAt(l, x, y); if (i < 0) return;
    if (l.floors) { l.lights = l.lights || { a: new Uint8Array(LW * LMAX), fx: 'still' }; l.lights.a[i] = pen; } else { l.ground = l.ground || new Uint8Array(GW * GW); if (l.ground[i] === pen) return; l.ground[i] = pen; l.gv = (l.gv || 0) + 1; sigT = 0; }
  }
  const canPaint = l => l && mine(l) && !l.job && !l.pending && cam.z >= 1;   // zoomed out, the tools are put away
  const roof = l => iso(l.x, l.y, high(l)), grab = l => { const p = iso(l.x, l.y, room(l)); return { x: p.x, y: Math.max(100, p.y - TH() * 0.78 - 42) }; };   // the handle: over the highest block you could lay, so never in the way of one
  const pulled = g => Math.max(0, Math.min(LMAX - g.l.floors, 12, Math.round((g.y0 - g.y) / 14)));

  // ---- what is under a press
  function gripAt(x, y) {
    const l = P.close; if (!canPaint(l)) return null;
    { const t = tagAt(l); if (Math.abs(x - t.x) < tagW(l) / 2 + 7 && Math.abs(y - t.y) < 22) return { kind: 'price', l, p0: l.ask || askStart(l), y0: y, y }; }
    const pot = P.pots.find(o => Math.hypot(x - o.x, y - o.y) < o.r + 3); if (pot) return pot.model ? { kind: 'model', model: pot.model, l } : pot.more ? { kind: 'more', l } : pot.tool ? { kind: 'tool', tool: pot.tool, l } : { kind: 'pot', i: pot.i };
    if (P.pots.length && inRect(P.pots.cloth, x, y)) return { kind: 'cloth', l };   // a near miss between two things does nothing
    const g = grab(l); if (!bare(l) && l.floors < LMAX && Math.hypot(x - g.x, y - g.y) < 23) return { kind: 'pull', l, y0: y, y };
    if (l.floors && inRect(doorBox(l), x, y)) return null;
    return !(VIEW && l.floors) && cellAt(l, x, y) >= 0 || blockAt(l, x, y, solid(l)) ? { kind: 'paint', l, x, y } : null;
  }
  const take = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  addEventListener('pointerdown', e => {
    if (e.target !== cv) return;
    if (P.line) { closeLine(true); if (P.line || !tagUnder(e.clientX, e.clientY)) { take(e); return; } }   // a tap elsewhere puts the line away, and a tag still does what it says
    cv.focus({ preventScroll: true });
    if (P.grip) {   // a second finger: this was a pinch all along
      const g = P.grip; P.grip = null; if (g.kind === 'paint') undo(g.l);
      CTL.ptrs.set(g.id, { x: g.x ?? e.clientX, y: g.y }); CTL.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = null; startGesture(); take(e); return;
    }
    if (CTL.ptrs.size || e.button === 1) return;
    if (e.button === 0) { const t = tagUnder(e.clientX, e.clientY); if (t) { P.grip = { kind: 'tag', t, id: e.pointerId, x: e.clientX, y: e.clientY }; take(e); return; } }
    if (e.button === 2) { P.grip = { kind: 'turn', id: e.pointerId, x: e.clientX, y: e.clientY }; take(e); return; }
    P.oops = null; const g = gripAt(e.clientX, e.clientY);
    if (g) { P.grip = { ...g, id: e.pointerId }; if (g.x === undefined) P.grip.x = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
      if (g.kind === 'pot') { P.pen = g.i; if (P.tool === 'hammer') P.tool = 'block'; P.named = now() + 2500; tell(`${colourName(g.l, g.i)}.`); sound('tap'); }
      if (g.kind === 'model') { if (g.model.shelf) { P.grip = null; take(e); shelf(g.l); return; } if (g.model.file) { P.grip.kind = 'file'; P.grip.y = e.clientY; take(e); return; } if (g.model.floors) stand(g.l, g.model); else { P.scratch = g.l; sound('tap'); tell('Lay blocks on your ground.'); } }
      if (g.kind === 'more') { P.page = 1 - P.page; tell('More colours: ' + POTS[P.page].map(c => COLOUR[c]).join(', ') + '.'); sound('tap'); }
      if (g.kind === 'tool') { sound('tap'); if (g.tool === 'undo') undo(g.l); else if (g.tool === 'turn') turnWithFade(1); else if (P.tool === g.tool) { const t = sizes(g.l); P.size = t[(t.indexOf(P.size) + 1) % t.length]; P.sized = now() + 3000; tell(`${SIZE[P.size]} pieces.`); } else { P.tool = g.tool; tell({ block: 'Lay blocks.', hammer: 'Take blocks away.', brush: 'Colour blocks, windows and ground.' }[g.tool]); } }
      if (g.kind === 'paint') { keep(g.l); if (g.l.floors && !g.l.vox && (P.tool !== 'brush' || VIEW || cellAt(g.l, e.clientX, e.clientY) < 0)) toBlocks(g.l); P.grip.base = g.l.vox && g.l.vox.slice(); strike(g.l, P.grip, e.clientX, e.clientY); } take(e); return; }

  }, true);
  addEventListener('pointermove', e => {
    const g = P.grip;
    if (g && e.pointerId === g.id) {
      take(e);
      if (g.kind === 'paint') { const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - g.x, e.clientY - g.y) / 4)); for (let i = 1; i <= n; i++) strike(g.l, g, g.x + (e.clientX - g.x) * i / n, g.y + (e.clientY - g.y) * i / n); g.x = e.clientX; g.y = e.clientY; }
      else if (g.kind === 'pull' || g.kind === 'price') { g.y = e.clientY; }
      else if (g.kind === 'turn' && Math.abs(e.clientX - g.x) > 90) { turnWithFade(e.clientX > g.x ? 1 : -1); g.x = e.clientX; }
      return;
    }
    if (e.pointerType === 'mouse' && e.target === cv) { P.hot = { x: e.clientX, y: e.clientY }; const h = P.tags.some(t => inRect(t, e.clientX, e.clientY)) ? { kind: 'pot' } : gripAt(e.clientX, e.clientY); cv.style.cursor = h ? { pot: 'pointer', model: 'pointer', more: 'pointer', tool: 'pointer', pull: 'ns-resize', price: 'ns-resize', paint: 'crosshair' }[h.kind] : ''; }
  }, true);
  const drop = cancel => e => {
    const g = P.grip; if (!g || e.pointerId !== g.id) return; take(e); P.grip = null; if (cancel) return;
    if (g.kind === 'paint') { const o = g.l.hist && g.l.hist[g.l.hist.length - 1], same = (a, b) => !a && !b || a && b && a.length === b.length && a.every((v, i) => v === b[i]); if (o && same(o.v, g.l.vox) && same(o.g, g.l.ground) && same(o.a && o.a.a, g.l.lights && g.l.lights.a)) { g.l.hist.pop(); return; } P.did.paint = true; logEvent('paint', g.l, 'you'); saveLights(g.l); }
    if (g.kind === 'price' && Math.abs(g.y - g.y0) <= 6) openLine('price', g.l);
    else if (g.kind === 'price') { g.l.ask = dragPrice(g); P.did.price = true; tell(`Your price is ${g.l.ask}.`); }
    if (g.kind === 'tag' && inRect(g.t, e.clientX, e.clientY)) { sound('tap'); g.t.act(); }
    if (g.kind === 'file' && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 30) { sound('tap'); pickFile(g.l); }   // as you let go: a phone opens its files only then
    if (g.kind === 'pull') build(g.l, Math.abs(g.y - g.y0) <= 6 ? 1 : pulled(g));
  };
  addEventListener('pointerup', drop(false), true); addEventListener('pointercancel', drop(true), true);
  cv.addEventListener('touchend', e => e.preventDefault(), { passive: false });   // no mouse click after a tap: it would take the focus from the line just opened
  addEventListener('dblclick', e => { if (e.target === cv) take(e); }, true);

  // ---- a tap (index.html calls this for a press that neither moved nor held)
  window.selectAt = (x, y) => {
    P.going = null; const sg = (P.signs || []).find(b => inRect(b, x, y)); P.pick = P.land = P.road = null; if (sg) { tapEnd(sg.e); return; } P.exit = P.wish = P.site = null;   // a sign at a road's end
    const nm = (P.names || []).find(b => mine(b.l) && inRect(b, x, y)); if (nm) { getClose(nm.l); openLine('door', nm.l); return; }   // your own sign: rewrite it
    const front = [...state.lots.values()].filter(l => l.floors).sort((a, b) => dsum(b.x, b.y) - dsum(a.x, a.y)), t = pick(x, y), l = t && lot(...t);
    const d = cam.z >= 1.1 && front.find(q => inRect(doorBox(q), x, y) && (!l || !l.floors || l === q));
    if (d) { tapDoor(d); return; }   // before you: you often stand in front of it
    const m = iso(myPos().x, myPos().y); if (!me.off && !toDo(l) && !(l && mine(l) && P.close !== l) && Math.hypot(x - m.x, y - (VIEW ? head().y + 14 : m.y - 7 * cam.z)) < (VIEW ? 24 : Math.max(14, 7 * cam.z))) { openLine('say'); return; }
    if (t && !l && endAt(...t)) { tapEnd(endAt(...t)); return; } if (jobAt(l)) P.site = jobAt(l); if (l && landAt(l)) P.land = landAt(l); else if (l && free(l)) P.pick = l; else if (t && !l) P.road = roadAt(...t);   // its tag says what you can do
    if (l && (l.floors || l.owner)) { getClose(l); if (l.floors) walkDoor(l); else walkGround(l.x + 0.42, l.y - 0.1); P.did.walk = true; return; }
    const [gx, gy] = unproject(x, y); walkGround(gx, gy); follow(); P.did.walk = true; P.mark = { x: gx, y: gy, t: now() };
  };
  const head = () => { const m = myPos(); return VIEW ? up(iso(m.x, m.y, 0.56), 8) : up(iso(m.x, m.y), 22 * cam.z); };
  const still = () => !me.goal && !(me.roam && !(me.roam.wait > 0));   // standing, at a door or on the street, not on the way
  const toDo = l => !!l && !!(jobAt(l) || free(l) || landAt(l) && canOpen(landAt(l)));   // ground you can act on comes before talking, even when you stand on it
  function tapDoor(l) {
    if (mine(l) && (!l.door || P.close === l)) { getClose(l); openLine('door', l); return; }
    if (doorLink(l) && nearDoor(l)) { stepIn(l); return; }
    getClose(l); walkDoor(l); P.did.walk = true;
  }
  // Through the door: its address opens in its own tab, always after the door has
  // shown it, and you wait inside. Come back to the city and you walk out again.
  function stepIn(l) { if (P.inside) return; openLink(l.door); me.leaving = true; P.inside = { t: now() }; P.did.visit = true; P.seen.add(l.door); tell(`Stepped in to ${host(l.door)}. It opened in its own tab.`); }

  // ---- the one line you can write: speech, or your door
  function openLine(kind, l) {
    P.line = { kind, l }; line.hidden = false; line.maxLength = kind === 'exit' ? 20 : kind === 'say' ? CFG.sayMaxChars : kind === 'price' ? 7 : 340; line.inputMode = kind === 'price' ? 'numeric' : 'text'; line.placeholder = kind === 'exit' ? 'A city, or a new name' : kind === 'say' ? 'Say something' : kind === 'price' ? 'Your price. Empty: not for sale' : 'A name and a web address';
    line.setAttribute('aria-label', kind === 'exit' ? 'Where this road leads: the name of a city, or a new name to found one' : kind === 'say' ? 'Say something' : kind === 'price' ? 'Your price in coin. Leave it empty to keep this lot' : 'Your door: a name and the web address it leads to'); line.value = kind === 'price' ? l.ask || '' : kind === 'door' ? [l.name, l.door && l.door.replace(/^https:\/\//, '').replace(/\/$/, '')].filter(Boolean).join('  ') : ''; line.focus(); if (kind === 'price') line.select();
  }
  function closeLine(keep) {
    const { kind, l } = P.line, text = line.value.trim();
    if (keep && kind === 'exit' && text) {
      if (COUNTRY) { const t = LINK && lookFor(l.k, text); if (t) { line.value = ''; line.placeholder = t; return; } }
      const name = text.replace(/\s+/g, ' '), old = cityNamed(name), stop = t => { line.value = ''; line.placeholder = t; };
      if (COUNTRY) { /* looked for above */ } else if (old === HERE) { stop('You are in ' + HERE); return; } if (!old && !EXIT.test(name)) { stop('Letters and numbers only'); return; }
      if (COUNTRY) { /* its tag says what comes next */ } else if (old) { EXITS.set(l.k, old); endsFor = -1; tell(`This road leads to ${old}.`); } else P.wish = { k: l.k, name };
    }
    if (keep && kind === 'say' && text) { me.saidAt = -99; say(me, text, 6); } if (kind === 'say') P.did.talk = true;
    if (keep && kind === 'price') { const v = Math.round(+text.replace(/[^\d.]/g, '')); l.ask = v > 0 ? Math.min(1e6, v) : 0; P.did.price = true; tell(l.ask ? `For sale at ${l.ask}.` : 'Not for sale.'); }
    if (keep && kind === 'door') {
      const words = text.split(/\s+/).filter(Boolean), at = words.findIndex(w => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}([/:?#]\S*)?$/i.test(w)), link = at < 0 ? '' : checkLink(/^https?:/i.test(words[at]) ? words[at] : 'https://' + words[at]);
      if (at >= 0 && !link) { line.value = ''; line.placeholder = 'Doors open to https addresses only'; return; }
      if (COUNTRY && !link && words.length) { line.placeholder = 'Add a web address: name.com'; line.value = text + ' '; return; }
      if (at >= 0) words.splice(at, 1); l.door = link; l.name = words.join(' ').slice(0, 24) || host(link); if (link) P.did.door = true;
      tell(link ? `Your door leads to ${host(link)}.` : 'Your door leads nowhere yet.');
    }
    P.line = null; line.hidden = true; cv.focus({ preventScroll: true });
  }
  line.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') closeLine(true); else if (e.key === 'Escape') closeLine(false); });
  line.addEventListener('blur', () => { if (P.line && document.hasFocus()) closeLine(true); if (P.line) line.focus(); });

  // ---- keyboard: the same acts, on whatever is beside you
  function beside() {
    const m = myPos(), all = [...state.lots.values()].map(l => ({ l, d: Math.hypot(l.x - m.x, l.y - m.y) - (mine(l) ? 0.1 : 0) })).filter(o => o.d < 1.7).sort((a, b) => a.d - b.d).map(o => o.l);
    return all.find(l => doorLink(l) || mine(l) || free(l) || landAt(l) || jobAt(l) || l.owner) || null;
  }
  function besideText(l) {
    const end = nearEnd(), to = end && EXITS.get(end.k); if (end) return to ? `The road to ${to}. Enter takes it.` : P.wish && P.wish.k === end.k ? P.wish.known === undefined ? `Enter founds ${P.wish.name}, about ${secsText(FOUND)}.` : `Enter: ${atEnd(end)[0]}.` : 'The end of the road. Enter says where it leads.';
    if (!l) return 'Nothing beside you.'; if (jobAt(l)) return 'Your device is working on this. Enter stops it.'; if (landAt(l) && !canOpen(landAt(l))) return `Land ${address(landAt(l))}. Only someone who holds land beside it can open it.`; if (landAt(l)) return `Land ${address(landAt(l))}, beside yours, nine lots. Enter opens it, about ${secsText(landPrice(landAt(l)))}.`;
    if (mine(l)) return (l.floors ? `Your building, ${l.floors} floors. Enter designs it.` : 'Your ground. Enter designs it.') + (l.floors ? ' Shift Enter writes on its door.' : '') + (l.ask ? ` For sale at ${l.ask}; Shift with up or down changes it, Delete takes it off sale.` : ' Not for sale; Shift with up puts it up for sale.');
    if (l.owner) return `${l.name || (l.floors ? 'A building' : 'Held ground')}, ${l.ask ? l.ask + ' coin' : 'not for sale'}.` + (doorLink(l) ? ` Enter steps in to ${host(l.door)}.` : '') + (l.ask ? ' Shift Enter buys it.' : '');
    return `Open ground. Enter makes it yours, about ${secsText(lotPrice(l))}.`;
  }
  const ARROW = { ArrowUp: [1, -1], ArrowRight: [1, 1], ArrowDown: [-1, 1], ArrowLeft: [-1, -1] };
  addEventListener('keydown', e => {
    if (P.shelf) { if (e.key === 'Escape' && P.shelf.close) P.shelf.close(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !typing(e) && canPaint(P.close)) { e.preventDefault(); undo(P.close); return; }
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || ['PageUp', 'PageDown'].includes(e.key)) return;
    if (e.key === 'Tab' || /^F\d/.test(e.key)) return; e.stopImmediatePropagation();
    if (P.cur && canPaint(P.close) && !e.shiftKey) {   // designing by keyboard
      const l = P.close, m = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }[e.key], t = { 1: 'block', 2: 'hammer', 3: 'brush' }[e.key]; let hit = true;
      if (m) { const { VG } = gridOf(l); P.cur = { a: Math.max(0, Math.min(VG - 1, P.cur.a + m[0])), b: Math.max(0, Math.min(VG - 1, P.cur.b + m[1])) }; tell(`Column ${P.cur.a + 1}, ${P.cur.b + 1}, ${top1(l, cellOf(P.cur.a, P.cur.b, VG))} high.`); } else if (e.key === 'Enter' || e.key === ' ') actCell(l);
      else if (t) { P.tool = t; tell({ block: 'Lay blocks.', hammer: 'Take blocks away.', brush: 'Paint.' }[t]); } else if (e.key === '[' || e.key === ']') { P.pen = (P.pen - 1 + (e.key === ']' ? 1 : 14)) % 15 + 1; P.page = +POTS[1].includes(P.pen); P.named = now() + 2500; tell(COLOUR[P.pen]); }
      else if (e.key === '+' || e.key === '=') build(l, 1); else if (e.key === 'u' && COUNTRY) pickFile(l); else if (e.key === 't' && l.fine && l.vox) turnIt(l); else hit = false; if (hit) { e.preventDefault(); return; }
    }
    const w = ARROW[e.key] || !e.shiftKey && { KeyW: [1, -1], KeyD: [1, 1], KeyS: [-1, 1], KeyA: [-1, -1] }[e.code];
    if (w && e.shiftKey) { e.preventDefault(); if (e.repeat) return; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const l = beside(); if (l && mine(l) && !l.job && !l.ask) { if (e.key === 'ArrowUp') flipTag(l); } else if (l && mine(l) && !l.job) { l.ask = Math.max(1, e.key === 'ArrowUp' ? Math.ceil(l.ask * 1.1) : Math.floor(l.ask / 1.1)); tell(`Your price is ${l.ask}.`); } return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') turnWithFade(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (w) { e.preventDefault(); const end = me.roam && me.roam.wild && me.roam.pts[me.roam.pts.length - 1], from = end ? { x: Math.round(end.x), y: Math.round(end.y) } : me.goal || { x: me.fx, y: me.fy }, m = myPos(); if (me.goal && Math.abs(me.goal.x - me.x) + Math.abs(me.goal.y - me.y) > 1.2 || end && Math.abs(end.x - m.x) + Math.abs(end.y - m.y) > 1.2) return;
      const d = DIRS.find(([a, b]) => { const s = step({ x: 0, y: 0 }, a, b); return Math.sign(s.x) === w[0] && Math.sign(s.y) === w[1]; }), x = from.x + d[0], y = from.y + d[1];
      if (inGrid(x, y) && isStreet(x, y)) { send({ x, y }, []); follow(); P.did.walk = true; P.keys = true; } else if (grassy(x, y)) { walkGround(x, y); follow(); P.did.walk = true; P.keys = true; } else tell('No way through. ' + besideText(beside())); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { const l = beside(); if (l && mine(l) && l.ask && !l.job) { e.preventDefault(); flipTag(l); } return; }
    if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; const end = nearEnd(); if (end && !P.jobs.length) { P.exit = end.k; atEnd(end)[1](); return; }
      const l = beside(); if (!l) { tell(besideText(l)); return; } if (jobAt(l)) { stopWork(jobAt(l)); return; } if (landAt(l)) { buyLand(landAt(l)); return; }
      if (mine(l)) { getClose(l); if (e.shiftKey && l.floors) openLine('door', l); else if (!l.job) { P.cur = { a: 3, b: 3 }; tell('Designing. Arrows move, Enter lays a block, 1 2 3 change tool, brackets change colour, plus adds a floor, U brings a file of yours, T turns a design, Escape leaves.'); } } else if (l.owner) { if (e.shiftKey) buyLot(l); else if (doorLink(l)) stepIn(l); else tell(besideText(l)); } else claim(l); return; }
    if (e.key === 'Escape') { follow(); return; }
    if (e.key === 't' || e.key === 'T') { e.preventDefault(); openLine('say'); }
  }, true);

  // ---- traffic for the roads there are: a few cars on two streets, more as people lay more
  let carsFor = '';
  function stepCars() {
    const k = streets.length + ',' + CITY.size + ',' + [...state.lots.values()].filter(l => l.floors).length; if (k === carsFor) return; const first = !carsFor; carsFor = k;
    const n = streets.filter(([x, y]) => besideBlock(x).some(a => besideBlock(y).some(b => CITY.has(a + ',' + b)))).length; const built = [...state.lots.values()].filter(l => l.floors).length; CFG.carMax = Math.min(14, Math.round(n / 5), built * 3); CFG.curioCount = Math.max(4, Math.min(30, Math.round(built * 3 + n / 5)));   // people come where there is something to come for
    if (first) state.curios.filter(c => !c.me).forEach((c, i) => { if (i >= CFG.curioCount) c.off = true; });
    const on = (list, m) => list.forEach((c, i) => { if (i >= m) { if (first) c.off = true; else if (!c.off) c.leave = true; } else if (c.off) { c.leave = false; enterFromHighway(c); } else c.leave = false; });
    on(state.taxis, Math.min(12, Math.round(n / 6), built * 3)); on(state.cars.filter(c => c.kind === 'van'), built ? n > 30 ? 2 : 1 : 0); on(state.cars.filter(c => c.kind === 'bike'), VIEW ? 0 : Math.min(4, built + 1)); on(state.cars.filter(c => c.kind === 'bus'), built > 1 && !VIEW ? 1 : 0); if (first) state.cars.filter(c => c.kind === 'car').forEach((c, i) => { if (i >= CFG.carMax / 2) c.off = true; });
  }

  // ---- each frame
  let lastTell = '';
  function frame(dt) {
    if (P.going) { const m = myPos(), [x, y] = nums(P.going.k); if (Math.hypot(m.x - x, m.y - y) < 0.9 || now() - P.going.t > 9000) travel(P.going.to); }
    stepCars(); stepWork(dt); stepBuyers(dt * state.speed); moveView(dt);
    if (P.inside && now() - P.inside.t > 1200 && document.visibilityState === 'visible') { P.inside = null; me.off = me.leaving = false; me.fade = 0; follow(); }
    const at = P.close && P.view !== 'me' && iso(P.close.x, P.close.y), wide = TW() * 1.5;   // what stands before the lot you look at turns to glass
    P.near = null;
    for (const l of state.lots.values()) { if (!l.floors) continue; const q = at && l !== P.close && iso(l.x, l.y), hides = VIEW ? l !== P.close && P.look && VIEW.hides(l, P.look, high(l)) : q && q.y > at.y + 1 && Math.abs(q.x - at.x) < wide && q.y - high(l) * CFG.floorPx * cam.z - TH() < at.y + TH() * 0.4, v = l.veil || 0; l.veil = REDUCED ? hides ? 0.86 : 0 : v + ((hides ? 0.86 : 0) - v) * Math.min(1, dt * 6); if (l.veil < 0.004) l.veil = 0; const open = doorLink(l) && nearDoor(l); if (open) P.near = l; const k = l.swing || 0; l.swing = REDUCED ? +!!open : k + ((open ? 1 : 0) - k) * Math.min(1, dt * 7); }
    state.litShow = P.close && mine(P.close) && P.close.floors ? now() + 200 : 0;   // your windows show their true colour while you paint
    if (P.keys && !P.cur && !me.goal) { const t = besideText(beside()); if (t !== lastTell) { lastTell = t; tell(t); } }
  }

  // ---- drawn over the city: only what you can act on, where you act on it
  function tag(x, y, text, act, quiet) {   // amber: tap it. A quiet one is a hint, and forgives a tap on itself
    const on = act && !quiet, h = on ? 34 : 27; ctx.font = `${on ? 700 : 600} ${on ? 14 : 13}px ${FONT}`; const w = Math.min(innerWidth - 16, ctx.measureText(text).width + (on ? 30 : 22)); x = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)); y = Math.max(8, Math.min(innerHeight - h - 8, y - h));
    if (on) { ctx.fillStyle = 'rgba(0,0,0,.28)'; roundRect(x, y + 3, w, h, h / 2); ctx.fill(); } ctx.fillStyle = on ? AMBER : 'rgba(15,17,23,.88)'; roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = on ? '#14171e' : '#f5f6f8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + w / 2, y + h / 2 + 0.5, w - 16);
    if (act) { const p = Math.max(0, 44 - h) / 2; P.tags.push({ x: x - 4, y: y - p, w: w + 8, h: h + p * 2, act, text, quiet }); }
  }
  function drawWork(l) {
    const j = l.job, o = j.k ? nums(j.k) : [l.x, l.y], p = iso(...o), all = j.all, k = COUNTRY ? 1 - Math.exp(-(now() - j.t) / 12000) : Math.min(1, (j.spent + j.done) / all), big = j.kind === 'land' ? 3 : 0.9, h = TH() * big, c = plot(...o, big); c.push(c[0]);
    ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.3)'; poly(c); ctx.stroke();
    ctx.strokeStyle = AMBER; ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let i = 0; i < 4 && k * 4 > i; i++) { const q = lerpP(c[i], c[i + 1], Math.min(1, k * 4 - i)); ctx.lineTo(q.x, q.y); } ctx.stroke();
    if (COUNTRY) { tag(p.x, p.y + h + 34, now() - j.t < 60000 ? 'Waiting for the chain' : 'Still waiting for the chain'); return; }
    tag(p.x, p.y + h + 34, l === P.jobs[0] ? `Working · ${timeText(all - j.spent - j.done)} · tap to stop` : 'Next · tap to stop', () => stopWork(l));
  }
  function drawPull(l) {
    const g = P.grip && P.grip.kind === 'pull' ? P.grip : null, n = g ? pulled(g) : 0, p = iso(l.x, l.y), fp = CFG.floorPx * cam.z, h0 = grab(l);
    if (n && VIEW) { ctx.strokeStyle = AMBER; ctx.lineWidth = 2; for (let i = 0; i <= n; i++) { const c = LOOKS.map(([a, b]) => iso(l.x + a * 0.39, l.y + b * 0.39, high(l) + i)); poly(c); ctx.fillStyle = 'rgba(255,184,74,.16)'; ctx.fill(); ctx.stroke(); if (i) c.forEach((q, k) => { const e = iso(l.x + LOOKS[k][0] * 0.39, l.y + LOOKS[k][1] * 0.39, high(l) + i - 1); window.line(q, e); }); } }
    else if (n) { const w = TW() * 0.78 * topS(l), h = TH() * 0.78 * topS(l), b = up(p, l.floors * fp);
      for (let i = 1; i <= n; i++) { const q = up(b, i * fp); poly([{ x: q.x - w, y: q.y }, { x: q.x, y: q.y + h }, { x: q.x + w, y: q.y }, { x: q.x + w, y: q.y + fp }, { x: q.x, y: q.y + h + fp }, { x: q.x - w, y: q.y + fp }]); ctx.fillStyle = 'rgba(255,184,74,.28)'; ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.stroke(); } }
    const y = g ? Math.max(94, Math.min(h0.y, g.y)) : h0.y + Math.sin(state.time * 3) * 2;
    ctx.beginPath(); ctx.arc(h0.x, y, 15, 0, 7); ctx.fillStyle = AMBER; ctx.fill(); ctx.strokeStyle = '#14171e'; ctx.lineWidth = 2.5; ctx.lineCap = ctx.lineJoin = 'round';
    for (const d of [-5, 1]) { ctx.beginPath(); ctx.moveTo(h0.x - 5, y + d + 5); ctx.lineTo(h0.x, y + d); ctx.lineTo(h0.x + 5, y + d + 5); ctx.stroke(); }
    tag(h0.x, y - 20, g && n ? `${n} floor${n > 1 ? 's' : ''} · ${secsText(floorsCost(l, n))}` : COUNTRY ? `One more floor · ${floorsCost(l, 1) ? floorsCost(l, 1) + ' coin' : 'free'}` : P.did.raise || !P.did.paint ? `Floor · ${floorsCost(l, 1)} coin` : `Tap for a floor, ${floorsCost(l, 1)} coin. Pull for more`);
    return { x: h0.x, y: y - 22 };
  }
  // Things, not buttons: they lie on the pavement, and the one you pick up is in your hand until you take another.
  const inked = (path, w, col) => { ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = w + 3; path(); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; path(); ctx.stroke(); };
  const seg = (x0, y0, x1, y1) => () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  function thing(t, x, y, k = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); const pen = inks(P.close)[P.pen] || '#fff';
    if (t === 'block') { const c = P.close ? inkOf(P.close, P.pen) : PAL[P.pen] || PAL[1]; ctx.lineJoin = 'round'; for (const [q, f] of [[[[-14, -6], [0, 1], [0, 16], [-14, 9]], 0.88], [[[0, 1], [14, -6], [14, 9], [0, 16]], 0.7], [[[-14, -6], [0, -13], [14, -6], [0, 1]], 1.08]]) { poly(q.map(([x, y]) => ({ x, y }))); ctx.fillStyle = rgb(c.map(v => Math.min(255, v * f))); ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); } }
    else if (t === 'hammer') { inked(seg(-10, 13, 5, -5), 4, '#c98f55'); inked(seg(-3, -12, 12, 1), 8, '#aeb6c2'); }
    else if (t === 'brush') { inked(seg(12, -13, -1, 3), 4, '#c98f55'); ctx.beginPath(); ctx.ellipse(-6, 8, 9, 6, -0.85, 0, 7); ctx.fillStyle = pen; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    else { const turn = t === 'turn', head = turn ? [[5, -7], [17, -9], [14, 4]] : [[-15, -2], [-1, -2], [-9, -13]];   // painted on the ground
      inked(() => { ctx.beginPath(); if (turn) ctx.ellipse(0, 2, 14, 8, 0, -0.5, 4.2); else ctx.arc(1, 2, 10, -2.4, 2.2); }, 3, '#fff'); poly(head.map(([x, y]) => ({ x, y }))); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
  }
  const under = (x, y, r) => { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.35, 0, 0, 7); ctx.fill(); };
  // Buildings to start from, on bare ground of yours. One tap stands one up, and all of it can be changed.
  const MODELS = [{ name: 'Cafe', floors: 1, style: 'glass' }, { name: 'House', floors: 2, style: 'brick' }, { name: 'Tower', floors: 4, style: 'stone' }, { name: 'Blocks', floors: 0 }, { name: 'Your file', file: true, floors: 0 }, { name: 'Designs', shelf: true, floors: 0 }];
  const bare = l => COUNTRY && !l.floors && !l.vox && !l.ground && P.scratch !== l;
  function stand(l, m) {
    keep(l); plan(l, m.floors, m.style); l.df = 0;
    P.did.paint = true; SFX.build(); tell(`A ${m.name.toLowerCase()}. Change it as you like, then save.`);
  }
  // An uploaded design on your lot: yours to change, and its designer is paid once, when you save.
  function wear(l, d) {
    if (!mine(l)) return; d = { ...d, blocks: D.turn(d.blocks, frontOf(l)) }; const f = Math.min(LMAX, Math.max(l.floors, d.floors)); keep(l); plan(l, f, l.floors ? l.style : 'brick'); l.fine = true; l.vox = d.blocks.slice(); l.pal = d.colours || null; l.lights = null; l.ghost = null; l.by = d.id; l.fee = d.deed || d.owner === who() ? 0 : d.price || 0; l.deed = d.deed || null; if (d.deed) d.id = who() + '/' + d.deed.slug; changed(l); l.by = d.id; l.df = VIEW ? 0 : l.floors;
    P.did.paint = P.did.raise = true; getClose(l); SFX.build(); tell(d.deed ? `${d.name} stands on your lot. Turn it, change it, then save.` : `${d.name}. Change it as you like, then save.`);
  }
  // What stands on a lot, in small blocks, to put on the shelf.
  function inFine(l) {
    if (l.fine) return l.vox; const v = solid(l); if (!v) return null; const o = new Uint8Array(FINE.VH * FINE.VA); for (let k = 0; k < FINE.VH; k++) for (let b = 0; b < FINE.VG; b++) for (let a = 0; a < FINE.VG; a++) o[k * FINE.VA + b * FINE.VG + a] = v[(k >> 1) * VA + (b >> 1) * VG + (a >> 1)] || 0; return o;
  }
  function shelf(l, edit) {
    if (P.shelf || !LINK) { if (!LINK) say2('Reaching the country. Try again in a moment'); return; } P.shelf = true; P.hot = null;
    import('./client/shelf.mjs').then(m => { P.shelf = m.open({ link: LINK, floorCost: f => Math.max(0, spentOn(Math.max(f, l ? l.floors : 0)) - spentOn(l ? l.laid || 0 : 0)), mine: () => { const blocks = l && inFine(l); return blocks && { blocks: asDesign(l, blocks), colours: l.fine && l.pal || null }; }, stand: l && (d => wear(l, d)), take: f => takeFile(f, l), carry: d => { carry(d); say2(`You have ${d.name} with you. Get a lot and it stands there`); }, edit, hidden: a => isHidden(stranger(a)), closed: () => { P.shelf = null; cv.focus({ preventScroll: true }); }, say: say2 }); }, () => { P.shelf = null; say2('The shelf didn’t load. Try again'); });
  }
  function pile(x, y) {   // drawings in a heap
    for (const [a, b, t, c] of [[-5, 3, -0.2, '#cfd9e6'], [5, 1, 0.16, '#f3e3b8'], [0, -3, -0.04, '#fffaf0']]) { ctx.save(); ctx.translate(x + a, y + b); ctx.rotate(t); ctx.fillStyle = c; ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(-15, -13, 30, 26); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.strokeStyle = '#3f6fb0'; ctx.lineWidth = 1.8; ctx.beginPath(); for (const [i, [a, b]] of [[-8, 5], [-8, -4], [0, -11], [8, -4], [8, 5], [-8, 5]].entries()) i ? ctx.lineTo(x + a, y + b) : ctx.moveTo(x + a, y + b); ctx.stroke();
  }
  function sheet(x, y) {   // a file, with a block on it
    poly([[-14, -18], [6, -18], [14, -10], [14, 16], [-14, 16]].map(([a, b]) => ({ x: x + a, y: y + b }))); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.3; ctx.stroke(); poly([[6, -18], [6, -10], [14, -10]].map(([a, b]) => ({ x: x + a, y: y + b }))); ctx.fillStyle = '#cfd9e6'; ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(x, y + 3); ctx.scale(0.6, 0.6); const pen = P.pen; P.pen = 10; thing('block', 0, 0); P.pen = pen; ctx.restore();
  }
  // ---- your own file: from your device to your lot in one step. Its name, and who may build it, can wait.
  const picker = document.createElement('input'); picker.type = 'file'; picker.hidden = true; picker.id = 'vox'; if (!matchMedia('(pointer:coarse)').matches) picker.accept = '.vox'; document.body.append(picker);   // phones grey out a kind of file they don't know
  let pickFor = null; picker.onchange = () => { const f = picker.files[0]; picker.value = ''; if (f) takeFile(f, pickFor); };
  const pickFile = l => { pickFor = l; picker.click(); }, CARRY = PLAY_KEY + '.carry';
  function carry(c) { P.carry = c; try { if (c) localStorage.setItem(CARRY, JSON.stringify({ deed: c.deed, text: D.code(c.blocks, c.colours) })); else localStorage.removeItem(CARRY); } catch (_) { /* private window */ } }
  if (COUNTRY) later.push(() => { try { const c = JSON.parse(localStorage.getItem(CARRY)), q = c && D.decode(c.text); if (q) P.carry = { ...q, deed: c.deed, name: c.deed.name, floors: D.floorsFor(q.blocks) }; } catch (_) { /* nothing carried */ } });
  async function takeFile(f, l) {
    if (!D || !LINK || !COUNTRY) { say2('Reaching the country. Try again in a moment'); return; }
    try {
      if (f.size > 8e6) throw new Error('That file is too big. A lot is 16 blocks wide'); let q; try { q = D.readVox(await f.arrayBuffer()); } catch (e) { throw /\.vox$/i.test(f.name) ? e : new Error('Skylot builds from .vox files. Save yours as .vox, from MagicaVoxel or another voxel editor'); }
      const name = f.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 32); let by = ''; try { by = localStorage.getItem('skylot.designer') || ''; } catch (_) { /* private window */ }
      const deed = { slug: D.slug(name) || 'design', name: D.slug(name) ? name : 'Design', words: '', by, price: null }, d = { blocks: q.blocks, colours: q.colours, deed, name: deed.name, floors: D.floorsFor(q.blocks) }; D.record({ ...deed, ...q });
      if (P.shelf && P.shelf.close) P.shelf.close(); if (l && mine(l) && !l.job && !l.pending) { carry(null); wear(l, d); } else { carry(d); say2(own().length ? `You have ${d.name} with you. Tap a lot of yours` : `You have ${d.name} with you. Get a lot and it stands there`); }
      if (q.smaller > 1) say2(`${d.name}, ${q.smaller} times smaller: a lot is 16 blocks wide`);
    } catch (e) { say2(e.message); sound('no'); }
  }
  const own = () => [...state.lots.values()].filter(mine), files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const landed = (x, y) => { const t = pick(x, y), l = t && lot(...t); return l && mine(l) ? l : P.close && mine(P.close) ? P.close : null; };   // the lot under it, or the one you are at
  addEventListener('dragover', e => { if (!files(e) || !COUNTRY) return; e.preventDefault(); P.drag = { x: e.clientX, y: e.clientY, t: now() }; });
  addEventListener('dragleave', e => { if (!e.relatedTarget) P.drag = null; });
  addEventListener('drop', e => { if (!files(e) || !COUNTRY) return; e.preventDefault(); P.drag = null; const f = e.dataTransfer.files[0]; if (f) takeFile(f, P.shelf ? P.close : landed(e.clientX, e.clientY)); });
  // Which way a building's front faces, and its blocks turned to that from a design, or back to one.
  const frontOf = l => D.towards(doorOn(l, true).d), asDesign = (l, v) => D.turn(v, 4 - frontOf(l));
  function turnIt(l) { keep(l); l.vox = D.turn(l.vox, 1); changed(l); sound('tap'); tell('Turned a quarter.'); }
  // What the building is called, whose it is and who may build it: a label on the cloth, yours to tap.
  const KNOWN = new Map(), known = l => { if (l.deed) return l.deed; const d = KNOWN.get(l.by); if (!d && LINK) { KNOWN.set(l.by, { wait: true }); LINK.design(l.by).then(d => KNOWN.set(l.by, d || { gone: true }), () => KNOWN.delete(l.by)); } return d; };
  const mineBy = l => l.by && l.by.split('/')[0] === who(), priceText = p => p === null ? 'only you can build it' : p ? `${p} coin for others` : 'free for all';
  function drawLabels(l) {
    const y = P.pots.cloth.y - 2, right = P.pots.cloth.x + P.pots.cloth.w - 6, list = [];
    if (l.fine && l.vox) { const d = l.by && known(l); list.push(['Turn building', () => turnIt(l)]); if (d && d.name) list.push(mineBy(l) ? [`${d.name} · ${priceText(d.price)}`, () => nameIt(l, d)] : [`${d.name}${d.by ? ', by ' + d.by : ''}`, null]); }
    if (P.carry) list.push([`Stand ${P.carry.name} here`, () => { const c = P.carry; carry(null); wear(l, c); }]);
    let x = right; for (const [text, act] of list) { ctx.font = `700 13px ${FONT}`; const room = x - 10, w = Math.min(room, ctx.measureText(text).width + 24); if (w < 60) break; ctx.beginPath(); ctx.roundRect(x - w, y - 32, w, 34, [9, 9, 0, 0]); ctx.fillStyle = act ? '#fffaf0' : '#e9dfc8'; ctx.fill(); ctx.strokeStyle = act ? '#a5711a' : '#b9a67e'; ctx.lineWidth = act ? 2 : 1.5; ctx.stroke(); ctx.fillStyle = '#14171e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2, y - 14, w - 14); P.tags.push({ x: x - w, y: y - 40, w, h: 44, act: act || (() => {}), text }); x -= w + 6; }
    P.pots.labels = list.length ? 36 : 0;
  }
  function nameIt(l, d) { shelf(l, { look: { blocks: d.blocks || asDesign(l, l.vox), colours: d.blocks ? d.colours : l.pal || null }, is: d, ...(l.deed ? { keep: o => { keep(l); l.deed = { ...o, slug: LINK.D.slug(o.name) }; l.by = who() + '/' + l.deed.slug; say2(o.price === null ? 'Only you can build it. Save to keep it' : 'It goes on the shelf when you save'); } } : { slug: l.by.split('/')[1], saved: () => KNOWN.delete(l.by) }) }); }
  function drawModels(l, p, gap, y0) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14171e'; ctx.font = `700 14px ${FONT}`; ctx.fillText('Pick one to start. You can change it all', p.x, y0 + 4);
    if (!VIEW) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; const c = plot(l.x, l.y, 0.78); poly([...c, c[0]]); ctx.stroke(); }
    MODELS.forEach((m, i) => { const x = p.x + (i - (MODELS.length - 1) / 2) * gap * 7.7 / MODELS.length, y = y0 + 96, w = 23, d = 12, h = m.floors * 11, wall = { brick: [186, 100, 76], glass: [128, 178, 212], stone: [196, 188, 172] }[m.style], face = (q, c) => { poly(q.map(([a, b]) => ({ x: x + a, y: y - b }))); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.3; ctx.stroke(); }, tone = (c, f) => rgb(c.map(v => Math.min(255, v * f)));
      P.pots.push({ x, y: y0 + 76, r: 28, model: m }); under(x, y + 8, 27);
      if (m.shelf) pile(x, y - 14); else if (m.file) sheet(x, y - 14); else if (!m.floors) { for (const [a, b, c] of [[-9, 4, 3], [9, 4, 4], [0, 17, 10]]) { ctx.save(); ctx.translate(x + a, y - b); ctx.scale(0.72, 0.72); const pen = P.pen; P.pen = c; thing('block', 0, 0); P.pen = pen; ctx.restore(); } }
      else { face([[-w, 0], [0, -d], [0, h - d], [-w, h]], tone(wall, 0.92)); face([[0, -d], [w, 0], [w, h], [0, h - d]], tone(wall, 0.72)); face([[-w, h], [0, h - d], [w, h], [0, h + d]], tone(wall, 1.1));
        for (let f = 0; f < m.floors; f++) for (const s of [-1, 1]) for (const u of [0.22, 0.6]) { const a = (1 - u) * w, b = (1 - (1 - u)) * -d, e = 0.2 * w, k = f * 11 + 3; poly([[a, b], [a - e, b - 0.2 * d], [a - e, b - 0.2 * d + 5], [a, b + 5]].map(([q, t]) => ({ x: x + s * q, y: y - (t + k) }))); ctx.fillStyle = m.style === 'glass' ? '#e6f4ff' : '#33424f'; ctx.fill(); } }
      const c = floorsCost({ floors: 0 }, m.floors); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14171e'; ctx.font = `700 13px ${FONT}`; ctx.fillText(m.name, x, y0 + 124); ctx.font = `600 12px ${FONT}`; ctx.fillStyle = '#5b4a2a'; ctx.fillText(m.shelf ? 'by people' : m.file ? '.vox' : !m.floors ? 'your own' : c ? `${c} coin` : 'free', x, y0 + 141); });
  }
  function drawPots(l) {
    if (!l.fine && P.size < 1) P.size = 1; P.pots = []; const p = iso(l.x, l.y), gap = Math.min(46, (innerWidth - 16) / 8), y0 = Math.min(innerHeight - 212, p.y + TH() + 46);
    { const x0 = p.x - gap * 4 - 2, x1 = p.x + gap * 4 + 2, a = y0 - 24, b = y0 + 170, cloth = [[x0 + 5, a], [x1 - 2, a + 3], [x1, b - 4], [x0, b]].map(([x, y]) => ({ x, y }));   // a drop cloth, so nothing walking behind hides them
      poly(cloth.map(q => ({ x: q.x + 3, y: q.y + 5 }))); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill(); poly(cloth); ctx.fillStyle = '#e9dfc8'; ctx.fill(); ctx.strokeStyle = '#b9a67e'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.setLineDash([6, 5]); poly([[x0 + 11, a + 6], [x1 - 8, a + 9], [x1 - 6, b - 10], [x0 + 6, b - 6]].map(([x, y]) => ({ x, y }))); ctx.strokeStyle = 'rgba(150,126,80,.55)'; ctx.stroke(); ctx.setLineDash([]); }
    P.pots.cloth = { x: p.x - gap * 4 - 2, y: y0 - 24, w: gap * 8 + 4, h: 194 };
    if (bare(l)) { drawModels(l, p, gap, y0); return; } drawLabels(l);
    TOOLS.forEach((t, i) => { if (t === 'undo' && !(COUNTRY && l.draft) && !(l.hist && l.hist.length > (P.grip && P.grip.kind === 'paint' ? 1 : 0))) return; const x = p.x + (i - 2) * gap * 1.6, held = P.tool === t; P.pots.push({ x, y: y0 + 6, r: 27, tool: t });
      if (held) { ctx.setLineDash([4, 5]); ctx.strokeStyle = '#a5711a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y0 + 4, 22, 12, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); }   // its place is empty: you have it
      else { if (i < 3) under(x, y0 + 15, 17); thing(t, x, y0); }
      ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (held) { ctx.fillStyle = AMBER; roundRect(x - 36, y0 + 21, 72, 18, 9); ctx.fill(); } ctx.fillStyle = '#14171e'; ctx.fillText(held && t === 'block' ? SIZE[P.size] + ' block' : NAMES[i], x, y0 + 30); });
    if (now() < (P.sized || 0)) tag(p.x, y0 - 42 - P.pots.labels, `${SIZE[P.size]} pieces. Tap it again for ${SIZE[sizes(l)[(sizes(l).indexOf(P.size) + 1) % sizes(l).length]].toLowerCase()} ones`);
    const page = POTS[P.page], spot = i => ({ x: p.x + (i < 5 ? i - 2 : i - 6.5) * gap * 1.6, y: y0 + 72 + (i < 5 ? 0 : 62) });
    { const { x, y } = spot(8); P.pots.push({ x, y, r: 28, more: true }); under(x, y + 8, 24);   // the other colours, one tap away, always in the same place
      POTS[1 - P.page].slice(0, 3).forEach((c, i) => { const a = x + [-10, 10, 0][i], b = y + [-9, -9, -3][i]; ctx.fillStyle = '#cfd4dc'; ctx.strokeStyle = 'rgba(15,17,23,.7)'; ctx.lineWidth = 1.2; roundRect(a - 10, b - 3, 20, 12, 4); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(a, b - 3, 10, 5, 0, 0, 7); ctx.fillStyle = inks(l)[c]; ctx.fill(); ctx.stroke(); });
      ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14171e'; ctx.fillText('More', x, y + 19); }
    if (COUNTRY && P.page) { const { x, y } = spot(7); P.pots.push({ x, y, r: 28, model: { shelf: true } }); under(x, y + 12, 24); pile(x, y - 4); ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14171e'; ctx.fillText('Designs', x, y + 19); }   // beside the other colours, for a lot already built on
    for (let i = 0; i < page.length; i++) { const c = page[i], { x, y } = spot(i), on = P.pen === c && P.tool !== 'hammer', yy = y - (on ? 6 : 0), r = 21; P.pots.push({ x, y, r: 28, i: c });
      under(x, y + 16, r + 3); ctx.fillStyle = on ? '#fff' : '#cfd4dc'; ctx.strokeStyle = 'rgba(15,17,23,.7)'; ctx.lineWidth = 1.5; roundRect(x - r, yy - 4, r * 2, 21, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, yy - 4, r, 10, 0, 0, 7); ctx.fillStyle = inks(l)[c]; ctx.fill(); ctx.strokeStyle = on ? AMBER : 'rgba(15,17,23,.7)'; ctx.lineWidth = on ? 3.5 : 1.5; ctx.stroke();
      if (c === LAMP) glow(x, yy - 4, 22, 'rgba(255,226,130,.7)'); if (c === GLASS) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; window.line({ x: x - 6, y: yy - 2 }, { x: x - 1, y: yy - 7 }); window.line({ x: x - 1, y: yy - 2 }, { x: x + 4, y: yy - 7 }); }
      if (on && now() < (P.named || 0)) tag(p.x, y0 + 186, c === LAMP ? 'Lamp: lights up at night' : c === GLASS ? 'Glass: lights up at night' : colourName(l, c)); }
    const m = iso(myPos().x, myPos().y), k = Math.max(0.9, cam.z / 4); if (!me.off) VIEW ? thing(P.tool, head().x + 20, head().y + 22, 0.8) : thing(P.tool, m.x + 5 * cam.z, m.y - 8 * cam.z, k);   // in your hand
    if (P.hot && !P.grip && !P.cur) { const g = gripAt(P.hot.x, P.hot.y); if (g && g.kind === 'paint') thing(P.tool, P.hot.x + 20, P.hot.y + 18, 0.8); }   // and beside the mouse
  }
  // A tap that cannot work says why, where you tapped.
  function why(x, y, text) { if (P.oops && now() < P.oops.until && P.oops.text === text) { P.oops.x = x; P.oops.y = y; return; } P.oops = { x, y, text, until: now() + 2200 }; tell(text); sound('no'); }
  const SOUND = { lay: () => tone(300 + Math.random() * 60, 0.07, 'triangle', 0.08, 180), take: () => burst(0.08, 1400, 0.12), paint: () => burst(0.06, 3200, 0.05), tap: () => tone(620, 0.05, 'sine', 0.05), no: () => tone(150, 0.12, 'sine', 0.07, 110) }, sound = k => { P.heard = k; SOUND[k](); };
  const POTS = [[1, 3, 4, 5, 7, 9, 10, 13], [2, 6, 8, 11, 12, 14, 15]];   // eight to hand, big enough for a finger, and the rest
  const colourName = (l, c) => { if (!(l && l.fine && l.pal) || c === GLASS || c === LAMP) return COLOUR[c]; const h = l.pal[c]; return COLOUR[D.nearest(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))]; };
  const COLOUR = ['', 'White', 'Black', 'Red', 'Orange', 'Yellow', 'Lime', 'Green', 'Teal', 'Pale blue', 'Blue', 'Purple', 'Pink', 'Brown', 'Sand', 'Grey'];
  // One hint at a time, on the thing itself, gone for good once you have done it.
  function hint(pull) {
    if (P.line || P.grip || P.jobs.length || now() < (P.sized || 0)) return; const d = P.did, m = head(), own = [...state.lots.values()].filter(mine), l = P.close, top = q => up(roof(q), 40);
    if (!d.walk && !(l && mine(l))) return tag(m.x, m.y, 'Tap the ground to walk');
    if (!CTL.did.turn && !me.off && P.view === 'me' && !me.goal) { const f = iso(myPos().x, myPos().y), t = pick(f.x, f.y - 5 * cam.z), o = t && lot(...t); if (o && o.floors && dsum(o.x, o.y) > dsum(myPos().x, myPos().y)) return tag(m.x, m.y, narrow() ? 'Twist two fingers to see behind' : 'Drag with the right button to see behind'); }
    if (COUNTRY && !own.length) { lookAround(m); return; }
    if (!d.claim && !COUNTRY) { const q = myPos(), o = !P.pick && !P.land && !P.exit && [...state.lots.values()].filter(free).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0]; if (o) { const p = iso(o.x, o.y); tag(p.x, p.y - 12, 'Tap this ground', () => selectAt(p.x, p.y), true); } return; }
    if (own.length && !(d.paint && d.raise && d.door && d.price && d.leave)) {
      if (!l || !mine(l)) { if (d.leave) return; const t = top(own[0]); return tag(t.x, t.y, 'Yours. Tap it to build', () => getClose(own[0]), true); }
      if (!P.pots.length) return; const b = l.floors ? doorBox(l) : null, below = P.pots[0].y - 40 - (P.pots.labels || 0);
      if (bare(l)) return; if (!d.paint) return tag(iso(l.x, l.y).x, below, 'Tap your ground to lay a block');
      if (!d.raise) return;   // the handle says so itself
      if (!d.door && b) { const t = tagAt(l), x = b.x + b.w / 2, y = Math.min(b.y + b.h + 24, P.pots.labels ? P.pots.cloth.y - 44 : Infinity); return tag(Math.abs(t.y - y) < 36 ? Math.min(innerWidth - 124, Math.max(x, t.x + tagW(l) / 2 + 130)) : x, y, 'Tap your door to say where it leads', () => openLine('door', l), true); }
      if (!d.price) { const t = tagAt(l); return tag(t.x + 30, t.y + 46, 'Tap to set a price', () => openLine('price', l), true); }
      return tag(iso(l.x, l.y).x, below, 'Tap the street to walk on');
    }
    if (!d.visit && !P.near) { const o = [...state.lots.values()].find(q => doorLink(q) && !mine(q)); if (o && P.view === 'me') { const b = doorBox(o); tag(b.x + b.w / 2, b.y + b.h + 24, 'Tap a door to visit', () => tapDoor(o), true); } return; }
    if (d.visit && !d.talk && P.view === 'me' && !me.off && still() && !toDo(beside())) return tag(m.x, m.y, 'Tap yourself to talk', () => openLine('say'), true);
    if (d.talk && !d.road && P.view === 'me' && !P.road && !P.pick && !P.land) for (const q of own) for (const [a, b] of DIRS) { const r = roadAt(q.x + a, q.y + b); if (r && r.joins) { const s = iso(q.x + a, q.y + b); return tag(s.x, s.y - 8, 'Want a road? Tap here', () => { P.road = r; }, true); } }
    if (d.talk && !d.found && P.view === 'me' && !me.goal && !P.road && !P.pick && !P.land && !P.exit) { const s = (P.signs || []).find(s => s.x > 60 && s.x + s.w < innerWidth - 60 && s.y > 90 && s.y < innerHeight - 90); if (s) return tag(s.x + s.w / 2, s.y - 22, EXITS.get(s.e.k) ? 'This road leads out of town' : 'Where should this road lead?', () => tapEnd(s.e), true); }
  }
  // The tag under your finger, or one that was there a moment ago: the view may be moving as you tap.
  const tagUnder = (x, y) => { for (const o of [{ tags: P.tags }, ...P.trail.toReversed()]) { const q = o.tags.findLast(q => inRect(q, x, y)), t = q && P.tags.find(t => t.text === q.text); if (t) return t; } };
  function draw() {
    P.trail = P.trail.filter(o => now() - o.t < 350); P.trail.push({ t: now(), tags: P.tags }); P.tags = [];
    if (VIEW) { if (!me.off && P.view === 'me') { const m = myPos(), c = []; for (let i = 0; i < 20; i++) c.push(iso(m.x + Math.cos(i * 0.314) * 0.045, m.y + Math.sin(i * 0.314) * 0.045)); poly(c); for (const [s, w] of [['rgba(20,24,34,.45)', 5], ['rgba(255,255,255,.85)', 2]]) { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.stroke(); } } }   // a ring at your feet: this one is you
    else if (!me.off) { ctx.globalAlpha = 0.35; const f = me.fade; me.fade = 1; drawCurio(me); me.fade = f; ctx.globalAlpha = 1; }   // seen faintly through whatever stands in front
    if (P.mark) { const k = (now() - P.mark.t) / 500; if (k > 1) P.mark = null; else { const p = iso(P.mark.x, P.mark.y); ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 * k, 8 * k, 0, 0, 7); ctx.stroke(); } }
    for (const l of P.jobs) if (l.job) drawWork(l);
    drawLand(); drawEnds(); drawAsks(); const l = P.close; let pull = null; P.pots = [];
    if (l && l.owner && !l.job && !l.pending && cam.z >= 1) drawPrice(l);
    if (!COUNTRY) { const text = P.news && now() < P.news.until ? P.news.t : P.coin ? 'coin from sales' : ''; if (text || P.coin) tag(innerWidth / 2, 38, (P.coin ? `${P.coin} coin · ` : '') + (P.coin && text === 'coin from sales' ? 'spent before any work' : text)); }
    if (P.pick && free(P.pick)) { const p = iso(P.pick.x, P.pick.y); poly(plot(P.pick.x, P.pick.y, 0.9)); ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke(); const q = P.pick; tag(p.x, p.y + TH() + 48, `Make it yours · ${secsText(lotPrice(q))}`, () => { P.pick = null; claim(q); }); }
    if (P.land && forSale().includes(P.land)) { const b = P.land, m = midOf(b), p = iso(m.x, m.y), ok = canOpen(b), c = ok ? landPrice(b) : 0; poly(plot(m.x, m.y, 2.9)); ctx.strokeStyle = ok ? AMBER : '#fff'; ctx.lineWidth = 3; ctx.stroke();
      if (!ok) tag(p.x, p.y + 60, 'Own a lot beside this land to open it'); else tag(p.x, p.y + 64, `Open 9 lots · ${secsText(c)}`, () => { P.land = null; buyLand(b); }); }
    if (P.exit && !P.line && !P.jobs.some(q => q.job && q.job.k === P.exit)) { const e = roadEnds().find(e => e.k === P.exit); if (!e) P.exit = null; else { const p = iso(e.x, e.y), [text, act] = atEnd(e); poly(plot(e.x, e.y, 1.05)); ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke();
      tag(p.x, p.y + TH() + 34, text, act); } }
    if (P.road && P.road.l.job) P.road = null;
    if (P.road) { const r = P.road, t = roadTiles(r.e), a = t[0], z = t[EVERY], s = r.e.v ? [0.5, 0] : [0, 0.5], g = r.e.v ? [0, 0.5] : [0.5, 0], q = iso(...t[EVERY / 2]);
      poly([iso(a[0] - s[0] - g[0], a[1] - s[1] - g[1]), iso(a[0] + s[0] - g[0], a[1] + s[1] - g[1]), iso(z[0] + s[0] + g[0], z[1] + s[1] + g[1]), iso(z[0] - s[0] + g[0], z[1] - s[1] + g[1])]); ctx.fillStyle = r.joins ? 'rgba(255,184,74,.22)' : 'rgba(255,255,255,.14)'; ctx.fill(); ctx.strokeStyle = r.joins ? AMBER : '#fff'; ctx.lineWidth = 3; ctx.stroke();
      if (r.joins) tag(q.x, q.y + 70, `Lay a road · ${secsText(r.cost)}`, () => { P.road = null; buyRoad(r); }); else tag(q.x, q.y + 60, 'A road has to join another road'); }
    if (P.carry && canPaint(l) && bare(l)) { const c = P.carry; carry(null); wear(l, c); }
    else if (P.carry && !(l && mine(l))) tag(innerWidth / 2, innerHeight - 16, `Carrying ${P.carry.name} · tap to put it away`, () => carry(null), true);
    if (P.drag && now() - P.drag.t < 900) { const q = landed(P.drag.x, P.drag.y); if (q) { poly(plot(q.x, q.y, 0.9)); ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.stroke(); } tag(P.drag.x, P.drag.y - 18, q ? 'Let go: it stands here' : 'Let go: you carry it to a lot'); }
    if (canPaint(l)) { drawTarget(l); drawPots(l); if (l.floors < LMAX && !bare(l)) pull = drawPull(l); }
    const h = P.hot && !P.grip && [...state.lots.values()].find(q => doorLink(q) && cam.z >= 1.1 && inRect(doorBox(q), P.hot.x, P.hot.y));
    for (const q of new Set([P.near, h, l])) if (q && doorLink(q) && !P.line && !(q === l && mine(q))) { const b = doorBox(q); tag(b.x + b.w / 2, b.y + b.h + 24, (q === P.near ? 'Step in · ' : '') + host(q.door), q === P.near ? () => stepIn(q) : null); }
    if (COUNTRY) drawPurse(); hint(pull);
    if (P.oops && now() < P.oops.until) tag(Math.max(150, Math.min(innerWidth - 150, P.oops.x)), Math.max(40, P.oops.y - 46), P.oops.text);
    if (P.line) { const t = P.line.kind === 'exit' ? (q => ({ x: Math.max(60, Math.min(innerWidth - 60, q.x)), y: Math.max(60, Math.min(innerHeight - 120, q.y)) }))(iso(P.line.l.x, P.line.l.y)) : P.line.kind === 'say' ? up(head(), VIEW ? 40 : 40 - 2 * cam.z) : P.line.kind === 'price' ? (t => ({ x: t.x + 60, y: t.y - 21 }))(tagAt(P.line.l)) : (b => ({ x: b.x + b.w / 2, y: b.y - 46 }))(doorBox(P.line.l)), v = window.visualViewport, H = v ? v.height : innerHeight, w = line.offsetWidth;
      line.style.left = Math.max(8, Math.min(innerWidth - w - 8, t.x - w / 2)) + 'px'; line.style.top = Math.max(8, Math.min(H - 56, t.y)) + 'px'; }
  }
  // ---- kept: the city as it stands, in this browser. Written while the page is in view and as you leave
  // it, never halfway through a payment; read once, here, on top of the city everybody starts with.
  const KEY = PLAY_KEY, KEPT = !new URLSearchParams(location.search).has('fresh'), PLAIN = ['owner', 'floors', 'style', 'sign', 'name', 'door', 'ask', 'was', 'built', 'put', 'base', 'laid', 'fine', 'by', 'fee', 'deed'];
  const pack = a => a ? Array.from(a, v => v.toString(16)).join('').replace(/0+$/, '') : undefined, unpack = (t, n) => { const a = new Uint8Array(n); for (let i = 0; i < t.length && i < n; i++) a[i] = parseInt(t[i], 16) || 0; return a; };
  const voxText = l => l.vox && l.fine ? D.code(l.vox, l.pal) : pack(l.vox);
  let last = null, failed = false;
  function snapshot() {
    const m = myPos(), lots = [...state.lots.values()].filter(l => l.owner).map(l => ({ x: l.x, y: l.y, ...Object.fromEntries(PLAIN.filter(k => l[k]).map(k => [k, l[k]])), vox: voxText(l), ground: pack(l.ground), lights: l.lights ? { fx: l.lights.fx, a: pack(l.lights.a) } : undefined }));
    return JSON.stringify({ v: 1, here: HERE, t: +visT().toFixed(3), world: WORLD, cen: CEN, first: [...FIRST], exits: [...EXITS], city: [...CITY], roads: Array.from(ROAD, (v, i) => v ? i : -1).filter(i => i >= 0), lots, jobs: P.jobs.map(l => [l.x, l.y, l.job]), coin: P.coin, coins: state.rivals.map(r => [r.id, r.coin]), did: P.did, turned: !!CTL.did.turn, seen: [...P.seen], pen: P.pen, me: [Math.round(m.x), Math.round(m.y)] });
  }
  function save() {
    if (!KEPT || P.away || P.grip || later.length || [...state.lots.values()].some(l => l.pending)) return; const t = snapshot(), same = s => s && s.replace(/"t":[\d.]+,/, ''); if (same(t) === same(last)) return;
    try { localStorage.setItem(KEY, t); last = t; failed = false; } catch (_) { if (!failed) say2('This browser cannot keep your city'); failed = true; }
  }
  // Leaving: this city is put away as it stands, the next is taken out, and the page starts again in it.
  const PART = ['cen', 'first', 'exits', 'city', 'roads', 'lots', 'jobs', 'me'], TRIP = KEY + '.trip';
  function travel(to) {
    P.going = null; if (P.away || !COUNTRY && !WORLD[to]) return; P.away = true; drawTrip(to); trip.style.opacity = 1; tell(`On the road to ${to}.`);
    if (COUNTRY) { visit(to); return; }
    setTimeout(() => { const d = JSON.parse(snapshot()), part = Object.fromEntries(PART.map(k => [k, d[k]])), next = d.world[to], back = next.exits.find(e => e[1] === HERE); delete d.world[to]; d.world[HERE] = part;
      const t = JSON.stringify({ ...d, ...next, here: to, ...(back && { me: nums(back[0]) }) });
      try { if (KEPT) localStorage.setItem(KEY, t); sessionStorage.setItem(TRIP, KEPT ? '1' : t); location.reload(); } catch (_) { P.away = false; trip.style.opacity = 0; say2('This browser cannot keep another city'); } }, REDUCED ? 60 : 1300);
  }
  // Kept when cities still shared one map: each to a map of its own, joined by a road.
  function apart(d) {
    const of = new Map(d.of), inside = (x, y, i) => besideBlock(x).some(a => besideBlock(y).some(b => of.get(a + ',' + b) === i)); d.world = {}; d.exits = []; let from = d, name = 'Skylot', end = key(MID - EVERY, MID);
    d.cities.forEach((c, n) => { const i = n + 1, [bx, by] = nums(c.b), dx = B / 2 - bx, dy = B / 2 - by, s = newCity(name), ok = v => v >= 0 && v < N; let t = c.name; while (t === 'Skylot' || d.world[t]) t += ' 2';
      s.city = d.city.filter(b => of.get(b) === i).map(b => nums(b)).map(([x, y]) => [x + dx, y + dy]).filter(v => v.every(v => v >= 0 && v < B)).map(v => v.join());
      s.lots = d.lots.filter(l => of.get(blockId(l)) === i).map(l => ({ ...l, x: l.x + dx * EVERY, y: l.y + dy * EVERY })).filter(l => ok(l.x) && ok(l.y));
      s.roads = [...new Set([...s.roads, ...d.roads.map(r => [Math.floor(r / N), r % N]).filter(([x, y]) => inside(x, y, i)).map(([x, y]) => [x + dx * EVERY, y + dy * EVERY]).filter(v => v.every(ok)).map(([x, y]) => x * N + y)])];
      from.exits.push([end, t]); d.world[t] = s; from = s; name = t; end = key(MID + EVERY, MID); });
    for (const [x, y, j] of d.jobs) if (of.get(blockId(lot(x, y)))) d.coin += j.coin || 0;
    d.jobs = d.jobs.filter(([x, y]) => !of.get(blockId(lot(x, y)))); d.city = d.city.filter(b => !of.get(b)); d.lots = d.lots.filter(l => !of.get(blockId(l))); d.roads = d.roads.filter(r => { const x = Math.floor(r / N), y = r % N; return x === MID || y === MID || inside(x, y, 0); }); d.me = [MID, MID]; delete d.cities; delete d.of; return d;
  }
  function place(o) {   // a lot as it was kept
    const l = lot(o.x, o.y); if (!l) return; for (const k of PLAIN) l[k] = o[k] ?? { floors: 0, style: 'glass', ask: 0, was: 0, laid: 0, fine: false, fee: 0, built: 0, put: 0, sign: null }[k] ?? ''; l.df = l.floors;
      l.lights = o.lights ? { fx: o.lights.fx, a: unpack(o.lights.a, LW * LMAX) } : null; l.ground = o.ground === undefined ? undefined : unpack(o.ground, GW * GW); l.vox = undefined; l.wait = l.fine && !D; if (l.wait) { l.fine = false; later.push(() => place(o)); } else if (l.fine) { const q = D.decode(o.vox); l.vox = q && q.blocks; l.pal = q && q.colours; if (l.vox) changed(l); else l.fine = false; } else if (o.vox !== undefined) { l.vox = unpack(o.vox, VH * VA); changed(l); }
  }
  function load(t) {
    const d = JSON.parse(t); if (d.v !== 1) throw new Error('another version'); if (d.cities && d.cities.length) { localStorage.setItem(KEY, JSON.stringify({ ...apart(d), here: 'Skylot' })); P.away = true; location.reload(); return; }
    HERE = d.here || HERE; WORLD = d.world || {}; CEN = d.cen || CEN; for (const [k, to] of d.exits || []) EXITS.set(k, to); if (d.first) { FIRST.clear(); d.first.forEach(b => FIRST.add(b)); } if (d.roads) { CITY.clear(); ROAD.fill(0); }
    const held = new Set(d.lots.map(l => key(l.x, l.y))); for (const l of state.lots.values()) if (l.owner && !held.has(key(l.x, l.y))) Object.assign(l, { owner: null, floors: 0, df: 0, sign: null, name: '', door: '', ask: 0, built: 0, put: 0, lights: null, ground: undefined, vox: undefined, fine: false, by: '' });
    for (const b of d.city) if (!CITY.has(b)) growCity(b);
    if (d.roads) for (const i of d.roads) ROAD[i] = 1; else for (const b of d.city) { const [x, y] = nums(b).map(v => v * EVERY); for (const e of [{ v: true, x, y }, { v: true, x: x + EVERY, y }, { v: false, x, y }, { v: false, x, y: y + EVERY }]) for (const [a, c] of roadTiles(e)) ROAD[a * N + c] = 1; }   // kept before roads were a choice: it had them all round
    mapStreets(); for (const l of state.lots.values()) l.open = CITY.has(blockId(l));
    for (const o of d.lots) { if (COUNTRY && o.owner && o.owner !== 'you') stranger(o.owner); place(o); }
    for (const [x, y, j] of COUNTRY ? [] : d.jobs) { const l = lot(x, y); if (l && j) { l.job = { ...j, t: now() }; P.jobs.push(l); } }
    P.coin = d.coin; for (const [id, c] of d.coins) { const r = state.rivals.find(r => r.id === id); if (r) r.coin = c; }
    Object.assign(P.did, d.did); if (d.turned) CTL.did.turn = true; for (const u of d.seen) P.seen.add(u); P.pen = d.pen; P.page = +POTS[1].includes(d.pen);
    const near = (x, y) => streets.reduce((m, s) => Math.hypot(s[0] - x, s[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? s : m), [a, b] = near(...d.me), n = DIRS.map(([p, q]) => [a + p, b + q]).find(q => inGrid(...q) && isStreet(...q)); standAt(me, a, b, { x: n[0], y: n[1] }); me.idle = true;
    staticSig = ''; sigT = 0; last = t;
  }
  // ---- the shared country (?country=…): the same city, but its land, prices, buildings, doors and roads are
  // records on a chain that everyone reads. What you do is sent there, and shows once it is so. What you
  // change on your own lots, its design, door and price, is a draft that only you see until you save it.
  let LINK = null, SEEN = null;   // the line to the chain, and the city as last read
  const ME = PLAY_KEY + '.me', who = () => LINK.me || localStorage.getItem(ME);   // signed out, your lots are still yours: an act asks you to sign in again
  const stranger = a => { RIVAL[a] = RIVAL[a] || { name: a.slice(-5), color: SIGN_COLORS[[...a].reduce((n, c) => n + c.charCodeAt(0), 0) % SIGN_COLORS.length], icon: '', art: '' }; return a; };
  const slugOf = name => LINK.C.slug(name), opening = b => LINK && SEEN && who() ? LINK.C.opening(SEEN, ...nums(b), who()) : null;
  const designOf = l => { const li = l.lights && pack(l.lights.a), t = [l.vox && l.fine ? 'f:' + D.code(l.vox, l.pal) : pack(l.vox) || '', pack(l.ground) || '', li ? l.lights.fx + ',' + li : ''].join(';'); return t === ';;' ? null : l.by ? t + ';d:' + l.by : t; };
  const draftOf = l => JSON.stringify([l.ask || 0, designOf(l), l.door ? [l.door, l.name] : null, l.floors, l.style]), drafts = () => [...state.lots.values()].filter(l => mine(l) && l.base && !l.job && !l.wait && l.draft);
  const ownerId = a => a === who() ? 'you' : stranger(a);
  function lotFrom(q) {   // a lot's records, as this page keeps a lot
    const [vox, ground, light] = (q.art || '').split(';'), [fx, a] = (light || '').split(','), owner = ownerId(q.owner), hex1 = t => t && /^[0-9a-f]+$/.test(t) ? t : undefined, ok = q.door && checkLink(q.door.url);
    return { x: q.x, y: q.y, owner, floors: q.floors, laid: q.floors, style: q.style, ask: Number(q.price || 0), put: Number(q.put), built: spentOn(q.floors), name: ok ? q.door.name.slice(0, 24) : '', door: ok || '', vox: vox && vox.startsWith('f:') ? vox.slice(2) : hex1(vox), fine: !!vox && vox.startsWith('f:'), by: LINK.D.madeBy(q.art) || '', ground: hex1(ground), lights: hex1(a) ? { fx: /^[a-z]{1,12}$/.test(fx) ? fx : 'still', a } : undefined, sign: q.floors ? { text: '', icon: '', color: owner === 'you' ? state.you.brand.color : RIVAL[owner].color, art: '' } : null };
  }
  const feeOf = l => l.by && l.by !== (SEEN && LINK && LINK.D.madeBy((SEEN.lots.get(key(l.x, l.y)) || {}).art)) ? l.fee || 0 : 0;   // what its designer is owed when you save
  const crossing = (r, end) => r.way === 'v' ? key(r.x * EVERY, (r.y + end) * EVERY) : key((r.x + end) * EVERY, r.y * EVERY), roadOf = r => ({ v: r.way === 'v', x: r.x * EVERY, y: r.y * EVERY });
  const laidByMe = k => SEEN && [...SEEN.roads.values()].find(r => r.builder === who() && (crossing(r, 0) === k || crossing(r, 1) === k));
  // A city as this browser keeps one, to start the page in it.
  function kept(c, from) {
    const roads = new Set(), exits = []; for (const r of c.roads.values()) { for (const [x, y] of roadTiles(roadOf(r))) roads.add(x * N + y); if (r.to) exits.push([crossing(r, r.end), LINK.C.title(r.to)]); }
    const back = exits.find(e => e[1] === from);
    return { v: 1, here: LINK.C.title(c.name), t: +visT().toFixed(3), cen: { x: MID + 2, y: MID + 2 }, first: [B / 2 + ',' + B / 2], exits, city: [...c.blocks.keys()], roads: [...roads], lots: [...c.lots.values()].map(lotFrom), jobs: [], coin: P.coin, coins: [], did: P.did, turned: !!CTL.did.turn, seen: [...P.seen], pen: P.pen, me: back ? nums(back[0]) : [MID, MID] };
  }
  async function visit(to) {
    try { const c = await LINK.city(slugOf(to)); if (!c) throw new Error(`Nobody has founded ${to} yet`); await new Promise(r => setTimeout(r, REDUCED ? 60 : 900)); const t = JSON.stringify(kept(c, SAVED ? HERE : '')); if (KEPT) localStorage.setItem(KEY, t); sessionStorage.setItem(TRIP, KEPT ? '1' : t); location.reload(); }
    catch (e) { if (!SAVED) { if (e.message.startsWith('Nobody')) firstCity(to); else if (!trip.querySelector('.b')) { trip.querySelector('text').textContent = 'Road closed'; tell(e.message); } setTimeout(() => visit(to), 5000); return; } P.away = false; trip.style.opacity = 0; say2(e.message.startsWith('Nobody') ? e.message : 'The road is closed. The country isn’t answering'); }
  }
  // What has changed since: land opened, roads laid, lots built on, priced and sold, each where it happened.
  function apply(c) {
    const was = SEEN; SEEN = c;
    for (const b of c.blocks.keys()) if (!CITY.has(b)) { growCity(b); for (const l of lotsIn(b)) l.open = true; }
    for (const r of c.roads.values()) { const e = roadOf(r); if (!roadTiles(e).every(([x, y]) => isStreet(x, y))) layRoad(e); if (r.to) EXITS.set(crossing(r, r.end), LINK.C.title(r.to)); } endsFor = -1;
    for (const [k, q] of c.lots) {
      const l = lot(q.x, q.y), o = was && was.me === who() && was.lots.get(k); if (!l || o && o.value === q.value && o.art === q.art && o.doorValue === q.doorValue) continue;
      const n = lotFrom(q), had = l.owner, mineStill = had === 'you' && n.owner === 'you', draft = mineStill && l.base && draftOf(l) !== l.base && { floors: Math.max(l.floors, n.floors), style: l.style, sign: l.sign || n.sign, ask: l.ask, name: l.name, door: l.door, fine: l.fine, by: l.by, fee: l.fee, deed: l.deed, vox: voxText(l), ground: pack(l.ground), lights: l.lights && { fx: l.lights.fx, a: pack(l.lights.a) || '' } };
      const base = JSON.stringify([n.ask, q.art ?? null, n.door ? [n.door, n.name] : null, n.floors, n.style]), hist = l.hist, up1 = o && q.floors > o.floors; if (P.grip && P.grip.l === l && mineStill) { SEEN.lots.set(k, { ...q, value: '' }); continue; }   // under your hand: when you let go
      place({ ...n, ...(draft || {}) }); l.base = base; l.hist = mineStill && !up1 ? hist : []; if (n.owner !== 'you') l.base = ''; l.draft = !!l.base && draftOf(l) !== l.base;
      if (had === 'you' && n.owner !== 'you') { say2(`Sold for ${q.put} coin`); if (P.close === l) follow(); } else if (o && o.owner !== q.owner && n.owner !== 'you') floatFx(l.x, l.y, 'Sold', '#f2b45a', l.floors * CFG.floorPx + 24); else if (up1) SFX.build();
    }
    c.me = who(); staticSig = ''; sigT = 0; mapStreets();
  }
  let reading = false;
  async function sync() {
    if (reading || P.away) return; reading = true;
    try { const [c] = await Promise.all([LINK.city(slugOf(HERE)), LINK.refreshBalance()]); P.coin = Number(LINK.balance); if (LINK.me) localStorage.setItem(ME, LINK.me); if (c && !P.away) apply(c); P.lost = 0; } catch (_) { P.lost = (P.lost || 0) + 1; } finally { reading = false; }
  }
  // One act, from your tap to the chain having it.
  async function act(l, j) {
    const C = LINK.C, k = key(l.x, l.y), done = () => { l.job = null; P.jobs.splice(P.jobs.indexOf(l), 1); };
    if (!LINK.me) { try { await LINK.connect(); say2('You are signed in. Tap it once more'); } catch (e) { say2(e.message); } done(); if (LINK.me) sync(); return; }
    const own = q => { if (q.owner !== LINK.me) throw new Error('Someone else owns this now.'); return q; }, draft = { price: l.ask ? BigInt(l.ask) : null, art: designOf(l), door: l.door ? { url: l.door, name: l.name } : null };
    const make = {
      buy: c => { const q = c.lots.get(k); if (q.price !== BigInt(j.all)) throw new Error(q.price === undefined ? 'It is no longer for sale.' : `Its price is now ${q.price}.`); return C.buy(c, q, LINK.me); },
      save: async (c, me, state) => {
        const q = own(c.lots.get(k)), deed = l.deed && l.by === me + '/' + l.deed.slug && l.deed; let sign = null;
        if (deed) {   // your own file goes along with the building, front first, under a name of yours that is free
          const D = LINK.D, is = D.record({ ...deed, blocks: asDesign(l, l.vox), colours: l.pal }); let s = deed.slug, n = 2, was; while ((was = await state.get(D.recordKey(me, s))) !== undefined && D.parse(D.recordKey(me, s), was)?.is !== is) s = deed.slug.slice(0, 29) + '-' + n++;
          l.deed = { ...deed, slug: s }; l.by = me + '/' + s; draft.art = designOf(l); KNOWN.delete(l.by); sign = { key: D.recordKey(me, s), ...(was !== undefined && { oldValue: was }), newValue: D.sign(me, deed.price, state.height, is, was) };
        }
        const a = C.change(c, q, { ...draft, floors: Math.max(q.floors, l.floors), style: l.style }); if (sign) return { ...a, actions: [...a.actions, sign] }; if (!l.by || LINK.D.madeBy(q.art) === l.by) return a;
        const key = LINK.D.recordKey(...l.by.split('/')), text = await state.get(key), d = text === undefined ? null : LINK.D.parse(key, text), fee = d && d.owner !== me ? d.price : 0;
        if (fee > (l.fee || 0)) { l.fee = fee; throw new Error(`${d.name} now costs ${fee} coin. Save again if that is fine.`); }
        if (!d) throw new Error('Its designer took it off the shelf. Undo, or pick another.'); if (d.price === null && d.owner !== me) throw new Error('Its designer keeps this one. Undo, or pick another.');
        return { actions: [...a.actions, { key, oldValue: text, newValue: text }], payments: fee ? [...a.payments, { to: d.owner, amount: BigInt(fee) }] : a.payments }; },   // the design's own record goes along: it proves its price, and that whom you pay is its designer
      land: c => C.open(c, ...nums(j.b), LINK.me),
      road: c => C.layRoad(c, j.e.v ? 'v' : 'h', j.e.x / EVERY, j.e.y / EVERY, LINK.me),
      sign: c => { const r = laidByMe(j.k); return C.lead(c, c.roads.get([r.way, r.x, r.y].join()), crossing(r, 1) === j.k ? 1 : 0, slugOf(j.name)); },
      city: c => { const f = C.found(slugOf(j.name), LINK.me, [{ way: 'h', x: B / 2, y: B / 2, end: 0, to: c.name }]), r = laidByMe(j.k); return r ? { ...f, actions: [...f.actions, ...C.lead(c, c.roads.get([r.way, r.x, r.y].join()), crossing(r, 1) === j.k ? 1 : 0, slugOf(j.name)).actions] } : f; },
    }[j.kind], r = await LINK.act(slugOf(HERE), make);
    if (r.ok && j.kind === 'save') l.deed = null;   // it is on the chain: no longer only a file
    if (!r.ok && SEEN) SEEN.lots.delete(k);   // what the page took for true was not: read it afresh
    await sync(); done();
    if (!r.ok) { say2(r.text); sound('no'); return; }
    if (j.kind === 'city' || j.kind === 'sign') { P.exit = j.k; if (j.kind === 'city') P.wish = { k: j.k, name: j.name, known: true }; }
    SFX.coin(); if (j.kind === 'buy') getClose(l); else if (P.close === l) P.view = 'close';
    say2({ buy: 'It is yours', save: 'Saved. Everyone sees it now', land: 'Nine lots are yours', road: 'The road is laid', sign: `This road leads to ${j.name}`, city: `${j.name} is founded` }[j.kind]);
  }
  const start1 = (l, kind, more) => { if (waiting()) return; l.job = { kind, n: 1, t: now(), done: 0, need: 0, all: 0, spent: 0, ...more }; P.jobs.push(l); };
  function signRoad(k, name) { const [x, y] = nums(k), l = [...state.lots.values()].filter(q => !q.job).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; start1(l, 'sign', { k, name }); }
  // A name written at a road's end: is there such a city? Says why it can't be one, if it can't.
  function lookFor(k, text) {
    const slug = slugOf(text); if (!slug) return 'Letters a to z and numbers'; if (slug === slugOf(HERE)) return 'You are in ' + HERE;
    const w = P.wish = { k, name: LINK.C.title(slug), known: null }; LINK.founder(slug).then(f => { w.known = !!f; }, () => { if (P.wish === w) P.wish = null; say2('The country isn’t answering. Try again'); });
  }
  // At the top: your coin. Tap it to earn more with this device, or to stop.
  function drawPurse() {
    const w = drafts().includes(P.close) ? P.close : drafts()[0], news = P.lost > 2 ? 'The country isn’t answering. Trying again' : P.news && now() < P.news.until ? P.news.t : '', on = LINK && LINK.earning, busy = P.jobs.length > 0;
    if (news) tag(innerWidth / 2, 38, news); else if (LINK && LINK.me) tag(innerWidth / 2, 38, `${P.coin} coin` + (!LINK.canEarn ? '' : on ? ' · earning' + (LINK.earned && LINK.earned.payoutAt ? LINK.earned.earned < LINK.earned.payoutAt ? ` ${LINK.earned.earned} of ${LINK.earned.payoutAt}` : `, ${LINK.earned.earned} on its way` : '…') : ' · tap to earn more'), LINK.canEarn ? () => { LINK.earn(!on); tell(on ? 'Stopped earning.' : 'This device is earning coin.'); } : null, true);
    const c = P.pots.cloth, due = w ? spentOn(w.floors) - spentOn(w.laid || 0) + feeOf(w) : 0, bill = due ? ` · ${due} coin` : ''; if (w && !busy && !P.line) tag(c ? c.x + c.w / 2 : innerWidth / 2, c ? c.y + c.h + 38 : 84, P.close === w || drafts().length === 1 ? `Save${bill} · then everyone sees it` : `Save ${w.name || 'your lot'}${bill} · then everyone sees it`, () => { start1(P.close && drafts().includes(P.close) ? P.close : w, 'save'); });
  }
  // Nothing of yours yet: the nearest lot for sale, or else the road out.
  function lookAround(m) {
    if (P.view !== 'me' || P.exit || me.goal || !SEEN) return; const q = myPos(), o = [...state.lots.values()].filter(l => l.ask && !mine(l)).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
    if (o) { const p = up(roof(o), 46); tag(p.x, p.y, 'For sale. Tap it', () => getClose(o), true); return; }
    const s = (P.signs || []).find(s => !EXITS.get(s.e.k) && s.x > 20 && s.x + s.w < innerWidth - 4 && s.y > 90); if (s) tag(s.x + s.w / 2, s.y - 6, 'Found a city of your own here', () => tapEnd(s.e), true);
  }
  // A price tag stands on whatever is for sale. Tap it to go and look.
  function drawAsks() {
    if (cam.z < 0.8) return; for (const l of state.lots.values()) { if (!l.ask || mine(l) || l.job || P.close === l) continue; const q = l.floors ? roof(l) : iso(l.x + 0.36, l.y + 0.36); if (!onScreen(q, 60)) continue; const s = Math.max(10, Math.min(15, 6 * cam.z)), t = String(l.ask);
      ctx.font = `800 ${s}px ${FONT}`; const w = ctx.measureText(t).width + s * 1.5, h = s * 1.6, x = q.x, clear = (P.names || []).find(b => x + w / 2 > b.x && x - w / 2 < b.x + b.w && q.y - s * 0.7 > b.y && q.y - h - s * 0.7 < b.y + b.h), y = (clear ? clear.y : q.y) - h - s * 0.7;
      P.tags.push({ x: x - Math.max(44, w) / 2, y: y + h / 2 - 22, w: Math.max(44, w), h: 44, text: 'For sale ' + t, quiet: true, act: () => { P.did.walk = true; getClose(l); if (l.floors) walkDoor(l); else walkGround(l.x + 0.42, l.y - 0.1); } }); ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, q.y + 2); ctx.lineTo(x, y + h); ctx.stroke();
      ctx.fillStyle = '#f5f6f8'; roundRect(x - w / 2, y, w, h, 4); ctx.fill(); ctx.strokeStyle = 'rgba(20,23,30,.7)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = '#14171e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + h / 2 + 0.5); }
  }
  if (COUNTRY) {
    if (!SAVED) { P.away = true; drawTrip('Skylot'); trip.style.transition = 'none'; trip.style.opacity = 1; }   // the first time here: the road in, until the city is known
    import('./client/link.mjs').then(m => m.link(COUNTRY)).then(async l => { LINK = l; if (!SAVED) return visit('Skylot'); if (new URLSearchParams(location.search).has('designs')) shelf(null); for (;;) { await sync(); await new Promise(r => setTimeout(r, document.hidden ? 20000 : 4000)); } }).catch(e => { console.warn('no line to the country', e); say2('This browser can’t reach the country'); });
    setInterval(() => { for (const l of state.lots.values()) if (mine(l) && l.base) l.draft = draftOf(l) !== l.base; }, 400);
  }
  let came = null; try { came = sessionStorage.getItem(TRIP); sessionStorage.removeItem(TRIP); } catch (_) { /* private window */ }
  if (came && !KEPT) load(came);
  if (KEPT) {
    let t = null; try { t = localStorage.getItem(KEY); } catch (_) { /* private window */ }
    if (t) try { load(t); } catch (e) { try { localStorage.setItem(KEY + '.unread', t); localStorage.removeItem(KEY); } catch (_) { /* full */ } console.warn('could not read the kept city', e); if (!sessionStorage.getItem(KEY)) { sessionStorage.setItem(KEY, 1); location.reload(); } }
    setInterval(() => { if (!document.hidden) save(); }, 1500); addEventListener('pagehide', () => { if (!document.hidden) save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); return; } let t = null; try { t = localStorage.getItem(KEY); } catch (_) { return; } if (t && last && t !== last) location.reload(); });   // changed in another tab: show that one
  }
  if (!P.did.walk) P.news = { t: COUNTRY ? 'A shared country. Its coin is for play' : 'Preview: play coin, and other buyers are simulated', until: now() + 12000 };
  if (HERE !== 'Skylot') document.title = HERE + ' · Skylot';
  // The road in covers the page until the city is there to be seen; in real light that takes a few seconds, on the first visit too.
  const arrive = () => { if (COUNTRY && !SAVED) return;   /* no city yet: the road and its sign stay */ trip.style.transition = `opacity ${REDUCED ? 0 : 0.8}s ease`; trip.style.opacity = 0; const m = myPos(), t = streets.filter(s => isCross(...s)).sort((a, b) => Math.hypot(a[0] - CEN.x, a[1] - CEN.y) - Math.hypot(b[0] - CEN.x, b[1] - CEN.y))[0]; if (came && t && P.did.walk) walkGround(t[0] + Math.sign(m.x - t[0]) * 0.4, t[1] + Math.sign(m.y - t[1]) * 0.4); setTimeout(() => { trip.innerHTML = ''; }, 900); if (came) say2(`Welcome to ${HERE}`); };
  if ((came || REAL) && !(COUNTRY && !SAVED)) { drawTrip(HERE); trip.style.transition = 'none'; trip.style.opacity = 1; P.exit = null; if (!REAL) setTimeout(arrive, 500); }   // and on into town
  follow(); cam.z = rungZ(P.walkZ); { const p = came ? iso(myPos().x, myPos().y) : iso(MID, MID); cam.x += innerWidth / 2 - p.x; cam.y += innerHeight * 0.52 - p.y; }
  return { takeFile, shelf, wear, inFine, frame, draw, P, arrive, spot, doorOn, high, limit, follow, EXITS, getClose, build, drafts, link: () => LINK, seen: () => SEEN, sync, FOUND, roadEnds, tapEnd, go, travel, foundCity, city: () => ({ here: HERE, world: WORLD, cen: CEN }), walkGround, walkDoor, roadAt, buyRoad, grassy, doorBox, grab, cellAt, forSale, canOpen, buyLand, address, FIRST, split, settleSale, landPrice, landOf, builtIn, buyLot, stepBuyers, tagAt, worth, blockId, lotsIn, SHARE, drawBlocks, blockShadow, blockAt, frameOf, toBlocks, liftBlocks, VA, VG };
})();
