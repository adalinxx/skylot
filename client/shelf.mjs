// The shelf: every design people share, found by typing what you want, stood on your lot with a tap. It is
// drawn over the city like a cloth pulled up from below; tap the city above it to go back.
const CSS = `
#shelf{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;font:600 15px/1.35 ui-sans-serif,system-ui,sans-serif;color:#14171e}
#shelf .back{flex:0 0 74px;display:flex;align-items:end;justify-content:center;padding-bottom:12px;cursor:pointer;background:linear-gradient(#14171ef2,#14171eb0)}
#shelf .back span,#shelf .go{background:#ffb84a;border-radius:20px;padding:10px 18px;font-weight:700;box-shadow:0 2px 8px #0005;cursor:pointer}
#shelf .cloth{flex:1;min-height:0;background:#e9dfc8;border-top:2px solid #b9a67e;border-radius:14px 14px 0 0;display:flex;flex-direction:column;box-shadow:0 -6px 24px #0006}
#shelf .top{padding:14px 14px 6px;max-width:980px;width:100%;margin:0 auto;box-sizing:border-box}
#shelf input[type=text],#shelf input[type=search]{width:100%;box-sizing:border-box;font:600 17px ui-sans-serif,system-ui,sans-serif;padding:12px 14px;border:2px solid #b9a67e;border-radius:12px;background:#fffaf0;color:#14171e;outline:none}
#shelf input:focus{border-color:#a5711a}
#shelf .words{display:flex;gap:6px;overflow-x:auto;padding:10px 0 4px;scrollbar-width:none}
#shelf .words span{flex:none;padding:8px 13px;border-radius:16px;background:#d9cba8;cursor:pointer}#shelf .words .on{background:#14171e;color:#fff}
#shelf .all{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:4px 14px calc(24px + env(safe-area-inset-bottom));max-width:980px;width:100%;margin:0 auto;box-sizing:border-box}
#shelf .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:18px 12px}
#shelf .design{cursor:pointer;text-align:center;border-radius:12px;padding:4px;min-width:0}#shelf .design:hover,#shelf [tabindex]:focus-visible{outline:3px solid #a5711a;outline-offset:1px}
#shelf canvas{width:100%;aspect-ratio:1;display:block}#shelf .design b,#shelf .design i{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#shelf i{font-style:normal;font-size:13px;color:#5b4a2a}
#shelf .add{display:flex;flex-direction:column;align-items:center;justify-content:center;border:2.5px dashed #a5711a;min-height:170px;gap:6px;padding:8px;box-sizing:border-box}
#shelf .form{max-width:420px;margin:0 auto;display:grid;gap:9px}#shelf .form canvas{max-width:min(250px,24vh);margin:0 auto;cursor:pointer}#shelf .form label{display:grid;gap:3px;font-size:13px;color:#5b4a2a}#shelf .form .go{justify-self:center;text-align:center;font-size:16px;margin-top:4px}
#shelf .may{display:flex;gap:6px}#shelf .may span{flex:1;text-align:center;padding:12px 4px;border-radius:12px;background:#d9cba8;cursor:pointer;font-size:14px}#shelf .may .on{background:#14171e;color:#fff}#shelf .ask{margin:4px 0 -4px;font-size:13px;color:#5b4a2a}#shelf [hidden]{display:none!important}
#shelf .note{text-align:center;color:#5b4a2a;padding:10px;margin:0}#shelf .bad{color:#a3231b}#shelf .quiet{text-align:center;padding:10px;text-decoration:underline;cursor:pointer}`;

