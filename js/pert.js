/* PERT : réseau des tâches, dates au plus tôt et au plus tard, marges.
   Le « + » d'une tâche crée la suivante ; tiré vers une autre tâche, il les relie. */
{
  const { $, esc, D, ico, ib, plural, dec, tog, blank, morph, tip, toast } = UI, { U, Views, A } = App, int = Core.toInt;
  const W = 224, H = 112, GX = 72, GY = 28, EW = 112, EH = 60, BAR = 64, AB = { FS: 'FD', SS: 'DD', FF: 'FF', SF: 'DF' };
  let N = null, live = null, moved = false;

  /* ---------- Placement : automatique tant que rien n'a été déplacé à la main ---------- */
  function net() {
    const p = App.cur(), T = App.tasksOf(p.id), pl = App.planOf(p.id), own = T.some(t => t.px != null), { xy, routes } = Core.layout(T, { w: W, h: H, gx: GX, gy: GY }), at = {};
    if (!own) T.forEach(t => { at[t.id] = { x: Math.round(xy[t.id].x), y: Math.round(xy[t.id].y) }; });
    else {
      T.forEach(t => { if (t.px != null) at[t.id] = { x: t.px, y: t.py }; });
      pl.list.forEach(t => { if (!at[t.id]) at[t.id] = free(at, (t.deps || []).map(l => at[l.id]).filter(Boolean)); });
    }
    if (live?.xy) at[live.id] = live.xy;
    return { p, T, pl, at, xy, routes, own };
  }
  /* Première place libre à droite des tâches précédentes */
  function free(at, prev) {
    const all = Object.values(at), x = prev.length ? Math.max(...prev.map(a => a.x)) + W + GX : Math.min(0, ...all.map(a => a.x)); let y = prev.length ? Math.round(prev.reduce((s, a) => s + a.y, 0) / prev.length) : Math.max(-H - GY, ...all.map(a => a.y)) + H + GY;
    while (all.some(a => Math.abs(a.x - x) < W + 16 && Math.abs(a.y - y) < H + 12)) y += H + GY; return { x, y };
  }
  const px = v => Math.round(v * 10) / 10, curve = (x1, y1, x2, y2) => { const k = Math.max(28, Math.abs(x2 - x1) / 2); return `C${px(x1 + k)} ${px(y1)} ${px(x2 - k)} ${px(y2)} ${px(x2)} ${px(y2)}`; };
  /* Pastille d'un lien : son type et son décalage, sauf pour une suite simple */
  const badge = (type, lag) => { const tag = type !== 'FS' || lag ? AB[type] + (lag ? ' ' + (lag > 0 ? '+' : '') + dec(lag) : '') : ''; return { tag, tw: Math.max(52, tag.length * 7.2 + 14) }; };
  function links(n) {
    const { T, pl, at, xy, routes, own } = n, l = [];
    T.forEach(t => (t.deps || []).forEach(d => {
      const a = at[d.id], b = at[t.id]; if (!a) return; const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2, pts = [];
      if (!own && live?.id !== t.id && live?.id !== d.id) (routes[d.id + '>' + t.id] || []).forEach(v => pts.push([xy[v].x, xy[v].y + 7], [xy[v].x + W, xy[v].y + 7]));
      let u = x1, v = y1, s = `M${px(x1)} ${px(y1)}`; pts.forEach(([x, y], i) => { s += i % 2 ? `L${px(x)} ${px(y)}` : curve(u, v, x, y); u = x; v = y; }); s += curve(u, v, x2 - 8, y2);
      const [mx, my] = pts[0] ? [(x1 + pts[0][0]) / 2, (y1 + pts[0][1]) / 2] : [(x1 + x2 - 8) / 2, (y1 + y2) / 2];
      l.push({ from: d.id, to: t.id, hot: pl.tight(d, t.id), d: s, x2, y2, mx, my, ...badge(d.type, pl.lag(d, t.id)) });
    }));
    return l.sort((a, b) => a.hot - b.hot);
  }
  /* Début et fin du projet, reliés aux premières et aux dernières tâches */
  function ends(n) {
    const { T, pl, at } = n, out = new Set(T.flatMap(t => (t.deps || []).map(l => l.id))), xs = Object.values(at), x0 = Math.min(...xs.map(a => a.x)), x1 = Math.max(...xs.map(a => a.x)) + W;
    const make = (l, x, side, name, day) => ({ x, name, day, y: l.reduce((s, t) => s + at[t.id].y + H / 2, 0) / l.length, l: l.map(t => ({ t, hot: pl.map[t.id].crit, ex: at[t.id].x + (side > 0 ? 0 : W), ey: at[t.id].y + H / 2 })), side });
    return [make(T.filter(t => !(t.deps || []).some(l => at[l.id])), x0 - GX - EW, 1, 'Début', pl.s), make(T.filter(t => !out.has(t.id)), x1 + GX, -1, 'Fin', pl.e)].filter(e => e.l.length);
  }
  const endPath = (e, l) => { const x = e.side > 0 ? e.x + EW : e.x; return e.side > 0 ? `M${x} ${px(e.y)}${curve(x, e.y, l.ex, l.ey)}` : `M${l.ex} ${l.ey}${curve(l.ex, l.ey, x, e.y)}`; };
  const box = n => { const a = Object.values(n.at), x0 = Math.min(...a.map(v => v.x)) - GX - EW - 12, y0 = Math.min(...a.map(v => v.y)) - 16; return { x: x0, y: y0, w: Math.max(...a.map(v => v.x)) + W + GX + EW + 12 - x0, h: Math.max(...a.map(v => v.y)) + H + 16 - y0 }; };

  /* ---------- Dessin ---------- */
  const foot = (t, m) => { const st = Core.status(t, m, App.now()), bad = st === 'late' || st === 'blocked'; return { bad: bad || m.slack < 0, t: bad ? App.ST[st] : st === 'done' ? 'terminé' + (m.stone ? '' : 'e') : m.crit ? 'sans marge' : `marge ${dec(m.slack)} j` }; };
  function draw(n) {
    const { p, T, pl, at } = n, crit = U.crit, E = ends(n), o = [], now = App.now(), linked = new Set(T.flatMap(t => (t.deps || []).flatMap(l => [l.id, t.id])));
    const cls = hot => crit ? hot ? ' hot' : ' dim' : '';
    o.push(`<svg class="lks" data-key="links" width="1" height="1" aria-hidden="true">${E.flatMap(e => e.l.map(l => `<g data-key="${e.name}-${l.t.id}" class="lnk nd${cls(l.hot)}"><path class="ln1" d="${endPath(e, l)}"/></g>`)).join('')}${links(n).map(l => `<g data-key="${l.from}-${l.to}" class="lnk${cls(l.hot)}" data-link data-from="${l.from}" data-to="${l.to}"><path class="hit" d="${l.d}"/><path class="ln1" d="${l.d}"/><path class="hd1" d="M${px(l.x2)} ${px(l.y2)}l-10 -5.5v11z"/>${l.tag ? `<rect x="${px(l.mx - l.tw / 2)}" y="${px(l.my - 12)}" width="${px(l.tw)}" height="24" rx="12"/><text x="${px(l.mx)}" y="${px(l.my + 4.5)}">${l.tag}</text>` : ''}</g>`).join('')}${live?.gx != null ? `<path class="gd1" data-key="gx" d="M${live.gx} -99999V99999"/>` : ''}${live?.gy != null ? `<path class="gd1" data-key="gy" d="M-99999 ${live.gy}H99999"/>` : ''}</svg>`);
    E.forEach(e => o.push(`<div class="pe" data-key="end-${e.name}" style="transform:translate(${px(e.x)}px,${px(e.y - EH / 2)}px)"><b>${e.name}</b><span>${D.full(e.day)}</span></div>`));
    T.forEach(t => {
      const { x, y } = at[t.id], m = pl.map[t.id], st = Core.status(t, m, now), done = st === 'done';
      o.push(`<div class="nod h-${p.hue} c${t.crit || 2}${cls(m.crit)}${t.id === U.sel ? ' sel' : ''}${live?.aim === t.id ? ' aim' : ''}${T.length > 1 && !linked.has(t.id) ? ' iso' : ''}" data-key="${t.id}" data-node="${t.id}" style="transform:translate(${px(x)}px,${px(y)}px)">
        <button class="pm" id="n-${t.id}" data-a="node" data-id="${t.id}" aria-label="${m.stone ? 'Jalon ' : ''}${esc(t.name)}, ${m.stone ? D.long(m.e) : `${App.durSaid(t, m.d)}${App.en(t)}, du ${D.long(m.s)} au ${D.long(m.e)}`}, marge ${plural(m.slack, 'jour')}, ${App.ST[st].toLowerCase()}"><span class="pb"><i>${D.short(m.s)}</i><b>${done ? ico('check', 14) : ''}${m.stone ? 'Jalon' : App.durText(t, m.d) + App.en(t)}</b><i>${D.short(m.e)}</i></span><span class="pt1">${esc(t.name)}</span><span class="pf1"><i>${D.short(m.ls)}</i><b class="${foot(t, m).bad ? 'bad' : ''}">${foot(t, m).t}</b><i>${D.short(m.le)}</i></span>${m.stone ? '' : `<em><u style="width:${t.prog || 0}%"></u></em>`}</button>
        ${Store.ro ? '' : `<button class="pp" id="np-${t.id}" data-a="pNext" data-id="${t.id}" data-next="${t.id}" aria-label="Ajouter la tâche qui suit ${esc(t.name)}" title="Cliquer : ajouter la suite. Tirer : relier à une autre tâche.">${ico('plus', 14)}</button>`}</div>`);
    });
    if (live?.pull) o.push(live.pull);
    return o.join('');
  }

  /* ---------- Vue : déplacement et zoom ---------- */
  const view = () => U.pert[U.pid], css = v => v ? `transform:translate(${px(v.x)}px,${px(v.y)}px) scale(${Math.round(v.z * 1e3) / 1e3})` : 'visibility:hidden';
  const grid = v => { if (!v) return ''; let g = 28 * v.z; while (g < 18) g *= 2; return `background-position:${px(v.x)}px ${px(v.y)}px;background-size:${px(g)}px ${px(g)}px`; };
  function place() { const v = view(), w = $('#pw'); if (!w || !v) return; w.style.cssText = css(v); $('#pert').style.cssText = grid(v); $('#z-pc').textContent = Math.round(v.z * 100) + ' %'; frame(); if (UI.pop) UI.placePop(); }
  function map() { // réseau en miniature, avec la partie visible
    const b = box(N), now = App.now(), k = Math.min(300 / b.w, 74 / b.h);
    return `<svg class="mm" id="mm" data-key="mm" width="${Math.round(b.w * k)}" height="${Math.round(Math.max(26, b.h * k))}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" aria-hidden="true">${N.T.map(t => { const a = N.at[t.id], st = Core.status(t, N.pl.map[t.id], now); return `<rect data-key="m${t.id}" class="${st === 'done' ? 'ok' : st === 'late' || st === 'blocked' || (U.crit && N.pl.map[t.id].crit) ? 'hot' : ''}" x="${a.x}" y="${a.y}" width="${W}" height="${H}" rx="24"/>`; }).join('')}<rect class="vp" id="vp" data-raw data-key="vp" rx="20"/></svg>`;
  }
  function frame() { const s = $('#pert'), v = view(), r = $('#vp'), m = $('#mm'); if (!r || !v || !m) return; const b = box(N), x0 = Math.max(b.x, -v.x / v.z), y0 = Math.max(b.y, -v.y / v.z), x1 = Math.min(b.x + b.w, (s.clientWidth - v.x) / v.z), y1 = Math.min(b.y + b.h, (s.clientHeight - v.y) / v.z); Object.entries({ x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) }).forEach(([k, n]) => r.setAttribute(k, Math.round(n))); m.classList.toggle('all', x1 - x0 >= b.w - 40 && y1 - y0 >= b.h - 40); }
  const redraw = () => { N = net(); morph($('#pw'), draw(N)); };
  function fit() {
    const s = $('#pert'); if (!s) return; const b = box(N), w = s.clientWidth, h = s.clientHeight - BAR, z = Math.max(.2, Math.min(1, w / b.w, h / b.h));
    U.pert[U.pid] = { z, x: (w - b.w * z) / 2 - b.x * z, y: (h - b.h * z) / 2 - b.y * z, auto: 1 }; place();
  }
  /* À l'ouverture : tout le réseau s'il reste lisible, sinon cadré sur la première tâche ouverte */
  function first() {
    fit(); const v = view(), s = $('#pert'); if (v.z >= .7) return; const t = N.T.filter(x => !Core.done(x)).sort((a, b) => N.pl.map[a.id].s - N.pl.map[b.id].s)[0] || N.T[0], b = box(N), h = s.clientHeight - BAR, w = s.clientWidth, z = Math.max(.75, Math.min(1, h / b.h));
    v.auto = 0; v.z = z; v.x = Math.max(w - (b.x + b.w) * z, Math.min(-b.x * z, w * .26 - N.at[t.id].x * z));
    /* En hauteur : centré sur les cases visibles, pas sur tout le réseau */
    const x0 = -v.x / z, near = N.T.map(x => N.at[x.id]).filter(a => a.x + W > x0 && a.x < x0 + w / z), y0 = Math.min(...near.map(a => a.y)), y1 = Math.max(...near.map(a => a.y)) + H;
    v.y = (y1 - y0) * z > h - 24 ? h * .42 - (N.at[t.id].y + H / 2) * z : (h - (y1 + y0) * z) / 2; place();
  }
  const zoom = (k, cx, cy) => { const s = $('#pert'), v = view(); if (!s || !v) return; cx ??= s.clientWidth / 2; cy ??= s.clientHeight / 2; const z = Math.max(.2, Math.min(2, v.z * k)); v.x = cx - (cx - v.x) * z / v.z; v.y = cy - (cy - v.y) * z / v.z; v.z = z; v.auto = 0; place(); };
  function show(id) { // amène une tâche dans la fenêtre
    const s = $('#pert'), v = view(), a = N?.at[id]; if (!s || !v || !a) return; const m = 28, x = a.x * v.z + v.x, y = a.y * v.z + v.y, w = W * v.z, h = H * v.z;
    const dx = x < m ? m - x : x + w > s.clientWidth - m - 28 ? s.clientWidth - m - 28 - x - w : 0, dy = y < m ? m - y : y + h > s.clientHeight - m ? s.clientHeight - m - y - h : 0; if (dx || dy) { v.x += dx; v.y += dy; v.auto = 0; place(); }
  }
  const reveal = App.reveal; App.reveal = id => U.view === 'pert' ? show(id) : reveal(id);
  const keyOn = () => U.key ?? innerHeight > 760;

  Views.pert = {
    fit: true,
    html() {
      const p = App.cur(), any = App.tasksOf(p.id).length > 0; N = any ? net() : null;
      const head = App.header({ title: 'PERT', meta: `<span>${App.until(p)}</span>`, out: true, off: !any, add: true });
      if (!any) return head + blank('Le réseau est vide', 'Ajoutez une première tâche. Le « + » à sa droite crée ensuite la suivante, déjà reliée.', `<button class="btn pri" data-a="newTask">${ico('plus', 17)}Nouvelle tâche</button><button class="btn" data-a="newTask" data-k="liste">${ico('file-spreadsheet', 17)}Coller une liste</button>`);
      const n = Core.check(p, App.groupsOf(p.id), N.T, N.pl).length, r = Core.risk(N.T, N.pl), day = p.target ? int(p.target) : N.pl.e, v = view(), hot = N.T.filter(t => t.type !== 'jalon' && N.pl.map[t.id].crit).length;
      return `${head}<div class="tb" role="toolbar" aria-label="Affichage du PERT">${tog('b-crit', U.crit, 'critical', 'Chemin critique').replace('class="tog"', 'class="tog in"')}${App.leadTag([p])}<button class="btn sm" id="p-auto" data-a="pAuto" ${N.own ? '' : 'disabled'} title="${N.own ? 'Revenir au placement automatique' : 'Le réseau est déjà rangé automatiquement'}">${ico('wand-sparkles', 16)}Ranger</button><span class="sp"></span>
          <button class="btn sm" id="b-risk" data-a="risk" data-id="${p.id}">${ico('target', 16)}${r.n ? `Tenir le ${D.short(day)} : ${Math.round(100 * Core.chance(r, N.pl, day))} %` : 'Tenir la date ?'}</button><button class="btn sm${n ? '' : ' gho'}" id="b-check" data-a="check" data-id="${p.id}">À vérifier <b class="cnt">${n}</b></button></div>
        ${U.crit ? `<p class="cap" id="cap"><b class="bad">En rouge</b> : ${plural(hot, 'tâche')} sans marge, du début à la fin. Tout retard sur l’une d’elles repousse la fin du projet.</p>` : ''}
        <div id="pert" class="card" role="group" aria-label="Réseau PERT" style="${grid(v)}"><div id="pw" style="${css(v)}">${draw(N)}</div>
          ${keyOn() ? `<div class="pk" id="pk" aria-hidden="true"><div class="nod c1 h-ardoise"><div class="pm"><span class="pb"><i>début au plus tôt</i><b>durée</b><i>fin au plus tôt</i></span><span class="pt1">Nom de la tâche</span><span class="pf1"><i>début au plus tard</i><b>marge</b><i>fin au plus tard</i></span></div></div></div>` : ''}
          ${map()}<div class="pz" role="group" aria-label="Zoom">${ib('info', keyOn() ? 'Masquer la légende' : 'Lire une case du PERT', `id="p-key" data-a="pKey" aria-pressed="${keyOn()}"`)}${ib('zoom-out', 'Réduire', 'id="p-out" data-a="pOut"')}<button id="z-pc" data-a="pOne" data-raw title="Taille réelle">${v ? Math.round(v.z * 100) : 100} %</button>${ib('zoom-in', 'Agrandir', 'id="p-in" data-a="pIn"')}${ib('maximize', 'Tout voir', 'id="p-fit" data-a="pFit"')}</div></div>${App.linkBar()}`;
    },
    after() { if (!$('#pert')) return; if (!view()) first(); else if (view().auto) fit(); else place(); },
    escape: () => App.unlinker()
  };

  /* ---------- Actions ---------- */
  const anchor = id => () => document.getElementById('n-' + id), card = id => { App.card(id, anchor(id)); const q = $('#q-name'); return q; };
  const keep = (s, more) => { const at = { ...N.at, ...more }; N.T.forEach(t => { const a = at[t.id]; if (a && (t.px !== a.x || t.py !== a.y)) s.patch('tasks/' + t.id, { px: a.x, py: a.y }); }); }; // fige tout le réseau : rien d'autre ne bouge
  App.spot = (a, c) => { if (!N?.own) return {}; const x = N.at[a], y = N.at[c], q = { x: Math.round((x.x + y.x) / 2), y: Math.round((x.y + y.y) / 2) }; while (Object.values(N.at).some(v => Math.abs(v.x - q.x) < W + 16 && Math.abs(v.y - q.y) < H + 12)) q.y += H + GY; return { px: q.x, py: q.y }; };
  function create(prev, spot) { // nouvelle tâche, reliée à la précédente s'il y en a une
    const t = prev && App.task(prev), p = N.p.id, id = Store.uid(), g = t?.g || App.groupsOf(p)[0]?.id, l = App.tasksOf(p).filter(x => x.g === g), after = t && l[l.indexOf(t) + 1], at = spot || (N.own ? free(N.at, prev ? [N.at[prev]] : []) : null);
    Store.commit(s => {
      if (spot) keep(s); App.addTask(p, g, { name: 'Nouvelle tâche' }, { id, deps: prev ? [{ id: prev, type: 'FS', lag: 0 }] : [], ...(t ? { o: after ? (t.o + after.o) / 2 : t.o + 1 } : {}), ...(at ? { px: at.x, py: at.y } : {}) });
    });
    return id;
  }
  const edit = id => { U.sel = id; App.render(); show(id); const q = card(id); q?.focus({ preventScroll: true }); q?.select(); };
  Object.assign(A, {
    pKey: () => { U.key = !keyOn(); App.render(); }, pFit: fit, pIn: () => zoom(1.25), pOut: () => zoom(.8), pOne: () => zoom(1 / view().z),
    pAuto: () => { Store.commit(s => N.T.forEach(t => { if (t.px != null) s.patch('tasks/' + t.id, { px: undefined, py: undefined }); })); U.pert[U.pid] = null; App.render(); toast('Réseau rangé', true); },
    node: b => { if (moved) return; const id = b.dataset.id; if (App.linkTo(id)) return; U.sel = id; App.render(); card(id); },
    pNext: b => { if (!moved) edit(create(b.dataset.id)); }
  });
  document.addEventListener('dblclick', e => { if (Store.ro || U.view !== 'pert' || !e.target.closest?.('#pert') || e.target.closest('.nod,.pz,.pk,.pe,.mm,[data-link]')) return; const r = $('#pert').getBoundingClientRect(), v = view(); edit(create(null, { x: Math.round((e.clientX - r.left - v.x) / v.z - W / 2), y: Math.round((e.clientY - r.top - v.y) / v.z - H / 2) })); });
  document.addEventListener('click', e => { const l = e.target.closest?.('#pert [data-link]'); if (l && !moved) { const r = { left: e.clientX, right: e.clientX, top: e.clientY - 6, bottom: e.clientY + 6 }; App.linkPop(() => r, l.dataset.from, l.dataset.to); } });

  /* ---------- Gestes : déplacer la vue, déplacer une tâche, tirer un lien ---------- */
  document.addEventListener('pointerdown', e => {
    const s = e.target.closest?.('#pert'); if (!s || !e.isPrimary || (e.button && e.button !== 1) || e.target.closest('.pz')) return;
    const mini = e.target.closest('#mm'); if (mini) { // glisser sur le plan d'ensemble déplace la vue
      const go = ev => { const r = mini.getBoundingClientRect(), b = box(N), k = Math.min(r.width / b.w, r.height / b.h), v = view(), x = b.x + b.w / 2 + (ev.clientX - r.left - r.width / 2) / k, y = b.y + b.h / 2 + (ev.clientY - r.top - r.height / 2) / k; v.x = s.clientWidth / 2 - x * v.z; v.y = s.clientHeight / 2 - y * v.z; v.auto = 0; place(); }, off = () => { mini.removeEventListener('pointermove', go); };
      mini.setPointerCapture(e.pointerId); go(e); mini.addEventListener('pointermove', go); mini.addEventListener('pointerup', off, { once: true }); mini.addEventListener('pointercancel', off, { once: true }); return;
    }
    const v = view(), r = s.getBoundingClientRect(); moved = false;
    const nd = !Store.ro && !e.button && e.target.closest('.nod[data-node]'), id = nd?.dataset.node, pull = nd && e.target.closest('[data-next]'), x0 = e.clientX, y0 = e.clientY, vx = v.x, vy = v.y, a = id && N.at[id]; let raf = 0;
    const pt = ev => ({ x: (ev.clientX - r.left - v.x) / v.z, y: (ev.clientY - r.top - v.y) / v.z }), hit = q => N.T.find(t => { const b = N.at[t.id]; return t.id !== id && q.x > b.x - 16 && q.x < b.x + W + 16 && q.y > b.y - 10 && q.y < b.y + H + 10; });
    const mv = ev => {
      if (!moved) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; try { s.setPointerCapture(e.pointerId); } catch { } s.classList.add(nd ? pull ? 'pulling' : 'moving1' : 'panning'); }
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
        if (!nd) { v.x = vx + ev.clientX - x0; v.y = vy + ev.clientY - y0; v.auto = 0; return place(); }
        if (pull) {
          const q = pt(ev), o = hit(q), x1 = a.x + W, y1 = a.y + H / 2, x2 = o ? N.at[o.id].x : q.x, y2 = o ? N.at[o.id].y + H / 2 : q.y;
          live = { aim: o?.id, pull: `<svg class="lks" data-key="pull" width="1" height="1"><path class="pull" d="M${px(x1)} ${px(y1)}${curve(x1, y1, x2, y2)}"/></svg>${o ? '' : `<div class="nod new" data-key="new" style="transform:translate(${px(q.x)}px,${px(q.y - H / 2)}px)">Nouvelle tâche</div>`}` };
          redraw(); return tip(ev, o ? `Relier à <b>${esc(o.name)}</b>` : 'Lâchez pour créer la suite ici');
        }
        let x = Math.round((a.x + (ev.clientX - x0) / v.z) / 4) * 4, y = Math.round((a.y + (ev.clientY - y0) / v.z) / 4) * 4, gx = null, gy = null; const near = 9 / v.z;
        for (const t of N.T) { if (t.id === id) continue; const b = N.at[t.id]; if (gx == null && Math.abs(b.x - x) < near) { x = b.x; gx = x; } if (gy == null && Math.abs(b.y - y) < near) { y = b.y; gy = y + H / 2; } }
        live = { id, xy: { x, y }, gx, gy }; redraw();
      });
    };
    const up = ev => {
      end(); cancelAnimationFrame(raf); tip(ev, ''); const l = live, was = moved; live = null; setTimeout(() => { moved = false; }, 0);
      if (!was || !nd) return; if (ev.type === 'pointercancel') return redraw();
      if (pull) { const q = pt(ev), o = hit(q); if (o) { const r = App.link(id, o.id); if (r) toast(r, true); return App.render(); } return edit(create(id, { x: Math.round(q.x), y: Math.round(q.y - H / 2) })); }
      if (l?.xy) { v.auto = 0; Store.commit(s => keep(s, { [id]: l.xy })); } App.render();
    };
    const end = () => { s.classList.remove('pulling', 'moving1', 'panning'); for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) removeEventListener(n, f); };
    for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) addEventListener(n, f);
  });
  document.addEventListener('wheel', e => {
    const s = e.target.closest?.('#pert'); if (!s) return; e.preventDefault(); const r = s.getBoundingClientRect(), v = view();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * .004), e.clientX - r.left, e.clientY - r.top); else { v.x -= e.shiftKey ? e.deltaY : e.deltaX; v.y -= e.shiftKey ? 0 : e.deltaY; v.auto = 0; place(); }
  }, { passive: false });
  document.addEventListener('focusin', e => { if (U.view === 'pert' && e.target.matches?.('.pm') && e.target.matches(':focus-visible')) show(e.target.dataset.id); });
  App.Keys.pert = e => {
    const id = document.activeElement?.dataset?.id && document.activeElement.classList.contains('pm') ? document.activeElement.dataset.id : U.sel, k = e.key, t = id && App.task(id), d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (t && d && N) {
      const a = N.at[id]; if (e.shiftKey) { if (!Store.ro) Store.commit(s => keep(s, { [id]: { x: a.x + d[0] * 16, y: a.y + d[1] * 16 } }), 'pos' + id); return true; }
      const near = N.T.filter(x => x.id !== id).map(x => { const b = N.at[x.id], u = (b.x - a.x) * d[0] + (b.y - a.y) * d[1], w = Math.abs((b.x - a.x) * d[1]) + Math.abs((b.y - a.y) * d[0]); return { x, c: u > 8 ? u + w * 2.2 : Infinity }; }).sort((x, y) => x.c - y.c)[0];
      if (near && near.c < Infinity) { document.getElementById('n-' + near.x.id)?.focus({ preventScroll: true }); show(near.x.id); } return true;
    }
    if (t && (k === 'Delete' || k === 'Backspace')) { A.delTask({ dataset: { id } }); return true; }
    if (k === '+' || k === '=') { zoom(1.25); return true; } if (k === '-') { zoom(.8); return true; } if (k === '0') { fit(); return true; } if (k === 'c') { A.critical(); return true; }
    return false;
  };

  /* ---------- Export ---------- */
  const wrap = (t, n) => { const o = ['']; t.split(/\s+/).forEach(w => { if ((o.at(-1) + ' ' + w).trim().length > n && o.at(-1)) o.push(w); else o[o.length - 1] = (o.at(-1) + ' ' + w).trim(); }); if (o.length > 2) { o.length = 2; o[1] = o[1].slice(0, n - 1) + '…'; } return o.map(l => l.length > n + 3 ? l.slice(0, n) + '…' : l); };
  const cols = (n, b) => { const l = Object.values(n.at).map(a => a.x); return l.map(x => x + W + 9).filter((c, i, a) => a.indexOf(c) === i && !l.some(x => x < c && x + W > c)).map(c => c - b.x).sort((x, y) => x - y); };
  App.draws.pert = () => {
    N = net(); const b = box(N), n = N; return {
      name: 'pert ' + n.p.name, title: n.p.name, sub: App.ending(n.p), w: b.w, h: b.h, cols: cols(n, b), note: 'Dans chaque case : début au plus tôt, durée, fin au plus tôt ; en bas, début au plus tard, marge, fin au plus tard.', body: K => {
        const v = K.v, q = K.hue(n.p.hue), o = [`<g transform="translate(${-b.x} ${-b.y})">`], tx = (x, y, t, a = 'middle', st = '', c = '') => `<text x="${px(x)}" y="${px(y)}" text-anchor="${a}" class="${c}" style="${st}">${esc(t)}</text>`, stroke = hot => `fill="none" stroke="${U.crit && hot ? v.danger : v['line-strong']}" stroke-width="${U.crit && hot ? 2.75 : 1.75}" opacity="${U.crit && !hot ? .5 : 1}"`;
        const E = ends(n); E.forEach(e => e.l.forEach(l => o.push(`<path d="${endPath(e, l)}" ${stroke(l.hot)}/>`)));
        links(n).forEach(l => { const c = U.crit && l.hot ? v.danger : v['line-strong']; o.push(`<path d="${l.d}" ${stroke(l.hot)}/><path d="M${px(l.x2)} ${px(l.y2)}l-10 -5.5v11z" fill="${c}"/>`); if (l.tag) o.push(`<rect x="${px(l.mx - l.tw / 2)}" y="${px(l.my - 12)}" width="${px(l.tw)}" height="24" rx="12" fill="${v.card}" stroke="${c}"/>${tx(l.mx, l.my + 4.5, l.tag, 'middle', 'font-size:12px;font-weight:600')}`); });
        E.forEach(e => o.push(`<rect x="${px(e.x)}" y="${px(e.y - EH / 2)}" width="${EW}" height="${EH}" rx="18" fill="${v.panel}"/>${tx(e.x + EW / 2, e.y - 3, e.name, 'middle', `font-size:16px;fill:${v['panel-ink']}`, 's')}${tx(e.x + EW / 2, e.y + 17, D.full(e.day), 'middle', `font-size:12.5px;fill:${v['panel-muted']}`)}`));
        n.T.forEach(t => {
          const { x, y } = n.at[t.id], m = n.pl.map[t.id], c = t.crit || 2, hot = U.crit && m.crit, f = 'font-size:12.5px;', L = wrap(t.name, 27), mu = `${f}fill:${v.muted}`, on = `${f}fill:${q['on' + c]}`;
          o.push(`<g transform="translate(${x} ${y})" opacity="${U.crit && !m.crit ? .6 : 1}"><rect width="${W}" height="${H}" rx="14" fill="${v.card}" stroke="${hot ? v.danger : q.line}" stroke-width="${hot ? 3 : 1.25}"/><path d="M1 30V15Q1 1 15 1H${W - 15}Q${W - 1} 1 ${W - 1} 15V30z" fill="${q[c]}"/>${tx(12, 20, D.short(m.s), 'start', on)}${tx(W / 2, 20.5, m.stone ? 'Jalon' : App.durText(t, m.d) + App.en(t), 'middle', on + ';font-weight:600;font-size:14px')}${tx(W - 12, 20, D.short(m.e), 'end', on)}
            ${L.map((s, i) => tx(W / 2, (L.length > 1 ? 51 : 61) + i * 18, s, 'middle', 'font-weight:600;font-size:14px')).join('')}${tx(12, H - 12, D.short(m.ls), 'start', mu)}${tx(W / 2, H - 12, foot(t, m).t, 'middle', `${f}font-weight:600${foot(t, m).bad ? ';fill:' + v.danger : ''}`)}${tx(W - 12, H - 12, D.short(m.le), 'end', mu)}</g>`);
        });
        return o.join('') + '</g>';
      }
    };
  };
}
