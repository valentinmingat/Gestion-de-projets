/* Suivi des tâches : par groupe, par échéance ou par pilote. Tout se met à jour depuis la ligne. */
{
  const { $, esc, D, ico, ib, plural, seg, norm, slug, blank, avatar } = UI, { ST, U, Views, A, C, I } = App;
  const STALE = 7;
  const FILTERS = [['ouvertes', 'Ouvertes'], ['retard', 'En retard'], ['semaine', '7 prochains jours'], ['relancer', 'À relancer'], ['finies', 'Terminées'], ['toutes', 'Toutes']];

  const row = (x, now) => {
    const { t, m, p, st } = x, n = t.notes?.length || 0, stale = st === 'doing' && t.upd && now - Core.toInt(t.upd) > STALE, over = t.due && m.e > Core.toInt(t.due) && st !== 'done';
    return `<li class="tk h-${p.hue} s-${st}" data-key="${t.id}" data-row="${t.id}" data-p="${p.id}">
      ${U.by === 'groupe' ? `<span class="grip" title="Glisser pour déplacer, ou Alt + flèches">${ico('grip-vertical', 16)}</span>` : ''}${App.tick(t)}
      <button class="sw c${t.crit || 2}${m.stone ? ' dia' : ''}" id="sw-${t.id}" data-a="critPop" data-id="${t.id}" aria-label="Criticité ${App.CRIT[t.crit || 2].toLowerCase()}, modifier" title="Criticité ${App.CRIT[t.crit || 2].toLowerCase()}"></button>
      <span class="nm"><textarea class="auto" rows="1" id="tn-${t.id}" data-c="name" data-k="task" data-id="${t.id}" aria-label="Nom de la tâche">${esc(t.name)}</textarea>${n ? `<button class="nt" data-a="fiche" data-k="task" data-id="${t.id}" data-v="note">${ico('message-square', 13)}<span>${esc(t.notes[0].t)}</span></button>` : ''}</span>
      <span class="ld">${avatar(t.lead)}<input id="tl-${t.id}" list="people" value="${esc(t.lead)}" placeholder="Pilote" data-c="lead" data-id="${t.id}" aria-label="Pilote de ${esc(t.name)}" autocomplete="off"></span>
      <button class="dt" id="td-${t.id}" data-a="card" data-id="${t.id}" title="Modifier les dates">${m.stone ? D.short(m.e) : D.span(m.s, m.e)}${App.x8(t) && `<small>${App.en(t).trim()}</small>`}${over ? `<small class="bad">échéance ${D.short(Core.toInt(t.due))}</small>` : stale ? `<small>vue il y a ${now - Core.toInt(t.upd)} j</small>` : ''}</button>
      ${App.quart(t) || '<span class="qt"></span>'}
      <button class="st" id="ts-${t.id}" data-a="block" data-id="${t.id}" title="${st === 'done' ? '' : t.blocked ? 'Débloquer' : 'Signaler un blocage'}" ${st === 'done' ? 'disabled' : ''}>${m.stone && st === 'done' ? 'Atteint' : m.stone && st === 'blocked' ? 'Bloqué' : ST[st]}</button>
      ${ib('ellipsis', 'Fiche de ' + t.name, `id="to-${t.id}" data-a="fiche" data-k="task" data-id="${t.id}"`)}</li>`;
  };

  const TEST = now => ({
    toutes: () => true, ouvertes: x => x.st !== 'done', finies: x => x.st === 'done', retard: x => x.st !== 'done' && x.m.e < now,
    semaine: x => x.st !== 'done' && ((x.m.e >= now && x.m.e <= now + 7) || (x.m.s >= now && x.m.s <= now + 7)),
    relancer: x => x.st === 'late' || x.st === 'start' || x.st === 'blocked' || (x.st === 'doing' && t0(x.t, now))
  });
  const t0 = (t, now) => !t.upd || now - Core.toInt(t.upd) > STALE;

  function sections(l, q) {
    const secs = [], now = App.now();
    if (U.by === 'groupe') App.scope().forEach(p => {
      if (!App.cur()) secs.push({ project: p });
      App.groupsOf(p.id).forEach(g => { const x = l.filter(y => y.t.g === g.id), empty = !App.tasksOf(p.id).some(t => t.g === g.id); if (x.length || (empty && U.filter !== 'finies' && !q && !U.lead)) secs.push({ g, p, l: x }); });
    });
    else if (U.by === 'echeance') {
      const eow = now - Core.dow(now) + 6, s = [...l].sort((a, b) => a.m.e - b.m.e);
      [['En retard', x => x.st !== 'done' && x.m.e < now], ['Cette semaine', x => x.st !== 'done' && x.m.e >= now && x.m.e <= eow], ['Semaine prochaine', x => x.st !== 'done' && x.m.e > eow && x.m.e <= eow + 7], ['Plus tard', x => x.st !== 'done' && x.m.e > eow + 7], ['Terminées', x => x.st === 'done']].forEach(([n, f]) => { const y = s.filter(f); if (y.length) secs.push({ name: n, l: y }); });
    } else [...new Set(l.map(x => x.t.lead || ''))].sort((a, b) => !a - !b || a.localeCompare(b, 'fr')).forEach(n => secs.push({ name: n || 'Sans pilote', who: n, l: l.filter(x => (x.t.lead || '') === n).sort((a, b) => a.m.e - b.m.e) }));
    return secs;
  }
  function section(s, now) {
    if (s.project) return `<h2 class="ph h-${s.project.hue}" data-key="p${s.project.id}"><i class="dot"></i><button class="lk0" data-a="pick" data-id="${s.project.id}" id="ph-${s.project.id}">${esc(s.project.name)}</button></h2>`;
    const id = s.g?.id || U.by + '-' + slug(s.name), shut = U.shut[id], f = ib(shut ? 'chevron-right' : 'chevron-down', (shut ? 'Déplier ' : 'Replier ') + (s.g?.name || s.name), `id="fo-${id}" data-a="fold" data-id="${id}" aria-expanded="${!shut}"`);
    let head;
    if (s.g) {
      const gt = App.tasksOf(s.p.id).filter(t => t.g === s.g.id), pl = App.planOf(s.p.id), pr = Core.progress(gt, pl, now), n = s.g.notes?.length || 0, ms = gt.map(t => pl.map[t.id]);
      head = `<header class="gh" data-grow="${s.g.id}" data-p="${s.p.id}">${f}<span class="nm"><input id="gn-${id}" value="${esc(s.g.name)}" data-c="name" data-k="group" data-id="${id}" aria-label="Nom du groupe" style="--w:${Math.max(6, s.g.name.length)}ch">${n ? `<button class="nt" data-a="fiche" data-k="group" data-id="${id}">${ico('message-square', 13)}<span>${esc(s.g.notes[0].t)}</span></button>` : ''}</span>
        ${gt.length ? `<span class="gd">${D.span(Math.min(...ms.map(m => m.s)), Math.max(...ms.map(m => m.e)))}</span><span class="gp" title="${pr.done} sur ${pr.n} terminées"><i class="bar"><u style="width:${pr.real}%"></u></i>${pr.real} %</span>` : ''}
        ${ib('ellipsis', 'Fiche du groupe ' + s.g.name, `id="go-${id}" data-a="fiche" data-k="group" data-id="${id}"`)}</header>`;
    } else head = `<header class="gh">${f}<span class="nm"><b>${s.who != null ? avatar(s.who) : ''}${esc(s.name)}</b></span><span class="gd">${plural(s.l.length, 'tâche')}</span></header>`;
    return `<section class="card gr${s.p ? ' h-' + s.p.hue : ''}${shut ? ' shut' : ''}" data-key="${id}">${head}${shut ? '' : `<ul>${s.l.map(x => row(x, now)).join('')}</ul>${s.g ? App.adder(s.p.id, s.g.id, s.l.length || App.tasksOf(s.p.id).some(t => t.g === s.g.id) ? 'Ajouter une tâche, par exemple « Usinage 10j @Marc »' : 'Première tâche du groupe, par exemple « Usinage 10j @Marc »') : ''}`}</section>`;
  }

  Views.taches = {
    html() {
      const now = App.now(), test = TEST(now), all = App.scope().flatMap(p => { const pl = App.planOf(p.id); return App.tasksOf(p.id).map(t => ({ t, p, m: pl.map[t.id], st: Core.status(t, pl.map[t.id], now) })); });
      const q = norm(U.q), base = all.filter(x => (!U.lead || (U.lead === '-' ? !x.t.lead : x.t.lead === U.lead)) && (!q || norm([x.t.name, x.t.lead, App.group(x.t.g)?.name, ...(x.t.notes || []).map(n => n.t)].join(' ')).includes(q)));
      const l = base.filter(test[U.filter] || test.toutes), body = sections(l, q).map(s => section(s, now)).join(''), late = all.filter(test.retard).length, open = all.filter(test.ouvertes).length;
      const none = !all.length && App.cur() && !App.groupsOf(U.pid).length ? blank('Ce projet est vide', 'Ajoutez une tâche, ou collez une liste depuis Excel.', `<button class="btn pri" data-a="newTask">${ico('plus', 17)}Nouvelle tâche</button><button class="btn" data-a="newTask" data-k="liste">${ico('file-spreadsheet', 17)}Coller une liste</button>`)
        : !l.length && all.length ? blank('Aucune tâche ici', U.q || U.lead ? 'Aucune ne correspond à la recherche.' : U.filter === 'retard' ? 'Rien n’est en retard.' : 'Aucune ne correspond à ce filtre.', U.filter !== 'toutes' || U.q || U.lead ? '<button class="btn sm" data-a="noFilter">Tout afficher</button>' : '') : '';
      const acts = App.alt('b-report', 'report', 'clipboard-list', 'Compte rendu') + `<button class="btn" id="b-review" data-a="review">${ico('clipboard-check', 17)}Faire le point</button>`;
      return `${App.header({ title: 'Tâches', meta: `<span>${plural(open, 'ouverte')}${late ? `, <b class="bad">${late} en retard</b>` : ''}</span>`, acts, add: true })}
        <div class="bar1">${seg('by', [['groupe', 'Par groupe'], ['echeance', 'Par échéance'], ['pilote', 'Par pilote']], U.by, 'setBy', 'Regrouper')}
          <label class="srch">${ico('search', 16)}<input id="f-q" type="search" value="${esc(U.q)}" placeholder="Filtrer" data-i="fQ" aria-label="Filtrer les tâches"></label>
          <select id="f-lead" data-c="fLead" aria-label="Filtrer par pilote"><option value="">Tous les pilotes</option>${App.leads().map(n => `<option ${U.lead === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="-" ${U.lead === '-' ? 'selected' : ''}>Sans pilote</option></select></div>
        <div class="chips" role="group" aria-label="Filtrer">${FILTERS.map(([k, n]) => `<button class="chip" id="fi-${k}" data-a="setFilter" data-id="${k}" aria-pressed="${U.filter === k}">${n}<b>${base.filter(test[k]).length}</b></button>`).join('')}</div>
        <div id="tasklist" class="tasks by-${U.by}" data-rows>${none}${body}</div>
        ${App.cur() && U.by === 'groupe' ? `<button class="btn gho" id="b-group" data-a="addGroup">${ico('folder-plus', 17)}Ajouter un groupe</button>` : ''}`;
    },
    escape() { if (!U.q || document.activeElement?.id !== 'f-q') return false; U.q = ''; App.render(); return true; }
  };
  Object.assign(A, {
    setBy: b => { U.by = b.dataset.v; App.render(); }, setFilter: b => { U.filter = b.dataset.id; App.render(); },
    noFilter: () => { Object.assign(U, { filter: 'toutes', q: '', lead: '' }); App.render(); },
    block: b => {
      const t = App.task(b.dataset.id), on = !t.blocked; App.patchTask(t.id, { blocked: on, upd: App.iso(App.now()) });
      if (on) A.reason(b); else UI.toast(`« ${t.name} » débloquée`, true);
    },
    reason: b => {
      const at = b.id, id = b.dataset.id; UI.openPop(() => document.getElementById(at), () => `<form class="pc" data-s="why" data-id="${id}"><h3>Qu’est-ce qui bloque ?</h3><input id="bk-t" data-free maxlength="300" autocomplete="off" autofocus placeholder="Attente du retour client" aria-label="Raison du blocage"><div class="row"><button class="btn pri sm">Noter la raison</button><button type="button" class="btn gho sm" data-a="noReason">Passer</button></div></form>`, { right: true, again: () => ['reason', { id, at }], leave: () => { const v = $('#bk-t')?.value.trim(); if (v) App.addNote('task', id, v); } });
    },
    noReason: () => { $('#bk-t').value = ''; UI.closePop(); }
  });
  App.S.why = () => UI.closePop();
  C.fLead = e => { U.lead = e.value; App.render(); };
  I.fQ = e => { U.q = e.value; App.render(); };
}
