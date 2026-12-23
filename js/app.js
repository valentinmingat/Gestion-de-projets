/* Socle : état de l'écran, préférences, lecture des données, actions communes, menu, navigation, clavier. */
const App = (() => {
  const { $, $$, esc, norm, slug, plural, val, dec, num, D, ico, ib, ring, morph, toast, openPop, closePop, closeDlg } = UI;
  const root = document.documentElement, iso = Core.toIso, now = () => Core.today();
  const CRIT = { 1: 'Faible', 2: 'Moyenne', 3: 'Forte' };
  const ST = { done: 'Terminée', blocked: 'Bloquée', late: 'En retard', doing: 'En cours', start: 'À démarrer', todo: 'À venir' };
  const NAV = [['accueil', 'Accueil', 'house'], ['taches', 'Tâches', 'list-checks'], ['gantt', 'Gantt', 'chart-gantt'], ['pert', 'PERT', 'workflow'], ['ishikawa', 'Ishikawa', 'fish'], ['pourquoi', '5 pourquoi', 'circle-question-mark']];
  const NAV2 = [['themes', 'Thèmes', 'palette'], ['reglages', 'Réglages', 'settings']];
  const SOLO = ['pert', 'ishikawa', 'pourquoi']; // outils qui travaillent sur un seul projet

  /* Chaque écran se déclare dans Views ; A : clics, C : champs modifiés, I : saisie en direct, S : formulaires */
  const Views = {}, A = {}, C = {}, I = {}, S = {}, draws = {}; // draws : le dessin exportable de chaque écran

  /* ---------- État de l'écran, gardé dans ce navigateur (jamais les données) ---------- */
  const U = { pid: 'all', last: '', view: 'accueil', sel: '', crit: false, ref: true, ppd: 0, shut: {}, by: 'groupe', filter: 'ouvertes', lead: '', q: '', chain: true, fish: {}, whys: {}, pert: {}, rail: {}, pal: 'tous', since: 7, list: false };
  /* Reprend un état gardé : seulement ce qui a la forme attendue ; d'une version plus ancienne, seulement le projet, l'écran et le tri */
  const FORM = { ...U, gl: 0, key: true };
  const take = o => { for (const k in FORM) if (o?.[k] != null && typeof o[k] === typeof FORM[k] && (o.rail || /^(pid|view|by|chain)$/.test(k))) U[k] = o[k]; };
  const remember = () => { try { localStorage.setItem('pilotage-ecran', JSON.stringify({ ...U, sel: '', q: '' })); } catch { } };

  /* ---------- Préférences de la personne : thème, prénom. Suivent la personne d'un appareil à l'autre ---------- */
  const P = { theme: 'lin', night: 'foret', name: '', me: '' };
  let prefRef = null;
  const okPrefs = o => ({
    theme: Couleurs.PALETTES.some(p => p.id === o?.theme) ? o.theme : 'lin', night: o?.night === null || Couleurs.PALETTES.some(p => p.dark && p.id === o?.night) ? o.night : 'foret',
    name: String(o?.name ?? '').slice(0, 40), me: String(o?.me ?? '').slice(0, 60)
  });
  const keepPrefs = () => { try { localStorage.setItem('pilotage-moi', JSON.stringify(P)); } catch { } };
  function setPrefs(part) { Object.assign(P, okPrefs({ ...P, ...part })); keepPrefs(); dress(); prefRef?.set({ ...P }).catch(() => { }); render(); }
  async function syncPrefs() {
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = await user?.id?.(); if (!db || !id) return;
      prefRef = db.doc(`data/users/${id}/prefs`);
      prefRef.onSnapshot(s => { if (s.exists) { Object.assign(P, okPrefs(s.data())); keepPrefs(); dress(); paint(); } }, () => { prefRef = null; });
    } catch { }
  }
  const dress = () => Couleurs.dress(P);

  /* ---------- Lecture des données, avec mémoire entre deux modifications ---------- */
  let rev = 0, memo = { rev: -1 }, ghost = null;
  const cache = () => {
    if (memo.rev === rev) return memo;
    const by = (a, b) => (a.o || 0) - (b.o || 0), m = { rev, plans: {}, fixes: {}, tasks: {}, groups: {} };
    m.projects = Store.list('projects').sort(by);
    m.projects.forEach(p => { m.tasks[p.id] = []; m.groups[p.id] = []; });
    Store.list('groups').sort(by).forEach(g => m.groups[g.p]?.push(g));
    const rank = {}; Object.values(m.groups).flat().forEach((g, i) => { rank[g.id] = i; });
    Store.list('tasks').sort((a, b) => (rank[a.g] ?? 1e9) - (rank[b.g] ?? 1e9) || by(a, b)).forEach(t => m.tasks[t.p]?.push(t));
    return memo = m;
  };
  const projects = () => cache().projects, tasksOf = p => cache().tasks[p] || [], groupsOf = p => cache().groups[p] || [];
  const project = id => Store.get('projects/' + id), task = id => Store.get('tasks/' + id), group = id => Store.get('groups/' + id);
  const base = pid => cache().plans[pid] ??= Core.plan(project(pid), tasksOf(pid));
  /* Date posée à la main sur une tâche reliée (données d'une version précédente) : elle devient un décalage dès que
     le planning change. Le décalage affiché dit alors tout, rien d'autre ne retient la tâche. */
  const fixes = pid => cache().fixes[pid] ??= tasksOf(pid).filter(t => t.start && (t.deps || []).some(l => base(pid).map[l.id])).map(t => [t.id, Core.place(t, base(pid), base(pid).map[t.id].S)]);
  const firm = pid => { const f = new Map(fixes(pid)); return tasksOf(pid).map(t => f.has(t.id) ? { ...t, ...f.get(t.id) } : t); };
  /* Planning tel qu'il serait si une partie d'une tâche changeait */
  const what = (pid, id, part) => Core.plan(project(pid), firm(pid).map(t => t.id === id ? { ...t, ...part } : t));
  /* Pendant un glisser, ghost remplace provisoirement une partie d'une tâche */
  const planOf = pid => ghost && ghost.p === pid ? what(pid, ghost.id, ghost.part) : base(pid);
  const at = id => { const t = task(id); return t && planOf(t.p).map[id]; };
  const cur = () => U.pid === 'all' ? null : project(U.pid);
  const scope = () => cur() ? [cur()] : projects();
  const nextO = l => l.reduce((m, x) => Math.max(m, x.o || 0), 0) + 1;
  const leads = () => [...new Set([...Store.list('tasks'), ...Store.list('projects')].map(x => x.lead).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));

  /* ---------- Actions sur les données ---------- */
  const patchTask = (id, part, k) => Store.commit(s => s.patch('tasks/' + id, part), k);
  function settle(s, pid) {
    const ok = s.settled ??= new Set(); if (ok.has(pid) || !project(pid)) return; ok.add(pid);
    fixes(pid).forEach(([id, part]) => s.patch('tasks/' + id, part));
  }
  Store.before = (s, path, part) => {
    const [col, id] = path.split('/'); if (col === 'tasks' ? part && !Object.keys(part).some(k => /^(start|dur|deps|type|we)$/.test(k)) : col !== 'projects' || !part || !Object.keys(part).some(k => /^(start|days|hol)$/.test(k))) return;
    settle(s, col === 'tasks' ? task(id).p : id);
  };
  /* Durées en heures : une journée compte 8 h, ou 7 au choix (réglage fait ici ou sur un autre PC). Une tâche saisie sous
     l'autre journée est ramenée à celle-ci, ses heures intactes ; chaque tâche en heures dit à quelle journée elle obéit (hd). */
  const level = () => { Core.setDay(Store.get('settings/app')?.hpd); Store.list('tasks').forEach(t => { const part = Core.level(t); if (part) Object.assign(t, part); }); };
  Store.seal = (path, v) => { if (!path.startsWith('tasks/')) return; if (v.u === 'h') v.hd ||= Core.HPD; else delete v.hd; };
  function setDay(h) {
    Store.commit(s => { s.put('settings/app', { id: 'app', hpd: h }); Core.setDay(h); Store.list('tasks').forEach(t => { const part = Core.level(t); if (part) s.patch('tasks/' + t.id, part); }); });
  }
  const stamp = (t, v) => ({ prog: v, upd: iso(now()), fin: v >= 100 ? t.fin || iso(now()) : undefined, ...(v >= 100 ? { blocked: false } : {}) });
  function setProg(id, v, k) {
    const t = task(id), was = t && Core.done(t); if (!t) return; patchTask(id, stamp(t, v), k);
    if (v >= 100 && !was) toast(`« ${t.name} » ${t.type === 'jalon' ? 'atteint' : 'terminée'}`, true); else if (was && v < 100) toast(`« ${t.name} » rouvert${t.type === 'jalon' ? '' : 'e'}`, true);
  }
  const find = (p, name) => { const n = norm(name), l = tasksOf(p); return l.find(t => norm(t.name) === n) || l.find(t => norm(t.name).startsWith(n)) || l.find(t => norm(t.name).includes(n)); };
  /* Ajoute une tâche lue par Core.parse. Sans précision, elle suit la dernière du groupe si « Enchaîner » est actif. */
  function addTask(p, g, r, more = {}) {
    const id = more.id || Store.uid(); let miss = false;
    Store.commit(s => {
      if (!g || !group(g)) { const f = groupsOf(p)[0]; g = f?.id || Store.uid(); if (!f) s.put('groups/' + g, { id: g, p, name: 'Tâches', o: 1, notes: [] }); }
      const l = tasksOf(p), mine = l.filter(t => t.g === g); let deps = [];
      if (r.after) { const x = find(p, r.after); if (x) deps = [{ id: x.id, type: 'FS', lag: 0 }]; else miss = true; }
      else if (U.chain && !more.deps && !more.start) {
        const gs = groupsOf(p), k = gs.findIndex(x => x.id === g), x = mine.at(-1) || l.filter(t => gs.findIndex(y => y.id === t.g) <= k || k < 0).at(-1);
        if (x) deps = [{ id: x.id, type: 'FS', lag: 0 }];
      }
      s.put('tasks/' + id, { id, p, g, o: nextO(mine), name: r.name || (r.type === 'jalon' ? 'Nouveau jalon' : 'Nouvelle tâche'), type: r.type || 'tache', dur: r.type === 'jalon' ? 0 : r.dur || 5, ...(r.eq && r.type !== 'jalon' ? { eq: r.eq } : {}), ...(r.u && r.type !== 'jalon' ? { u: r.u } : {}), crit: 2, prog: 0, lead: r.lead || '', deps, notes: [], ...more });
    });
    if (miss) toast(`Aucune tâche ne ressemble à « ${r.after} » : la nouvelle n’est pas reliée.`);
    return id;
  }
  /* Lien l tel que la tâche id, tenue par lui seul, garde sa date si elle est plus loin que ce qu'il impose */
  function keepDay(id, l, pl, only) {
    const day = base(task(id).p).map[id].s; return day > pl.map[id].s ? { ...l, lag: Core.onDay(only, pl, day).deps[0].lag } : l;
  }
  /* Relie deux tâches. Une tâche libre posée plus loin garde sa date : l'écart devient le décalage du lien.
     Renvoie le message à afficher, vide si le lien est refusé. */
  function link(from, to, type = 'FS') {
    const t = task(to), f = task(from); if (!t || !f || t.p !== f.p) return '';
    if ((t.deps || []).some(l => l.id === from)) { toast('Ces deux tâches sont déjà reliées.'); return ''; }
    if (Core.wouldLoop(tasksOf(t.p), from, to)) { toast(from === to ? 'Une tâche ne peut pas dépendre d’elle-même.' : `Lien refusé : « ${f.name} » dépend déjà de « ${t.name} », cela formerait une boucle.`); return ''; }
    let l = { id: from, type, lag: 0 };
    Store.commit(s => {
      settle(s, t.p); const x = task(to), only = { ...x, start: undefined, deps: [l] };
      if (!(x.deps || []).some(d => base(t.p).map[d.id])) l = keepDay(to, l, what(t.p, to, only), only);
      s.patch('tasks/' + to, { deps: [...(x.deps || []), l], start: undefined });
    });
    return 'Tâches reliées' + (l.lag ? `, avec un décalage de ${plural(l.lag, 'jour')}` : '');
  }
  /* Glisse une tâche entre deux autres. La suivante garde sa place si l'écart suffit, sinon elle recule. */
  function between(a, c, id, more = {}) {
    const x = task(a), pid = x.p, l = tasksOf(pid).filter(t => t.g === x.g), n = l[l.indexOf(x) + 1];
    Store.commit(s => {
      settle(s, pid); const y = task(c), neu = { id, p: pid, g: x.g, o: n ? (x.o + n.o) / 2 : x.o + 1, name: 'Nouvelle tâche', type: 'tache', dur: 5, crit: 2, prog: 0, lead: '', deps: [{ id: a, type: 'FS', lag: 0 }], notes: [], ...more };
      const nl = { id, type: y.deps.find(d => d.id === a).type[1] === 'F' ? 'FF' : 'FS', lag: 0 }, only = { ...y, start: undefined, deps: [nl] }, pl = Core.plan(project(pid), [...firm(pid).map(t => t.id === c ? only : t), neu]), fit = keepDay(c, nl, pl, only);
      s.put('tasks/' + id, neu); s.patch('tasks/' + c, { deps: y.deps.map(d => d.id === a ? fit : d) });
    });
  }
  /* Change le type ou le décalage d'un lien. Un décalage tapé est suivi à la lettre ; un changement de type
     ne ramène pas la tâche avant le début du projet. */
  function editLink(from, to, part, k) {
    const pid = task(to).p;
    Store.commit(s => {
      settle(s, pid); const t = task(to); let deps = t.deps.map(l => l.id === from ? { ...l, ...part } : l);
      if (part.type) { const pl = what(pid, to, { deps }), low = Math.min(base(pid).map[to].s, Core.toInt(project(pid).start)); if (pl.map[to].s < low) deps = Core.onDay({ ...t, deps }, pl, low).deps; }
      s.patch('tasks/' + to, { deps });
    }, k);
  }
  /* Retire des liens. Une tâche qui n'en a plus aucun reste où elle est. */
  function cut(s, id, gone) {
    settle(s, task(id).p); const t = task(id), pl = base(t.p), m = pl.map[id], live = l => pl.map[l.id], deps = t.deps.filter(l => !gone(l.id));
    const stay = t.deps.some(live) && !deps.some(live) && m.s !== m.cal.first(m.cal.toIdx(Core.toInt(project(t.p).start)));
    s.patch('tasks/' + id, { deps, ...(stay ? { start: iso(m.s) } : {}) });
  }
  const unlink = (from, to) => Store.commit(s => cut(s, to, id => id === from));
  function dropTasks(ids) {
    const set = new Set(ids);
    Store.commit(s => {
      Store.list('tasks').forEach(t => { if (set.has(t.id)) s.del('tasks/' + t.id); else if ((t.deps || []).some(l => set.has(l.id))) cut(s, t.id, id => set.has(id)); });
      Store.list('whys').forEach(w => { if (w.nodes.some(n => set.has(n.task))) s.patch('whys/' + w.id, { nodes: w.nodes.map(n => set.has(n.task) ? { ...n, task: undefined } : n) }); });
      Store.list('fish').forEach(f => { if (f.causes.some(c => set.has(c.task))) s.patch('fish/' + f.id, { causes: f.causes.map(c => set.has(c.task) ? { ...c, task: undefined } : c) }); });
    });
  }
  function dropProject(ids) {
    const set = new Set(ids);
    Store.commit(s => { ids.forEach(i => s.del('projects/' + i)); ['groups', 'tasks', 'fish', 'whys'].forEach(c => Store.list(c).forEach(x => { if (set.has(x.p)) s.del(c + '/' + x.id); })); });
  }
  /* Lien qui fixe la date d'une tâche, avec son décalage réel */
  const holder = (id, pl = planOf(task(id).p)) => { const by = pl.map[id].by, l = by && task(id).deps.find(x => x.id === by); return l ? { ...l, lag: pl.lag(l, id) } : null; };
  /* Jours comptés pour une tâche : ouvrés, ou samedi compris */
  const days = t => Core.sat(t) ? 'jours' : 'jours ouvrés', compris = t => Core.sat(t) ? ', samedi compris' : '';
  /* Horaire d'équipe d'une tâche, « 2×8 » ou « 3×8 » ; vide en journée */
  const x8 = t => Core.teams(t) > 1 ? Core.teams(t) + '×8' : '', en = t => x8(t) && ' en ' + x8(t);
  /* Durée d'une tâche dans son unité : « 3,5 h » ou « 2 j », en toutes lettres, et un cran de plus ou de moins */
  const durText = (t, d) => dec(Core.amount(t, d)) + (t.u === 'h' ? ' h' : ' j'), durSaid = (t, d) => t.u === 'h' ? plural(Core.amount(t, d), 'heure') : plural(d, 'jour');
  const stepDur = (t, d, dir) => Math.min(999, Core.toDays(t, Core.step(Core.amount(t, d), dir)));
  /* Un décalage en toutes lettres : « commence 2 jours ouvrés après le début de « Usinage » » */
  function lagText(l, id, v = l.lag || 0) {
    const t = task(id), a = `« ${task(l.id)?.name} »`, end = l.type[0] === 'F', stone = t.type === 'jalon', verb = stone ? 'tombe' : l.type[1] === 'F' ? 'finit' : 'commence';
    if (v) return `${verb} ${Core.sat(t) ? plural(Math.abs(v), 'jour') : plural(Math.abs(v), 'jour ouvré', 'jours ouvrés')} ${v > 0 ? 'après' : 'avant'} ${end ? 'la fin' : 'le début'} de ${a}${compris(t)}`;
    return stone ? `tombe ${end ? 'à la fin' : 'au début'} de ${a}` : l.type === 'FS' ? `commence juste après ${a}` : l.type === 'SF' ? `finit quand ${a} commence` : `${verb} en même temps que ${a}`;
  }
  /* Déplace une tâche à la date voulue. Reliée, c'est le décalage de son lien qui change ; un chevauchement est signalé. */
  function moveTo(id, day, k) {
    const t = task(id), was = holder(id); patchTask(id, Core.onDay(t, planOf(t.p), day), k);
    const l = holder(id); if (l && l.lag < 0 && !(was?.lag < 0)) toast(`Chevauchement : « ${t.name} » ${lagText(l, id)}`, true);
  }
  /* Change la fin d'une tâche : sa durée s'ajuste (un jalon se déplace) */
  function endAt(id, day) {
    const t = task(id), pl = planOf(t.p); if (pl.map[id].stone) return moveTo(id, day);
    const part = Core.until(t, pl, day); if (part) patchTask(id, part); else toast('La fin doit suivre le début.');
  }
  /* Date tapée sur un jour chômé : la tâche se place le premier jour travaillé, on le dit */
  function dayOff(id, day) {
    const t = task(id), m = at(id); if (m.cal.isWork(day)) return; const sat = what(t.p, id, { we: ['sam'] }).map[id].cal.isWork(day); // un samedi non férié peut le devenir
    toast(`Le ${D.long(day)} n’est pas travaillé : « ${t.name} » passe au ${D.long(m.s)}.${sat ? ' Activez « Travail le samedi » pour l’y placer.' : ''}`);
  }
  /* Samedi travaillé ou non par une tâche. Un décalage est recompté pour qu'elle ne change pas de date ;
     sans décalage, elle suit toujours directement la précédente. */
  function setSat(id, on) {
    const { p } = task(id);
    Store.commit(s => {
      settle(s, p); const t = task(id), part = { we: on ? ['sam'] : undefined }, by = base(p).map[id].by;
      if (by && t.deps.find(l => l.id === by).lag) Object.assign(part, { deps: Core.onDay({ ...t, ...part }, what(p, id, part), base(p).map[id].s).deps });
      s.patch('tasks/' + id, part);
    });
  }
  /* Horaire d'une tâche : n équipes par jour. Sa durée change d'autant, ses liens restent. */
  const setTurn = (id, n) => { const t = task(id); if (n !== Core.teams(t)) patchTask(id, Core.shift(t, n, Core.spent(t, planOf(t.p), now()))); };
  function addNote(k, id, txt) { const path = k + 's/' + id, x = Store.get(path); if (x) Store.commit(s => s.patch(path, { notes: [{ id: Store.uid(), d: iso(now()), t: txt }, ...(x.notes || [])], ...(k === 'task' ? { upd: iso(now()) } : {}) })); }
  /* Crée une action corrective dans le planning du projet, à partir d'une cause */
  function action(name, from) {
    const p = U.pid, g = groupsOf(p).find(x => /correcti|actions?\b|corriger/i.test(x.name)), id = Store.uid(), d = iso(now()); let gid = g?.id;
    Store.commit(s => {
      if (!gid) { gid = Store.uid(); s.put('groups/' + gid, { id: gid, p, name: 'Actions correctives', o: nextO(groupsOf(p)), notes: [] }); }
      s.put('tasks/' + id, { id, p, g: gid, o: nextO(tasksOf(p).filter(t => t.g === gid)), name: 'Traiter : ' + name, type: 'tache', dur: 5, crit: 3, prog: 0, lead: '', start: d, deps: [], notes: [{ id: Store.uid(), d, t: from }] });
    });
    return id;
  }
  /* Planning de référence : les dates du jour, gardées pour mesurer les glissements */
  const freeze = pid => { const pl = planOf(pid); Store.commit(s => s.patch('projects/' + pid, { base: { d: iso(now()), e: iso(pl.e), t: Object.fromEntries(tasksOf(pid).map(t => [t.id, [iso(pl.map[t.id].s), iso(pl.map[t.id].e)]])) } })); };
  const drift = p => p.base ? planOf(p.id).e - Core.toInt(p.base.e) : 0;

  /* ---------- Rendu : regroupé, jamais pendant un clic ou une date en cours de frappe ---------- */
  let wait = 0, down = false, dating = false;
  const paint = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; if (down || dating) wait = -1; else render(); }); };
  const release = () => { if (wait === -1) { wait = 0; paint(); } };
  /* Seul l'état d'enregistrement ou de synchronisation a changé : le menu suffit, sauf si l'écran en parle (message, réglages) */
  let told = '', bare = false; // message affiché ; dessin fait avant que la police soit prête, donc textes mal mesurés
  const FACE = "14px 'IBM Plex Sans'", alarm = () => Store.state !== 'ok' && Store.note || '';
  function status() {
    if (wait || down || dating || Store.mode === 'load' || U.view === 'reglages' || alarm() !== told) return paint();
    morph($('#nav'), side());
  }
  function render() {
    if (Store.mode === 'load') { const w = $('.wait span'); if (Store.note && w) w.textContent = Store.note; return; }
    told = alarm(); if (document.fonts && !document.fonts.check(FACE)) bare = true;
    if (U.pid !== 'all' && !cur()) U.pid = 'all';
    if (!Views[U.view]) U.view = 'accueil';
    if (SOLO.includes(U.view) && !cur() && projects().length) U.pid = project(U.last) ? U.last : projects()[0].id;
    if (cur()) U.last = U.pid;
    if (U.sel && !task(U.sel)) U.sel = '';
    const v = Views[U.view], ready = projects().length || v.free;
    $('#app').className = `v-${ready ? U.view : 'debut'}${ready && v.fit ? ' fit' : ''} h-${cur()?.hue || 'ardoise'}`;
    root.toggleAttribute('data-rail', rail());
    morph($('#nav'), side());
    morph($('#view'), ready ? v.html() : Views.debut.html());
    if (ready) v.after?.(); else Views.debut.after?.();
    UI.paintDlg(); UI.paintPop();
    $('#people').innerHTML = leads().map(l => `<option value="${esc(l)}">`).join('');
    UI.grow(); UI.areas(); remember();
    const hash = href(U.view);
    if (location.hash !== hash) try { history.replaceState(null, '', hash); } catch { }
    if (back) { const d = back; back = null; try { resume(d); } catch { } }
  }

  /* ---------- Menu ---------- */
  /* Menu replié en icônes dans une fenêtre étroite ; le choix fait à la main est retenu pour chaque cas */
  const size = () => innerWidth < 1160 ? 'etroit' : 'large', rail = () => U.rail[size()] ?? size() === 'etroit';
  const href = (v, p = U.pid) => '#' + v + (p === 'all' ? '' : '-' + p);
  const saved = () => {
    const [i, t, c, more] = Store.state === 'ro' ? ['lock', 'Lecture seule', ''] : Store.state === 'err' ? ['cloud-off', 'Non enregistré', 'bad'] : Store.state === 'saving' ? ['refresh-cw', 'Enregistrement…', 'on spin'] : Store.mode === 'local' ? App.badge?.() || ['hard-drive', 'Sur cet appareil', ''] : ['cloud', 'Enregistré', 'on'];
    return `<span class="sync ${c}" id="sync" title="${esc(Store.note || more || t)}" role="status">${ico(i, 15)}<span>${t}</span></span>`;
  };
  function side() {
    const r = rail(), l = projects(), day = now();
    const item = ([k, n, i]) => `<li><a class="nl" id="nav-${k}" href="${href(k)}" data-a="view" data-id="${k}" ${U.view === k ? 'aria-current="page"' : ''} ${r ? `title="${n}"` : ''}>${ico(i, 19)}<span>${n}</span></a></li>`;
    return `<div class="mark" id="mark">${r ? '<i>P</i>' : '<span>Pilotage</span>'}${ib(r ? 'panel-left-open' : 'panel-left-close', r ? 'Déplier le menu' : 'Replier le menu', 'id="b-rail" data-a="rail"')}</div>
      <button class="find" id="b-find" data-a="palette" ${r ? 'title="Rechercher"' : ''}>${ico('search', 17)}<span>Rechercher</span>${UI.kbd('/')}</button>
      <nav aria-label="Outils"><ul>${NAV.map(item).join('')}</ul></nav>
      <section class="pjs" aria-label="Projets"><div class="pjh"><h2>Projets</h2>${ib('plus', 'Nouveau projet', 'id="b-new" data-a="newProject"')}</div>
        <ul class="sa">${l.length ? `<li><button class="pj" id="pj-all" data-a="pick" data-id="all" ${U.pid === 'all' ? 'aria-current="true"' : ''} title="Tous les projets">${ico('layers', 18)}<span>Tous les projets</span></button></li>` : ''}
        ${l.map(p => { const pr = Core.progress(tasksOf(p.id), planOf(p.id), day); return `<li><button class="pj h-${p.hue}" id="pj-${p.id}" data-a="pick" data-id="${p.id}" ${U.pid === p.id ? 'aria-current="true"' : ''} title="${esc(p.name)}, ${pr.real} %">${ring(pr.real, 18, 3.5)}<span>${esc(p.name)}</span>${pr.late ? `<b title="${plural(pr.late, 'tâche')} en retard">${pr.late}</b>` : ''}</button></li>`; }).join('')}</ul></section>
      <div class="foot"><ul>${NAV2.map(item).join('')}</ul>
        <div class="fr">${saved()}<span class="ur">${ib('undo-2', 'Annuler (Ctrl+Z)', `id="b-undo" data-a="undo" ${Store.canUndo ? '' : 'disabled'}`, 17)}${ib('redo-2', 'Rétablir (Ctrl+Maj+Z)', `id="b-redo" data-a="redo" ${Store.canRedo ? '' : 'disabled'}`, 17)}</span></div>
        <div class="plat" data-raw><claude-people></claude-people><claude-comment></claude-comment><claude-share></claude-share></div></div>`;
  }

  /* ---------- En-tête de page : titre, projet affiché, actions ---------- */
  const pill = () => { const p = cur(); return projects().length ? `<button class="pill h-${p?.hue || 'ardoise'}" id="pill" data-a="projects" aria-haspopup="true">${p ? '<i class="dot"></i>' : ico('layers', 15)}<span>${p ? esc(p.name) : 'Tous les projets'}</span>${ico('chevron-down', 15)}</button>` : ''; };
  /* Action secondaire : icône seule quand la place manque */
  const alt = (id, a, icon, txt, attr = '') => `<button class="btn alt" id="${id}" data-a="${a}" aria-label="${txt}" title="${txt}" ${attr}>${ico(icon, 17)}<span>${txt}</span></button>`;
  /* out : bouton « Exporter » ; add : bouton « Nouvelle tâche » */
  const header = ({ title, meta = '', sub = '', acts = '', scoped = true, out = false, add = false, off = false, long = false }) => {
    acts = (out ? alt('b-out', 'exporter', 'download', 'Exporter', 'aria-haspopup="true"' + (off ? ' disabled' : '')) : '') + acts + (add ? `<button class="btn pri" id="b-add" data-a="newTask">${ico('plus', 17)}Nouvelle tâche</button>` : '');
    return `<header class="hd${long ? ' long' : ''}"><div class="ht"><h1 class="t1">${title}</h1>
      <div class="meta">${scoped ? pill() : ''}${meta}</div>${sub}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</header>${Store.note && Store.state !== 'ok' ? `<p class="note bad" id="n-state">${ico('alert', 16)}<span>${esc(Store.note)}</span></p>` : ''}`;
  };
  /* « Fin le 14 mars 2027, dans 82 jours » ; opt entoure la partie que l'en-tête peut omettre */
  const ending = (p, opt = x => x) => { if (!tasksOf(p.id).length) return 'Aucune tâche pour l’instant'; const e = planOf(p.id).e, n = e - now(); return `Fin le ${D.day(e)}${opt(n > 1 ? `, dans ${n} jours` : n === 1 ? ', demain' : n ? '' : ', aujourd’hui')}`; };
  const until = p => ending(p, x => x && `<span class="opt">${x}</span>`);
  /* Temps de traversée, à côté de « Chemin critique » : une valeur par projet qui a des tâches */
  const leadTag = list => {
    const l = list.map(p => ({ p, n: Core.lead(planOf(p.id)) })).filter(x => x.n != null);
    return l.length ? `<span class="lead" id="lead" title="Temps de traversée : durée du chemin critique en jours travaillés, attentes comprises">Traversée : ${l.map(({ p, n }) =>
      `<span class="h-${p.hue}">${list.length > 1 ? `<i class="dot"></i>${esc(p.name)} ` : ''}<b>${dec(n)} j</b></span>`).join(' ')}</span>` : '';
  };

  /* ---------- Morceaux communs : criticité, avancement, coche, ajout ---------- */
  const crit = (id, name) => { const t = task(id); return `<span class="cr h-${project(t.p).hue}" role="group" aria-label="Criticité">${[1, 2, 3].map(c => `<button type="button" id="${name}-${c}" class="c${c}" aria-pressed="${(t.crit || 2) === c}" data-a="crit" data-id="${id}" data-v="${c}"><i></i>${CRIT[c]}</button>`).join('')}</span>`; };
  const quart = (t, cls = '') => t.type === 'jalon' ? '' : `<span class="qt ${cls}" role="group" aria-label="Avancement de ${esc(t.name)} : ${t.prog || 0} %">${[25, 50, 75, 100].map(v => `<button type="button" data-key="${v}" data-a="quart" data-id="${t.id}" data-v="${v}" aria-label="${v} %"><i style="width:${Math.max(0, Math.min(100, ((t.prog || 0) - v + 25) * 4))}%"></i></button>`).join('')}<b>${t.prog || 0} %</b></span>`;
  const tick = (t, cls = '') => { const on = Core.done(t); return `<button type="button" class="ck ${cls} c${t.crit || 2}${t.type === 'jalon' ? ' dia' : ''}" data-key="ck" data-a="tick" data-id="${t.id}" aria-pressed="${on}" aria-label="${on ? 'Rouvrir :' : t.type === 'jalon' ? 'Jalon atteint :' : 'Terminer :'} ${esc(t.name)}"><i>${ico('check', 14)}</i></button>`; };
  const quickParse = (txt, p) => {
    const r = Core.parse(txt); if (!r.name) return ''; const x = r.after && find(p, r.after);
    return [r.type === 'jalon' ? 'Jalon' : (r.u === 'h' ? plural(Core.amount(r, r.dur), 'heure') : plural(r.dur || 5, 'jour ouvré', 'jours ouvrés')) + en(r), r.lead && 'pilote ' + r.lead, r.after && (x ? `après « ${x.name} »` : `« ${r.after} » introuvable`)].filter(Boolean).join(', ');
  };
  const adder = (p, g, ph = 'Ajouter une tâche') => `<form class="add" data-s="add" data-p="${p}" data-g="${g}" data-key="add-${g}">${ico('plus', 16)}<input id="add-${g}" data-free data-i="add" autocomplete="off" placeholder="${ph}" aria-label="Ajouter une tâche au groupe ${esc(group(g)?.name || '')}"><output data-raw></output></form>`;

  /* ---------- Fichiers et presse-papiers ---------- */
  let dl = null;
  async function save(filename, data) {
    try {
      if (window.claude?.use) {
        dl ??= await window.claude.use('downloads'); if (!dl) return toast('Le téléchargement n’est pas disponible dans cette vue.');
        await dl.save({ filename, data }); return toast(filename + ' enregistré');
      }
      const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), a = Object.assign(document.createElement('a'), { href: u, download: filename });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    } catch (e) { toast(e?.code === 'declined' ? 'Enregistrement annulé' : 'Le fichier n’a pas pu être enregistré. Réessayez dans un instant.'); }
  }
  async function copy(text, html) { // mis en forme pour Word et Outlook, et en texte simple
    if (html && window.ClipboardItem) try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]); return true; } catch { }
    try { await navigator.clipboard.writeText(text); return true; } catch { }
    const t = Object.assign(document.createElement('textarea'), { value: text, className: 'vh' }); ($('#dlg[open]') || document.body).append(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { } t.remove(); return ok;
  }
  function csv() {
    const q = v => '"' + String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"', rows = [['Projet', 'Groupe', 'Tâche', 'Type', 'Pilote', 'Début', 'Fin', 'Durée (j ouvrés)', 'Durée (h)', 'Horaire', 'Samedi travaillé', 'Échéance', 'Avancement %', 'Statut', 'Criticité', 'Marge (j)', 'Prédécesseurs', 'Notes']];
    scope().forEach(p => { const pl = planOf(p.id); tasksOf(p.id).forEach(t => { const m = pl.map[t.id]; rows.push([p.name, group(t.g)?.name, t.name, t.type === 'jalon' ? 'Jalon' : 'Tâche', t.lead, iso(m.s), iso(m.e), val(m.d), t.u === 'h' && !m.stone ? val(Core.amount(t, m.d)) : '', m.stone ? '' : x8(t) || 'Journée', p.days > 5 || Core.sat(t) ? 'Oui' : '', t.due, t.prog || 0, ST[Core.status(t, m)], CRIT[t.crit || 2], val(m.slack), (t.deps || []).map(l => task(l.id)?.name).filter(Boolean).join(' | '), (t.notes || []).map(n => n.t).join(' | ')]); }); });
    save(slug(cur()?.name || 'tous-les-projets') + '-taches.csv', '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'));
  }
  async function load(file) {
    try {
      const j = JSON.parse(await file.text()), d = j.docs || {}, ok = Object.entries(d).filter(([p, v]) => /^(projects|groups|tasks|fish|whys)\/[\w-]+$/.test(p) && v && typeof v === 'object' && p.endsWith('/' + v.id)), n = ok.filter(([p]) => p.startsWith('projects/')).length;
      if (!n) return toast('Ce fichier ne contient aucun projet. Choisissez une sauvegarde exportée depuis cette page.');
      const set = !Store.get('settings/app') && d['settings/app']; // la journée de la sauvegarde, si aucune n'a été choisie ici
      Store.commit(s => { if (set) s.put('settings/app', clean('settings/app', set)); ok.forEach(([p, v]) => s.put(p, clean(p, v))); }); go({ pid: 'all', view: 'accueil' }); toast(plural(n, 'projet importé', 'projets importés'), true);
    } catch { toast('Ce fichier est illisible. Choisissez une sauvegarde .json exportée depuis cette page.'); }
  }
  /* Un document importé ou partagé peut avoir été modifié ailleurs : chaque champ reprend sa forme attendue */
  function clean(path, v) {
    if (path.startsWith('settings/')) return { id: v.id, hpd: +v.hpd === 7 ? 7 : 8 };
    const day = x => /^\d{4}-\d\d-\d\d$/.test(x) ? x : undefined, id = x => /^[\w-]+$/.test(x || '') ? x : undefined, nb = (x, d) => Number.isFinite(+x) ? +x : d, arr = x => Array.isArray(x) ? x : [], str = x => String(x ?? '');
    const o = { ...v, id: v.id, o: nb(v.o, 1) }, notes = arr(v.notes).map(n => ({ id: id(n.id) || Store.uid(), d: day(n.d) || iso(now()), t: str(n.t) }));
    if (!path.startsWith('projects/')) o.p = id(v.p);
    if (path.startsWith('projects/')) {
      const b = v.base, bt = b && b.t && typeof b.t === 'object' ? Object.fromEntries(Object.entries(b.t).filter(([k, x]) => id(k) && day(x?.[0]) && day(x?.[1])).map(([k, x]) => [k, [x[0], x[1]]])) : null;
      Object.assign(o, { name: str(v.name), code: str(v.code), lead: str(v.lead), desc: str(v.desc), hue: Couleurs.HUES[v.hue] ? v.hue : 'bleu', start: day(v.start) || iso(now()), target: day(v.target), days: [5, 6, 7].includes(+v.days) ? +v.days : 5, notes, base: bt && day(b.d) && day(b.e) ? { d: b.d, e: b.e, t: bt } : undefined });
    }
    if (path.startsWith('groups/')) Object.assign(o, { name: str(v.name), notes });
    if (path.startsWith('tasks/')) Object.assign(o, { g: id(v.g), name: str(v.name), lead: str(v.lead), type: v.type === 'jalon' ? 'jalon' : 'tache', dur: nb(v.dur, 5), u: v.u === 'h' ? 'h' : undefined, hd: v.u === 'h' ? (+v.hd === 7 ? 7 : 8) : undefined, ha: nb(v.ha) || undefined, crit: [1, 2, 3].includes(+v.crit) ? +v.crit : 2, prog: Math.max(0, Math.min(100, nb(v.prog, 0))), blocked: !!v.blocked, start: day(v.start), due: day(v.due), upd: day(v.upd), fin: day(v.fin), notes, px: v.px == null ? undefined : nb(v.px, 0), py: v.py == null ? undefined : nb(v.py, 0), eo: nb(v.eo), em: nb(v.em), ep: nb(v.ep), we: arr(v.we).includes('sam') ? ['sam'] : undefined, eq: [2, 3].includes(+v.eq) ? +v.eq : undefined, deps: arr(v.deps).filter(l => id(l?.id)).map(l => ({ id: l.id, type: Core.TYPES[l.type] ? l.type : 'FS', lag: nb(l.lag, 0) })) });
    if (path.startsWith('fish/')) Object.assign(o, { effect: str(v.effect), causes: arr(v.causes).filter(c => id(c?.id)).map(c => ({ id: c.id, up: id(c.up) || null, m: str(c.m), t: str(c.t), st: ['oui', 'non'].includes(c.st) ? c.st : '', task: id(c.task) })) });
    if (path.startsWith('whys/')) Object.assign(o, { problem: str(v.problem), from: id(v.from), nodes: arr(v.nodes).filter(n => id(n?.id)).map(n => ({ id: n.id, up: id(n.up) || null, t: str(n.t), root: !!n.root, task: id(n.task) })) });
    return o;
  }

  /* ---------- Navigation ---------- */
  function go(o) {
    const v = U.view, p = U.pid; Object.assign(U, o); closePop(false); if (UI.dlg) closeDlg(true); render();
    if (v !== U.view || p !== U.pid) $('#view').scrollTop = 0;
  }
  function fromHash() {
    const m = location.hash.slice(1).match(/^([a-z]+)(?:-(\w+))?$/), v = m && (m[1] === 'apercu' ? 'accueil' : m[1]);
    if (!v || ![...NAV, ...NAV2].some(t => t[0] === v)) return;
    U.view = v; U.pid = m[2] && (Store.mode === 'load' || project(m[2])) ? m[2] : 'all';
  }

  Object.assign(A, {
    view: b => go({ view: b.dataset.id }),
    pick: b => { const v = b.dataset.v || U.view, id = b.dataset.id; go({ pid: id, view: (id === 'all' && SOLO.includes(v)) || NAV2.some(n => n[0] === v) ? 'accueil' : v }); },
    projects: () => openPop(() => $('#pill'), () => `<div class="mn">${projects().length > 1 && !SOLO.includes(U.view) ? `<button data-a="pick" data-id="all" ${U.pid === 'all' ? 'aria-current="true"' : ''}>${ico('layers')}<span>Tous les projets</span></button>` : ''}
      ${projects().map(p => `<button class="h-${p.hue}" data-a="pick" data-id="${p.id}" ${U.pid === p.id ? 'aria-current="true"' : ''}><i class="dot"></i><span>${esc(p.name)}</span></button>`).join('')}<hr>
      ${cur() ? `<button data-a="fiche" data-k="project" data-id="${U.pid}" id="mn-proj">${ico('settings')}<span>Fiche du projet</span></button>` : ''}<button data-a="newProject" id="mn-new">${ico('plus')}<span>Nouveau projet</span></button></div>`, { cls: 'menu' }),
    rail: () => { U.rail[size()] = !rail(); render(); },
    undo: () => { if (Store.undo()) UI.untoast(); }, redo: () => Store.redo(),
    closeDlg: () => closeDlg(), closePop: () => closePop(),
    tick: b => { const t = task(b.dataset.id); setProg(t.id, Core.done(t) ? 0 : 100); },
    quart: b => { const t = task(b.dataset.id), v = +b.dataset.v; setProg(t.id, (t.prog || 0) === v ? v - 25 : v); },
    crit: b => patchTask(b.dataset.id, { crit: +b.dataset.v }),
    critPop: b => { const id = b.dataset.id, a = b.id; openPop(() => document.getElementById(a), () => task(id) ? `<div class="pc"><h3>Criticité</h3>${crit(id, 'pc')}<p class="mut">La nuance suit la couleur du projet, de la plus douce à la plus soutenue.</p></div>` : null); },
    fold: b => { const k = b.dataset.id; U.shut[k] = !(U.shut[k] ?? b.dataset.d === '1'); render(); },
    unlink: b => { unlink(b.dataset.from, b.dataset.to); if (b.closest('#pop')) closePop(); toast('Lien supprimé', true); },
    addGroup: b => {
      const p = b.dataset.p || U.pid, id = Store.uid(); if (p === 'all') return; closePop(false);
      Store.commit(s => s.put('groups/' + id, { id, p, name: 'Nouveau groupe', o: nextO(groupsOf(p)), notes: [] })); render();
      const n = $('#gn-' + id); n?.scrollIntoView({ block: 'center' }); n?.focus({ preventScroll: true }); n?.select();
    },
    saveJson: () => { closePop(); save('sauvegarde-projets-' + iso(now()) + '.json', JSON.stringify({ v: 1, docs: Store.docs }, null, 1)); },
    saveCsv: () => { closePop(); csv(); }, openFile: () => { closePop(); $('#file').click(); },
    demo: () => { Store.commit(s => Object.entries(exemples(Store.uid)).forEach(([p, d]) => s.put(p, d))); go({ pid: 'all', view: 'accueil' }); $('#view').scrollTop = 0; },
    dropDemo: () => { dropProject(projects().filter(p => p.demo).map(p => p.id)); go({ pid: 'all', view: U.view === 'reglages' ? 'reglages' : 'accueil' }); toast('Exemples retirés', true); }
  });
  Object.assign(C, {
    lkType: e => editLink(e.dataset.from, e.dataset.to, { type: e.value }),
    lkLag: e => { const v = num(e.value.trim() || '0'); if (v != null) return editLink(e.dataset.from, e.dataset.to, { lag: Math.max(-999, Math.min(999, v)) }); e.value = e.defaultValue; toast('Indiquez un nombre de jours, par exemple 2, 0,5 ou -1.'); },
    name: e => { const v = e.value.trim().replace(/\s+/g, ' ').slice(0, 200), p = e.dataset.k + 's/' + e.dataset.id; if (v) Store.commit(s => s.patch(p, { name: v })); else e.value = e.defaultValue; },
    lead: e => patchTask(e.dataset.id, { lead: e.value.trim().slice(0, 60) }),
    dur: e => { const t = task(e.dataset.id), part = t && Core.typed(t, e.value); if (part) return patchTask(t.id, part); e.value = e.defaultValue; toast('Indiquez une durée, par exemple 3 ou 0,5. Ajoutez « h » pour des heures : 3,5h.'); }
  });
  I.lkLag = e => { const v = num(e.value); if (v != null && Math.abs(v) < 1000) editLink(e.dataset.from, e.dataset.to, { lag: v }, 'lag' + e.dataset.to); }; // la barre suit la frappe
  I.add = e => { const f = e.closest('form'); $('output', f).textContent = quickParse(e.value, f.dataset.p); };
  S.add = f => {
    const i = $('input', f), r = Core.parse(i.value); if (!r.name) { i.value = ''; return i.focus(); }
    i.value = ''; $('output', f).textContent = ''; addTask(f.dataset.p, f.dataset.g, r); render();
    const n = document.getElementById(i.id); n?.focus({ preventScroll: true }); n?.closest('form').scrollIntoView({ block: 'nearest' });
  };

  /* ---------- Réordonner par la poignée ---------- */
  function reorder(e, grip) {
    const row = grip.closest('[data-row]'), box = row.closest('[data-rows]'), line = Object.assign(document.createElement('div'), { className: 'dropline' });
    e.preventDefault(); grip.setPointerCapture(e.pointerId); let to = null; row.classList.add('moving');
    const mv = ev => {
      to = null;
      for (const r of $$('[data-row],[data-grow]', box)) { if (r === row || !r.offsetHeight || r.dataset.p !== row.dataset.p) continue; const b = r.getBoundingClientRect(); if (ev.clientY > b.top + (r.dataset.grow ? 0 : b.height / 2)) to = r; }
      line.remove(); if (to) to.append(line);
    };
    const end = ok => {
      grip.removeEventListener('pointermove', mv); line.remove(); row.classList.remove('moving'); if (!ok || !to) return;
      const t = task(row.dataset.row), g = to.dataset.grow || task(to.dataset.row).g, l = tasksOf(t.p).filter(x => x.g === g && x.id !== t.id), k = to.dataset.grow ? 0 : l.findIndex(x => x.id === to.dataset.row) + 1;
      const a = l[k - 1]?.o ?? (l[0]?.o ?? 1) - 2, b = l[k]?.o ?? a + 2; patchTask(t.id, { g, o: (a + b) / 2 });
    };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', () => end(true), { once: true }); grip.addEventListener('pointercancel', () => end(false), { once: true });
  }
  function shift(id, dir) { // Alt + flèches
    const t = task(id), l = tasksOf(t.p).filter(x => x.g === t.g), k = l.findIndex(x => x.id === id), x = l[k + dir];
    if (x) return Store.commit(s => { s.patch('tasks/' + id, { o: x.o }); s.patch('tasks/' + x.id, { o: t.o === x.o ? t.o - dir * .5 : t.o }); });
    const gs = groupsOf(t.p), g = gs[gs.findIndex(y => y.id === t.g) + dir]; if (!g) return;
    const m = tasksOf(t.p).filter(y => y.g === g.id); patchTask(id, { g: g.id, o: dir > 0 ? (m[0]?.o ?? 1) - 1 : nextO(m) });
  }

  /* ---------- Événements ---------- */
  /* Fenêtre petite : la page défile d'un bloc, sans zones défilantes imbriquées */
  const classify = () => root.toggleAttribute('data-flow', innerWidth <= 1024 || innerHeight < 832);
  const Keys = {}; // raccourcis propres à un écran : Keys[vue](e) renvoie true si la touche est prise
  function wire() {
    addEventListener('pointerdown', e => {
      down = true; const g = e.target.closest?.('.grip'); if (g && e.button === 0 && !Store.ro) reorder(e, g);
      if (UI.pop && !e.target.closest?.('#pop,#toast')) closePop(false);
    }, true);
    for (const n of ['pointerup', 'pointercancel', 'dragend', 'blur']) addEventListener(n, () => { down = false; setTimeout(release, 0); });
    document.addEventListener('click', e => {
      if (e.target.id === 'dlg') { const r = e.target.getBoundingClientRect(); if (e.detail && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) closeDlg(); return; }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      if (b.localName === 'a') { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); }
      A[b.dataset.a]?.(b, e);
    });
    $('#dlg').addEventListener('cancel', e => { e.preventDefault(); closeDlg(); });
    document.addEventListener('submit', e => { const f = e.target.closest('[data-s]'); if (f) { e.preventDefault(); UI.typing = null; S[f.dataset.s]?.(f, e); } });
    document.addEventListener('scroll', e => { if (e.target.classList?.contains('sa')) UI.more(e.target); if (UI.pop && !e.target.closest?.('#pop')) UI.placePop(); }, true);
    /* Une date tapée au clavier n'est prise en compte qu'une fois le champ quitté */
    document.addEventListener('keydown', e => { if (e.target.type === 'date' && !/^(Tab|Escape)$/.test(e.key)) { dating = true; e.target.dataset.typed = 1; if (e.key === 'Enter') e.target.blur(); } }, true);
    const commit = (b, e) => { UI.typing = null; C[b.dataset.c]?.(b, e); };
    document.addEventListener('change', e => { const b = e.target.closest('[data-c]'); if (b && !b.dataset.typed) commit(b, e); });
    document.addEventListener('focusout', e => { const b = e.target; if (UI.typing === b) UI.typing = null; if (b.dataset?.typed) { delete b.dataset.typed; dating = false; if (b.value !== b.defaultValue) commit(b, e); release(); } });
    document.addEventListener('input', e => {
      if (e.target.matches('input,textarea')) UI.typing = e.target; if (e.target.matches('textarea.auto')) UI.grow();
      const b = e.target.closest('[data-i]'); if (b) I[b.dataset.i]?.(b, e);
    });
    document.addEventListener('keydown', keys);
    $('#file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); });
    addEventListener('hashchange', () => { fromHash(); render(); });
    let rs = 0; addEventListener('resize', () => { cancelAnimationFrame(rs); rs = requestAnimationFrame(() => { classify(); render(); }); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { dress(); render(); });
    new MutationObserver(() => { dress(); render(); }).observe(root, { attributeFilter: ['data-theme'] });
    addEventListener('beforeunload', e => { if (Store.state === 'saving' || Store.state === 'err') e.preventDefault(); });
    addEventListener('claude:export', e => {
      if (U.view !== 'taches' && U.view !== 'gantt') return;
      e.detail.setRows(U.view === 'taches' ? '#tasklist' : '#gantt', scope().flatMap(p => { const pl = planOf(p.id); return tasksOf(p.id).map(t => { const m = pl.map[t.id]; return { Projet: p.name, Groupe: group(t.g)?.name || '', Tâche: t.name, Pilote: t.lead || '', Début: D.full(m.s), Fin: D.full(m.e), Avancement: (t.prog || 0) + ' %', Statut: ST[Core.status(t, m)], Criticité: CRIT[t.crit || 2], Notes: (t.notes || []).map(n => n.t).join(' / ') }; }); }));
    });
  }
  function keys(e) {
    const el = e.target, typing = el.matches?.('input:not([type=checkbox]):not([type=radio]),textarea,select'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'k') { e.preventDefault(); return A.palette(); }
    if (e.key === 'Escape') {
      if (UI.pop) { e.preventDefault(); return closePop(); }
      if (UI.dlg) { e.preventDefault(); return closeDlg(); }
      if (Views[U.view]?.escape?.()) return;
      if (typing) return el.blur();
      if (U.sel) { U.sel = ''; render(); }
      return;
    }
    if (mod && !typing) { if (k === 'z') { e.preventDefault(); return e.shiftKey ? A.redo() : A.undo(); } if (k === 'y') { e.preventDefault(); return A.redo(); } }
    const row = el.closest?.('[data-row]'); if (e.altKey && row && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); return shift(row.dataset.row, e.key === 'ArrowUp' ? -1 : 1); }
    if (e.key === 'Enter' && el.matches?.('input[data-c]') && !el.closest('form')) return el.blur();
    /* Flèches haut et bas dans un nombre : une durée suit ses paliers, un décalage va de jour en jour */
    const up = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (up && el.matches?.('input[inputmode=decimal]')) { e.preventDefault(); const v = num(el.value) ?? 0; el.value = val(el.dataset.dur != null ? Core.step(v || 1, up) : v + up); UI.typing = null; return void el.dispatchEvent(new Event('change', { bubbles: true })); }
    if (e.key === 'Enter' && !e.shiftKey && el.matches?.('textarea[data-c]:not([data-long])')) { e.preventDefault(); el.blur(); return void A[el.dataset.enter]?.(el); }
    if ((e.key === 'Enter' || e.key === ' ') && el.matches?.('[role=button]:not(button)')) { e.preventDefault(); return el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (UI.dlg) return void UI.dlg.keys?.(e, typing);
    if (typing || mod || e.altKey || UI.pop || Store.mode === 'load') return;
    if (Keys[U.view]?.(e)) return e.preventDefault();
    const act = { '/': 'palette', n: 'newTask', p: 'review', r: 'report' }[k];
    if (act && (projects().length || act === 'palette')) { e.preventDefault(); return A[act](); }
    if (k === '?') return go({ view: 'reglages' });
    const n = NAV[+k - 1]; if (n) go({ view: n[0] });
  }

  /* ---------- Nouvelle version en ligne : la page se recharge sans perdre l'écran, la fenêtre ouverte ni le texte en cours de frappe ----------
     Une fenêtre se rouvre par « again », qui rend [action, attributs, contenu] ; put[action] remet ce contenu. */
  const put = {}; let back = null;
  function hold() {
    const a = document.activeElement, live = !!a?.id && a.matches('input[data-c],textarea[data-c]') && a.value !== '' && a.value !== a.defaultValue;
    return JSON.parse(JSON.stringify({
      U, docs: Store.pending(), win: [!projects().length && Views.debut.again(), UI.dlg?.again?.(), UI.pop?.again?.()].filter(Boolean),
      free: $$('[data-free][id]').filter(e => e.value).map(e => [e.id, e.value]), live: live ? { id: a.id, d: { ...a.dataset }, v: a.value } : null
    }));
  }
  function resume(d) {
    if (d.docs) Store.commit(s => Object.entries(d.docs).forEach(([p, v]) => v ? s.put(p, v) : s.del(p)));
    take(d.U); fromHash(); render();
    for (const [a, set, s] of d.win || []) { A[a]?.({ dataset: set || {}, id: set?.at || '' }); if (s) put[a]?.(s); }
    for (const [id, v] of d.free || (d.draft ? [[d.draft.id, d.draft.v]] : [])) {
      const e = document.getElementById(id); if (!e?.matches('[data-free]') || e.value) continue; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true }));
    }
    UI.typing = null; const l = d.live; if (!l) return; // une valeur en cours de frappe est enregistrée, comme en quittant le champ
    C[l.d.c]?.({ dataset: l.d, id: l.id, value: l.v, defaultValue: '' }); render(); document.getElementById(l.id)?.focus({ preventScroll: true });
  }

  function boot() {
    try { take(JSON.parse(localStorage.getItem('pilotage-ecran'))); } catch { }
    try { Object.assign(P, okPrefs(JSON.parse(localStorage.getItem('pilotage-moi')) || P)); } catch { }
    U.q = ''; U.sel = ''; classify(); dress(); fromHash(); Store.clean = clean; wire();
    Store.on(only => { if (only) return status(); level(); rev++; paint(); });
    Store.boot(); if (window.claude?.use) syncPrefs();
    document.fonts?.load(FACE).then(() => { if (bare) { bare = false; paint(); } }, () => { }); // les textes mesurés le sont avec la bonne police
    const hot = window.claude?.hot; hot?.snapshot?.(hold); hot?.ready?.(d => { if (d?.U) { back = d; paint(); } });
  }

  return {
    U, P, Views, A, C, I, S, Keys, draws, CRIT, ST, NAV, SOLO, now, iso, rail, setPrefs, render, paint, status, go, href, header, alt, pill, ending, until, leadTag,
    projects, tasksOf, groupsOf, project, task, group, planOf, at, cur, scope, nextO, leads, find,
    patchTask, stamp, setProg, setDay, addTask, link, between, unlink, dropTasks, dropProject, holder, days, x8, en, durText, durSaid, stepDur, lagText, moveTo, endAt, dayOff, setSat, setTurn, addNote, action, freeze, drift,
    crit, quart, tick, adder, quickParse, save, copy, put, boot,
    set ghost(v) { ghost = v; }, get ghost() { return ghost; }, get down() { return down; }
  };
})();