/** A building of blocks, `n` to a side, drawn from one of its four corners. */
export function draw(canvas, D, { blocks, colours }, turn = 0) {
  const px = Math.round((canvas.clientWidth || 160) * Math.min(2, devicePixelRatio || 1)); canvas.width = canvas.height = px; const c = canvas.getContext("2d"), N = D.N, top = D.topOf(blocks), s = Math.min(px / (N * 1.8), (px * 0.94) / (N * 0.9 + top * 0.95)), w = s * 0.87, h = s * 0.45, up = s * 0.93, x0 = px / 2, y0 = px * 0.97 - N * 2 * h + Math.min(0, 0);
  const cell = (a, b, k) => { if (a < 0 || b < 0 || a >= N || b >= N || k >= top) return 0; const [x, y] = [[a, b], [b, N - 1 - a], [N - 1 - a, N - 1 - b], [N - 1 - b, a]][turn & 3]; return blocks[k * D.LAYER + y * N + x]; };
  const tint = (m, f) => { const q = (colours ?? D.COLOURS)[m]; return `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(q.slice(i, i + 2), 16) * f))).join()})`; }, face = (m, f, ...p) => { c.fillStyle = c.strokeStyle = tint(m, f); c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.stroke(); };
  c.fillStyle = "#0002"; c.beginPath(); c.ellipse(x0, y0 + N * h, N * w * 1.02, N * h * 1.02, 0, 0, 7); c.fill(); c.lineWidth = 0.6;
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (let k = 0; k < top; k++) { const m = cell(a, b, k); if (!m) continue; const X = x0 + (a - b) * w, Y = y0 + (a + b) * h - k * up;   // X,Y: its far corner, on its own floor
    if (!cell(a, b + 1, k)) face(m, 0.86, [X - w, Y + h], [X, Y + 2 * h], [X, Y + 2 * h - up], [X - w, Y + h - up]); if (!cell(a + 1, b, k)) face(m, 0.68, [X, Y + 2 * h], [X + w, Y + h], [X + w, Y + h - up], [X, Y + 2 * h - up]); if (!cell(a, b, k + 1)) face(m, 1.05, [X, Y - up], [X + w, Y + h - up], [X, Y + 2 * h - up], [X - w, Y + h - up]); }
}

/**
 * Open it. `link` is the line to the chain; `floorCost(floors)` what a design's floors cost where it would
 * stand; `mine()` the blocks of the lot you are at, if any; `stand(design)` puts one there, or is undefined
 * when you have no lot open; `take(file)` puts your own file there, `carry(design)` keeps one until you have a lot;
 * `edit` opens one design's name and price straight away; `hidden(owner)` leaves someone out; `closed()` hears that it is gone.
 */
