/* Accueil : ce qui demande une action aujourd'hui, ce qui arrive, où en est chaque projet. */
{
  const { esc, D, ico, ib, ring, plural, avatar, blank, cap } = UI, { P, Views, A } = App;
  const STALE = 7; // jours sans nouvelle d'une tâche en cours avant de la signaler

  /* Tout ce que l'accueil affiche, lu en un passage */
  function read(now) {
    const todo = [], fin = [], next = [], who = {};
    App.scope().forEach(p => {
      const pl = App.planOf(p.id);
      App.tasksOf(p.id).forEach(t => {
        const m = pl.map[t.id], st = Core.status(t, m, now), x = { t, p, m, st }, add = (rank, why, bad) => todo.push({ ...x, rank, why, bad });
        if (st === 'done') { if (t.fin && Core.toInt(t.fin) === now) fin.push(x); return; }
        const w = who[t.lead || ''] ??= { n: 0, late: 0 }; w.n++; if (m.e < now) w.late++;
        const pct = m.stone ? '' : `, avancement ${t.prog || 0}\u00a0%`;
        if (st === 'blocked') add(0, 'Bloquée' + (t.notes?.[0] ? ' : ' + t.notes[0].t : ''), true);
        else if (st === 'late') add(0, m.stone ? `Jalon attendu le ${D.short(m.e)}` : `En retard de ${plural(now - m.e, 'jour')}${pct}`, true);
        else if (m.e === now) add(1, m.stone ? 'Jalon attendu aujourd’hui' : `Se termine aujourd’hui${pct}`);
        else if (st === 'start') add(2, m.s === now ? 'Démarre aujourd’hui' : 'À démarrer depuis le ' + D.short(m.s));
        else if (t.upd && now - Core.toInt(t.upd) > STALE) add(3, `Sans nouvelle depuis ${plural(now - Core.toInt(t.upd), 'jour')}${pct}`);
        if (m.e > now) next.push({ ...x, day: m.e, what: m.stone ? 'Jalon' : 'Fin' });
        if (m.s > now && !m.stone) next.push({ ...x, day: m.s, what: 'Début' });
      });
    });
    todo.sort((a, b) => a.rank - b.rank || a.m.e - b.m.e); next.sort((a, b) => a.day - b.day || (b.what === 'Jalon') - (a.what === 'Jalon'));
    return { todo, fin, next, who };
  }

  const item = (x, all, off) => `<li class="it h-${x.p.hue}${off ? ' off' : ''}" data-key="${x.t.id}">${App.tick(x.t, 'pt')}
    <button class="tx" id="td-${x.t.id}" data-a="card" data-id="${x.t.id}"><b>${esc(x.t.name)}</b><span class="rs"><small${x.bad ? ' class="bad"' : ''}>${off ? 'Terminée aujourd’hui' : esc(x.why)}</small>${all ? `<small class="of" title="${esc(x.p.name)}"><span>${esc(x.p.name)}</span></small>` : ''}</span></button>
    ${avatar(x.t.lead)}</li>`;

  /* Petite fenêtre ou projet seul : pas de liste défilante, un bouton déplie la suite */
  const wide = {}, flow = () => App.cur() || document.documentElement.hasAttribute('data-flow');
  const cut = (k, l, n) => !flow() || wide[k] || l.length <= n + 1 ? l : l.slice(0, n);
  const rest = (k, l, n) => !flow() || l.length <= n + 1 ? '' : `<button class="lk mr" id="more-${k}" data-a="wide" data-id="${k}" aria-expanded="${!!wide[k]}">${wide[k] ? 'Réduire' : `Voir les ${l.length - n} autres`}</button>`;
  A.wide = b => { wide[b.dataset.id] = !wide[b.dataset.id]; App.render(); };

  function today(d, now) {
    const all = !App.cur(), n = d.todo.length, bad = d.todo.filter(x => x.bad).length, l = [...d.todo, ...d.fin.map(x => ({ ...x, off: true }))];
    return `<section class="panel day" id="day" aria-labelledby="day-t"><header><div><h2 id="day-t">Aujourd’hui</h2><p>${!n ? 'Rien ne presse' : `${plural(n, 'tâche')} à traiter${bad ? `, dont ${bad} en alerte` : ''}`}</p></div>
        ${n ? `<button class="btn pn" id="b-review" data-a="review">${ico('clipboard-check', 17)}Faire le point</button>` : ''}</header>
      <ul class="sa its">${cut('day', l, 6).map(x => item(x, all, x.off)).join('')}
        ${n || d.fin.length ? '' : `<li class="none" data-key="none"><p>Aucun retard, aucun blocage, rien à démarrer.</p>${d.next[0] ? `<span>Prochaine échéance : ${esc(d.next[0].t.name)}, ${D.long(d.next[0].day)}.</span>` : ''}</li>`}</ul>${rest('day', l, 6)}</section>`;
  }

  function coming(d, now) {
    const near = d.next.filter(x => x.day <= now + 14), l = near.length ? near : d.next.slice(0, 4), all = !App.cur(); let last = 0;
    return `<section class="card come" id="come" aria-labelledby="come-t"><header><h2 id="come-t">À venir</h2><small>${near.length ? 'Les 14 prochains jours' : d.next.length ? 'Rien avant deux semaines' : ''}</small></header>
      <ul class="sa">${cut('come', l, 6).map(x => { const first = x.day !== last; last = x.day; return `<li class="cm h-${x.p.hue}${first ? ' first' : ''}" data-key="${x.t.id + x.what}"><time>${first ? D.week(x.day) : ''}</time><span class="kd${x.m.stone ? ' ms' : ''}">${x.what}</span><button class="lk0" id="cm-${x.t.id + x.what[0]}" data-a="card" data-id="${x.t.id}">${esc(x.t.name)}</button>${all ? `<small>${esc(x.p.name)}</small>` : ''}</li>`; }).join('') || `<li class="none" data-key="none"><p>Plus aucune échéance.</p></li>`}</ul>${rest('come', l, 6)}</section>`;
  }

  /* Frise des jalons d'un projet : au plus six, dont toujours le prochain et le dernier */
  const stones = (p, max) => {
    const pl = App.planOf(p.id), l = App.tasksOf(p.id).filter(t => t.type === 'jalon').map(t => ({ t, m: pl.map[t.id], ok: Core.done(t) })).sort((a, b) => a.m.e - b.m.e || b.ok - a.ok), k = l.findIndex(x => !x.ok);
    if (l.length <= max) return l;
    const from = Math.max(0, Math.min(k < 0 ? l.length : k - 1, l.length - max)); return [...l.slice(from, from + max - 1), l.at(-1)];
  };
  function line(p, now, tall) {
    const l = stones(p, tall ? 30 : 5), k = l.findIndex(x => !x.ok); if (!l.length) return '';
    return `<ol class="tl${tall ? ' tall' : ''}">${l.map((x, i) => `<li class="${x.ok ? 'ok' : i === k ? 'nx' : ''}${!x.ok && x.m.e < now ? ' late' : ''}" data-key="${x.t.id}"><button id="ms-${x.t.id}" data-a="card" data-id="${x.t.id}"><i>${x.ok ? ico('check', 13) : i === l.length - 1 ? ico('flag', 12) : ''}</i><b>${esc(x.t.name)}</b><small>${D.short(x.m.e)}${!x.ok && x.m.e < now ? ', en retard' : ''}</small></button></li>`).join('')}</ol>`;
  }

  function state(p, now) {
    const pl = App.planOf(p.id), T = App.tasksOf(p.id), pr = Core.progress(T, pl, now), dr = App.drift(p), over = p.target && pl.e > Core.toInt(p.target);
    if (!T.length) return { pr, txt: 'Aucune tâche pour l’instant' };
    if (pr.real === 100) return { pr, txt: 'Projet terminé' };
    const gap = pr.real - pr.plan;
    return { pr, over, txt: `Fin le ${D.full(pl.e)}${over ? `, après l’objectif du ${D.short(Core.toInt(p.target))}` : ''}`, bad: [pr.late && `${plural(pr.late, 'tâche')} en retard`, dr > 0 && `fin repoussée de ${dr} j`].filter(Boolean).join(', '), good: dr < 0 ? `${-dr} j d’avance sur la référence` : '', gap };
  }
  const project = (p, now) => {
    const s = state(p, now);
    return `<article class="pr h-${p.hue}" data-key="${p.id}"><header><span class="big" role="img" aria-label="${s.pr.real} % réalisé">${ring(s.pr.real, 46, 4)}<b>${s.pr.real}</b></span>
      <div><h3><button class="lk0" id="pr-${p.id}" data-a="pick" data-v="accueil" data-id="${p.id}">${esc(p.name)}</button></h3><p>${s.txt}${s.bad ? `<span class="bad">, ${s.bad}</span>` : ''}${s.good ? `, ${s.good}` : ''}</p></div>
      ${ib('chart-gantt', 'Ouvrir le Gantt de ' + p.name, `data-a="pick" data-v="gantt" data-id="${p.id}" id="pg-${p.id}"`)}</header>${line(p, now)}</article>`;
  };

  const team = d => {
    const l = Object.entries(d.who).sort((a, b) => !a[0] - !b[0] || b[1].n - a[1].n); if (!l.length) return '';
    return `<section class="card team" id="team" aria-labelledby="team-t"><h2 id="team-t">Qui a quoi</h2><ul>${l.map(([n, v]) => `<li data-key="${esc(n || '-')}"><button class="tm" data-a="byLead" data-id="${esc(n)}" title="${plural(v.n, 'tâche ouverte', 'tâches ouvertes')}${v.late ? `, dont ${v.late} en retard` : ''}">${avatar(n)}<span>${esc(n || 'Sans pilote')}</span><b>${v.n}</b>${v.late ? `<em>${v.late} en retard</em>` : ''}</button></li>`).join('')}</ul></section>`;
  };

  /* Un seul projet : jalons, avancement par groupe, recherche de causes */
  function single(p, now) {
    const pl = App.planOf(p.id), T = App.tasksOf(p.id), f = Store.list('fish').filter(x => x.p === p.id), w = Store.list('whys').filter(x => x.p === p.id);
    const causes = f.flatMap(x => x.causes), ok = causes.filter(c => c.st === 'oui').length, wait = causes.filter(c => !c.st).length, roots = w.flatMap(x => x.nodes.filter(n => n.root)), open = roots.filter(n => !n.task || !App.task(n.task) || !Core.done(App.task(n.task))).length;
    const st = line(p, now, true);
    return `<section class="card pj1" id="pj1"><header><h2>Jalons</h2><button class="lk" data-a="pick" data-v="gantt" data-id="${p.id}">Ouvrir le Gantt</button></header>
        <div class="sa">${st || blank('Aucun jalon', 'Un jalon marque une étape : une revue, une livraison, une validation.', `<button class="btn sm" data-a="newTask" data-k="jalon">${ico('plus', 16)}Ajouter un jalon</button>`)}</div></section>
      <section class="card gps" id="gps"><header><h2>Avancement</h2><button class="lk" data-a="pick" data-v="taches" data-id="${p.id}">Voir les tâches</button></header><ul>${App.groupsOf(p.id).map(g => { const l = T.filter(t => t.g === g.id), pr = Core.progress(l, pl, now); return `<li data-key="${g.id}"><button class="gpr" data-a="fiche" data-k="group" data-id="${g.id}"><span>${esc(g.name)}</span><small>${l.length ? `${pr.done} sur ${pr.n}${pr.late ? `, <em>${pr.late} en retard</em>` : ''}` : 'vide'}</small><i class="bar"><u style="width:${pr.real}%"></u>${pr.plan && pr.real < 100 ? `<s style="left:${pr.plan}%" title="Prévu à ce jour : ${pr.plan} %"></s>` : ''}</i></button></li>`; }).join('')}</ul></section>
      <section class="card cz" id="cz"><h2>Recherche de causes</h2><ul>
        <li><button class="czb" data-a="view" data-id="ishikawa" id="cz-i">${ico('fish', 20)}<span><b>Ishikawa</b><small>${causes.length ? `${plural(causes.length, 'cause')}, ${ok ? plural(ok, 'confirmée') : 'aucune confirmée'}${wait ? `, ${wait} à vérifier` : ''}` : 'À remplir'}</small></span>${ico('chevron-right', 16)}</button></li>
        <li><button class="czb" data-a="view" data-id="pourquoi" id="cz-p">${ico('circle-question-mark', 20)}<span><b>5 pourquoi</b><small>${w.length ? `${plural(roots.length, 'cause racine', 'causes racines')}${open ? `, ${plural(open, 'action')} à mener` : ''}` : 'À remplir'}</small></span>${ico('chevron-right', 16)}</button></li></ul></section>`;
  }

  Views.accueil = {
    html() {
      const now = App.now(), p = App.cur(), d = read(now), hi = new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour';
      const title = p ? esc(p.name) : P.name ? `${hi}, ${esc(P.name)}` : 'Vos projets';
      const s = p && state(p, now);
      const meta = p ? `<span>${s.pr.n ? `${s.pr.real}\u00a0% réalisé pour ${s.pr.plan}\u00a0% prévu` : 'Aucune tâche pour l’instant'}</span>${s.pr.n && s.pr.real < 100 ? `<span class="${s.over ? 'bad' : ''}">${s.txt}</span>` : ''}` : `<span>${cap(D.long(now))}, semaine ${Core.isoWeek(now)}</span>`;
      const acts = App.alt('b-report', 'report', 'clipboard-list', 'Compte rendu') + (p ? App.alt('b-proj', 'fiche', 'settings', 'Fiche du projet', `data-k="project" data-id="${p.id}"`) : ''), demo = App.projects().filter(x => x.demo).length;
      return `${App.header({ title, meta, acts, add: true, long: !!p, scoped: !p, sub: p?.desc ? `<p class="goal">${esc(p.desc)}</p>` : '' })}
        <div class="home${p ? ' one' : ''}"><div class="hl">${today(d, now)}${coming(d, now)}</div>
        <div class="hr">${p ? single(p, now) : `<section class="card pjx" id="pjx" aria-labelledby="pjx-t"><header><h2 id="pjx-t">Projets</h2><button class="lk" data-a="newProject">Nouveau projet</button></header>${demo ? `<p class="demo" id="n-demo">${demo === App.projects().length ? 'Ce sont des exemples.' : `Dont ${plural(demo, 'exemple')}.`} <button class="lk" data-a="dropDemo" id="b-demo">${demo > 1 ? 'Les retirer' : 'Le retirer'}</button></p>` : ''}<div class="sa">${App.projects().map(x => project(x, now)).join('')}</div></section>`}${team(d)}</div></div>`;
    }
  };
  A.byLead = b => App.go({ view: 'taches', by: 'groupe', filter: 'ouvertes', lead: b.dataset.id || '-' });
}
