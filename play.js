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
  const P = { page: 0, tags: [], pick: null, land: null, cur: null, tool: 'block', coin: 0, news: null, view: null, walkZ: narrow() ? 1.83 : 2.18, close: null, press: null, grip: null, jobs: [], line: null, inside: null, near: null, pen: 5, pots: [], hot: null,
    did: { walk: false, claim: false, paint: false, raise: false, door: false, price: false, visit: false } };
  const me = state.me, FONT = 'ui-sans-serif, system-ui, -apple-system, sans-serif', AMBER = '#ffb84a';
  const blockId = l => Math.floor(l.x / CFG.streetEvery) + ',' + Math.floor(l.y / CFG.streetEvery);
  const mine = l => l.owner === 'you', free = l => !l.owner && l.open && !l.pending && !l.job;
  const host = u => { try { return new URL(u).hostname; } catch (_) { return ''; } };
  const doorLink = l => l.floors && !isHidden(l.owner) ? l.door || '' : '';

  // ---- the city it starts as: four blocks, 36 lots, three of them real projects with a door
  CFG.curioCount = 20; CFG.dayLengthSec = 900; state.dayT = 0.2 * CFG.dayLengthSec; state.grinding = false; state.coin = 0;
  for (const l of state.lots.values()) l.open = CITY.has(blockId(l));
  CFG.neighborFloorBonus = 0;   // land is priced by where it is; what neighbours build shows in what people pay
  const floorsCost = (l, n) => { let s = 0; for (let i = 0; i < n; i++) s += floorCostAt(l.floors + i); return s; };   // the first floor costs too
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
  function doorOn(l) {
    const seen = DIRS.map(d => ({ d, s: step({ x: 0, y: 0 }, d[0], d[1]) })).filter(o => o.s.y > 0), st = o => inGrid(l.x + o.d[0], l.y + o.d[1]) && isStreet(l.x + o.d[0], l.y + o.d[1]);
    const w = doorOf(l), d0 = w ? [Math.sign(w.x - l.x), Math.sign(w.y - l.y)] : [0, 1];
    const o = seen.find(st) || (!w || w.via) && seen.find(o => grassy(l.x + o.d[0], l.y + o.d[1])) || seen.find(o => o.d[0] * d0[0] + o.d[1] * d0[1] === 0) || seen[0];
    return { d: o.d, d0, right: o.s.x > 0, street: st(o), at: { x: l.x + o.d[0] * 0.5, y: l.y + o.d[1] * 0.5 } };
  }
  function doorQuad(l, p = iso(l.x, l.y)) {
    const o = doorOn(l), w = TW() * 0.78, h = TH() * 0.78, B = { x: p.x, y: p.y + h };
    const P0 = o.right ? B : { x: p.x - w, y: p.y }, P1 = o.right ? { x: p.x + w, y: p.y } : B;
    return { ...o, a: lerpP(P0, P1, 0.36), b: lerpP(P0, P1, 0.64), H: CFG.floorPx * cam.z * 0.84 };
  }
  const doorBox = l => { const q = doorQuad(l), pad = 10, x = Math.min(q.a.x, q.b.x) - pad, y = Math.min(q.a.y, q.b.y) - q.H - pad; return { x, y, w: Math.abs(q.b.x - q.a.x) + pad * 2, h: Math.abs(q.b.y - q.a.y) + q.H + pad * 2 }; };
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
    const w = [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]].map(([a, b]) => step(p, a, b));
    ctx.setLineDash([3 * z, 3 * z]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, 0.8 * z); poly(w); ctx.stroke(); ctx.setLineDash([]);
    for (const q of w) { ctx.fillStyle = L([176, 128, 84]); ctx.fillRect(q.x - 0.9 * z, q.y - 5 * z, 1.8 * z, 5.5 * z); }
  };
  window.drawSigns = () => {
    const boxes = []; P.names = [];
    for (const l of [...state.lots.values()].filter(l => l.name && l.df > 0.5 && !isHidden(l.owner)).sort((a, b) => b.floors - a.floors)) {
      const p = iso(l.x, l.y), y0 = p.y - l.df * CFG.floorPx * cam.z - TH() * 0.35, s = Math.max(11, Math.min(20, 9 * cam.z)); if (!onScreen({ x: p.x, y: y0 }, 90)) continue;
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
  const canOpen = b => linksTo(b).some(holds);
// ---- a country is one map, and cities are places on it. A city is founded out in the wild, away from
  // any other, for the full price of its nine lots; every block opened from it belongs to it. Land is
  // priced by how far it is from the middle of its own city. Cities are joined by ordinary roads.
  const CITIES = [{ name: 'Skylot', by: '', c: { x: MID, y: MID } }], OF = new Map([...CITY].map(b => [b, CITIES[0]])); let AS = null;   // AS: the city a block is being priced for, before it is in one
  window.lotPrice = l => { const c = OF.get(blockId(l)) || AS, d = c ? Math.min(1, Math.hypot(l.x - c.c.x, l.y - c.c.y) / Math.hypot(8, 8)) : 1; return Math.round(CFG.lotBasePrice * (1 + CFG.centerWeight * (1 - d) ** 1.5) * (facesMain(l) ? CFG.mainStreetBonus : 1)); };
  const landOf = (b, city) => { AS = OF.get(b) || city || null; const s = lotsIn(b).reduce((n, l) => n + lotPrice(l), 0); AS = null; return s; };
  const wildLand = b => !CITY.has(b) && !lotsIn(b).some(l => l.job), around = b => { const [x, y] = nums(b); return ROUND.map(([dx, dy]) => (x + dx) + ',' + (y + dy)); };
  const canFound = b => wildLand(b) && !around(b).some(n => CITY.has(n)), foundPrice = b => landOf(b, { c: midOf(b) });
  const blocksBy = (x, y) => besideBlock(x).flatMap(a => besideBlock(y).map(b => a + ',' + b)), cityAt = (x, y) => { for (const b of blocksBy(x, y)) if (OF.has(b)) return OF.get(b); return null; };
  // Where a road leaves a city stands its sign: the name, and the next city that road comes to.
  let signsFor = '', SIGNS = [];
  function citySigns() {
    const k = streets.length + ',' + CITY.size + CITIES.map(c => c.name).join(); if (k === signsFor) return SIGNS; signsFor = k; SIGNS = [];
    for (const [x, y] of streets) { if (!isCross(x, y)) continue; const here = new Set(blocksBy(x, y).map(b => OF.get(b)).filter(Boolean));
      for (const c of here) for (const [dx, dy] of DIRS) { if (!isStreet(x + dx, y + dy) || !inGrid(x + dx, y + dy) || blocksBy(x + dx, y + dy).some(b => OF.get(b) === c)) continue;
        const seen = new Set([key(x, y)]), q = [[x + dx, y + dy]]; let to = null;
        for (let i = 0; i < q.length && !to; i++) { const [a, b] = q[i], o = cityAt(a, b); if (o && o !== c) { to = o; break; } if (o) continue; for (const [u, v] of DIRS) if (isStreet(a + u, b + v) && !seen.has(key(a + u, b + v))) { seen.add(key(a + u, b + v)); q.push([a + u, b + v]); } }
        SIGNS.push({ c, to, x: x + dx * 0.9 - dy * 0.72, y: y + dy * 0.9 + dx * 0.72 }); } }
    for (const c of CITIES) if (!SIGNS.some(s => s.c === c)) SIGNS.push({ c, to: null, x: c.c.x + 1.8, y: c.c.y + 1.8 });   // no road yet: at its corner
    return SIGNS;
  }
  function drawCities() {
    P.signs = []; const far = cam.z < 0.9;
    for (const s of far ? CITIES.map(c => ({ c, x: c.c.x, y: c.c.y })) : citySigns()) { const p = iso(s.x, s.y); if (!onScreen(p, 120)) continue;
      const k = far ? 1.15 : Math.max(0.85, Math.min(1.3, cam.z * 0.5)), sub = s.to ? '→ ' + s.to.name : ''; ctx.font = `600 ${11 * k}px ${FONT}`; const w1 = sub ? ctx.measureText(sub).width : 0; ctx.font = `800 ${15 * k}px ${FONT}`; const w = Math.max(ctx.measureText(s.c.name).width, w1) + 20 * k, h = (sub ? 38 : 26) * k, y = p.y - h - (far ? 0 : 16 * k), x = p.x - w / 2;
      if (!far) { ctx.fillStyle = 'rgba(16,18,24,.8)'; for (const d of [-0.3, 0.3]) ctx.fillRect(p.x + w * d - 1.5, y + h, 3, 16 * k); }
      ctx.fillStyle = '#14663f'; roundRect(x, y, w, h, 5); ctx.fill(); ctx.strokeStyle = '#f5f6f8'; ctx.lineWidth = 1.6; roundRect(x + 2, y + 2, w - 4, h - 4, 4); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.c.name, p.x, y + 13.5 * k); if (sub) { ctx.font = `600 ${11 * k}px ${FONT}`; ctx.fillText(sub, p.x, y + 28 * k); }
      if (s.c.by === 'you') P.signs.push({ c: s.c, x: x - 6, y: y - 6, w: w + 12, h: h + 22 }); }
  }
  function nameCity(c) { P.city = c; openLine('city', midOf(c.b)); }
  const builtIn = b => lotsIn(b).reduce((n, l) => n + (l.built || 0), 0);
  const growsFrom = b => { const k = n => landOf(n) / (builtIn(n) || 1e-9); return linksTo(b).filter(holds).sort((m, n) => k(m) - k(n))[0]; };   // whichever block of yours makes it cheapest, and so whose city it joins
  function landPrice(b) {   // never more than founding a city there, or people would leave rather than build
    const n = growsFrom(b); return n ? Math.max(1, Math.round(Math.min(foundPrice(b), landOf(b, OF.get(n)) * landOf(n) / (builtIn(n) || 1e-9)))) : Infinity;
  }
  const landAt = l => { const b = l && blockId(l); return b && forSale().includes(b) ? b : null; };
  const jobAt = l => l && (l.job ? l : (m => m.job && m.job.kind === 'land' ? m : null)(midOf(blockId(l))));
  const landTo = l => { const b = l && blockId(l); return b && (forSale().includes(b) || wildLand(b)) ? b : null; };
  function buyLand(b) { if (canFound(b)) { const l = midOf(b), c = foundPrice(b); l.job = { kind: 'land', found: true, b, n: 1, done: 0, need: c, all: c, spent: 0, t: now() }; P.jobs.push(l); P.did.claim = P.did.found = true; SFX.coin(); tell(`Founding a city for ${secsText(c)}.`); return; } if (!canOpen(b)) { tell('Only someone who holds land beside this can open it.'); return; } const l = midOf(b), c = landPrice(b); l.job = { kind: 'land', b, n: 1, done: 0, need: c, all: c, spent: 0, t: now() }; P.jobs.push(l); P.did.claim = true; SFX.coin(); tell(`Your device is working for this land: nine lots, about ${secsText(c)}.`); }
  function openLand(b, paid, found) {
    if (found) { const c = { name: 'New city', by: 'you', b, c: { x: midOf(b).x, y: midOf(b).y } }; CITIES.push(c); OF.set(b, c); FIRST.add(b); } else OF.set(b, OF.get(growsFrom(b)) || CITIES[0]);
    growCity(b); let ok = true; for (const l of lotsIn(b)) { l.open = true; state.coin = lotPrice(l); ok = claimLot(l, 'you') && ok; l.built = 0; l.put = Math.round(paid / 9); if (l.pending) l.pending.until = state.time; } SFX.build(); return ok; }
  // Tap work in progress to stop it. Floors already finished stay.
  function stopWork(l) { if (!l.job || now() - l.job.t < 600) return; P.coin += l.job.coin || 0; l.job = null; P.jobs.splice(P.jobs.indexOf(l), 1); tell('Stopped.'); }
  function drawLand() {
    if (cam.z < 0.5) return;
    const m0 = myPos(), h = P.hot && !P.grip && pick(P.hot.x, P.hot.y), over = h && lot(...h) ? blockId(lot(...h)) : '';
    for (const b of forSale()) { const m = midOf(b), p = iso(m.x, m.y); if (!onScreen(p, 200)) continue; const can = canOpen(b), near = b === over || Math.hypot(m.x - m0.x, m.y - m0.y) < 5.5;   // up close the sign says what it is; from afar it is a tag
      ctx.setLineDash([7, 6]); ctx.strokeStyle = can ? 'rgba(255,184,74,.9)' : 'rgba(255,255,255,.3)'; ctx.lineWidth = can ? 2 : 1.5; diamond(p, TW() * 2.9, TH() * 2.9); ctx.stroke(); ctx.setLineDash([]);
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
  // road there is, or be a city's first. Out in the country, where nobody holds land, anyone may lay one. It costs what the lot it serves cost, and counts as built there, since that is what it does.
  function roadAt(x, y) {
    if (!inGrid(x, y) || !onRoad(x, y) || isCross(x, y) || isStreet(x, y)) return null; const v = x % EVERY === 0, e = v ? { v, x, y: y - y % EVERY } : { v, x: x - x % EVERY, y };
    const flank = roadTiles(e).slice(1, -1).flatMap(([a, b]) => v ? [lot(a - 1, b), lot(a + 1, b)] : [lot(a, b - 1), lot(a, b + 1)]).filter(Boolean), can = flank.filter(l => !l.job && !l.pending).sort((a, b) => lotPrice(a) - lotPrice(b));
    const own = can.filter(mine), l = own[0] || (flank.every(l => !CITY.has(blockId(l))) ? can[0] : null); if (!l) return null;   // beside your land, or out in the country where nobody holds any
    const ends = roadTiles(e), c = own.length && OF.get(blockId(l)); return { e, l, cost: lotPrice(l), joins: isStreet(...ends[0]) || isStreet(...ends[EVERY]) || !!c && !streets.some(([a, b]) => blocksBy(a, b).some(k => OF.get(k) === c)) };   // or it is its city's first
  }
  function buyRoad(q) { if (!q || !q.joins || q.l.job) return; work(q.l, 'road', 1); Object.assign(q.l.job, { e: q.e, need: q.cost, all: q.cost }); P.last = null; P.did.road = true; SFX.coin(); tell(`Laying a road for ${secsText(q.cost)}.`); }

  // ---- the view: it follows you, or moves in on what you tapped
  const follow = () => { if (P.close && mine(P.close) && P.did.paint) P.did.leave = true; P.cur = P.close = null; P.view = 'me'; };
  function getClose(l) { if (P.close !== l) P.cur = null; P.pick = P.land = P.road = null; P.close = l;
    if (mine(l) && !l.floors) { const m = myPos(); if (Math.abs(m.x - l.x) < 0.41 && Math.abs(m.y - l.y) < 0.41) { const d = !doorOf(l) && DIRS.find(([a, b]) => grassy(l.x + a, l.y + b)); if (d) walkGrass(l.x + d[0], l.y + d[1], { x: l.x + d[0] * 0.6, y: l.y + d[1] * 0.6 }); else walkGround(l.x + 0.44, l.y - 0.1); } }   // step off the ground you are about to build on
    P.view = 'close'; }
  function closeZoom(l) { const fl = Math.max(1, room(l)); return Math.max(1, Math.min(mine(l) ? (narrow() ? 6.7 : 4.4) : narrow() ? 2.6 : 3.1, (innerHeight - 364) / (fl * CFG.floorPx + 32), innerWidth * (mine(l) ? 0.96 / 0.78 : 0.8) / CFG.tileW)); }
  function moveView(dt) {
    if (drag && drag.moved || CTL.gest || CTL.zoomT || CTL.glide) { if (P.view === 'me' && (CTL.zoomT || CTL.gest)) P.walkZ = Math.max(0.9, CTL.zoomT ? CTL.zoomT.z : rungZ(cam.z)); P.view = null; }
    if (!P.view || P.grip) return;
    let q, z, sy = innerHeight * 0.52;
    if (P.view === 'me') { if (me.off) return; q = P.pick || P.land && midOf(P.land) || P.road && (t => ({ x: t[0], y: t[1] }))(roadTiles(P.road.e)[EVERY / 2]) || myPos();   // what you tapped, so its tag holds still while you walk over
      z = P.walkZ; } else { q = P.close; z = rungZ(closeZoom(q)); sy = innerHeight / 2 + (room(q) * CFG.floorPx * z + 90 - (CFG.tileH / 2 * z + 184)) / 2; }
    const e = REDUCED ? 1 : 1 - Math.exp(-dt / 0.22), lz = Math.log2(cam.z), tz = Math.log2(z), c = iso(q.x, q.y);
    const nz = Math.abs(tz - lz) < 0.01 ? z : Math.pow(2, lz + (tz - lz) * e), k = nz / cam.z;
    const px = c.x + (innerWidth / 2 - c.x) * e, py = c.y + (sy - c.y) * e;   // where the point should be now
    cam.x = px - (c.x - cam.x) * k; cam.y = py - (c.y - cam.y) * k; cam.z = nz;
  }

  // ---- work: your device pays for each act, one act at a time
  const secs = c => Math.max(1, Math.ceil(c / WORK_PER_SEC)), timeText = c => { const s = secs(c); return s < 90 ? s + ' s' : Math.round(s / 60) + ' min'; };
  const secsText = c => `${c} coin` + (c > P.coin ? ` · ${timeText(c - P.coin)} of work` : '');   // a price, and the work it takes beyond the coin you have
  function work(l, kind, n) { P.last = kind === 'raise' ? null : l; l.job = { kind, n, t: now(), done: 0, need: kind === 'claim' ? lotPrice(l) : kind === 'buy' ? l.ask : floorsCost(l, 1), all: kind === 'claim' ? lotPrice(l) : kind === 'buy' ? l.ask : floorsCost(l, n), spent: 0 }; P.jobs.push(l); }
  function buyLot(l) { if (mine(l) || l.job || l.pending) return; if (!l.ask) { tell('Not for sale.'); return; } work(l, 'buy', 1); SFX.coin(); tell(`Buying this for ${secsText(l.ask)}.`); }
  function claim(l) { work(l, 'claim', 1); P.did.claim = true; tell(`Your device is working for this ground: about ${secsText(lotPrice(l))}.`); SFX.coin(); try { navigator.vibrate && navigator.vibrate(20); } catch (_) { /* not allowed */ } }
  function build(l, n) { n = Math.min(n, LMAX - l.floors); if (n < 1 || l.job || l.pending) return; work(l, 'raise', n); P.did.raise = true; tell(`Building ${n} more. About ${secsText(floorsCost(l, n))}.`); }
  function stepWork(dt) {
    const l = P.jobs[0], j = l && l.job; if (!l || l.pending) return;
    if (j.n < 1) { l.job = null; P.jobs.shift(); if (P.close === l) P.view = 'close'; else if (j.kind !== 'land' && j.kind !== 'road' && P.last === l) getClose(l); if (j.found && !P.line) nameCity(OF.get(j.b)); tell(j.found ? 'Your city is founded. Give it a name.' : j.kind === 'land' ? `The city has grown. Nine lots at ${address(j.b)} are yours, and lead on in four directions.` : j.kind === 'road' ? 'The road is laid.' : j.kind === 'claim' ? 'This ground is yours.' : j.kind === 'buy' ? 'It is yours.' : `Your building has ${l.floors} floors.`); return; }
    const c = Math.min(P.coin, Math.ceil(j.need - j.done)); P.coin -= c; j.coin = (j.coin || 0) + c;   // earned coin first, then work
    j.done += c + (c ? 0 : dt * WORK_PER_SEC); if (j.done < j.need) return;
    const over = Math.min(j.coin, Math.floor(j.done - j.need)); if (over > 0) P.coin += over; j.coin = 0;
    if (j.kind === 'buy') { settleSale(l, 'you'); j.spent = j.all; j.n = j.done = 0; return; }
    if (j.kind === 'road') { layRoad(j.e); if (mine(l)) { l.built = (l.built || 0) + j.all; l.put = (l.put || 0) + j.all; if (l.ask) l.ask += j.all; } SFX.build(); j.spent = j.all; j.n = j.done = 0; return; }
    state.coin += j.need;   // the work's worth, spent at once by the same rules the chain has
    const ok = j.kind === 'land' ? openLand(j.b, j.all, j.found) : j.kind === 'claim' ? claimLot(l, 'you') : raiseLot(l, 'you'); state.coin = 0;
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
  const ALONE = new URLSearchParams(location.search).has('alone'), BUYERS = ['#8aa8ff', '#6fc3a8', '#c58cff', '#e57b6b'].map((color, i) => { const id = 'buyer' + (i + 1); RIVAL[id] = { name: 'Test buyer ' + (i + 1), color, icon: '', art: '' }; state.rivals.push({ id, coin: 0 }); return id; });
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
  const PAL = ART_PAL.map(c => c ? hex(c) : null), rot7 = (x, y, r) => { const M = VG - 1; return r === 0 ? [x, y] : r === 1 ? [y, M - x] : r === 2 ? [M - x, M - y] : [M - y, x]; };
  const cellOf = (a, b) => { const [x, y] = rot7(a, b, (4 - ROT) % 4); return y * VG + x; };   // from the cell as you see it to the cell as it is kept
  const high = l => l.vox ? Math.max(l.vtop / 2, l.floors) : l.floors, limit = l => Math.min(VH, l.floors * 2 + 4), room = l => mine(l) ? limit(l) / 2 : high(l);   // the height a lot may fill: the view and the handle keep to it, so nothing moves as you build
  function changed(l) { let t = 0; for (let i = VH * VA - 1; i >= 0; i--) if (l.vox[i]) { t = Math.floor(i / VA) + 1; break; } l.vtop = t; l.vv = (l.vv || 0) + 1; if (!t && !l.floors) l.vox = null; l.gv = (l.gv || 0) + (l.floors ? 0 : 1); if (!l.floors) { sigT = 0; staticSig = ''; } }
  // The building as it stands, in blocks: the same shape, bands of glass, and the picture on its windows.
  function blocksOf(l) {
    const v = new Uint8Array(VH * VA), wall = l.style === 'brick' ? 2 : 1;
    for (let k = 0; k < l.floors * 2; k++) { const f = k >> 1, s = tierS(l, f), n = s === 1 ? 0 : s > 0.7 ? 1 : 2;
      for (let a = n; a < VG - n; a++) for (let b = n; b < VG - n; b++) { const edge = a === n || b === n || a === VG - 1 - n || b === VG - 1 - n, side = b === VG - 1 - n || b === n && a !== VG - 1 - n;
        const lit = l.lights && f ? l.lights.a[(f - 1) * LW + (side ? a >> 1 : 4 + (VG - 1 - b >> 1))] : 0; const corner = (a === n || a === VG - 1 - n) && (b === n || b === VG - 1 - n), pane = l.style === 'glass' ? edge && !corner && k < l.floors * 2 - 1 : k & 1 && edge;   // a glass tower is glass between its corners; the others have bands of it
        v[k * VA + cellOf(a, b)] = pane ? lit || GLASS : wall; } }
    return v;
  }
  const toBlocks = l => { l.vox = blocksOf(l); l.ghost = null; changed(l); };
  // What a tool would find there: the owner's blocks, or those the building would turn into.
  function solid(l) { if (l.vox || !l.floors) return l.vox; const k = l.floors + l.style; if (!l.ghost || l.ghost.k !== k) l.ghost = { k, v: blocksOf(l) }; return l.ghost.v; }
  // A new floor goes in under the roof and repeats the walls below it; what stood on bare ground rides up on top.
  function liftBlocks(l) {
    const v = l.vox, at = l.floors * 2 * VA, wall = l.style === 'brick' ? 2 : 1; v.copyWithin(at + 2 * VA, at, (VH - 2) * VA);
    for (let i = 0; i < 2 * VA; i++) { const x = i % VG, y = Math.floor(i / VG) % VG; v[at + i] = at ? v[at - 2 * VA + i] : i >= VA && (!x || !y || x === VG - 1 || y === VG - 1) ? GLASS : wall; }
    l.hist = []; changed(l);
  }
  const frameOf = (l, p = iso(l.x, l.y)) => ({ p, w: TW() * 0.78, h: TH() * 0.78, bh: CFG.floorPx * cam.z / 2 });
  // The block under a point, and which of its faces; k is -1 for the bare lot.
  function blockAt(l, x, y, v) {
    const { p, w, h, bh } = frameOf(l), u = (x - p.x) / w, fl = q => Math.floor(q * VG + 1e-6), on = z => { const s = (y + z - p.y) / h; return [fl((u + s) / 2 + 0.5), fl((s - u) / 2 + 0.5)]; };
    if (v) for (let s = 2 * VG - 2; s >= 0; s--) for (let a = Math.max(0, s - VG + 1); a <= Math.min(VG - 1, s); a++) { const b = s - a, c = cellOf(a, b);
      for (let k = VH; k-- > 0;) { if (!v[k * VA + c]) continue;
        const t = on((k + 1) * bh); if (t[0] === a && t[1] === b) return { a, b, k, n: 'top' };
        const B = (b + 1) / VG - 0.5, A1 = u + B; if (fl(A1 + 0.5) === a && Math.floor((p.y + (A1 + B) * h - y) / bh) === k) return { a, b, k, n: 'left' };
        const A = (a + 1) / VG - 0.5, B1 = A - u; if (fl(B1 + 0.5) === b && Math.floor((p.y + (A + B1) * h - y) / bh) === k) return { a, b, k, n: 'right' }; } }
    const g = on(0); return g[0] >= 0 && g[1] >= 0 && g[0] < VG && g[1] < VG ? { a: g[0], b: g[1], k: -1, n: 'top' } : null;
  }
  // The cell a tool would act on there.
  function target(l, x, y, v, tool, n) {
    const h = blockAt(l, x, y, v); if (!h || n && h.n !== n) return null; if (tool !== 'block') return h.k < 0 ? null : h;
    const q = { a: h.a + (h.n === 'right' ? 1 : 0), b: h.b + (h.n === 'left' ? 1 : 0), k: h.k + (h.n === 'top' ? 1 : 0), n: h.n }; return q.a < VG && q.b < VG ? q : null;
  }
  function keep(l) { (l.hist = l.hist || []).push({ v: l.vox && l.vox.slice(), a: l.lights && { ...l.lights, a: l.lights.a.slice() }, g: l.ground && l.ground.slice() }); if (l.hist.length > 40) l.hist.shift(); }
  function undo(l) { const o = l.hist && l.hist.pop(); if (!o) { tell('Nothing to undo.'); return; } l.vox = o.v; l.lights = o.a; l.ground = o.g; if (l.vox) changed(l); else { l.gv = (l.gv || 0) + 1; sigT = 0; staticSig = ''; } tell('Undone.'); }
  // One stroke works from the lot as it was when you pressed, on the side you started on: it lays or takes a single layer.
  function strike(l, g, x, y) {
    if (P.tool === 'brush' && !l.vox) { dab(l, x, y); return; }
    const q = target(l, x, y, g.base, P.tool, g.n);
    if (!q && P.tool === 'hammer' && !l.floors && !g.n) { const i = cellAt(l, x, y); if (i >= 0 && !(l.ground && l.ground[i])) { why(x, y, 'Nothing here to take away'); return; } }
    if (!q) { if (!l.floors && P.tool !== 'block' && !g.n) dab(l, x, y, P.tool === 'hammer' ? 0 : P.pen); return; }
    if (P.tool === 'block' && q.k >= limit(l)) { why(x, y, l.floors < LMAX ? 'As high as your floors allow. Add a floor' : 'As high as it goes'); return; }
    g.n = q.n; if (!l.vox) l.vox = new Uint8Array(VH * VA); const i = q.k * VA + cellOf(q.a, q.b), c = P.tool === 'hammer' ? 0 : P.pen; if (l.vox[i] === c) return;
    l.vox[i] = c; changed(l); P.did.paint = true; sound(P.tool === 'hammer' ? 'take' : P.tool === 'brush' ? 'paint' : 'lay');
  }
  function blockBody(l, p, grid) {
    const { w, h, bh } = frameOf(l, p), v = l.vox, occ = E.n > 0.04 ? occupancy(l) : 0, X = (A, B) => p.x + (A - B) / VG * w, Y = (A, B, k) => p.y + ((A + B) / VG - 1) * h - k * bh;
    ctx.lineWidth = 0.6; ctx.lineJoin = 'round';
    const quad = (x0, y0, x1, y1, x2, y2, x3, y3, col, edge) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = edge || col; ctx.stroke(); };
    for (let s = 0; s <= 2 * VG - 2; s++) for (let a = Math.max(0, s - VG + 1); a <= Math.min(VG - 1, s); a++) { const b = s - a, c = cellOf(a, b), cl = b < VG - 1 ? cellOf(a, b + 1) : -1, cr = a < VG - 1 ? cellOf(a + 1, b) : -1;
      for (let k = 0; k < l.vtop; k++) { const m = v[k * VA + c]; if (!m) continue;
        const top = k + 1 >= VH || !v[(k + 1) * VA + c], left = cl < 0 || !v[k * VA + cl], right = cr < 0 || !v[k * VA + cr]; if (!top && !left && !right) continue;
        const r = hash(c, k, 7), glows = m === LAMP && E.n > 0.3 || m === GLASS && r < occ, tone = 0.96 + r * 0.08, col = f => glows ? (m === LAMP ? 'rgb(255,232,150)' : f > 0.8 ? 'rgb(255,214,140)' : 'rgb(240,192,116)') : L(PAL[m], f * tone), edge = grid ? 'rgba(20,24,34,.22)' : '';
        const x0 = X(a, b + 1), x1 = X(a + 1, b + 1), x2 = X(a + 1, b), y0 = Y(a, b + 1, k), y1 = Y(a + 1, b + 1, k), y2 = Y(a + 1, b, k);
        if (left) { quad(x0, y0, x1, y1, x1, y1 - bh, x0, y0 - bh, col(0.88), edge); if (m === GLASS && !glows) quad(x0, y0 - bh * 0.55, lerp1(x0, x1, 0.6), lerp1(y0, y1, 0.6) - bh * 0.95, lerp1(x0, x1, 0.3), lerp1(y0, y1, 0.3) - bh, x0, y0 - bh, 'rgba(255,255,255,.22)', 'transparent'); }
        if (right) quad(x1, y1, x2, y2, x2, y2 - bh, x1, y1 - bh, col(0.7), edge);
        if (top) quad(x0, y0 - bh, x1, y1 - bh, x2, y2 - bh, X(a, b), Y(a, b, k + 1), col(1.08), edge); } }
  }
  const lerp1 = (a, b, k) => a + (b - a) * k;
  function drawBlocks(l, beacons) {
    const p = iso(l.x, l.y), { w, h, bh } = frameOf(l), H = l.vtop * bh; if (!onScreen({ x: p.x, y: p.y - H / 2 }, H + 60)) return;
    const grid = P.close === l && canPaint(l), key = ['v', l.vv, LK, cam.z.toFixed(3), E.n > 0.04 ? occupancy(l) : '-', E.n > 0.3, HZK(l), grid].join('|'), W2 = Math.ceil(w) + 3, top = Math.ceil(H + h) + 3, bot = Math.ceil(h) + 3;
    blit(sprite(l, key, W2 * 2, top + bot, W2, top, q => { HAZE = hazeOf(l); try { blockBody(l, q, grid); } finally { HAZE = 0; } }), p);
    drawDoor(l, p); if (beacons.has(l)) beam(up(p, H));
  }
  // Its shadow, from the tallest of every two by two cells.
  function blockShadow(l, sv) {
    const { p, w, h, bh } = frameOf(l); if (!onScreen(p, l.vtop * bh + 60)) return;
    for (let a = 0; a < VG; a += 2) for (let b = 0; b < VG; b += 2) { let t = 0; for (const c of [cellOf(a, b), cellOf(a + 1, b), cellOf(a, b + 1), cellOf(a + 1, b + 1)]) for (let k = l.vtop - 1; k >= t; k--) if (l.vox[k * VA + c]) { t = k + 1; break; } if (!t) continue;
      const at = (A, B) => ({ x: p.x + (A - B) / VG * w, y: p.y + ((A + B) / VG - 1) * h }), base = [at(a, b), at(a + 2, b), at(a + 2, b + 2), at(a, b + 2)], x = t * bh * sv.x * sv.k, y = t * bh * sv.y * sv.k;
      hull(base.concat(base.map(q => ({ x: q.x + x, y: q.y + y })))).forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); }
  }
  // From the keyboard: the same tools, on top of the column under the cursor.
  function actCell(l) {
    keep(l); if (l.floors && !l.vox) toBlocks(l); const c = cellOf(P.cur.a, P.cur.b), h = top1(l, c), k = P.tool === 'block' ? h : h - 1; if (k < 0 || k >= limit(l)) { tell(k < 0 ? 'Nothing there.' : 'As high as your floors allow. Plus adds a floor.'); return; }
    if (!l.vox) l.vox = new Uint8Array(VH * VA); l.vox[k * VA + c] = P.tool === 'hammer' ? 0 : P.pen; changed(l); P.did.paint = true; tell(`${P.tool === 'hammer' ? 'Taken' : COLOUR[P.pen]}, now ${l.vox ? top1(l, c) : 0} high.`);
  }
  const top1 = (l, c) => { const v = solid(l); if (!v) return 0; for (let k = VH - 1; k >= 0; k--) if (v[k * VA + c]) return k + 1; return 0; };
  // Under the mouse: the block you would lay, or the one you would take or colour.
  function drawTarget(l) {
    let q; if (P.cur) { const h = top1(l, cellOf(P.cur.a, P.cur.b)); q = { ...P.cur, k: P.tool === 'block' ? h : Math.max(0, h - 1) }; }
    else { if (!P.hot || P.grip || P.tool === 'brush' && !l.vox) return; const g = gripAt(P.hot.x, P.hot.y); if (!g || g.kind !== 'paint') return; q = target(l, P.hot.x, P.hot.y, solid(l), P.tool); if (!q) return; }
    const { p, w, h, bh } = frameOf(l), at = (A, B, k) => ({ x: p.x + (A - B) / VG * w, y: p.y + ((A + B) / VG - 1) * h - k * bh }), { a, b, k } = q;
    poly([at(a, b + 1, k), at(a + 1, b + 1, k), at(a + 1, b, k), at(a + 1, b, k + 1), at(a, b, k + 1), at(a, b + 1, k + 1)]); if (P.tool !== 'hammer') { ctx.globalAlpha = 0.6; ctx.fillStyle = ART_PAL[P.pen]; ctx.fill(); ctx.globalAlpha = 1; } ctx.strokeStyle = P.tool === 'hammer' ? '#ff5a4a' : '#fff'; ctx.lineWidth = 2; ctx.stroke();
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
  const grab = l => { const p = iso(l.x, l.y); return { x: p.x, y: Math.max(54, p.y - room(l) * CFG.floorPx * cam.z - TH() * 0.78 - 42) }; };   // the handle: over the highest block you could lay, so never in the way of one
  const pulled = g => Math.max(0, Math.min(LMAX - g.l.floors, 12, Math.round((g.y0 - g.y) / 14)));

  // ---- what is under a press
  function gripAt(x, y) {
    const l = P.close; if (!canPaint(l)) return null;
    { const t = tagAt(l); if (Math.abs(x - t.x) < tagW(l) / 2 + 7 && Math.abs(y - t.y) < 22) return { kind: 'price', l, p0: l.ask || askStart(l), y0: y, y }; }
    const pot = P.pots.find(o => Math.hypot(x - o.x, y - o.y) < o.r + 3); if (pot) return pot.more ? { kind: 'more', l } : pot.tool ? { kind: 'tool', tool: pot.tool, l } : { kind: 'pot', i: pot.i };
    if (P.pots.length && inRect(P.pots.cloth, x, y)) return { kind: 'cloth', l };   // a near miss between two things does nothing
    const g = grab(l); if (l.floors < LMAX && Math.hypot(x - g.x, y - g.y) < 23) return { kind: 'pull', l, y0: y, y };
    if (l.floors && inRect(doorBox(l), x, y)) return null;
    return cellAt(l, x, y) >= 0 || blockAt(l, x, y, solid(l)) ? { kind: 'paint', l, x, y } : null;
  }
  const take = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  addEventListener('pointerdown', e => {
    if (e.target !== cv) return;
    if (P.line) { closeLine(true); take(e); return; }
    cv.focus({ preventScroll: true });
    if (P.grip) {   // a second finger: this was a pinch all along
      const g = P.grip; P.grip = null; if (g.kind === 'paint') undo(g.l);
      CTL.ptrs.set(g.id, { x: g.x ?? e.clientX, y: g.y }); CTL.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = null; startGesture(); take(e); return;
    }
    if (CTL.ptrs.size || e.button === 1) return;
    if (e.button === 0) { const t = P.tags.findLast(q => inRect(q, e.clientX, e.clientY)); if (t) { P.grip = { kind: 'tag', t, id: e.pointerId, x: e.clientX, y: e.clientY }; take(e); return; } }
    if (e.button === 2) { P.grip = { kind: 'turn', id: e.pointerId, x: e.clientX, y: e.clientY }; take(e); return; }
    P.oops = null; const g = gripAt(e.clientX, e.clientY);
    if (g) { P.grip = { ...g, id: e.pointerId }; if (g.x === undefined) P.grip.x = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
      if (g.kind === 'pot') { P.pen = g.i; if (P.tool === 'hammer') P.tool = 'block'; P.named = now() + 2500; tell(`${COLOUR[g.i]}.`); sound('tap'); }
      if (g.kind === 'more') { P.page = 1 - P.page; tell('More colours: ' + POTS[P.page].map(c => COLOUR[c]).join(', ') + '.'); sound('tap'); }
      if (g.kind === 'tool') { sound('tap'); if (g.tool === 'undo') undo(g.l); else if (g.tool === 'turn') turnWithFade(1); else { P.tool = g.tool; tell({ block: 'Lay blocks.', hammer: 'Take blocks away.', brush: 'Colour blocks, windows and ground.' }[g.tool]); } }
      if (g.kind === 'paint') { keep(g.l); if (g.l.floors && !g.l.vox && (P.tool !== 'brush' || cellAt(g.l, e.clientX, e.clientY) < 0)) toBlocks(g.l); P.grip.base = g.l.vox && g.l.vox.slice(); strike(g.l, P.grip, e.clientX, e.clientY); } take(e); return; }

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
    if (e.pointerType === 'mouse' && e.target === cv) { P.hot = { x: e.clientX, y: e.clientY }; const h = P.tags.some(t => inRect(t, e.clientX, e.clientY)) ? { kind: 'pot' } : gripAt(e.clientX, e.clientY); cv.style.cursor = h ? { pot: 'pointer', more: 'pointer', tool: 'pointer', pull: 'ns-resize', price: 'ns-resize', paint: 'crosshair' }[h.kind] : ''; }
  }, true);
  const drop = cancel => e => {
    const g = P.grip; if (!g || e.pointerId !== g.id) return; take(e); P.grip = null; if (cancel) return;
    if (g.kind === 'paint') { const o = g.l.hist && g.l.hist[g.l.hist.length - 1], same = (a, b) => !a && !b || a && b && a.length === b.length && a.every((v, i) => v === b[i]); if (o && same(o.v, g.l.vox) && same(o.g, g.l.ground) && same(o.a && o.a.a, g.l.lights && g.l.lights.a)) { g.l.hist.pop(); return; } P.did.paint = true; logEvent('paint', g.l, 'you'); saveLights(g.l); }
    if (g.kind === 'price' && Math.abs(g.y - g.y0) <= 6) openLine('price', g.l);
    else if (g.kind === 'price') { g.l.ask = dragPrice(g); P.did.price = true; tell(`Your price is ${g.l.ask}.`); }
    if (g.kind === 'tag' && inRect(g.t, e.clientX, e.clientY)) { sound('tap'); g.t.act(); }
    if (g.kind === 'pull') build(g.l, Math.abs(g.y - g.y0) <= 6 ? 1 : pulled(g));
  };
  addEventListener('pointerup', drop(false), true); addEventListener('pointercancel', drop(true), true);
  cv.addEventListener('touchend', e => e.preventDefault(), { passive: false });   // no mouse click after a tap: it would take the focus from the line just opened
  addEventListener('dblclick', e => { if (e.target === cv) take(e); }, true);

  // ---- a tap (index.html calls this for a press that neither moved nor held)
  window.selectAt = (x, y) => {
    const board = (P.signs || []).find(b => inRect(b, x, y)); if (board) { nameCity(board.c); return; }   // your city's sign: rename it
    const nm = (P.names || []).find(b => mine(b.l) && inRect(b, x, y)); if (nm) { getClose(nm.l); openLine('door', nm.l); return; }   // your own sign: rewrite it
    const front = [...state.lots.values()].filter(l => l.floors).sort((a, b) => dsum(b.x, b.y) - dsum(a.x, a.y)), t = pick(x, y), l = t && lot(...t);
    const d = cam.z >= 1.1 && front.find(q => inRect(doorBox(q), x, y) && (!l || !l.floors || l === q));
    P.pick = P.land = P.road = null;
    if (d) { tapDoor(d); return; }   // before you: you often stand in front of it
    const m = iso(myPos().x, myPos().y); if (!me.off && !(l && mine(l) && P.close !== l) && Math.hypot(x - m.x, y - (m.y - 7 * cam.z)) < Math.max(14, 7 * cam.z)) { openLine('say'); return; }
    if (l && landTo(l)) P.land = landTo(l); else if (l && free(l)) P.pick = l; else if (t && !l) P.road = roadAt(...t);   // its tag says what you can do
    if (l && (l.floors || l.owner)) { getClose(l); if (l.floors) walkDoor(l); else walkGround(l.x + 0.42, l.y - 0.1); P.did.walk = true; return; }
    const [gx, gy] = unproject(x, y); walkGround(gx, gy); follow(); P.did.walk = true; P.mark = { x: gx, y: gy, t: now() };
  };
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
    P.line = { kind, l }; line.hidden = false; line.maxLength = kind === 'city' ? 20 : kind === 'say' ? CFG.sayMaxChars : kind === 'price' ? 7 : 340; line.inputMode = kind === 'price' ? 'numeric' : 'text'; line.placeholder = kind === 'city' ? 'Name your city' : kind === 'say' ? 'Say something' : kind === 'price' ? 'Your price. Empty: not for sale' : 'A name and a web address';
    line.setAttribute('aria-label', kind === 'city' ? 'Name your city' : kind === 'say' ? 'Say something' : kind === 'price' ? 'Your price in coin. Leave it empty to keep this lot' : 'Your door: a name and the web address it leads to'); line.value = kind === 'city' ? (P.city.name === 'New city' ? '' : P.city.name) : kind === 'price' ? l.ask || '' : kind === 'door' ? [l.name, l.door && l.door.replace(/^https:\/\//, '').replace(/\/$/, '')].filter(Boolean).join('  ') : ''; line.focus(); if (kind === 'price') line.select();
  }
  function closeLine(keep) {
    const { kind, l } = P.line, text = line.value.trim();
    if (keep && kind === 'city' && text) { P.city.name = text.replace(/\s+/g, ' ').slice(0, 20); say2(`${P.city.name} is on the map`); }
    if (keep && kind === 'say' && text) { me.saidAt = -99; say(me, text, 6); } if (kind === 'say') P.did.talk = true;
    if (keep && kind === 'price') { const v = Math.round(+text.replace(/[^\d.]/g, '')); l.ask = v > 0 ? Math.min(1e6, v) : 0; P.did.price = true; tell(l.ask ? `For sale at ${l.ask}.` : 'Not for sale.'); }
    if (keep && kind === 'door') {
      const words = text.split(/\s+/).filter(Boolean), at = words.findIndex(w => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}([/:?#]\S*)?$/i.test(w)), link = at < 0 ? '' : checkLink(/^https?:/i.test(words[at]) ? words[at] : 'https://' + words[at]);
      if (at >= 0 && !link) { line.value = ''; line.placeholder = 'Doors open to https addresses only'; return; }
      if (at >= 0) words.splice(at, 1); l.door = link; l.name = words.join(' ').slice(0, 24) || host(link); if (link) P.did.door = true;
      tell(link ? `Your door leads to ${host(link)}.` : 'Your door leads nowhere yet.');
    }
    P.line = null; line.hidden = true; cv.focus({ preventScroll: true });
  }
  line.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') closeLine(true); else if (e.key === 'Escape') closeLine(false); });
  line.addEventListener('blur', () => { if (P.line && document.hasFocus()) closeLine(true); if (P.line) line.focus(); });

  // ---- keyboard: the same acts, on whatever is beside you
  function beside() {
    const m = myPos(), all = [...state.lots.values()].map(l => ({ l, d: Math.hypot(l.x - m.x, l.y - m.y) })).filter(o => o.d < 1.7).sort((a, b) => a.d - b.d).map(o => o.l);
    return all.find(l => doorLink(l) || mine(l) || free(l) || landAt(l) || jobAt(l) || l.owner) || all.find(l => canFound(blockId(l))) || null;
  }
  function besideText(l) {
    if (!l) return 'Nothing beside you.'; if (jobAt(l)) return 'Your device is working on this. Enter stops it.'; if (landAt(l) && !canOpen(landAt(l))) return `Land ${address(landAt(l))}. Only someone who holds land beside it can open it.`; if (landAt(l)) return `Land ${address(landAt(l))}, beside yours, nine lots. Enter opens it, about ${secsText(landPrice(landAt(l)))}.`;
    if (canFound(blockId(l))) return `Open country. Enter founds a city here, about ${secsText(foundPrice(blockId(l)))}.`;
    if (mine(l)) return (l.floors ? `Your building, ${l.floors} floors. Enter designs it.` : 'Your ground. Enter designs it.') + (l.floors ? ' Shift Enter writes on its door.' : '') + (l.ask ? ` For sale at ${l.ask}; Shift with up or down changes it, Delete takes it off sale.` : ' Not for sale; Shift with up puts it up for sale.');
    if (l.owner) return `${l.name || (l.floors ? 'A building' : 'Held ground')}, ${l.ask ? l.ask + ' coin' : 'not for sale'}.` + (doorLink(l) ? ` Enter steps in to ${host(l.door)}.` : '') + (l.ask ? ' Shift Enter buys it.' : '');
    return `Open ground. Enter makes it yours, about ${secsText(lotPrice(l))}.`;
  }
  const ARROW = { ArrowUp: [1, -1], ArrowRight: [1, 1], ArrowDown: [-1, 1], ArrowLeft: [-1, -1] };
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !typing(e) && canPaint(P.close)) { e.preventDefault(); undo(P.close); return; }
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || ['PageUp', 'PageDown'].includes(e.key)) return;
    if (e.key === 'Tab' || /^F\d/.test(e.key)) return; e.stopImmediatePropagation();
    if (P.cur && canPaint(P.close) && !e.shiftKey) {   // designing by keyboard
      const l = P.close, m = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }[e.key], t = { 1: 'block', 2: 'hammer', 3: 'brush' }[e.key]; let hit = true;
      if (m) { P.cur = { a: Math.max(0, Math.min(VG - 1, P.cur.a + m[0])), b: Math.max(0, Math.min(VG - 1, P.cur.b + m[1])) }; tell(`Column ${P.cur.a + 1}, ${P.cur.b + 1}, ${top1(l, cellOf(P.cur.a, P.cur.b))} high.`); } else if (e.key === 'Enter' || e.key === ' ') actCell(l);
      else if (t) { P.tool = t; tell({ block: 'Lay blocks.', hammer: 'Take blocks away.', brush: 'Paint.' }[t]); } else if (e.key === '[' || e.key === ']') { P.pen = (P.pen - 1 + (e.key === ']' ? 1 : 14)) % 15 + 1; P.page = +POTS[1].includes(P.pen); P.named = now() + 2500; tell(COLOUR[P.pen]); }
      else if (e.key === '+' || e.key === '=') build(l, 1); else hit = false; if (hit) { e.preventDefault(); return; }
    }
    const w = ARROW[e.key] || !e.shiftKey && { KeyW: [1, -1], KeyD: [1, 1], KeyS: [-1, 1], KeyA: [-1, -1] }[e.code];
    if (w && e.shiftKey) { e.preventDefault(); if (e.repeat) return; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const l = beside(); if (l && mine(l) && !l.job && !l.ask) { if (e.key === 'ArrowUp') flipTag(l); } else if (l && mine(l) && !l.job) { l.ask = Math.max(1, e.key === 'ArrowUp' ? Math.ceil(l.ask * 1.1) : Math.floor(l.ask / 1.1)); tell(`Your price is ${l.ask}.`); } return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') turnWithFade(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (w) { e.preventDefault(); const end = me.roam && me.roam.wild && me.roam.pts[me.roam.pts.length - 1], from = end ? { x: Math.round(end.x), y: Math.round(end.y) } : me.goal || { x: me.fx, y: me.fy }, m = myPos(); if (me.goal && Math.abs(me.goal.x - me.x) + Math.abs(me.goal.y - me.y) > 1.2 || end && Math.abs(end.x - m.x) + Math.abs(end.y - m.y) > 1.2) return;
      const d = DIRS.find(([a, b]) => { const s = step({ x: 0, y: 0 }, a, b); return Math.sign(s.x) === w[0] && Math.sign(s.y) === w[1]; }), x = from.x + d[0], y = from.y + d[1];
      if (inGrid(x, y) && isStreet(x, y)) { send({ x, y }, []); follow(); P.did.walk = true; P.keys = true; } else if (grassy(x, y)) { walkGround(x, y); follow(); P.did.walk = true; P.keys = true; } else tell('No way through. ' + besideText(beside())); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { const l = beside(); if (l && mine(l) && l.ask && !l.job) { e.preventDefault(); flipTag(l); } return; }
    if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; const l = beside(); if (!l) { tell(besideText(l)); return; } if (jobAt(l)) { stopWork(jobAt(l)); return; } if (landAt(l) || l && canFound(blockId(l))) { buyLand(blockId(l)); return; }
      if (mine(l)) { getClose(l); if (e.shiftKey && l.floors) openLine('door', l); else if (!l.job) { P.cur = { a: 3, b: 3 }; tell('Designing. Arrows move, Enter lays a block, 1 2 3 change tool, brackets change colour, plus adds a floor, Escape leaves.'); } } else if (l.owner) { if (e.shiftKey) buyLot(l); else if (doorLink(l)) stepIn(l); else tell(besideText(l)); } else claim(l); return; }
    if (e.key === 'Escape') { follow(); return; }
    if (e.key === 't' || e.key === 'T') { e.preventDefault(); openLine('say'); }
  }, true);

  // ---- traffic for the roads there are: a few cars on two streets, more as people lay more
  let carsFor = '';
  function stepCars() {
    const k = streets.length + ',' + CITY.size; if (k === carsFor) return; const first = !carsFor; carsFor = k;
    const n = streets.filter(([x, y]) => besideBlock(x).some(a => besideBlock(y).some(b => CITY.has(a + ',' + b)))).length; CFG.carMax = Math.min(14, Math.round(n / 5));
    const on = (list, m) => list.forEach((c, i) => { if (i >= m) { if (first) c.off = true; else if (!c.off) c.leave = true; } else if (c.off) { c.leave = false; enterFromHighway(c); } else c.leave = false; });
    on(state.taxis, Math.min(12, Math.round(n / 6))); on(state.cars.filter(c => c.kind === 'van'), n > 30 ? 2 : 1); if (first) state.cars.filter(c => c.kind === 'car').forEach((c, i) => { if (i >= CFG.carMax / 2) c.off = true; });
  }

  // ---- each frame
  let lastTell = '';
  function frame(dt) {
    { const m = myPos(), c = cityAt(Math.round(m.x), Math.round(m.y)); if (c && c !== P.here) { if (P.here && c.name !== 'New city') say2(`Welcome to ${c.name}`); P.here = c; } }   // the country between keeps the last city's name
    stepCars(); stepWork(dt); stepBuyers(dt * state.speed); moveView(dt);
    if (P.inside && now() - P.inside.t > 1200 && document.visibilityState === 'visible') { P.inside = null; me.off = me.leaving = false; me.fade = 0; follow(); }
    P.near = null;
    for (const l of state.lots.values()) { if (!l.floors) continue; const open = doorLink(l) && nearDoor(l); if (open) P.near = l; const k = l.swing || 0; l.swing = REDUCED ? +!!open : k + ((open ? 1 : 0) - k) * Math.min(1, dt * 7); }
    state.litShow = P.close && mine(P.close) && P.close.floors ? now() + 200 : 0;   // your windows show their true colour while you paint
    if (P.keys && !me.goal) { const t = besideText(beside()); if (t !== lastTell) { lastTell = t; tell(t); } }
  }

  // ---- drawn over the city: only what you can act on, where you act on it
  function tag(x, y, text, act, quiet) {   // amber: tap it. A quiet one is a hint, and forgives a tap on itself
    const on = act && !quiet, h = on ? 34 : 27; ctx.font = `${on ? 700 : 600} ${on ? 14 : 13}px ${FONT}`; const w = Math.min(innerWidth - 16, ctx.measureText(text).width + (on ? 30 : 22)); x = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)); y = Math.max(8, Math.min(innerHeight - h - 8, y - h));
    if (on) { ctx.fillStyle = 'rgba(0,0,0,.28)'; roundRect(x, y + 3, w, h, h / 2); ctx.fill(); } ctx.fillStyle = on ? AMBER : 'rgba(15,17,23,.88)'; roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = on ? '#14171e' : '#f5f6f8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + w / 2, y + h / 2 + 0.5, w - 16);
    if (act) { const p = Math.max(0, 44 - h) / 2; P.tags.push({ x: x - 4, y: y - p, w: w + 8, h: h + p * 2, act, text, quiet }); }
  }
  function drawWork(l) {
    const j = l.job, p = iso(l.x, l.y), all = j.all, k = Math.min(1, (j.spent + j.done) / all), big = j.kind === 'land' ? 3 : 0.9, w = TW() * big, h = TH() * big;
    const c = [{ x: p.x, y: p.y + h }, { x: p.x - w, y: p.y }, { x: p.x, y: p.y - h }, { x: p.x + w, y: p.y }, { x: p.x, y: p.y + h }];
    ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.3)'; poly(c); ctx.stroke();
    ctx.strokeStyle = AMBER; ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let i = 0; i < 4 && k * 4 > i; i++) { const q = lerpP(c[i], c[i + 1], Math.min(1, k * 4 - i)); ctx.lineTo(q.x, q.y); } ctx.stroke();
    tag(p.x, p.y + h + 34, l === P.jobs[0] ? `Working · ${timeText(all - j.spent - j.done)} · tap to stop` : 'Next · tap to stop', () => stopWork(l));
  }
  function drawPull(l) {
    const g = P.grip && P.grip.kind === 'pull' ? P.grip : null, n = g ? pulled(g) : 0, p = iso(l.x, l.y), fp = CFG.floorPx * cam.z, h0 = grab(l);
    if (n) { const w = TW() * 0.78 * topS(l), h = TH() * 0.78 * topS(l), b = up(p, l.floors * fp);
      for (let i = 1; i <= n; i++) { const q = up(b, i * fp); poly([{ x: q.x - w, y: q.y }, { x: q.x, y: q.y + h }, { x: q.x + w, y: q.y }, { x: q.x + w, y: q.y + fp }, { x: q.x, y: q.y + h + fp }, { x: q.x - w, y: q.y + fp }]); ctx.fillStyle = 'rgba(255,184,74,.28)'; ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.stroke(); } }
    const y = g ? Math.max(48, Math.min(h0.y, g.y)) : h0.y + Math.sin(state.time * 3) * 2;
    ctx.beginPath(); ctx.arc(h0.x, y, 15, 0, 7); ctx.fillStyle = AMBER; ctx.fill(); ctx.strokeStyle = '#14171e'; ctx.lineWidth = 2.5; ctx.lineCap = ctx.lineJoin = 'round';
    for (const d of [-5, 1]) { ctx.beginPath(); ctx.moveTo(h0.x - 5, y + d + 5); ctx.lineTo(h0.x, y + d); ctx.lineTo(h0.x + 5, y + d + 5); ctx.stroke(); }
    tag(h0.x, y - 20, g && n ? `${n} floor${n > 1 ? 's' : ''} · ${secsText(floorsCost(l, n))}` : P.did.raise || !P.did.paint ? `Floor · ${floorsCost(l, 1)} coin` : `Tap for a floor, ${floorsCost(l, 1)} coin. Pull for more`);
    return { x: h0.x, y: y - 22 };
  }
  // Things, not buttons: they lie on the pavement, and the one you pick up is in your hand until you take another.
  const inked = (path, w, col) => { ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = w + 3; path(); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; path(); ctx.stroke(); };
  const seg = (x0, y0, x1, y1) => () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  function thing(t, x, y, k = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); const pen = ART_PAL[P.pen] || '#fff';
    if (t === 'block') { const c = PAL[P.pen] || PAL[1]; ctx.lineJoin = 'round'; for (const [q, f] of [[[[-14, -6], [0, 1], [0, 16], [-14, 9]], 0.88], [[[0, 1], [14, -6], [14, 9], [0, 16]], 0.7], [[[-14, -6], [0, -13], [14, -6], [0, 1]], 1.08]]) { poly(q.map(([x, y]) => ({ x, y }))); ctx.fillStyle = rgb(c.map(v => Math.min(255, v * f))); ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); } }
    else if (t === 'hammer') { inked(seg(-10, 13, 5, -5), 4, '#c98f55'); inked(seg(-3, -12, 12, 1), 8, '#aeb6c2'); }
    else if (t === 'brush') { inked(seg(12, -13, -1, 3), 4, '#c98f55'); ctx.beginPath(); ctx.ellipse(-6, 8, 9, 6, -0.85, 0, 7); ctx.fillStyle = pen; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    else { const turn = t === 'turn', head = turn ? [[5, -7], [17, -9], [14, 4]] : [[-15, -2], [-1, -2], [-9, -13]];   // painted on the ground
      inked(() => { ctx.beginPath(); if (turn) ctx.ellipse(0, 2, 14, 8, 0, -0.5, 4.2); else ctx.arc(1, 2, 10, -2.4, 2.2); }, 3, '#fff'); poly(head.map(([x, y]) => ({ x, y }))); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = 'rgba(15,17,23,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
  }
  const under = (x, y, r) => { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.35, 0, 0, 7); ctx.fill(); };
  function drawPots(l) {
    P.pots = []; const p = iso(l.x, l.y), gap = Math.min(46, (innerWidth - 16) / 8), y0 = Math.min(innerHeight - 212, p.y + TH() + 46);
    { const x0 = p.x - gap * 4 - 2, x1 = p.x + gap * 4 + 2, a = y0 - 24, b = y0 + 170, cloth = [[x0 + 5, a], [x1 - 2, a + 3], [x1, b - 4], [x0, b]].map(([x, y]) => ({ x, y }));   // a drop cloth, so nothing walking behind hides them
      poly(cloth.map(q => ({ x: q.x + 3, y: q.y + 5 }))); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill(); poly(cloth); ctx.fillStyle = '#e9dfc8'; ctx.fill(); ctx.strokeStyle = '#b9a67e'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.setLineDash([6, 5]); poly([[x0 + 11, a + 6], [x1 - 8, a + 9], [x1 - 6, b - 10], [x0 + 6, b - 6]].map(([x, y]) => ({ x, y }))); ctx.strokeStyle = 'rgba(150,126,80,.55)'; ctx.stroke(); ctx.setLineDash([]); }
    P.pots.cloth = { x: p.x - gap * 4 - 2, y: y0 - 24, w: gap * 8 + 4, h: 194 };
    TOOLS.forEach((t, i) => { if (t === 'undo' && !(l.hist && l.hist.length > (P.grip && P.grip.kind === 'paint' ? 1 : 0))) return; const x = p.x + (i - 2) * gap * 1.6, held = P.tool === t; P.pots.push({ x, y: y0 + 6, r: 27, tool: t });
      if (held) { ctx.setLineDash([4, 5]); ctx.strokeStyle = '#a5711a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y0 + 4, 22, 12, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); }   // its place is empty: you have it
      else { if (i < 3) under(x, y0 + 15, 17); thing(t, x, y0); }
      ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (held) { ctx.fillStyle = AMBER; roundRect(x - 33, y0 + 21, 66, 18, 9); ctx.fill(); } ctx.fillStyle = '#14171e'; ctx.fillText(NAMES[i], x, y0 + 30); });
    const page = POTS[P.page], spot = i => ({ x: p.x + (i < 5 ? i - 2 : i - 6.5) * gap * 1.6, y: y0 + 72 + (i < 5 ? 0 : 62) });
    { const { x, y } = spot(8); P.pots.push({ x, y, r: 28, more: true }); under(x, y + 8, 24);   // the other colours, one tap away, always in the same place
      POTS[1 - P.page].slice(0, 3).forEach((c, i) => { const a = x + [-10, 10, 0][i], b = y + [-9, -9, -3][i]; ctx.fillStyle = '#cfd4dc'; ctx.strokeStyle = 'rgba(15,17,23,.7)'; ctx.lineWidth = 1.2; roundRect(a - 10, b - 3, 20, 12, 4); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(a, b - 3, 10, 5, 0, 0, 7); ctx.fillStyle = ART_PAL[c]; ctx.fill(); ctx.stroke(); });
      ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14171e'; ctx.fillText('More', x, y + 19); }
    for (let i = 0; i < page.length; i++) { const c = page[i], { x, y } = spot(i), on = P.pen === c && P.tool !== 'hammer', yy = y - (on ? 6 : 0), r = 21; P.pots.push({ x, y, r: 28, i: c });
      under(x, y + 16, r + 3); ctx.fillStyle = on ? '#fff' : '#cfd4dc'; ctx.strokeStyle = 'rgba(15,17,23,.7)'; ctx.lineWidth = 1.5; roundRect(x - r, yy - 4, r * 2, 21, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, yy - 4, r, 10, 0, 0, 7); ctx.fillStyle = ART_PAL[c]; ctx.fill(); ctx.strokeStyle = on ? AMBER : 'rgba(15,17,23,.7)'; ctx.lineWidth = on ? 3.5 : 1.5; ctx.stroke();
      if (c === LAMP) glow(x, yy - 4, 22, 'rgba(255,226,130,.7)'); if (c === GLASS) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; window.line({ x: x - 6, y: yy - 2 }, { x: x - 1, y: yy - 7 }); window.line({ x: x - 1, y: yy - 2 }, { x: x + 4, y: yy - 7 }); }
      if (on && now() < (P.named || 0)) tag(p.x, y0 + 186, c === LAMP ? 'Lamp: lights up at night' : c === GLASS ? 'Glass: lights up at night' : COLOUR[c]); }
    const m = iso(myPos().x, myPos().y), k = Math.max(0.9, cam.z / 4); if (!me.off) thing(P.tool, m.x + 5 * cam.z, m.y - 8 * cam.z, k);   // in your hand
    if (P.hot && !P.grip && !P.cur) { const g = gripAt(P.hot.x, P.hot.y); if (g && g.kind === 'paint') thing(P.tool, P.hot.x + 20, P.hot.y + 18, 0.8); }   // and beside the mouse
  }
  // A tap that cannot work says why, where you tapped.
  function why(x, y, text) { if (P.oops && now() < P.oops.until && P.oops.text === text) { P.oops.x = x; P.oops.y = y; return; } P.oops = { x, y, text, until: now() + 2200 }; tell(text); sound('no'); }
  const SOUND = { lay: () => tone(300 + Math.random() * 60, 0.07, 'triangle', 0.08, 180), take: () => burst(0.08, 1400, 0.12), paint: () => burst(0.06, 3200, 0.05), tap: () => tone(620, 0.05, 'sine', 0.05), no: () => tone(150, 0.12, 'sine', 0.07, 110) }, sound = k => { P.heard = k; SOUND[k](); };
  const POTS = [[1, 3, 4, 5, 7, 9, 10, 13], [2, 6, 8, 11, 12, 14, 15]];   // eight to hand, big enough for a finger, and the rest
  const COLOUR = ['', 'White', 'Black', 'Red', 'Orange', 'Yellow', 'Lime', 'Green', 'Teal', 'Pale blue', 'Blue', 'Purple', 'Pink', 'Brown', 'Sand', 'Grey'];
  // One hint at a time, on the thing itself, gone for good once you have done it.
  function hint(pull) {
    if (P.line || P.grip || P.jobs.length) return; const d = P.did, m = up(iso(myPos().x, myPos().y), 22 * cam.z), own = [...state.lots.values()].filter(mine), l = P.close, top = q => up(iso(q.x, q.y), high(q) * CFG.floorPx * cam.z + 40);
    if (!d.walk) return tag(m.x, m.y, 'Tap the ground to walk');
    if (!CTL.did.turn && !me.off && P.view === 'me' && !me.goal) { const f = iso(myPos().x, myPos().y), t = pick(f.x, f.y - 5 * cam.z), o = t && lot(...t); if (o && o.floors && dsum(o.x, o.y) > dsum(myPos().x, myPos().y)) return tag(m.x, m.y, narrow() ? 'Twist two fingers to see behind' : 'Drag with the right button to see behind'); }
    if (!d.claim) { const q = myPos(), o = !P.pick && !P.land && [...state.lots.values()].filter(free).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0]; if (o) { const p = iso(o.x, o.y); tag(p.x, p.y - 12, 'Tap this ground', () => selectAt(p.x, p.y), true); } return; }
    if (own.length && !(d.paint && d.raise && d.door && d.price && d.leave)) {
      if (!l || !mine(l)) { if (d.leave) return; const t = top(own[0]); return tag(t.x, t.y, 'Yours. Tap it to build', () => getClose(own[0]), true); }
      if (!P.pots.length) return; const b = l.floors ? doorBox(l) : null, below = P.pots[0].y - 40;
      if (!d.paint) return tag(iso(l.x, l.y).x, below, 'Tap your ground to lay a block');
      if (!d.raise) return;   // the handle says so itself
      if (!d.door && b) return tag(b.x + b.w / 2, b.y + b.h + 24, 'Tap your door to say where it leads', () => openLine('door', l), true);
      if (!d.price) { const t = tagAt(l); return tag(t.x + 30, t.y + 46, 'Tap to set a price', () => openLine('price', l), true); }
      return tag(iso(l.x, l.y).x, below, 'Tap the street to walk on');
    }
    if (!d.visit && !P.near) { const o = [...state.lots.values()].find(q => doorLink(q) && !mine(q)); if (o && P.view === 'me') { const b = doorBox(o); tag(b.x + b.w / 2, b.y + b.h + 24, 'Tap a door to visit', () => tapDoor(o), true); } return; }
    if (d.visit && !d.talk && P.view === 'me' && !me.off) return tag(m.x, m.y, 'Tap yourself to talk', () => openLine('say'), true);
    if (d.talk && !d.road && P.view === 'me' && !P.road && !P.pick && !P.land) for (const q of own) for (const [a, b] of DIRS) { const r = roadAt(q.x + a, q.y + b); if (r && r.joins) { const s = iso(q.x + a, q.y + b); return tag(s.x, s.y - 8, 'Want a road? Tap here', () => { P.road = r; }, true); } }
    if (d.road && !d.found && P.view === 'me' && !me.goal && !P.road && !P.pick && !P.land) { const m0 = myPos(); for (let a = 0; a < B; a++) for (let c = 0; c < B; c++) { const b = a + ',' + c, m = midOf(b), s = iso(m.x, m.y); if (s.x > 90 && s.x < innerWidth - 90 && s.y > 90 && s.y < innerHeight - 90 && canFound(b)) return tag(s.x, s.y, 'Open country. Tap it to found a city', () => { P.land = b; }, true); } }
  }
  function draw() {
    P.tags = [];
    if (!me.off) { ctx.globalAlpha = 0.35; const f = me.fade; me.fade = 1; drawCurio(me); me.fade = f; ctx.globalAlpha = 1; }   // seen faintly through whatever stands in front
    if (P.mark) { const k = (now() - P.mark.t) / 500; if (k > 1) P.mark = null; else { const p = iso(P.mark.x, P.mark.y); ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 * k, 8 * k, 0, 0, 7); ctx.stroke(); } }
    for (const l of P.jobs) if (l.job) drawWork(l);
    drawLand(); drawCities(); const l = P.close; let pull = null; P.pots = [];
    if (l && l.owner && !l.job && !l.pending && cam.z >= 1) drawPrice(l);
    { const text = P.news && now() < P.news.until ? P.news.t : P.coin ? 'coin from sales' : ''; if (text || P.coin) tag(innerWidth / 2, 38, (P.coin ? `${P.coin} coin · ` : '') + (P.coin && text === 'coin from sales' ? 'spent before any work' : text)); }
    if (P.pick && free(P.pick)) { const p = iso(P.pick.x, P.pick.y); diamond(p, TW() * 0.9, TH() * 0.9); ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke(); const q = P.pick; tag(p.x, p.y + TH() + 48, `Make it yours · ${secsText(lotPrice(q))}`, () => { P.pick = null; claim(q); }); }
    if (P.land && canFound(P.land)) { const b = P.land, m = midOf(b), p = iso(m.x, m.y); diamond(p, TW() * 2.9, TH() * 2.9); ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke(); tag(p.x, p.y + 64, `Found a city · ${secsText(foundPrice(b))}`, () => { P.land = null; buyLand(b); }); }
    else if (P.land && wildLand(P.land) && !forSale().includes(P.land)) { const m = midOf(P.land), p = iso(m.x, m.y); diamond(p, TW() * 2.9, TH() * 2.9); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); tag(p.x, p.y + 60, 'Too near a city to found one. It opens from the land beside it'); }
    if (P.land && forSale().includes(P.land)) { const b = P.land, m = midOf(b), p = iso(m.x, m.y), ok = canOpen(b), c = ok ? landPrice(b) : 0; diamond(p, TW() * 2.9, TH() * 2.9); ctx.strokeStyle = ok ? AMBER : '#fff'; ctx.lineWidth = 3; ctx.stroke();
      if (!ok) tag(p.x, p.y + 60, 'Own a lot beside this land to open it'); else tag(p.x, p.y + 64, `Open 9 lots · ${secsText(c)}`, () => { P.land = null; buyLand(b); }); }
    if (P.road && P.road.l.job) P.road = null;
    if (P.road) { const r = P.road, t = roadTiles(r.e), a = t[0], z = t[EVERY], s = r.e.v ? [0.5, 0] : [0, 0.5], g = r.e.v ? [0, 0.5] : [0.5, 0], q = iso(...t[EVERY / 2]);
      poly([iso(a[0] - s[0] - g[0], a[1] - s[1] - g[1]), iso(a[0] + s[0] - g[0], a[1] + s[1] - g[1]), iso(z[0] + s[0] + g[0], z[1] + s[1] + g[1]), iso(z[0] - s[0] + g[0], z[1] - s[1] + g[1])]); ctx.fillStyle = r.joins ? 'rgba(255,184,74,.22)' : 'rgba(255,255,255,.14)'; ctx.fill(); ctx.strokeStyle = r.joins ? AMBER : '#fff'; ctx.lineWidth = 3; ctx.stroke();
      if (r.joins) tag(q.x, q.y + 70, `Lay a road · ${secsText(r.cost)}`, () => { P.road = null; buyRoad(r); }); else tag(q.x, q.y + 60, 'A road has to join another road'); }
    if (canPaint(l)) { drawTarget(l); drawPots(l); if (l.floors < LMAX) pull = drawPull(l); }
    const h = P.hot && !P.grip && [...state.lots.values()].find(q => doorLink(q) && cam.z >= 1.1 && inRect(doorBox(q), P.hot.x, P.hot.y));
    for (const q of new Set([P.near, h, l])) if (q && doorLink(q) && !P.line && !(q === l && mine(q))) { const b = doorBox(q); tag(b.x + b.w / 2, b.y + b.h + 24, (q === P.near ? 'Step in · ' : '') + host(q.door), q === P.near ? () => stepIn(q) : null); }
    hint(pull);
    if (P.oops && now() < P.oops.until) tag(Math.max(150, Math.min(innerWidth - 150, P.oops.x)), Math.max(40, P.oops.y - 46), P.oops.text);
    if (P.line) { const t = P.line.kind === 'city' ? (q => ({ x: Math.max(60, Math.min(innerWidth - 60, q.x)), y: Math.max(60, Math.min(innerHeight - 120, q.y)) }))(iso(P.line.l.x, P.line.l.y)) : P.line.kind === 'say' ? up(iso(myPos().x, myPos().y), 20 * cam.z + 40) : P.line.kind === 'price' ? (t => ({ x: t.x + 60, y: t.y - 21 }))(tagAt(P.line.l)) : (b => ({ x: b.x + b.w / 2, y: b.y - 46 }))(doorBox(P.line.l)), v = window.visualViewport, H = v ? v.height : innerHeight, w = line.offsetWidth;
      line.style.left = Math.max(8, Math.min(innerWidth - w - 8, t.x - w / 2)) + 'px'; line.style.top = Math.max(8, Math.min(H - 56, t.y)) + 'px'; }
  }
  // ---- kept: the city as it stands, in this browser. Written while the page is in view and as you leave
  // it, never halfway through a payment; read once, here, on top of the city everybody starts with.
  const KEY = 'skylot.play', KEPT = !new URLSearchParams(location.search).has('fresh'), PLAIN = ['owner', 'floors', 'style', 'sign', 'name', 'door', 'ask', 'was', 'built', 'put'];
  const pack = a => a ? Array.from(a, v => v.toString(16)).join('').replace(/0+$/, '') : undefined, unpack = (t, n) => { const a = new Uint8Array(n); for (let i = 0; i < t.length && i < n; i++) a[i] = parseInt(t[i], 16) || 0; return a; };
  let last = null, failed = false;
  function snapshot() {
    const m = myPos(), lots = [...state.lots.values()].filter(l => l.owner).map(l => ({ x: l.x, y: l.y, ...Object.fromEntries(PLAIN.filter(k => l[k]).map(k => [k, l[k]])), vox: pack(l.vox), ground: pack(l.ground), lights: l.lights ? { fx: l.lights.fx, a: pack(l.lights.a) } : undefined }));
    return JSON.stringify({ v: 1, city: [...CITY], roads: Array.from(ROAD, (v, i) => v ? i : -1).filter(i => i >= 0), lots, cities: CITIES.slice(1), of: [...OF].map(([b, c]) => [b, CITIES.indexOf(c)]), jobs: P.jobs.map(l => [l.x, l.y, l.job]), coin: P.coin, coins: state.rivals.map(r => [r.id, r.coin]), did: P.did, turned: !!CTL.did.turn, seen: [...P.seen], pen: P.pen, me: [Math.round(m.x), Math.round(m.y)] });
  }
  function save() {
    if (!KEPT || P.grip || [...state.lots.values()].some(l => l.pending)) return; const t = snapshot(); if (t === last) return;
    try { localStorage.setItem(KEY, t); last = t; failed = false; } catch (_) { if (!failed) say2('This browser cannot keep your city'); failed = true; }
  }
  function load(t) {
    const d = JSON.parse(t); if (d.v !== 1) throw new Error('another version');
    for (const b of d.city) if (!CITY.has(b)) growCity(b);
    for (const c of d.cities || []) { CITIES.push(c); FIRST.add(c.b); } for (const b of CITY) OF.set(b, CITIES[0]); for (const [b, i] of d.of || []) if (CITIES[i]) OF.set(b, CITIES[i]);
    if (d.roads) for (const i of d.roads) ROAD[i] = 1; else for (const b of d.city) { const [x, y] = nums(b).map(v => v * EVERY); for (const e of [{ v: true, x, y }, { v: true, x: x + EVERY, y }, { v: false, x, y }, { v: false, x, y: y + EVERY }]) for (const [a, c] of roadTiles(e)) ROAD[a * N + c] = 1; }   // kept before roads were a choice: it had them all round
    mapStreets(); for (const l of state.lots.values()) l.open = CITY.has(blockId(l));
    for (const o of d.lots) { const l = lot(o.x, o.y); if (!l) continue; for (const k of PLAIN) l[k] = o[k] ?? { floors: 0, style: 'glass', ask: 0, was: 0, built: 0, put: 0, sign: null }[k] ?? ''; l.df = l.floors;
      l.lights = o.lights ? { fx: o.lights.fx, a: unpack(o.lights.a, LW * LMAX) } : null; l.ground = o.ground === undefined ? undefined : unpack(o.ground, GW * GW); if (o.vox !== undefined) { l.vox = unpack(o.vox, VH * VA); changed(l); } }
    for (const [x, y, j] of d.jobs) { const l = lot(x, y); if (l && j) { l.job = { ...j, t: now() }; P.jobs.push(l); } }
    P.coin = d.coin; for (const [id, c] of d.coins) { const r = state.rivals.find(r => r.id === id); if (r) r.coin = c; }
    Object.assign(P.did, d.did); if (d.turned) CTL.did.turn = true; for (const u of d.seen) P.seen.add(u); P.pen = d.pen; P.page = +POTS[1].includes(d.pen);
    const near = (x, y) => streets.reduce((m, s) => Math.hypot(s[0] - x, s[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? s : m), [a, b] = near(...d.me), n = DIRS.map(([p, q]) => [a + p, b + q]).find(q => inGrid(...q) && isStreet(...q)); standAt(me, a, b, { x: n[0], y: n[1] }); me.idle = true;
    staticSig = ''; sigT = 0; last = t;
  }
  if (KEPT) {
    let t = null; try { t = localStorage.getItem(KEY); } catch (_) { /* private window */ }
    if (t) try { load(t); } catch (e) { try { localStorage.setItem(KEY + '.unread', t); localStorage.removeItem(KEY); } catch (_) { /* full */ } console.warn('could not read the kept city', e); if (!sessionStorage.getItem(KEY)) { sessionStorage.setItem(KEY, 1); location.reload(); } }
    setInterval(() => { if (!document.hidden) save(); }, 1500); addEventListener('pagehide', () => { if (!document.hidden) save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); return; } let t = null; try { t = localStorage.getItem(KEY); } catch (_) { return; } if (t && last && t !== last) location.reload(); });   // changed in another tab: show that one
  }
  if (!P.did.walk) P.news = { t: 'Preview: play coin, and other buyers are simulated', until: now() + 12000 };
  follow(); cam.z = rungZ(P.walkZ); { const p = iso(MID, MID); cam.x += innerWidth / 2 - p.x; cam.y += innerHeight * 0.52 - p.y; }
  return { frame, draw, P, CITIES, OF, canFound, foundPrice, citySigns, nameCity, walkGround, walkDoor, roadAt, buyRoad, grassy, doorBox, grab, cellAt, forSale, canOpen, buyLand, address, FIRST, split, settleSale, landPrice, landOf, builtIn, buyLot, stepBuyers, tagAt, worth, blockId, lotsIn, SHARE, drawBlocks, blockShadow, blockAt, frameOf, toBlocks, liftBlocks, VA, VG };
})();