export function open({ link, floorCost, mine, stand, hidden = () => false, closed = () => {}, say = () => {}, take, carry, edit }) {
  const D = link.D, root = document.createElement("div"), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }, tap = (e, f) => { e.tabIndex = 0; e.setAttribute("role", "button"); e.onclick = f; e.onkeydown = (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); f(k); } }; return e; };
  root.id = "shelf"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Designs"); root.append(el("style", "", CSS));
  let all = null, dead = false, busy = false; const back = el("div", "back"), cloth = el("div", "cloth"), top = el("div", "top"), body = el("div", "all"), find = el("input"), chips = el("div", "words");
  const close = () => { if (dead) return; dead = true; seen.disconnect(); root.remove(); closed(); };
  tap(back, close).append(el("span", "", stand ? "Back to your lot" : "Back to the city")); find.type = "search"; find.placeholder = "Search: cottage, red tower, free"; find.setAttribute("aria-label", "Search designs"); find.enterKeyHint = "search"; find.autocomplete = "off";
  top.append(find, chips); cloth.append(top, body); root.append(back, cloth); document.body.append(root);
  for (const kind of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup", "touchstart", "touchmove"]) root.addEventListener(kind, (e) => { e.stopPropagation(); if (kind === "keydown" && e.key === "Escape") top.hidden ? browse() : close(); });
  const seen = new IntersectionObserver((list) => { for (const { isIntersecting, target } of list) if (isIntersecting) { seen.unobserve(target); draw(target, D, target.look); } }, { root: body, rootMargin: "300px" });
  const coin = (n) => (n === null ? "Only yours" : n ? `${n} coin` : "Free"), out = (d) => !hidden(d.owner) && (d.price !== null || d.owner === link.me), by = (d) => (d.by ? `by ${d.by}` : `by ${d.owner.slice(-5)}`);
  const card = (d) => { const e = tap(el("div", "design"), () => look(d)), c = el("canvas"); c.look = d; seen.observe(c); e.append(c, el("b", "", d.name), el("i", "", by(d)), el("i", "", coin(d.price) + (d.used ? ` · built by ${d.used}` : "")), ...(d.like ? [el("i", "bad", `Like ${d.like.name}, ${by(d.like)}`)] : [])); e.setAttribute("aria-label", `${d.name}, ${by(d)}, ${coin(d.price)}`); return e; };

  let limit = 60, grid = null;
  function list() {
    if (!all || top.hidden) return; const found = D.search(all.filter(out), find.value), asked = find.value.trim().toLowerCase(); body.replaceChildren(); if (!asked && !found.length) body.append(el("p", "note", "Nobody has shared a design yet. Yours can be the first."));
    chips.replaceChildren(...D.topics(all.filter(out)).map((w) => { const on = w === asked, e = tap(el("span", on ? "on" : "", w), () => { find.value = on ? "" : w; limit = 60; list(); }); return e; }));
    if (asked && !found.length) body.append(el("p", "note", `No design is about “${find.value.trim()}” yet. Try fewer words, or share the first.`));
    grid = el("div", "grid"); if (!asked || !found.length) { const e = tap(el("div", "design add"), share); e.append(el("b", "", "Your own"), el("i", "", "A .vox file, or"), el("i", "", "what you built")); grid.append(e); }
    grid.append(...found.slice(0, limit).map(card)); body.append(grid); if (found.length > limit) body.append(el("p", "note", "Scroll for more"));
    body.onscroll = () => { if (found.length > limit && body.scrollTop + body.clientHeight > body.scrollHeight - 500) { for (const d of found.slice(limit, (limit += 60))) grid.append(card(d)); if (found.length <= limit) body.lastChild.remove(); } };
  }
  function browse() { top.hidden = false; body.scrollTop = 0; list(); }
  const picture = (look) => { const c = tap(el("canvas"), () => draw(c, D, look, ++turn)); let turn = 0; c.setAttribute("aria-label", "Turn it"); requestAnimationFrame(() => draw(c, D, look)); return c; };
  const page = (...parts) => { top.hidden = true; const f = el("div", "form"); f.append(...parts, tap(el("div", "quiet", "All designs"), () => { if (!busy) browse(); })); body.replaceChildren(f); body.scrollTop = 0; body.onscroll = null; return f; };

  function look(d) {
    const own = d.owner === link.me, note = el("p", "note"), floors = floorCost(d.floors), price = own ? 0 : d.price; note.textContent = [`${d.floors} floor${d.floors > 1 ? "s" : ""}`, price ? `${price} coin to ${d.by || "its designer"}` : own ? "your own design" : "the design is free", floors ? `${floors} coin for the floors` : "no floors to pay for"].join(" · ");
    const h = el("b", "note", `${d.name}, ${by(d)}`), go = d.price === null && !own ? el("p", "note", "Its designer keeps this one.") : stand ? tap(el("div", "go", `Stand it on your lot`), () => { close(); stand(d); }) : tap(el("div", "go", "Take it to the city"), () => { close(); carry(d); }), parts = [picture(d), h, note, ...(d.like ? [tap(el("div", "quiet bad", `Almost the same as ${d.like.name}, ${by(d.like)}, shared first. See that one`), () => look(d.like))] : []), go]; if (stand) parts.push(el("p", "note", "You pay nothing until you save."));
    if (own) parts.push(tap(el("div", "quiet", "Its name, and who can build it"), () => form(d, d, "", { slug: d.id.split("/")[1] })), tap(el("div", "quiet", "Delete it"), async (e) => { if (busy) return; busy = true; e.currentTarget.textContent = "Waiting for the chain"; const r = await link.share(d.id.split("/")[1], null); busy = false; if (r.ok) { all = all.filter((x) => x !== d); browse(); } else { note.textContent = r.text; note.className = "note bad"; look(d); say(r.text); } })); page(...parts);
  }
  function share() {
    const file = el("input"), err = el("p", "note bad"), pick = tap(el("div", "design add"), () => file.click()), have = mine(); file.type = "file"; file.hidden = true; if (!matchMedia("(pointer:coarse)").matches) file.accept = ".vox";
    file.onchange = async () => { const f = file.files[0]; file.value = ""; if (!f) return; if (stand) { take(f); return; } try { if (f.size > 8e6) throw new Error("That file is too big"); const { smaller, ...is } = D.readVox(await f.arrayBuffer()); form(is, { name: f.name.replace(/\.vox$/i, "").replace(/[_-]+/g, " ") }, smaller > 1 ? `Made ${smaller} times smaller: a lot is 16 blocks wide.` : ""); } catch (e) { err.textContent = e.message; } };
    pick.append(el("b", "", "Choose a .vox file"), el("i", "", stand ? "It stands on your lot straight away" : "You see it, then name it"), el("i", "", "Glass becomes windows, light becomes lamps")); const parts = [pick, file, err]; if (have) { const e = tap(el("div", "design add"), () => form(have, {}, "")), c = picture(have); c.style.pointerEvents = "none"; c.tabIndex = -1; e.append(c, el("b", "", "Share the building on your lot")); parts.unshift(e); } page(...parts);
  }
  /** Name it and say who may build it. `to.slug`: one of yours already kept; `to.keep`: one not saved yet, which goes along with its lot. */
  function form({ blocks, colours = null }, is, about, to = {}) {
    const field = (text, value, max, hint = "") => { const l = el("label", "", text), i = el("input"); i.type = "text"; i.value = value; i.maxLength = max; i.placeholder = hint; l.append(i); return [l, i]; }, KEY = "skylot.designer";
    let known = ""; try { known = localStorage.getItem(KEY) ?? ""; } catch { /* private window */ }
    const [a, title] = field("Its name", (is.name ?? "").slice(0, 32), 32, "Corner Cottage"), [b, words] = field("Words people would search for", is.words ?? "", 80, "home garden brick"), [c, who] = field("Your name", is.by || known, 20), [d, price] = field("Coin you get each time someone builds it", is.price ? String(is.price) : "", 7, "30"), note = el("p", "note", about); price.inputMode = "numeric";
    const ways = [["Only me", "me"], ["Anyone, free", "free"], ["Anyone, for coin", "coin"]], may = el("div", "may"); may.setAttribute("role", "radiogroup"); may.setAttribute("aria-label", "Who can build it"); let way = is.price === null ? "me" : is.price ? "coin" : "free";
    const words2 = () => (to.keep ? "Done" : to.slug ? "Save these" : way === "me" ? "Keep it for me" : "Put it on the shelf"), choose = (w, tapped) => { way = w; for (const e of may.children) { const on = e.dataset.way === w; e.className = on ? "on" : ""; e.setAttribute("aria-checked", on); } b.hidden = c.hidden = w === "me"; d.hidden = w !== "coin"; note.className = "note"; note.textContent = [about, w === "me" ? "Nobody else can build it, though anyone can look at it." : "Anyone can copy what they see. Whoever shares first is shown as its designer."].filter(Boolean).join(" "); go.textContent = words2(); if (tapped && w === "coin") price.focus(); };
    const go = tap(el("div", "go", ""), async () => {
      if (busy) return; const bad = (t) => { note.textContent = t; note.className = "note bad"; note.scrollIntoView({ block: "nearest" }); }; let value, cost; const slug = to.slug ?? D.slug(title.value);
      try { cost = way === "me" ? null : way === "free" ? 0 : Number(price.value.replace(/\s/g, "") || NaN); if (way === "coin" && !(Number.isInteger(cost) && cost > 0)) throw new Error("How much coin? A whole number"); value = D.record({ name: title.value, words: words.value, by: who.value, blocks, colours }); } catch (e) { bad(e.message); return; }
      try { if (who.value.trim()) localStorage.setItem(KEY, who.value.trim()); } catch { /* private window */ }
      if (to.keep) { to.keep({ name: title.value.trim(), words: words.value, by: who.value.trim(), price: cost }); close(); return; }
      const mineToo = !to.slug && all?.find((x) => x.owner === link.me && x.id.endsWith("/" + slug)); if (mineToo && go.sure !== slug) { go.sure = slug; go.textContent = `Replace your ${mineToo.name}`; return; }
      busy = true; const was = go.textContent; go.textContent = "Waiting for the chain";
      try { if (!link.me) { await link.connect(); go.textContent = "Signed in. Tap once more"; return; } const r = await link.share(slug, value, cost); if (!r.ok) { go.textContent = was; bad(r.text); return; } to.saved?.(); say(cost === null ? "Kept. Only you can build it" : "It is on the shelf. Everyone can build it"); if (edit) { close(); return; } all = await link.shelf().catch(() => all); if (!dead) { find.value = ""; browse(); } } catch (e) { go.textContent = was; bad(e.message); } finally { busy = false; }
    }); for (const [text, w] of ways) { const e = tap(el("span", "", text), () => choose(w, true)); e.setAttribute("role", "radio"); e.dataset.way = w; may.append(e); }
    page(picture({ blocks, colours }), a, el("p", "ask", "Who can build it?"), may, d, b, c, note, go); choose(way); if (!stand && !to.slug) body.firstChild.insertBefore(tap(el("div", "quiet", "Take it to the city first"), () => { try { D.record({ name: title.value, blocks, colours }); } catch (e) { note.textContent = e.message; note.className = "note bad"; return; } close(); const name = title.value.trim(), cost = way === "me" ? null : way === "free" ? 0 : Number(price.value) || 0; carry({ blocks, colours, name, floors: D.floorsFor(blocks), deed: { slug: D.slug(name), name, words: words.value, by: who.value.trim(), price: cost } }); }), go);
  }
  find.oninput = () => { limit = 60; body.scrollTop = 0; list(); }; if (edit) form(edit.look, edit.is, "", edit); else body.append(el("p", "note", "Looking at the shelf"));
  const load = () => link.shelf().then((l) => { all = l; list(); }, () => { if (!top.hidden) body.replaceChildren(tap(el("p", "note bad", "The country isn’t answering. Tap to try again"), load)); }); load(); if (matchMedia("(pointer:fine)").matches && !edit) find.focus();
  return { close };
}
