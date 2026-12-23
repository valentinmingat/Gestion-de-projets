/* Moteur de planning : calendrier ouvré, liens entre tâches, chemin critique, PERT.
   Aucune dépendance au navigateur : testé par test/core.test.js. */
const Core = (() => {
  /* ---------- Dates : un jour = un entier (jours depuis 1970, UTC) ---------- */
  const DAY = 864e5;
  const toInt = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const toIso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const today = () => { const t = new Date(); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY; };
  const dow = n => (((n + 3) % 7) + 7) % 7; // 0 = lundi
  const isoWeek = n => {
    const thu = n - dow(n) + 3, y = new Date(thu * DAY).getUTCFullYear();
    return Math.floor((thu - Date.UTC(y, 0, 1) / DAY) / 7) + 1;
  };

  /* Jours fériés français d'une année, en entiers */
  const holCache = {};
  function holidays(y) {
    if (holCache[y]) return holCache[y];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    const p = Date.UTC(y, mo - 1, da) / DAY, at = (mm, dd) => Date.UTC(y, mm - 1, dd) / DAY;
    return holCache[y] = new Set([at(1, 1), p + 1, at(5, 1), at(5, 8), p + 39, p + 50, at(7, 14), at(8, 15), at(11, 1), at(11, 11), at(12, 25)]);
  }

  /* Arrondis : au milliardième de jour pour les calculs (0,1 + 0,2 reste 0,3 ; des tiers de journée s'enchaînent sans
     dériver), au centième pour ce qui est saisi. E : en dessous, c'est un reste de calcul ; gap : une marge ou un
     décalage, ramené à zéro dans ce cas. */
  const q = x => Math.round(x * 1e9) / 1e9, r2 = x => Math.round(x * 100) / 100, E = 1e-5, nil = x => Math.abs(x) < E ? 0 : q(x);

  /* Calendrier ouvré. Un indice i compte les jours travaillés, avec une fraction de journée : 3,5 = milieu du 4e jour.
     sam : la tâche travaille aussi le samedi. Dimanches et jours fériés restent chômés. */
  const calCache = new Map();
  function calendar(days = 5, hol = true, near = today(), sam = false) {
    const y0 = new Date(near * DAY).getUTCFullYear() - 3, key = [days, hol, y0, sam].join('|');
    if (calCache.has(key)) return calCache.get(key);
    const o = Date.UTC(y0, 0, 1) / DAY, N = 366 * 18, before = new Int32Array(N + 1), list = [];
    const isWork = n => { const d = dow(n); return (d < days || (d === 5 && sam)) && !(hol && holidays(new Date(n * DAY).getUTCFullYear()).has(n)); };
    for (let k = 0; k < N; k++) { before[k] = list.length; if (isWork(o + k)) list.push(o + k); }
    before[N] = list.length;
    const toIdx = n => before[Math.max(0, Math.min(N, n - o))], toDay = i => list[Math.max(0, Math.min(list.length - 1, i))];
    const first = i => toDay(Math.floor(i + E)), last = i => toDay(Math.ceil(i - E) - 1); // jour où l'on est au début de i, à la fin de i
    const cal = {
      isWork, toIdx, toDay, first, last,
      /* Instant x (jour + fraction) vers indice, et retour, vu comme un début (matin) ou comme une fin (soir) */
      pos: x => { const n = Math.floor(x + E), u = x - n; return q(toIdx(n) + (u > 0 && toIdx(n + 1) > toIdx(n) ? u : 0)); },
      start: i => q(first(i) + i - Math.floor(i + E)), end: i => q(last(i) + i - Math.ceil(i - E) + 1)
    };
    calCache.set(key, cal);
    return cal;
  }

  /* Une tâche ne commence en cours de journée que si cela ne lui fait pas occuper un jour de plus : sinon elle attend le matin.
     Commencée en x, une tâche de d jours serait-elle dans ce cas ? */
  const late = (x, d) => x - Math.floor(x + E) > Math.ceil(d - E) - d + E;

  /* ---------- Liens ----------
     Le décalage se compte dans le calendrier de la tâche qui suit : c'est elle qu'il déplace. */
  const TYPES = { FS: 'Fin → Début', SS: 'Début → Début', FF: 'Fin → Fin', SF: 'Début → Fin' };
  const len = t => t.type === 'jalon' ? 0 : t.u === 'h' ? Math.max(.001, q(t.dur || 1)) : Math.max(.01, r2(t.dur || 1)), sat = t => !!t.we?.includes('sam');
  /* Horaire : une équipe (journée), deux (2×8) ou trois (3×8). La durée enregistrée est toujours celle du planning.
     spent : jours déjà passés d'une tâche commencée, qu'un changement d'horaire ne touche plus. Aucun si un lien tient sa fin : c'est
     son début qui bouge. Infini : elle est terminée, ou sa fin est passée.
     shift : la tâche passe à n équipes, sa durée et ses estimations changent d'autant. Sans arrondi, pour revenir au point de départ. */
  const teams = t => t.eq === 2 || t.eq === 3 ? t.eq : 1;
  /* Durée dans l'unité de la tâche : en jours, ou en heures (u = 'h'). Une journée d'une équipe compte HPD heures : 8, ou 7
     au choix dans les réglages. Le planning compte toujours en jours (dur) ; hd dit de quelles journées il s'agit. En heures,
     c'est la charge : elle ne change ni avec l'horaire ni avec la journée. ha rattrape les jours déjà passés d'une tâche
     commencée, faits sous un autre horaire.
     amount : d jours de la tâche, dans son unité. toDays : l'inverse. typed : ce qu'on tape dans un champ durée. */
  let HPD = 8;
  const setDay = h => { HPD = +h === 7 ? 7 : 8; };
  const dayH = t => HPD * teams(t), amount = (t, d = t.dur) => t.u === 'h' ? r2(d * dayH(t) - (t.ha || 0)) : r2(d);
  const toDays = (t, v) => t.u === 'h' ? (v + (t.ha || 0)) / dayH(t) : v;
  /* La tâche exprimée en journées du réglage actuel, ou null si elle l'est déjà. Ses heures restent ; ses jours s'ajustent,
     sauf si elle est terminée. Sans hd, elle a été saisie en journées de 8 h. */
  function level(t) {
    const from = t.hd || 8; if (t.u !== 'h' || from === HPD) return null;
    const n = teams(t), ha = t.ha || 0, keep = done(t) ? q(t.dur * n * (HPD - from) + ha) : ha, o = { hd: HPD, ha: keep || undefined };
    ['dur', 'eo', 'em', 'ep'].forEach(k => { if (t[k] > 0) o[k] = q((t[k] * from * n - ha + keep) / (HPD * n)); });
    return o;
  }
  function typed(t, s) {
    const m = String(s).trim().replace(/\s+/g, '').replace(',', '.').match(/^(\d+(?:\.\d*)?|\.\d+)(h|heures?|j|jours?)?$/i), v = m && r2(+m[1]);
    if (!(v > 0)) return null; const u = m[2] ? /^h/i.test(m[2]) ? 'h' : undefined : t.u;
    return { dur: Math.min(999, toDays({ ...t, u }, v)), u };
  }
  function spent(t, pl, now = today()) {
    if (done(t)) return Infinity; const m = pl.map[t.id], tail = (t.deps || []).some(l => pl.map[l.id] && l.type[1] === 'F'), x = t.prog > 0 && !tail ? q(m.cal.toIdx(now) - m.S) : 0;
    return x >= m.d ? Infinity : Math.max(0, x);
  }
  function shift(t, n, past = 0) {
    const by = v => { const x = v > past ? past + (v - past) * teams(t) / n : v; return Math.abs(x - q(x)) < 1e-12 ? q(x) : x; }, o = { eq: n > 1 ? n : undefined, dur: Math.min(999, by(t.dur || 1)) };
    ['eo', 'em', 'ep'].forEach(k => { if (t[k] > 0) o[k] = by(t[k]); });
    const gone = Math.min(past, t.dur || 1);
    if (t.u === 'h' && gone > 0) o.ha = r2((t.ha || 0) + HPD * gone * (n - teams(t))) || undefined;
    return o;
  }
  /* Début imposé par un lien à une tâche de calendrier c et de durée d ; p : la tâche qui précède */
  const need = (l, p, c, d, g = l.lag || 0) => q(c.pos(l.type === 'SS' || l.type === 'SF' ? p.a : p.b) + g - (l.type === 'FF' || l.type === 'SF' ? d : 0));
  /* Début au plus tard de m toléré par un lien de décalage g vers j, si j commence en Sj */
  function allow(l, g, m, j, Sj) {
    const x = j.cal.start(q(Sj + (l.type === 'FF' || l.type === 'SF' ? j.d : 0) - g)), n = Math.floor(x + E);
    if (l.type !== 'SS' && l.type !== 'SF') return q(m.cal.pos(x) - m.d);
    return m.eod || m.cal.isWork(n) ? m.cal.pos(x) : q(m.cal.toIdx(n) - 1 + m.S - Math.floor(m.S + E)); // jour chômé pour m : elle commence au plus tard la veille
  }

  /* Ordre topologique ; les tâches prises dans une boucle ressortent dans cyc */
  function order(tasks) {
    const ids = new Map(tasks.map(t => [t.id, t])), deg = new Map(), out = new Map();
    tasks.forEach(t => { deg.set(t.id, 0); out.set(t.id, []); });
    tasks.forEach(t => (t.deps || []).forEach(l => {
      if (ids.has(l.id)) { deg.set(t.id, deg.get(t.id) + 1); out.get(l.id).push({ to: t.id, l }); }
    }));
    const q = tasks.filter(t => !deg.get(t.id)).map(t => t.id), res = [];
    for (let k = 0; k < q.length; k++) {
      res.push(ids.get(q[k]));
      out.get(q[k]).forEach(({ to }) => { deg.set(to, deg.get(to) - 1); if (!deg.get(to)) q.push(to); });
    }
    return { list: res, out, ids, cyc: tasks.filter(t => deg.get(t.id) > 0).map(t => t.id) };
  }

  /* Relier from -> to fermerait-il une boucle ? Renvoie le chemin trouvé, ou null. */
  function wouldLoop(tasks, from, to) {
    if (from === to) return [from];
    const { out } = order(tasks), prev = new Map([[to, null]]), q = [to];
    while (q.length) {
      const c = q.shift();
      if (c === from) { const p = []; for (let x = c; x != null; x = prev.get(x)) p.unshift(x); return p; }
      (out.get(c) || []).forEach(({ to: n }) => { if (!prev.has(n)) { prev.set(n, c); q.push(n); } });
    }
    return null;
  }

  /* ---------- Planning complet d'un projet ----------
     S/F : début et fin en jours travaillés (fin exclue), dans le calendrier de la tâche.
     a/b : les mêmes instants dans le calendrier civil, avec la fraction de journée. s/e : jours affichés, inclus. */
  function plan(project, tasks) {
    const base = toInt(project.start), days = project.days || 5, hol = project.hol !== false, cal = calendar(days, hol, base);
    const { list, out, ids, cyc } = order(tasks), map = {}, P0 = cal.toIdx(base), all = list.concat(cyc.map(id => ids.get(id)));
    let fin = base;
    for (const t of all) {
      const deps = (t.deps || []).filter(l => map[l.id]), stone = t.type === 'jalon', c = sat(t) ? calendar(days, hol, base, true) : cal, d = len(t);
      const eod = stone && deps.some(l => l.type !== 'SS' && l.type !== 'SF'); // jalon atteint en fin de journée
      const m = map[t.id] = { cal: c, d, stone, eod, by: null, hand: false, add: 0 };
      let S = deps.length ? -Infinity : c.toIdx(base);
      deps.forEach(l => { const v = need(l, map[l.id], c, d); if (v > S) { S = v; m.by = l.id; } }); // by : la tâche qui fixe la date
      if (t.start) {
        const x = c.toIdx(toInt(t.start)) + (eod ? 1 : 0);
        if (!deps.length) { m.hand = x !== S; S = x; }
        else if (x > S) { m.add = nil(x - S); S = x; } // date posée sur une tâche reliée : elle compte comme un décalage en plus
      }
      if (!stone && late(S, d)) { m.jump = S; S = Math.floor(S + E) + 1; } // jump : d'où elle serait partie, trop tard dans la journée
      m.S = S; m.F = q(S + d); m.a = eod ? c.end(S) : c.start(S); m.b = stone ? m.a : c.end(m.F);
      m.s = eod ? c.last(S) : c.first(S); m.e = stone ? m.s : c.last(m.F);
      fin = Math.max(fin, m.b);
    }
    /* Décalage réel d'un lien l vers la tâche j */
    const lag = (l, j) => q((l.lag || 0) + (map[j]?.by === l.id ? map[j].add : 0));
    for (let k = all.length - 1; k >= 0; k--) {
      const t = all[k], m = map[t.id], c = m.cal; let LS = q(c.pos(fin) - m.d), fl = LS;
      out.get(t.id).forEach(({ to, l }) => {
        const j = map[to]; if (j.LS == null) return;
        LS = Math.min(LS, allow(l, lag(l, to), m, j, j.LS)); fl = Math.min(fl, allow(l, lag(l, to), m, j, j.S));
      });
      // son dernier départ possible suit la même règle que son départ
      const whole = x => !m.stone && late(x, m.d) ? q(Math.floor(x + E) + Math.ceil(m.d - E) - m.d) : x; LS = whole(LS); fl = whole(fl);
      m.LS = LS; m.LF = q(LS + m.d); m.slack = nil(LS - m.S); m.freeSlack = Math.max(0, nil(fl - m.S)); m.crit = false;
      m.ls = m.eod ? c.last(LS) : c.first(LS); m.le = m.stone ? m.ls : c.last(m.LF); m.lb = m.stone ? m.le + (m.eod ? 1 : 0) : c.end(m.LF);
    }
    /* Chemin critique : ce qui fixe la date de fin. On part des tâches qui finissent en dernier et on remonte, de chacune à
       celles qui fixent son début : la suite est continue, même quand il reste des heures libres en fin de journée. */
    const drives = (l, j) => need(l, map[l.id], map[j].cal, map[j].d, lag(l, j)) > (map[j].jump ?? map[j].S) - .005;
    const byId = new Map(all.map(t => [t.id, t])), todo = all.filter(t => map[t.id].b > fin - .005).map(t => t.id);
    while (todo.length) {
      const id = todo.pop(), m = map[id]; if (m.crit) continue;
      (byId.get(id).deps || []).forEach(l => { if (map[l.id] && drives(l, id)) todo.push(l.id); });
      // sur ce chemin, les heures qu'une journée laisse libres ne comptent pas comme de la marge
      Object.assign(m, { crit: true, LS: m.S, LF: m.F, slack: 0, freeSlack: 0, ls: m.s, le: m.e, lb: m.b });
    }
    let first = null, last = null;
    all.forEach(t => { const m = map[t.id]; if (first == null || m.s < first) first = m.s; if (last == null || m.e > last) last = m.e; });
    const tight = (l, j) => map[l.id].crit && map[j].crit && drives(l, j);
    const gap = (l, j) => q(map[j].S - need(l, map[l.id], map[j].cal, map[j].d, 0)); // écart constaté, que ce lien fixe la date ou non
    return { map, cal, end: cal.pos(fin), P0, s: first ?? base, e: last ?? base, list: all, out, cyc, tight, lag, gap };
  }

  /* ---------- Poser une tâche ----------
     place : la tâche commence en S et dure d. Reliée, ce sont ses décalages qui changent : ceux qui la retiendraient
     plus tard, et celui du lien qui la tient. Libre, c'est sa date. Renvoie la modification à enregistrer. */
  function place(t, pl, S, d = pl.map[t.id].d) {
    const m = pl.map[t.id], live = (t.deps || []).filter(l => pl.map[l.id]); S = q(S);
    if (!live.length) return S === m.S ? {} : { start: toIso(m.cal.first(S)) };
    const zero = new Map(live.map(l => [l, need(l, pl.map[l.id], m.cal, d, 0)]));
    // visée un matin : les décalages peuvent rester en jours entiers, la règle du matin fait le reste
    const after = Math.max(...zero.values()), from = Math.round(S) - 1 + after - Math.floor(after + E);
    if (!m.stone && Math.abs(S - Math.round(S)) < E && late(from, d)) S = q(from);
    const at = l => q(zero.get(l) + pl.lag(l, t.id)), top = live.reduce((x, y) => at(y) > at(x) ? y : x);
    return { start: undefined, deps: t.deps.map(l => zero.has(l) ? { ...l, lag: at(l) > S || l === top ? nil(S - zero.get(l)) : pl.lag(l, t.id) } : l) };
  }
  /* onDay : la tâche commence (ou le jalon tombe) ce jour-là : à la suite de ce qui finit ce jour-là, sinon dès le matin
     (ou à la même fraction de journée que ce qui la précède, si elle y tient encore). */
  function onDay(t, pl, day) {
    const m = pl.map[t.id], live = (t.deps || []).filter(l => pl.map[l.id]); if (!live.length) return { start: toIso(day) };
    const i = m.cal.toIdx(day); if (m.stone) return place(t, pl, i + (m.eod ? m.S - Math.ceil(m.S - E) + 1 : m.S - Math.floor(m.S + E)));
    const after = Math.max(...live.map(l => need(l, pl.map[l.id], m.cal, m.d, 0))), f = Math.max(0, after - Math.floor(after + E));
    return place(t, pl, after > i + E && after < i + 1 - E ? after : late(i + f, m.d) ? i : i + f);
  }
  /* until : la tâche finit ce jour-là sans changer de début. Null si c'est avant le début. */
  function until(t, pl, day) {
    const m = pl.map[t.id], c = m.cal, k = c.toIdx(day + 1) - c.toIdx(m.e + 1), rest = q(c.toIdx(day + 1) - m.S), d = m.d + k > 0 ? q(m.d + k) : rest;
    return d > 0 ? { ...place(t, pl, m.S, d), dur: d } : null;
  }
  /* stretch : un bord de la barre glisse de n jours (side 1 : la fin, -1 : le début). La durée tombe sur un nombre entier. */
  function stretch(t, pl, side, n) {
    const m = pl.map[t.id], c = m.cal, min = Math.min(1, m.d), d = !n ? m.d : Math.max(min, Math.round(side > 0 ? c.pos(m.b + n) - m.S : m.F - c.pos(m.a + n)));
    return { ...place(t, pl, side > 0 ? m.S : m.F - d, d), dur: d };
  }
  /* Durée suivante ou précédente : de jour en jour, puis de dixième en dixième sous un jour */
  const step = (d, dir) => dir > 0 ? d < 1 ? r2(Math.min(1, Math.floor(d * 10 + E) / 10 + .1)) : Math.floor(d + E) + 1 : d <= 1 ? Math.max(.1, r2(Math.ceil(d * 10 - E) / 10 - .1)) : Math.ceil(d - E) - 1;

  /* ---------- Avancement ---------- */
  const done = t => (t.prog || 0) >= 100;
  function expected(m, now) { // avancement théorique à la date du jour, en %
    if (m.stone) return now > m.e ? 100 : 0;
    return Math.round(100 * Math.max(0, Math.min(1, (m.cal.toIdx(now + 1) - m.S) / m.d)));
  }
  function progress(tasks, pl, now = today()) {
    let w = 0, a = 0, x = 0, n = 0, late = 0, ok = 0;
    tasks.forEach(t => {
      const m = pl.map[t.id]; if (!m) return;
      const k = m.d || 0.001; w += k; a += k * (t.prog || 0); x += k * expected(m, now); n++;
      if (done(t)) ok++; else if (m.e < now) late++;
    });
    return { real: w ? Math.round(a / w) : 0, plan: w ? Math.round(x / w) : 0, n, done: ok, late };
  }
  function status(t, m, now = today()) {
    if (done(t)) return 'done';
    if (t.blocked) return 'blocked';
    if (m.e < now) return 'late';
    if (t.prog > 0) return 'doing';
    return m.s <= now ? 'start' : 'todo';
  }

  /* ---------- PERT à trois estimations ---------- */
  const has3 = t => t.eo > 0 && t.em > 0 && t.ep > 0; // optimiste, probable, pessimiste
  const te = t => (t.eo + 4 * t.em + t.ep) / 6;
  const phi = z => { // loi normale centrée réduite
    const k = 1 / (1 + 0.2316419 * Math.abs(z)), q = Math.exp(-(z * z) / 2) / 2.5066282746 *
      k * (0.319381530 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
    return z >= 0 ? 1 - q : q;
  };
  /* Suit un chemin critique de la fin vers le début, puis cumule attendu et variance */
  function risk(tasks, pl) {
    let cur = tasks.filter(t => pl.cal.pos(pl.map[t.id].b) === pl.end).sort((a, b) => pl.map[b.id].d - pl.map[a.id].d)[0];
    const ids = new Map(tasks.map(t => [t.id, t])), path = [], seen = new Set();
    let shift = 0, v = 0, n = 0;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id); path.unshift(cur.id);
      if (has3(cur) && !done(cur) && cur.type !== 'jalon') { shift += te(cur) - pl.map[cur.id].d; v += ((cur.ep - cur.eo) / 6) ** 2; n++; }
      const l = (cur.deps || []).filter(x => pl.map[x.id] && pl.tight(x, cur.id))[0];
      cur = l && ids.get(l.id);
    }
    return { path, n, mean: pl.end + shift, sd: Math.sqrt(v) };
  }
  const chance = (r, pl, day) => {
    const x = pl.cal.toIdx(day + 1);
    return r.sd ? phi((x - r.mean) / r.sd) : x >= r.mean ? 1 : 0;
  };

  /* ---------- Saisie rapide : « Usinage carter 10j en 2x8 @Marc après Fonderie » ----------
     L'horaire n'est lu qu'à la suite d'une durée : « Percer 2x8 mm » garde sa cote. */
  function parse(s) {
    const r = { type: 'tache', dur: null, lead: null, after: null };
    s = ' ' + s.trim() + ' ';
    s = s.replace(/^\s*(?:jalon\s*:?|◆)\s+/i, () => { r.type = 'jalon'; return ' '; });
    s = s.replace(/\s(?:apr[eè]s|>)\s+(.+?)(?=\s@|\s\d+(?:[.,]\d+)?\s*(?:h|heures?|j|jours?|s|sem|semaines?|mois)\s|\s$)/i, (_, a) => { r.after = a.trim().replace(/^[«"]\s*|\s*[»"]$/g, ''); return ' '; });
    s = s.replace(/\s@([^\s@]+(?:\s\p{Lu}[^\s@]*)*)/u, (_, a) => { r.lead = a.trim(); return ' '; });
    s = s.replace(/\s(\d+(?:[.,]\d+)?)\s*(heures?|h|jours?|j|semaines?|sem|s|mois)(?:\s+en\s+([23])\s?[x×*]\s?8)?\s/i, (_, n, u, e) => {
      const v = n.replace(',', '.'); if (e) r.eq = +e;
      if (/^h/i.test(u)) { r.u = 'h'; r.dur = toDays(r, r2(+v)); } else r.dur = r2(v * (/^j/i.test(u) ? 1 : /^s/i.test(u) ? 5 : 21));
      return ' ';
    });
    r.name = s.replace(/\s+/g, ' ').trim();
    if (r.name) r.name = r.name[0].toUpperCase() + r.name.slice(1);
    return r;
  }

  /* ---------- Saisie en liste : lignes tapées, ou tableau collé depuis Excel ----------
     Une ligne finie par « : » ouvre un groupe. Avec des tabulations, les colonnes sont reconnues
     par leur titre, ou devinées d'après leur contenu. */
  const flatten = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const COLUMNS = [['name', /^(taches?|noms?|activites?|designation|libelle|intitule|actions?|task|name|jalons?)\b/], ['g', /^(groupes?|phases?|lots?|etapes?|categorie|group)\b/], ['hours', /^(?:(?:duree|charge|nb|nombre)\s*)?(?:d\W?\s*)?\(?\s*(?:h|heures?)\b/], ['dur', /^(duree|charge|nb|nombre|jours|duration)\b/], ['lead', /^(pilotes?|responsables?|resp|porteurs?|qui|ressources?|owner|assigne)\b/], ['start', /^(debut|date de debut|demarrage|start)\b/], ['end', /^(fin|date de fin|finish|end|echeance|date)\b/], ['prog', /^(avancement|%|progression|realise)/], ['eq', /^(horaires?|equipes?)\b/]];
  function readDate(v) {
    let m = v.match(/^(\d{4})-(\d\d)-(\d\d)$/), y, mo, d;
    if (m) [, y, mo, d] = m.map(Number); else if (m = v.match(/^(?:\p{L}+\.?\s+)?(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)$/u)) { [, d, mo, y] = m.map(Number); if (y < 100) y += 2000; } else return null;
    const t = new Date(Date.UTC(y, mo - 1, d)); return mo && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && y > 1999 && y < 2100 ? toIso(t / DAY) : null;
  }
  const readDur = v => { const m = v.replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(h|heures?|j|jours?|jrs?|d|days?|s|sem|semaines?|w|m|mois)?\.?(?:\s*ouvr\S*)?\s*\??$/i); return m ? r2(m[1] * (/^(s|w)/i.test(m[2] || '') ? 5 : /^m/i.test(m[2] || '') ? 21 : 1)) : null; };
  const inHours = v => /^\s*[\d.,]+\s*h/i.test(v); // « 16h » : readDur rend alors des heures
  const readEq = v => +(v.match(/^(?:en\s+)?([23])\s?[x×*]\s?8\b/i)?.[1] || 0) || undefined; // « 2x8 », « 3 × 8 »
  function parseList(text) {
    const lines = String(text).split(/\r?\n/).filter(l => l.trim()), tab = lines.filter(l => l.includes('\t')).length > lines.length / 2, out = []; let g = '';
    const push = r => { if (r.name) out.push({ g, ...r }); };
    if (!tab) {
      lines.forEach(l => { const h = l.match(/^\s*(?:#+\s*)?(.+?)\s*:\s*$/) || l.match(/^\s*#+\s*(.+?)\s*$/); if (h) g = h[1]; else { const r = parse(l.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '')); push({ name: r.name, type: r.type, dur: r.dur, u: r.u, eq: r.eq, lead: r.lead, after: r.after }); } });
      return out;
    }
    const cells = lines.map(l => l.split('\t').map(c => c.trim().replace(/^"|"$/g, ''))), heads = cells[0].map(c => COLUMNS.find(([, re]) => re.test(flatten(c)))?.[0]), titled = heads.filter(h => h && h !== 'eq').length > 1 || (heads.includes('name') && !cells[0].some(c => readDate(c) || readDur(c) != null));
    const data = titled ? cells.slice(1) : cells, n = Math.max(...cells.map(c => c.length)), role = {};
    if (titled) heads.forEach((k, i) => { if (k && !(k in role)) role[k] = i; });
    else {
      const share = (i, f) => { const v = data.map(r => r[i]).filter(Boolean); return v.length ? v.filter(f).length / v.length : 0; };
      for (let i = 0; i < n; i++) {
        if (share(i, readDate) > .6) role.start == null ? role.start = i : role.end ??= i;
        else if (share(i, v => readDur(v) != null) > .6) role[share(i, inHours) > .6 ? 'hours' : 'dur'] ??= i;
        else if (share(i, readEq) > .6) role.eq ??= i;
        else if (share(i, Boolean)) role.name == null ? role.name = i : role.lead ??= i;
      }
    }
    if (role.name == null) return out;
    const lone = r => r && r.filter(Boolean).length === 1;
    data.forEach((r, i) => {
      const get = k => role[k] == null ? '' : r[role[k]] || '', name = get('name').replace(/^\s*\d+(?:\.\d+)*[.)]?\s+(?=\D)/, ''), start = readDate(get('start')), end = readDate(get('end')), p = parseInt(get('prog'), 10), hv = readDur(get('hours')), d = hv ?? readDur(get('dur')), u = hv != null || inHours(get('dur')) ? 'h' : undefined, eq = readEq(get('eq'));
      if (get('g')) g = get('g');
      if (role.g == null && name && lone(r) && !/^jalon\b/i.test(name) && data[i + 1] && !lone(data[i + 1])) { g = name.replace(/\s*:\s*$/, ''); return; } // ligne de titre seule, suivie de tâches
      const stone = d === 0 || (d == null && !start && !!end && /jalon|revue|valid|livr/i.test(name)) || /^jalon\b/i.test(name);
      push({ name: name.replace(/^jalon\s*:?\s*/i, x => name.length > x.length ? '' : x), type: stone ? 'jalon' : 'tache', dur: stone ? 0 : u && d != null ? toDays({ u, eq }, d) : d, u: stone ? undefined : u, eq: stone ? undefined : eq, lead: get('lead') || null, start: start || (stone ? end : null), end: stone ? null : end, prog: p >= 0 && p <= 100 ? p : null });
    });
    return out;
  }

  /* ---------- Contrôle du planning ---------- */
  function check(project, groups, tasks, pl, now = today()) {
    const res = [], add = (k, t, msg, fix) => res.push({ k, id: t.id, g: t.g, name: t.name, msg, fix });
    const linked = new Set(); tasks.forEach(t => (t.deps || []).forEach(l => { linked.add(l.id); linked.add(t.id); }));
    tasks.forEach(t => {
      const m = pl.map[t.id]; if (done(t)) return;
      const n = v => String(r2(v)).replace('.', ',') + (v >= 2 ? ' jours ouvrés' : ' jour ouvré');
      if (t.due && m.e > toInt(t.due)) add('due', t, 'Finit ' + n(Math.max(1, pl.cal.toIdx(m.e) - pl.cal.toIdx(toInt(t.due)))) + ' après son échéance');
      if (m.e < now) add('late', t, m.stone ? 'Jalon passé et non atteint' : 'Aurait dû finir il y a ' + n(Math.max(1, pl.cal.toIdx(now) - pl.cal.toIdx(m.e))), 'extend');
      else if (m.s < now && !t.prog && !m.stone) add('start', t, 'Devait démarrer, avancement encore à 0 %', 'shift');
      if (tasks.length > 1 && !linked.has(t.id)) add('link', t, 'N’est reliée à aucune autre tâche', 'link');
      if (!t.lead) add('lead', t, 'Pas de pilote', 'lead');
      if (m.crit && (t.crit || 2) === 1 && !m.stone) add('crit', t, 'Sur le chemin critique mais classée en criticité faible', 'crit');
      if (!m.stone && m.d > 30) add('long', t, 'Dure ' + n(m.d) + ' : à découper pour mieux la suivre');
      if (m.S < m.cal.toIdx(toInt(project.start))) add('early', t, 'Commence avant la date de début du projet', 'floor');
    });
    groups.forEach(g => {
      const l = tasks.filter(t => t.g === g.id);
      if (l.length > 1 && !l.some(t => t.type === 'jalon')) res.push({ k: 'stone', id: g.id, g: g.id, name: g.name, msg: 'Aucun jalon dans ce groupe', fix: 'stone' });
    });
    return res;
  }

  /* ---------- PERT : placement automatique en colonnes ---------- */
  function layout(tasks, size = { w: 208, h: 96, gx: 76, gy: 30 }) {
    const { list, out } = order(tasks), rank = {}, node = {};
    list.forEach(t => { rank[t.id] ??= 0; out.get(t.id).forEach(({ to }) => { rank[to] = Math.max(rank[to] ?? 0, rank[t.id] + 1); }); });
    tasks.forEach(t => { rank[t.id] ??= 0; });
    const cols = [], put = (id, r, o) => { (cols[r] ??= []).push(id); node[id] = { id, r, in: [], out: [], ...o }; };
    tasks.forEach((t, k) => put(t.id, rank[t.id], { h: size.h, k }));
    const routes = {};
    tasks.forEach(t => (t.deps || []).forEach(l => { // les liens longs passent par des points de routage
      if (!node[l.id]) return;
      let prev = l.id; const via = [];
      for (let r = rank[l.id] + 1; r < rank[t.id]; r++) {
        const id = '~' + l.id + '~' + t.id + '~' + r; put(id, r, { h: 14, k: node[t.id].k });
        node[prev].out.push(id); node[id].in.push(prev); via.push(id); prev = id;
      }
      node[prev].out.push(t.id); node[t.id].in.push(prev); routes[l.id + '>' + t.id] = via;
    }));
    for (let r = 0; r < cols.length; r++) cols[r] ??= [];
    const pos = {}, index = () => cols.forEach(c => c.forEach((id, k) => pos[id] = k));
    index();
    const mean = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;
    for (let it = 0; it < 12; it++) {
      const down = it % 2 === 0, seq = down ? cols : [...cols].reverse();
      seq.forEach(c => {
        const key = Object.fromEntries(c.map(id => { const nb = down ? node[id].in : node[id].out; return [id, nb.length ? mean(nb, x => pos[x]) : pos[id]]; }));
        c.sort((a, b) => key[a] - key[b] || node[a].k - node[b].k); c.forEach((id, k) => pos[id] = k);
      });
    }
    const y = {};
    cols.forEach(c => { let v = 0; c.forEach(id => { y[id] = v + node[id].h / 2; v += node[id].h + size.gy; }); });
    for (let it = 0; it < 24; it++) {
      const down = it % 2 === 0;
      (down ? cols : [...cols].reverse()).forEach(c => {
        const want = c.map(id => { const nb = down ? node[id].in : node[id].out; return nb.length ? mean(nb, x => y[x]) : y[id]; });
        const got = [...want], gap = k => (node[c[k]].h + node[c[k + 1]].h) / 2 + size.gy;
        for (let k = 1; k < c.length; k++) got[k] = Math.max(got[k], got[k - 1] + gap(k - 1));
        const back = [...want];
        for (let k = c.length - 2; k >= 0; k--) back[k] = Math.min(back[k], back[k + 1] - gap(k));
        c.forEach((id, k) => { y[id] = (got[k] + back[k]) / 2; });
        for (let k = 1; k < c.length; k++) y[c[k]] = Math.max(y[c[k]], y[c[k - 1]] + gap(k - 1));
      });
    }
    const min = Math.min(0, ...Object.keys(y).map(id => y[id] - node[id].h / 2)), xy = {};
    Object.keys(y).forEach(id => { xy[id] = { x: node[id].r * (size.w + size.gx), y: Math.round(y[id] - node[id].h / 2 - min) }; });
    return { xy, routes };
  }

  /* Temps de traversée : jours travaillés (fraction comprise) du début du chemin critique à la date de fin, attentes comprises.
     Un samedi compte quand une tâche du chemin y travaille. */
  function lead(pl) {
    const path = pl.list.map(t => pl.map[t.id]).filter(m => m.crit);
    if (!path.length) return null;
    const a = Math.min(...path.map(m => m.a)), b = Math.max(...path.map(m => m.b));
    let n = 0;
    for (let x = Math.floor(a + E); x < b - E; x++)
      if (pl.cal.isWork(x) || path.some(m => m.a < x + 1 && m.b > x && m.cal.isWork(x))) n += Math.min(b, x + 1) - Math.max(a, x);
    return r2(n);
  }

  return { lead, toInt, toIso, today, dow, isoWeek, holidays, calendar, TYPES, len, sat, teams, get HPD() { return HPD; }, setDay, level, amount, toDays, typed, spent, shift, order, wouldLoop, plan, place, onDay, until, stretch, step, r2, done, expected, progress, status, has3, te, phi, risk, chance, parse, parseList, check, layout };
})();
if (typeof module !== 'undefined') module.exports = Core;
