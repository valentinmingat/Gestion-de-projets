/* Outils : recherche, nouvelle tâche, nouveau projet (et premier écran), point de suivi guidé, compte rendu. */
{
  const { kbd, $, esc, D, ico, norm, plural, val, dec, num, seg, field, blank, toast, openDlg, closeDlg, paintDlg } = UI, { U, P, ST, CRIT, Views, A, C, I, S } = App;
  const iso = Core.toIso, int = Core.toInt;

  /* ---------- Recherche et commandes : « / » ou Ctrl+K ---------- */
  let Q = { q: '', i: 0, l: [] };
  function find() {
    const q = norm(Q.q), words = q.split(/\s+/), hit = s => { const n = norm(s); return words.every(w => n.includes(w)); }, now = App.now(), l = [];
    const p = App.cur() || App.project(U.last) || App.projects()[0], some = App.projects().length;
    const cmd = [...App.NAV.map(([k, n, i]) => [n, i, () => App.go({ view: k }), 'Aller à']), ...(some ? [['Nouvelle tâche', 'plus', () => A.newTask()], ['Coller une liste depuis Excel', 'file-spreadsheet', () => A.newTask(null, null, 'liste')], ['Faire le point', 'clipboard-check', () => A.review()], ['Compte rendu', 'clipboard-list', () => A.report()], ['Afficher le chemin critique', 'route', () => { U.crit = true; App.go({ view: 'gantt' }); }]] : []), ['Nouveau projet', 'folder-plus', () => A.newProject()], ['Thèmes', 'palette', () => App.go({ view: 'themes' })], ['Réglages et sauvegarde', 'settings', () => App.go({ view: 'reglages' })]];
    if (q) {
      App.projects().filter(x => hit(x.name + ' ' + (x.code || '') + ' ' + (x.lead || ''))).slice(0, 5).forEach(x => l.push({ t: x.name, s: 'Projet', hue: x.hue, run: () => App.go({ pid: x.id, view: 'accueil' }) }));
      const ts = Store.list('tasks').filter(t => hit([t.name, t.lead, App.group(t.g)?.name].join(' ')) && App.project(t.p)).sort((a, b) => norm(b.name).startsWith(q) - norm(a.name).startsWith(q) || Core.done(a) - Core.done(b)).slice(0, 8);
      ts.forEach(t => { const m = App.at(t.id); l.push({ t: t.name, s: [ST[Core.status(t, m, now)], m.stone ? D.short(m.e) : D.span(m.s, m.e), t.lead].filter(Boolean).join(', '), hue: App.project(t.p).hue, stone: m.stone, run: () => App.open('task', t.id) }); });
    }
    cmd.filter(c => !q || hit(c[0])).slice(0, q ? 6 : 20).forEach(c => l.push({ t: c[0], s: c[3] || 'Action', ic: c[1], run: c[2] }));
    if (q && some && !/^\d$/.test(q)) { const r = Core.parse(Q.q); if (r.name) l.push({ t: `Créer « ${r.name} »`, s: `Dans ${p.name}` + (App.quickParse(Q.q, p.id) ? ', ' + App.quickParse(Q.q, p.id) : ''), ic: 'plus', run: () => { const id = App.addTask(p.id, '', r); App.render(); App.open('task', id); } }); }
    return l;
  }
  A.palette = () => {
    Q = { q: '', i: 0, l: [] };
    openDlg({
      cls: 'pal', title: () => `<label class="palq">${ico('search', 20)}<input id="pal-q" data-free data-i="pal" autofocus autocomplete="off" placeholder="Une tâche, un projet, une action" aria-label="Rechercher" aria-controls="pal-l"></label>`,
      html: () => { Q.l = find(); Q.i = Math.min(Q.i, Math.max(0, Q.l.length - 1)); return `<ul id="pal-l">${Q.l.map((x, i) => `<li data-key="${i}"><button data-a="palGo" data-i="${i}" class="${i === Q.i ? 'on' : ''} ${x.hue ? 'h-' + x.hue : ''}" tabindex="-1">${x.hue ? `<i class="dot${x.stone ? ' dia' : ''}"></i>` : ico(x.ic, 18)}<b>${esc(x.t)}</b><small>${esc(x.s)}</small></button></li>`).join('')}</ul>`; },
      keys: e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); Q.i = (Q.i + d + Q.l.length) % Q.l.length; paintDlg(); $('.on', $('#pal-l'))?.scrollIntoView({ block: 'nearest' }); } if (e.key === 'Enter') { e.preventDefault(); run(Q.i); } }
    });
    $('#pal-q')?.focus();
  };
  const run = i => { const x = Q.l[i]; if (!x) return; closeDlg(true); x.run(); };
  I.pal = e => { Q.q = e.value; Q.i = 0; paintDlg(); }; A.palGo = b => run(+b.dataset.i);

  /* ---------- Nouvelle tâche, jalon ou liste ---------- */
  let N = null;
  const NONE = '-', AUTO = '';
  A.newTask = (b, _e, kind) => {
    if (!App.projects().length) return A.newProject(); if (Store.ro) return toast('Lecture seule : vous ne pouvez pas ajouter de tâche.');
    const p = App.cur() || App.project(b?.dataset.p) || App.project(N?.p) || App.project(U.last) || App.projects()[0], sel = U.sel && App.task(U.sel);
    N = { k: kind || b?.dataset.k || 'tache', p: p.id, g: b?.dataset.g || (sel?.p === p.id ? sel.g : N?.p === p.id && App.group(N.g) ? N.g : App.groupsOf(p.id).at(-1)?.id || NONE), gn: '', name: '', u: N?.u || 'j', dur: N?.u === 'h' ? Core.HPD : 5, lead: '', crit: '2', after: sel?.p === p.id ? sel.id : AUTO, start: '', txt: '', n: 0 };
    openDlg({ key: 'new', again: () => ['newTask', { k: N.k }, N], wide: N.k === 'liste', title: 'Ajouter au planning', html: newForm, foot: newFoot }); $('#n-name,#n-txt')?.focus();
  };
  App.put.newTask = s => { if (N) { Object.assign(N, s); paintDlg(); } };
  function newForm() {
    const p = App.project(N.p); if (!p) return null; const gs = App.groupsOf(p.id), T = App.tasksOf(p.id), v = f => `data-c="nt" data-i="nt" data-f="${f}"`, r = Core.parse(N.name), rd = r.dur || r.lead || r.after ? App.quickParse(N.name, p.id) : '';
    const proj = App.projects().length > 1 ? field('Projet', `<select id="n-p" ${v('p')}>${App.projects().map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`) : '';
    const grp = field('Groupe', `<select id="n-g" ${v('g')}>${gs.map(g => `<option value="${g.id}" ${g.id === N.g ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}<option value="${NONE}" ${N.g === NONE ? 'selected' : ''}>Nouveau groupe</option></select>`) + (N.g === NONE ? field('Nom du groupe', `<input id="n-gn" value="${esc(N.gn)}" ${v('gn')} placeholder="Étude, Réalisation, Essais" autocomplete="off">`) : '');
    const kinds = seg('n-k', [['tache', 'Une tâche'], ['jalon', 'Un jalon'], ['liste', 'Plusieurs']], N.k, 'nkind', 'Que voulez-vous ajouter ?', 'wide');
    if (N.k === 'liste') {
      const l = Core.parseList(N.txt), g = new Set(l.map(x => x.g).filter(Boolean));
      return `<form class="nw h-${p.hue}" id="nf" data-s="newList">${kinds}<div class="two">${proj}${g.size ? `<p class="hint">Les groupes sont lus dans la liste.</p>` : grp}</div>
        ${field('Une tâche par ligne, ou un tableau copié depuis Excel', `<textarea id="n-txt" rows="7" ${v('txt')} data-long placeholder="Étude :&#10;Cahier des charges 10j @Claire&#10;Consultation des fournisseurs 3 sem&#10;Jalon Choix du fournisseur">${esc(N.txt)}</textarea>`, 'Terminez une ligne par « : » pour ouvrir un groupe. Dans un tableau, les colonnes tâche, durée, horaire, pilote, groupe et dates sont reconnues.')}
        ${l.length ? `<div class="prev sa"><table><thead><tr><th>Tâche</th><th>Durée</th><th>Pilote</th><th>Groupe</th></tr></thead><tbody>${l.slice(0, 60).map(x => `<tr><td>${x.type === 'jalon' ? '<i class="mk"></i>' : ''}${esc(x.name)}</td><td>${x.type === 'jalon' ? 'jalon' : (x.dur ? App.durText(x, x.dur) : x.start && x.end ? 'selon dates' : '5 j') + App.en(x)}</td><td>${esc(x.lead || '')}</td><td>${esc(x.g || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}</form>`;
    }
    const stone = N.k === 'jalon', prev = T.filter(t => t.g === N.g).at(-1) || T.at(-1);
    const u = r.dur ? r.u || 'j' : N.u, shown = r.dur ? Core.amount(r, r.dur) : N.dur; // lu dans le nom, sinon celui du formulaire
    return `<form class="nw h-${p.hue}" id="nf" data-s="newTask">${kinds}
      ${field(stone ? 'Nom du jalon' : 'Nom de la tâche', `<input id="n-name" value="${esc(N.name)}" ${v('name')} maxlength="200" autocomplete="off" placeholder="${stone ? 'Prototype validé' : 'Usinage des prototypes'}">`, rd ? `Lu dans le nom : ${esc(rd)}` : stone ? '' : 'Raccourci : « Usinage 10j en 2x8 @Marc » remplit la durée, l’horaire et le pilote. En heures : « 3,5h ».')}
      <div class="two">${proj}${grp}</div>
      <div class="two">${stone ? '' : `<div class="fd"><span>Durée, ${u === 'h' ? 'heures' : 'jours ouvrés'}${App.en(r)}</span><span class="step"><button type="button" data-a="nstep" data-v="-1" aria-label="Plus court">${ico('minus', 15)}</button><input type="text" inputmode="decimal" data-dur maxlength="7" id="n-dur" value="${val(shown)}" ${v('dur')} aria-label="Durée en ${u === 'h' ? 'heures' : 'jours'}" title="${u === 'h' ? 'En centièmes d’heure : 3,5 pour 3 h 30' : 'Décimales acceptées : 0,5 pour une demi-journée'}" autocomplete="off" ${r.dur ? 'disabled' : ''}><button type="button" data-a="nstep" data-v="1" aria-label="Plus long">${ico('plus', 15)}</button></span>${seg('n-u', [['j', 'Jours'], ['h', 'Heures']], u, 'nunit', 'Unité de la durée', 'wide', r.dur ? 'disabled' : '')}</div>`}
        ${field('Pilote', `<input id="n-lead" list="people" value="${esc(r.lead || N.lead)}" ${v('lead')} autocomplete="off" ${r.lead ? 'disabled' : ''}>`)}
        ${field('Commence', `<select id="n-after" ${v('after')}><option value="${AUTO}" ${N.after === AUTO ? 'selected' : ''}>${prev ? 'Après « ' + esc(prev.name.slice(0, 40)) + ' »' : 'Au début du projet'}</option><option value="${NONE}" ${N.after === NONE ? 'selected' : ''}>À une date fixe</option>${App.groupsOf(p.id).map(g => { const o = T.filter(t => t.g === g.id); return o.length ? `<optgroup label="Après, dans ${esc(g.name)}">${o.map(t => `<option value="${t.id}" ${N.after === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`)}
        ${N.after === NONE ? field(stone ? 'Date' : 'Début', `<input type="date" id="n-start" value="${N.start || iso(App.now())}" ${v('start')}>`) : ''}</div>
      <div class="fd"><span>Criticité</span><span class="cr" role="group" aria-label="Criticité">${[1, 2, 3].map(c => `<button type="button" id="n-c${c}" class="c${c}" data-a="ncrit" data-v="${c}" aria-pressed="${+N.crit === c}"><i></i>${CRIT[c]}</button>`).join('')}</span></div></form>`;
  }
  const newFoot = () => N.k === 'liste' ? `<button class="btn pri" form="nf" ${Core.parseList(N.txt).length ? '' : 'disabled'}>Ajouter ${plural(Core.parseList(N.txt).length, 'ligne')}</button>` : `<span class="l mut">${N.n ? plural(N.n, 'ajout') : ''}</span><button class="btn" form="nf" name="more" value="1" id="n-more">Ajouter et continuer</button><button class="btn pri" form="nf" id="n-ok">Ajouter</button>`;
  const take = e => { // une durée illisible laisse la précédente ; « 4h » passe en heures
    const f = e.dataset.f; if (f !== 'dur') return void (N[f] = e.value);
    const x = Core.typed({ u: N.u === 'h' ? 'h' : undefined }, e.value); if (x) { N.u = x.u || 'j'; N.dur = Core.amount(x, x.dur); }
  };
  A.nunit = b => { const u = b.dataset.v; if (u !== N.u) { N.dur = Core.amount({ u }, Core.toDays({ u: N.u }, N.dur)); N.u = u; } paintDlg(); };
  I.nt = e => { take(e); if (/name|txt/.test(e.dataset.f)) paintDlg(); };
  C.nt = e => { const f = e.dataset.f; take(e); if (f === 'p') { N.g = App.groupsOf(N.p).at(-1)?.id || NONE; N.after = AUTO; } paintDlg(); };
  A.nkind = b => { N.k = b.dataset.v; UI.dlg.wide = N.k === 'liste'; $('#dlg').classList.toggle('wide', N.k === 'liste'); paintDlg(); $('#n-name,#n-txt')?.focus(); };
  A.ncrit = b => { N.crit = b.dataset.v; paintDlg(); }; A.nstep = b => { N.dur = Core.step(N.dur, +b.dataset.v); paintDlg(); };
  const newGroup = (p, name) => { const id = Store.uid(); Store.commit(s => s.put('groups/' + id, { id, p, name: name.trim() || 'Tâches', o: App.nextO(App.groupsOf(p)), notes: [] })); return id; };
  S.newTask = (f, e) => {
    const r = Core.parse(N.name); if (!r.name) { $('#n-name').focus(); return toast('Donnez un nom à la tâche.'); }
    const stone = N.k === 'jalon' || r.type === 'jalon', more = { crit: +N.crit };
    if (N.after === NONE) Object.assign(more, { start: N.start || iso(App.now()), deps: [] }); else if (N.after && !r.after) more.deps = [{ id: N.after, type: 'FS', lag: 0 }];
    const keep = U.chain, id = Store.uid(); U.chain = true;
    Store.commit(() => { if (N.g === NONE) { N.g = newGroup(N.p, N.gn); N.gn = ''; } App.addTask(N.p, N.g, { ...r, type: stone ? 'jalon' : 'tache', ...(r.dur ? {} : { u: N.u === 'h' ? 'h' : undefined, dur: Core.toDays({ u: N.u, eq: r.eq }, N.dur) }), lead: r.lead || N.lead.trim() }, { ...more, id }); }); U.chain = keep;
    U.filter = U.filter === 'finies' ? 'ouvertes' : U.filter; const name = App.task(id).name;
    if (e.submitter?.name === 'more') { Object.assign(N, { name: '', after: N.after === NONE ? NONE : AUTO, n: N.n + 1 }); $('#n-name').value = ''; App.render(); $('#n-name').focus(); toast(`« ${name} » ajoutée`, true); }
    else { closeDlg(true); U.sel = id; App.render(); App.reveal?.(id); toast(`« ${name} » ajoutée`, true); }
  };
  /* Crée d'un coup toutes les lignes lues : groupes retrouvés par leur nom, tâches sans date enchaînées */
  S.newList = () => {
    const l = Core.parseList(N.txt), p = App.project(N.p), cal = App.planOf(p.id).cal, gid = {}, byName = {}; if (!l.length) return;
    App.groupsOf(p.id).forEach(g => gid[norm(g.name)] = g.id); App.tasksOf(p.id).forEach(t => byName[norm(t.name)] ??= t.id);
    Store.commit(s => {
      let go = App.nextO(App.groupsOf(p.id)), o = App.nextO(App.tasksOf(p.id)), last = App.tasksOf(p.id).at(-1)?.id;
      const group = n => gid[norm(n)] ??= (id => { s.put('groups/' + id, { id, p: p.id, name: n, o: go++, notes: [] }); return id; })(Store.uid());
      l.forEach(x => {
        const id = Store.uid(), g = x.g ? group(x.g) : N.g === NONE ? group(N.gn.trim() || 'Tâches') : N.g, stone = x.type === 'jalon', dur = stone ? 0 : x.dur || (x.start && x.end ? Math.max(1, cal.toIdx(int(x.end) + 1) - cal.toIdx(int(x.start))) : 5), ref = x.after && (byName[norm(x.after)] || Object.entries(byName).find(([n]) => n.includes(norm(x.after)))?.[1]);
        s.put('tasks/' + id, { id, p: p.id, g, o: o++, name: x.name.slice(0, 200), type: stone ? 'jalon' : 'tache', dur, ...(x.eq && !stone ? { eq: x.eq } : {}), ...(x.u && !stone ? { u: x.u } : {}), crit: 2, prog: x.prog || 0, lead: (x.lead || '').slice(0, 60), deps: ref || (!x.start && last) ? [{ id: ref || last, type: 'FS', lag: 0 }] : [], notes: [], ...(x.start ? { start: x.start } : {}) });
        byName[norm(x.name)] ??= id; last = id;
      });
    });
    closeDlg(true); if (U.filter === 'finies') U.filter = 'ouvertes'; App.go({ pid: p.id, view: /gantt|taches|pert/.test(U.view) ? U.view : 'gantt' }); toast(`${plural(l.length, 'ligne ajoutée', 'lignes ajoutées')} à « ${p.name} »`, true);
  };

  /* ---------- Nouveau projet : le même formulaire sert de premier écran ---------- */
  let J = null;
  const HK = Object.keys(Couleurs.HUES), fresh = () => ({ name: '', hue: HK.find(h => !App.projects().some(p => p.hue === h)) || HK[0], start: iso(App.now()), m: 'produit' });
  function preview() { // planning du modèle, dans la couleur choisie
    const p = { id: 'x', start: J.start, days: 5, hol: true }; let k = 0; const { docs } = fromModel(MODELES[J.m].groups, p, () => 'x' + k++), get = c => Object.entries(docs).filter(([x]) => x.startsWith(c)).map(x => x[1]), T = get('tasks/');
    if (!T.length) return `<div class="mini0">${ico('list-plus', 26)}<p>Vous ajouterez vos tâches une par une, ou en collant une liste depuis Excel.</p></div>`;
    const pl = Core.plan(p, T), a = pl.s, w = pl.e + 1 - a, x = n => (100 * (n - a) / w).toFixed(2);
    return `<div class="mg h-${J.hue}">${get('groups/').map(g => `<div data-key="${g.id}"><p>${esc(g.name)}</p>${T.filter(t => t.g === g.id).map(t => { const m = pl.map[t.id]; return `<span data-key="${t.id}" title="${esc(t.name)}">${m.stone ? `<i class="d c3" style="left:${x(m.e + 1)}%"></i>` : `<i class="c${t.crit}" style="left:${x(m.s)}%;width:${(100 * (m.e + 1 - m.s) / w).toFixed(2)}%"></i>`}</span>`; }).join('')}</div>`).join('')}</div>
      <p class="mut">${plural(T.filter(t => t.type !== 'jalon').length, 'tâche')} et ${plural(T.filter(t => t.type === 'jalon').length, 'jalon')}, fin vers le ${D.day(pl.e)}. Tout se modifie ensuite.</p>`;
  }
  const formBody = () => `${field('Nom du projet', `<input id="j-name" value="${esc(J.name)}" data-i="np" data-c="np" data-f="name" maxlength="120" autocomplete="off" placeholder="Nouvelle ligne de vissage">`)}
      <div class="fd"><span>Couleur</span>${App.hues('j-hue', J.hue, 'data-c="np" data-f="hue"')}</div>
      ${field('Début', `<input type="date" id="j-start" value="${J.start}" data-c="np" data-f="start">`)}
      <fieldset><legend>Point de départ</legend>${Object.entries(MODELES).map(([k, m]) => `<label class="mdl"><input type="radio" name="j-m" value="${k}" ${J.m === k ? 'checked' : ''} data-c="np" data-f="m"><span><b>${esc(m.name)}</b><small>${esc(m.hint)}</small></span></label>`).join('')}</fieldset>`;
  const prevBox = () => `<div class="npr" id="j-prev" aria-label="Aperçu du planning">${preview()}</div>`;
  const projectForm = () => `<form id="pf" class="npf" data-s="newProject"><div class="npl">${formBody()}</div>${prevBox()}</form>`;
  I.np = e => { J[e.dataset.f] = e.value; };
  C.np = e => { const f = e.dataset.f, v = e.value; if (f === 'start' && !(v && +v.slice(0, 4) > 1999 && +v.slice(0, 4) < 2100)) return App.render(); J[f] = v; App.render(); };
  A.newProject = () => { if (Store.ro) return toast('Lecture seule : vous ne pouvez pas créer de projet.'); if (!App.projects().length && Views[U.view] && !Views[U.view].free) { closeDlg(true); return $('#j-name')?.focus(); } J = fresh(); openDlg({ key: 'np', again: Views.debut.again, wide: true, cls: 'np', title: 'Nouveau projet', html: projectForm, foot: '<button class="btn pri" form="pf">Créer le projet</button>' }); $('#j-name').focus(); };
  S.newProject = () => {
    const name = J.name.trim() || (J.m === 'vide' ? 'Nouveau projet' : MODELES[J.m].name), id = Store.uid(), { docs } = fromModel(MODELES[J.m].groups, { id, name, code: '', hue: J.hue, lead: P.me || '', start: J.start, days: 5, hol: true, o: App.nextO(App.projects()), desc: '', notes: [] }, Store.uid), v = J.m === 'vide' ? 'taches' : 'gantt';
    Store.commit(s => Object.entries(docs).forEach(([p, d]) => s.put(p, d))); J = null; closeDlg(true); App.go({ pid: id, view: v, filter: 'ouvertes' }); toast(`« ${name} » créé`, true);
  };
  App.put.newProject = s => { J = { ...fresh(), ...s }; App.render(); };
  Views.debut = {
    again: () => J && ['newProject', {}, J],
    html() {
      J ??= fresh();
      return `${App.header({ title: 'Votre premier projet', scoped: false, meta: '<span>Choisissez un point de départ, le planning se dessine à côté.</span>' })}
        <div class="deb"><form id="pf" class="card npl" data-s="newProject">${formBody()}<button class="btn pri" id="j-ok">Créer le projet</button></form>
        <div><section class="card pvx" aria-label="Aperçu">${prevBox()}</section>
        <section class="panel dem"><h2>Voir avant de se lancer</h2><p>Trois projets fictifs déjà en cours : une ligne d’assemblage, un carter à alléger, un défaut qualité à résoudre.</p><div class="row"><button class="btn pn" id="demo" data-a="demo">${ico('eye', 17)}Ouvrir les exemples</button><button class="lk" data-a="openFile">Reprendre une sauvegarde</button>${typeof Compte === 'undefined' ? '' : '<button class="lk" id="d-sync" data-a="view" data-id="reglages">Retrouver mes projets d’un autre PC</button>'}</div></section></div></div>`;
    }
  };

  /* ---------- Faire le point : les tâches qui comptent, une par une ---------- */
  let R = null;
  function queue(lead) {
    const now = App.now(), l = App.scope().flatMap(p => App.tasksOf(p.id).map(t => ({ t, m: App.planOf(p.id).map[t.id] }))).filter(x => !Core.done(x.t) && (!lead || (lead === NONE ? !x.t.lead : x.t.lead === lead)));
    const hot = l.filter(x => x.t.blocked || x.t.prog > 0 || x.m.s <= now + 3 || x.m.e <= now + 7), use = hot.length ? hot : l.sort((a, b) => a.m.s - b.m.s).slice(0, 8);
    return use.sort((a, b) => App.projects().findIndex(p => p.id === a.t.p) - App.projects().findIndex(p => p.id === b.t.p) || a.m.e - b.m.e).map(x => x.t.id);
  }
  A.review = () => {
    if (!App.projects().length) return; if (Store.ro) return toast('Lecture seule : le point ne peut pas être enregistré.');
    R = { lead: '', ids: queue(''), i: 0, seen: new Set(), was: Object.fromEntries(App.scope().map(p => [p.id, App.planOf(p.id).e])), n: 0 };
    openDlg({ key: 'review', again: () => ['review', {}, { ...R, seen: [...R.seen] }], wide: true, cls: 'rev', leave: () => { if (keepNote()) toast('Note ajoutée', true); }, title: 'Faire le point', tools: () => R.i < R.ids.length ? `<span class="mut rvn">${R.i + 1} sur ${R.ids.length}</span>` : '', html: reviewHtml, foot: reviewFoot, keys: reviewKeys }); $('#rv-next')?.focus({ preventScroll: true });
  };
  App.put.review = s => { if (R) { R = { ...s, seen: new Set(s.seen) }; App.render(); } };
  function reviewHtml() {
    const now = App.now(), who = `<select id="rv-who" data-c="rvWho" aria-label="Limiter à un pilote"><option value="">Toutes les personnes</option>${App.leads().map(n => `<option ${R.lead === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="${NONE}" ${R.lead === NONE ? 'selected' : ''}>Sans pilote</option></select>`;
    R.ids = R.ids.filter((id, k) => App.task(id) || (k < R.i && R.i--, false));
    if (!R.ids.length) return `${who}${blank('Rien à passer en revue', R.lead ? 'Aucune tâche en cours ou proche pour cette personne.' : 'Aucune tâche en cours, en retard ou proche.')}`;
    if (R.i >= R.ids.length) {
      const moved = App.scope().map(p => ({ p, d: App.planOf(p.id).e - (R.was[p.id] ?? App.planOf(p.id).e) })).filter(x => x.d);
      return `<div class="rvend"><p class="t2">Point terminé</p><p class="mut">${plural(R.seen.size, 'tâche passée', 'tâches passées')} en revue${R.n ? `, ${plural(R.n, 'modification')}` : ''}.</p>
        <ul>${moved.map(({ p, d }) => `<li class="h-${p.hue}"><i class="dot"></i>${esc(p.name)} : la fin ${d > 0 ? 'recule' : 'avance'} de ${plural(Math.abs(d), 'jour')}, au ${D.day(App.planOf(p.id).e)}.</li>`).join('') || '<li>Les dates de fin n’ont pas bougé.</li>'}</ul></div>`;
    }
    const t = App.task(R.ids[R.i]), p = App.project(t.p), m = App.at(t.id), st = Core.status(t, m, now), v = t.prog || 0, near = [0, 25, 50, 75, 100].reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
    return `<div class="rvb" aria-hidden="true"><u style="width:${100 * R.i / R.ids.length}%"></u></div><div class="rvh">${who}<p class="mut">Tâches en cours, proches, bloquées ou en retard, une par une. Chaque réponse est enregistrée aussitôt.</p></div>
      <article class="rv h-${p.hue}" data-key="${t.id}"><p class="mut"><i class="dot"></i>${esc(p.name)}, ${esc(App.group(t.g)?.name || '')}</p><h3>${esc(t.name)}</h3>
        <p><b class="${st === 'late' || st === 'blocked' ? 'bad' : ''}">${ST[st]}</b>, ${m.stone ? D.long(m.e) : D.span(m.s, m.e) + App.en(t)}${t.lead ? `, ${esc(t.lead)}` : ', sans pilote'}${m.crit ? ', sur le chemin critique' : ''}</p>
        ${t.notes?.[0] ? `<blockquote>${esc(t.notes[0].t)}<small>${D.short(int(t.notes[0].d))}</small></blockquote>` : ''}
        <div class="rvq"><h4>${m.stone ? 'Le jalon est atteint ?' : `Où en est-on ?${v && v !== near ? ` <span class="mut">${v} % au dernier point</span>` : ''}`}</h4>${m.stone ? seg('rv-p', [[0, 'Pas encore'], [100, 'Oui, atteint']], v >= 100 ? 100 : 0, 'rvProg', 'Jalon', 'wide') : seg('rv-p', [[0, '0 %'], [25, '25 %'], [50, '50 %'], [75, '75 %'], [100, 'Terminé']], v === near ? near : '', 'rvProg', 'Avancement', 'wide')}</div>
        ${Core.done(t) ? '' : `<div class="rvq"><h4>${m.e < now ? `La date du ${D.short(m.e)} est passée. Nouvelle fin ?` : `La fin du ${D.long(m.e)} tient toujours ?`}</h4><div class="row"><button class="btn sm" data-a="rvEnd" data-v="1" id="rv-1">+ 1 jour</button><button class="btn sm" data-a="rvEnd" data-v="7" id="rv-7">+ 1 semaine</button>${m.e < now ? `<button class="btn sm" data-a="rvEnd" data-v="t" id="rv-t">Aujourd’hui</button>` : ''}<label class="rvd">ou le <input type="date" id="rv-d" value="${iso(m.e)}" data-c="rvDate" aria-label="Nouvelle date de fin"></label></div></div>
        ${UI.tog('rv-b', t.blocked, 'rvBlk', m.stone ? 'Le jalon est bloqué' : 'La tâche est bloquée')}`}
        <label class="fd"><span>${t.blocked ? 'Qu’est-ce qui bloque ?' : 'À retenir'}</span><textarea class="auto" rows="2" id="rv-note" data-free data-long placeholder="${t.blocked ? 'Attente du retour client' : 'Facultatif'}"></textarea></label></article>`;
  }
  const reviewFoot = () => !R.ids.length ? '<button class="btn pri" data-a="closeDlg">Fermer</button>' : R.i >= R.ids.length ? `<button class="btn l" data-a="rvGo" data-v="-1">Revenir</button><button class="btn" data-a="report">${ico('clipboard-list', 17)}Compte rendu</button><button class="btn pri" data-a="closeDlg" id="rv-end">Terminé</button>` : `<button class="btn l" data-a="rvGo" data-v="-1" id="rv-prev" ${R.i ? '' : 'disabled'}>${ico('arrow-left', 16)}Précédente</button><span class="mut rvk" aria-hidden="true">${kbd('0')}à${kbd('4')}<span>avancement</span>${kbd('←')}${kbd('→')}changer de tâche</span><button class="btn pri" data-a="rvGo" data-v="1" id="rv-next">${R.i === R.ids.length - 1 ? 'Finir le point' : 'Suivante'}${ico('arrow-right', 16)}</button>`;
  const rvTask = () => App.task(R.ids[R.i]);
  /* La note saisie reste avec la tâche, quelle que soit la façon de la quitter */
  const keepNote = () => { const t = rvTask(), n = $('#rv-note'), v = n?.value.trim(); if (!t || !v) return false; n.value = ''; R.n++; App.addNote('task', t.id, v); return true; };
  A.rvProg = b => { R.n++; const t = rvTask(); App.patchTask(t.id, App.stamp(t, +b.dataset.v)); };
  A.rvEnd = b => { R.n++; const t = rvTask(), m = App.at(t.id), v = b.dataset.v; App.endAt(t.id, v === 't' ? App.now() : v === '7' ? m.e + 7 : m.cal.toDay(m.cal.toIdx(m.e + 1))); };
  C.rvDate = e => { if (e.value && +e.value.slice(0, 4) > 1999) { R.n++; App.endAt(rvTask().id, int(e.value)); } App.render(); };
  A.rvBlk = () => { R.n++; const t = rvTask(); App.patchTask(t.id, { blocked: !t.blocked }); if (!t.blocked) $('#rv-note')?.focus(); };
  C.rvWho = e => { keepNote(); R.lead = e.value; R.ids = queue(R.lead); R.i = 0; App.render(); };
  A.rvGo = b => {
    const t = rvTask(), d = +b.dataset.v, noted = keepNote();
    if (t && d > 0) { R.seen.add(t.id); if (!noted) App.patchTask(t.id, { upd: iso(App.now()) }); }
    R.i = Math.max(0, R.i + d); App.render(); const db = $('.db', $('#dlg')); if (db) db.scrollTop = 0; $(R.i < R.ids.length ? '#rv-next' : '#rv-end')?.focus({ preventScroll: true });
  };
  const reviewKeys = (e, typing) => { if (typing || e.altKey || e.ctrlKey || e.metaKey) return; const go = { ArrowRight: '#rv-next', ArrowLeft: '#rv-prev' }[e.key]; if (go) { e.preventDefault(); return $(go)?.click(); } const b = { 0: 0, 1: 25, 2: 50, 3: 75, 4: 100 }[e.key]; if (b != null) $('#rv-p-' + b)?.click(); };

  /* ---------- Compte rendu : prêt à coller dans un message ou un document ---------- */
  function reportData() {
    const now = App.now(), from = now - U.since;
    return App.scope().map(p => {
      const pl = App.planOf(p.id), T = App.tasksOf(p.id), pr = Core.progress(T, pl, now), x = T.map(t => ({ t, m: pl.map[t.id], st: Core.status(t, pl.map[t.id], now) })), who = t => t.lead ? `, ${t.lead}` : '', sec = [], dr = App.drift(p);
      const add = (n, l) => { if (l.length) sec.push([n, l]); }, by = (a, b) => a.m.e - b.m.e;
      add('Terminé', x.filter(y => y.st === 'done' && int(y.t.fin || y.t.upd || iso(y.m.e)) >= from).sort(by).map(y => y.t.name + who(y.t)));
      add('Points durs', x.filter(y => y.st === 'late' || y.st === 'blocked').sort(by).map(y => `${y.t.name}${who(y.t)} : ${y.st === 'blocked' ? 'bloqué' + (y.m.stone ? '' : 'e') : y.m.stone ? `jalon attendu le ${D.short(y.m.e)}` : `en retard de ${plural(now - y.m.e, 'jour')}, avancement ${y.t.prog || 0} %`}${y.t.notes?.[0] ? `. ${y.t.notes[0].t}` : ''}`));
      add('En cours', x.filter(y => y.st === 'doing').sort(by).map(y => `${y.t.name}${who(y.t)} : ${y.t.prog} %, fin le ${D.short(y.m.e)}`));
      add('Dans les deux semaines', x.filter(y => y.st !== 'done' && y.st !== 'late' && ((y.m.e >= now && y.m.e <= now + 14 && y.st !== 'doing') || (y.m.s >= now && y.m.s <= now + 14))).sort((a, b) => a.m.s - b.m.s).map(y => y.m.stone ? `Jalon « ${y.t.name} » le ${D.short(y.m.e)}` : `${y.t.name}${who(y.t)}, ${D.span(y.m.s, y.m.e)}${App.en(y.t)}`));
      const said = new Set(x.filter(y => y.st === 'late' || y.st === 'blocked').map(y => y.t.notes?.[0]?.id));
      add('Notes', [...T, ...App.groupsOf(p.id), p].flatMap(o => (o.notes || []).filter(n => int(n.d) >= from && !said.has(n.id)).map(n => ({ d: n.d, s: `${o === p ? '' : o.name + ' : '}${n.t}` }))).sort((a, b) => a.d < b.d ? 1 : -1).filter((n, i, l) => l.findIndex(y => y.s === n.s) === i).map(n => n.s));
      return { p, sec, head: T.length ? `${pr.real} % réalisé pour ${pr.plan} % prévu. Fin le ${D.day(pl.e)}${p.target ? (pl.e > int(p.target) ? `, après la fin visée du ${D.short(int(p.target))}` : `, fin visée le ${D.short(int(p.target))}`) : ''}${dr ? `, ${dr > 0 ? plural(dr, 'jour') + ' de plus' : plural(-dr, 'jour') + ' de moins'} que la référence` : ''}.` : 'Aucune tâche.' };
    });
  }
  const reportHead = () => `${App.cur() ? App.cur().name : 'Point projets'}, ${D.day(App.now())}`;
  const reportText = d => [reportHead(), ...d.map(x => [App.cur() ? '' : '\n' + x.p.name, x.head, ...x.sec.map(([n, l]) => `\n${n}\n${l.map(s => '- ' + s).join('\n')}`)].filter(Boolean).join('\n'))].join('\n');
  const reportHtml = d => `<h2>${esc(reportHead())}</h2>` + d.map(x => `${App.cur() ? '' : `<h3>${esc(x.p.name)}</h3>`}<p>${esc(x.head)}</p>${x.sec.map(([n, l]) => `<h4>${n}</h4><ul>${l.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`).join('')}`).join('');
  A.report = () => { if (!App.projects().length) return; openDlg({ key: 'report', again: () => ['report'], wide: true, cls: 'rep', over: UI.dlg?.key === 'review', title: 'Compte rendu', html: () => `<div class="row rpt">${seg('rp', [[7, '7 derniers jours'], [14, '14 jours'], [30, '30 jours']], U.since, 'since', 'Période')}<p class="mut">${App.cur() ? '' : 'Tous les projets. '}Rédigé d’après les tâches et les notes.</p></div><div class="paper">${reportHtml(reportData())}</div>`, foot: () => `<button class="btn" data-a="reportFile">${ico('file-text', 16)}Enregistrer en PDF</button><button class="btn pri" data-a="reportCopy" autofocus>${ico('clipboard-copy', 16)}Copier</button>` }); };
  A.since = b => { U.since = +b.dataset.v; App.render(); };
  A.reportCopy = async () => { const d = reportData(); toast(await App.copy(reportText(d), reportHtml(d)) ? 'Compte rendu copié : collez-le dans un message ou un document' : 'La copie a été refusée par le navigateur. Utilisez « Enregistrer en PDF ».'); };
  /* En PDF : une colonne de texte, coupée entre deux paragraphes */
  A.reportFile = () => App.exportAs('a4', () => {
    const p = App.cur(), W = 714, L = [], cuts = []; let y = 0, head = true;
    const add = (t, z, w, gap, x = 0, mu = false) => { if (!head) cuts.push(y + gap / 2); y += y ? gap : 0; App.lines(t, W - x, `${w} ${z}px ${UI.FONT}`).forEach((l, i) => { y += z * 1.5; L.push([x, y - z * .4, l, z, w, mu, x && !i]); }); };
    reportData().forEach(d => { if (!p) { add(d.p.name, 19, 600, 34); head = true; } add(d.head, 14, 400, 8, 0, true); head = false; d.sec.forEach(([n, l]) => { add(n, 15, 600, 24); head = true; l.forEach(s => { add(s, 14, 400, 6, 18); head = false; }); }); });
    return { name: `compte rendu ${iso(App.now())} ${p?.name || 'projets'}`, title: p?.name || 'Tous les projets', sub: `Compte rendu des ${U.since} derniers jours`, w: W, h: y + 8, scale: .75, cuts, body: K => L.map(([x, y, t, z, w, mu, dot]) => `${dot ? `<circle cx="6" cy="${y - 4.5}" r="2.25" fill="${K.v.accent}"/>` : ''}<text x="${x}" y="${y.toFixed(1)}" style="font:${w} ${z}px ${UI.FONT}${mu ? ';fill:' + K.v.muted : ''}">${esc(t)}</text>`).join('') };
  });
}
