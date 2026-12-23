/* Fiches : carte rapide ancrée à une tâche, fiche complète, groupe, projet, points à vérifier, estimations. */
{
  const { $, esc, D, ico, ib, plural, val, dec, num, seg, tog, field, toast, openPop, closePop, openDlg, closeDlg } = UI, { ST, U, A, C, I, S } = App;
  const iso = Core.toIso, int = Core.toInt, today = () => iso(App.now());
  const PATH = { task: 'tasks/', group: 'groups/', project: 'projects/' };
  const okd = v => v && +v.slice(0, 4) > 1999 && +v.slice(0, 4) < 2100;
  const f = (n, id) => `data-c="tf" data-f="${n}" data-id="${id}"`;

  /* « En retard, sur le chemin critique » */
  const about = (t, m) => { const st = Core.status(t, m); return `<b class="${st === 'late' || st === 'blocked' ? 'bad' : ''}">${ST[st]}</b>${st === 'done' ? '' : m.crit ? ', sur le chemin critique' : `, ${plural(m.slack, 'jour')} de marge`}`; };
  const stepper = (id, k, v, h) => `<span class="step"><button type="button" data-a="step" data-id="${id}" data-v="-1" aria-label="Plus court" ${v > .1 ? '' : 'disabled'}>${ico('minus', 15)}</button><input type="text" inputmode="decimal" data-dur maxlength="7" id="${k}" value="${val(v)}" ${f('dur', id)} aria-label="Durée en ${h ? 'heures' : 'jours'}, décimales acceptées" title="${h ? 'En centièmes d’heure : 3,5 pour 3 h 30' : 'Décimales acceptées : 0,5 pour une demi-journée'}" autocomplete="off"><button type="button" data-a="step" data-id="${id}" data-v="1" aria-label="Plus long">${ico('plus', 15)}</button></span>`;
  /* Durée en jours ou en heures, au choix pour chaque tâche */
  const clock = h => { const n = Math.round(h * 60); return `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')}`; };
  function length(t, m, k) {
    const h = t.u === 'h', v = Core.amount(t, m.d);
    return `<div class="fd"><span>Durée, ${h ? 'heures' : App.days(t)}</span>${stepper(t.id, k, v, h)}${seg(k + '-u', [['j', 'Jours'], ['h', 'Heures']], h ? 'h' : 'j', 'unit', 'Unité de la durée', 'wide', `data-id="${t.id}"`)}${h ? `<small>${v % 1 ? `Soit ${clock(v)}. ` : ''}${Core.HPD} h par jour et par équipe.</small>` : ''}</div>`;
  }
  /* Samedi travaillé, proposé quand la semaine du projet s'arrête le vendredi */
  const satTog = (t, id) => (App.project(t.p).days || 5) < 6 ? tog(id, Core.sat(t), 'sat', 'Travail le samedi', '', `data-id="${t.id}"`) : '';
  /* Horaire : une, deux ou trois équipes par jour, et ce que cela change à la durée */
  const turns = (t, id, cls) => seg(id, [[1, 'Journée'], [2, '2×8'], [3, '3×8']], Core.teams(t), 'turn', 'Horaire', cls, `data-id="${t.id}"`);
  function effect(t) {
    const past = Core.spent(t, App.planOf(t.p), App.now()); if (past === Infinity) return Core.done(t) ? '' : 'La fin est passée : la durée ne change pas.';
    return App.x8(t) ? `En journée, elle durerait ${plural(Core.shift(t, 1, past).dur, 'jour')}.` : `2×8 divise ${past ? 'les jours restants' : t.u === 'h' ? 'le nombre de jours' : 'la durée'} par deux, 3×8 par trois.`;
  }

  /* ---------- Carte rapide : l'essentiel, sans quitter l'écran ---------- */
  function card(id, at, o = {}) {
    openPop(at, () => {
      const t = App.task(id); if (!t) return null; const p = App.project(t.p), m = App.at(id);
      return `<div class="qc h-${p.hue}"><textarea class="auto qn" rows="1" id="q-name" ${f('name', id)} aria-label="Nom">${esc(t.name)}</textarea><p class="mut">${about(t, m)}</p>
        ${App.crit(id, 'q-c')}
        ${m.stone ? `${tog('q-ok', Core.done(t), 'okStone', 'Jalon atteint', '', `data-id="${id}"`)}${field('Date', `<input type="date" id="q-start" value="${iso(m.s)}" ${f('start', id)}>`)}`
          : `<div class="ln"><span>Avancement</span>${App.quart(t)}</div>
        <div class="two">${field('Début', `<input type="date" id="q-start" value="${iso(m.s)}" ${f('start', id)}>`)}${length(t, m, 'q-dur')}</div>
        <div class="ln"><span>Horaire</span>${turns(t, 'q-eq', '')}</div>${App.x8(t) && effect(t) ? `<p class="mut">${effect(t)}</p>` : ''}`}
        ${satTog(t, 'q-sat')}
        ${field('Pilote', `<input id="q-lead" list="people" value="${esc(t.lead)}" ${f('lead', id)} placeholder="Personne pour l’instant" autocomplete="off">`)}
        <div class="qa"><button class="btn sm pri" data-a="fiche" data-k="task" data-id="${id}" id="q-full">Fiche complète</button><button class="btn sm" data-a="startLink" data-id="${id}" id="q-link">${ico('link', 15)}Relier</button>${ib('trash', 'Supprimer', `data-a="delTask" data-id="${id}" id="q-del"`, 17)}</div></div>`;
    }, { cls: 'qcp', focus: false, close: o.close });
  }
  A.card = b => { const id = b.dataset.id; card(id, b); };
  A.step = b => { const t = App.task(b.dataset.id), m = App.at(t.id); App.patchTask(t.id, { dur: App.stepDur(t, m.d, +b.dataset.v) }, 'dur' + t.id); };
  A.unit = b => App.patchTask(b.dataset.id, { u: b.dataset.v === 'h' ? 'h' : undefined });
  A.sat = b => App.setSat(b.dataset.id, !Core.sat(App.task(b.dataset.id)));
  A.turn = b => App.setTurn(b.dataset.id, +b.dataset.v);
  A.prog = b => App.setProg(b.dataset.id, +b.dataset.v);
  A.okStone = b => App.setProg(b.dataset.id, Core.done(App.task(b.dataset.id)) ? 0 : 100);
  /* Relier depuis la carte : au Gantt et au PERT on désigne la tâche suivante ; ailleurs, la fiche s'ouvre sur les liens */
  A.startLink = b => { const id = b.dataset.id; closePop(false); if (App.linker && (U.view === 'gantt' || U.view === 'pert')) App.linker(id); else open('task', id, 'liens'); };

  /* ---------- Notes ---------- */
  const notes = (k, x) => `<section class="nts" id="s-notes"><h3>Notes</h3><form data-s="note" data-k="${k}" data-id="${x.id}"><textarea class="auto" rows="1" id="d-note" data-free data-long placeholder="Ajouter une note" aria-label="Nouvelle note"></textarea><button class="btn sm">Ajouter</button></form>
    <ul>${(x.notes || []).map(n => `<li data-key="${n.id}"><time>${D.full(int(n.d))}</time><textarea class="auto" rows="1" id="nt-${n.id}" data-long data-c="noteEd" data-k="${k}" data-id="${x.id}" data-n="${n.id}" aria-label="Note du ${D.full(int(n.d))}">${esc(n.t)}</textarea>${ib('trash', 'Supprimer la note', `data-a="noteDel" data-k="${k}" data-id="${x.id}" data-n="${n.id}"`, 15)}</li>`).join('')}</ul></section>`;
  const setNotes = (d, fn) => { const x = Store.get(PATH[d.k] + d.id); Store.commit(s => s.patch(PATH[d.k] + d.id, { notes: fn(x.notes || []), ...(d.k === 'task' ? { upd: today() } : {}) })); };
  S.note = fm => { const t = $('textarea', fm), v = t.value.trim(); if (!v) return t.focus(); t.value = ''; setNotes(fm.dataset, l => [{ id: Store.uid(), d: today(), t: v }, ...l]); };
  const keepNote = () => { const t = $('#d-note'); if (t?.value.trim() && Store.get(PATH[t.form.dataset.k] + t.form.dataset.id)) { S.note(t.form); toast('Note ajoutée', true); } };
  C.noteEd = e => { const v = e.value.trim(); setNotes(e.dataset, l => v ? l.map(n => n.id === e.dataset.n ? { ...n, t: v } : n) : l.filter(n => n.id !== e.dataset.n)); };
  A.noteDel = b => { setNotes(b.dataset, l => l.filter(n => n.id !== b.dataset.n)); toast('Note supprimée', true); };

  /* ---------- Fiche complète d'une tâche ---------- */
  const est = t => [['eo', 'Optimiste'], ['em', 'Probable'], ['ep', 'Pessimiste']].map(([k, n]) => field(n, `<input type="text" inputmode="decimal" data-dur maxlength="7" id="e-${k}-${t.id}" value="${t[k] ? val(Core.amount(t, t[k])) : ''}" ${f(k, t.id)} autocomplete="off">`)).join('');
  /* Durée attendue, dans l'unité de la tâche, au dixième */
  const mean = t => Math.max(.1, Math.round(Core.amount(t, Core.te(t)) * 10) / 10), unit = t => t.u === 'h' ? 'h' : 'j', useTe = (t, m) => Core.has3(t) && mean(t) !== Core.amount(t, m.d) ? ` <button class="lk" data-a="useTe" data-id="${t.id}">Retenir ${dec(mean(t))} ${unit(t)}</button>` : '';
  const options = (p, l, none) => `<option value="">${none}</option>` + App.groupsOf(p).map(g => { const o = l.filter(x => x.g === g.id); return o.length ? `<optgroup label="${esc(g.name)}">${o.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
  function task(id) {
    const t = App.task(id); if (!t) return null;
    const p = App.project(t.p), pl = App.planOf(t.p), m = pl.map[id], T = App.tasksOf(t.p), by = App.holder(id, pl), v = t.prog || 0, preds = (t.deps || []).filter(l => pl.map[l.id]), next = T.filter(x => (x.deps || []).some(l => l.id === id));
    const why = by ? esc(UI.cap(App.lagText(by, id))) + '. Changer la date modifie ce décalage.' : m.hand ? 'Date choisie à la main : aucun lien ne la fixe.' : 'Commence avec le projet.', put = m.jump ? ' Elle attend le matin suivant : partie sur le temps restant, elle aurait pris un jour de plus.' : '';
    const base = p.base?.t?.[id], dr = base ? m.e - int(base[1]) : 0;
    return `<div class="fi h-${p.hue}"><textarea class="auto t2" rows="1" id="d-name" ${f('name', id)} aria-label="Nom">${esc(t.name)}</textarea>
      <p class="mut">${about(t, m)}${dr ? `, ${dr > 0 ? `${plural(dr, 'jour')} après` : `${plural(-dr, 'jour')} avant`} la référence` : ''}</p>
      <div class="cols2"><section>
        <div class="fd"><span>Criticité</span>${App.crit(id, 'd-c')}</div>
        ${m.stone ? tog('d-ok', Core.done(t), 'okStone', 'Jalon atteint', '', `data-id="${id}"`) : `<div class="fd"><span>Avancement${v % 25 ? ` <small>${v} % aujourd’hui</small>` : ''}</span>${seg('d-prog', [0, 25, 50, 75, 100].map(x => [x, x + ' %']), v, 'prog', 'Avancement', 'wide', `data-id="${id}"`)}</div>`}
        ${tog('d-bl', t.blocked, 'blk', m.stone ? 'Bloqué' : 'Bloquée', '', `data-id="${id}" ${Core.done(t) ? 'disabled' : ''}`)}
        <div class="two">${field('Pilote', `<input id="d-lead" list="people" value="${esc(t.lead)}" ${f('lead', id)} autocomplete="off">`)}${field('Groupe', `<select id="d-g" ${f('g', id)}>${App.groupsOf(t.p).map(g => `<option value="${g.id}" ${g.id === t.g ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`)}</div>
      </section><section>
        <div class="two">${m.stone ? field('Date', `<input type="date" id="d-start" value="${iso(m.s)}" ${f('start', id)}>`) : `${field('Début', `<input type="date" id="d-start" value="${iso(m.s)}" ${f('start', id)}>`)}${field('Fin', `<input type="date" id="d-end" value="${iso(m.e)}" ${f('end', id)}>`)}${length(t, m, 'd-dur')}`}${field('Échéance à tenir', `<input type="date" id="d-due" value="${t.due || ''}" ${f('due', id)}>`)}</div>
        ${m.stone ? '' : `<div class="fd"><span>Horaire</span>${turns(t, 'd-eq', 'wide')}<small>${effect(t)}</small></div>`}
        ${satTog(t, 'd-sat')}
        <p class="hint" id="d-why">${why}${put}</p>
      </section></div>
      <section id="s-liens"><h3>Liens</h3><div class="cols2"><div><p class="lb">Vient après</p>${preds.map(l => `<div class="dep" data-key="${l.id}"><button class="lk0" data-a="fiche" data-k="task" data-id="${l.id}">${esc(App.task(l.id).name)}</button>${ib('x', 'Retirer le lien', `data-a="unlink" data-from="${l.id}" data-to="${id}"`, 15)}<select id="dt-${l.id}" data-c="lkType" data-from="${l.id}" data-to="${id}" aria-label="Type de lien">${Object.entries(Core.TYPES).map(([k, n]) => `<option value="${k}" ${k === l.type ? 'selected' : ''}>${n}</option>`).join('')}</select><label title="Décalage en ${App.days(t)}, négatif pour un chevauchement"><input type="text" inputmode="decimal" maxlength="7" id="dl-${l.id}" value="${val(pl.lag(l, id))}" data-c="lkLag" data-i="lkLag" data-from="${l.id}" data-to="${id}" aria-label="Décalage en ${App.days(t)}" autocomplete="off"> j</label>${by && by.id !== l.id ? `<small>Écart réel : ${dec(pl.gap(l, id))} j. La date suit « ${esc(App.task(by.id).name)} ».</small>` : ''}</div>`).join('')}
          <select id="d-pred" data-c="addPred" data-id="${id}" aria-label="Ajouter une tâche précédente">${options(t.p, T.filter(x => x.id !== id && !preds.some(l => l.id === x.id) && !Core.wouldLoop(T, x.id, id)), 'Ajouter une tâche précédente')}</select></div>
        <div><p class="lb">Puis déclenche</p>${next.map(x => `<div class="dep n" data-key="${x.id}"><button class="lk0" data-a="fiche" data-k="task" data-id="${x.id}">${esc(x.name)}</button>${ib('x', 'Retirer le lien', `data-a="unlink" data-from="${id}" data-to="${x.id}"`, 15)}</div>`).join('')}
          <select id="d-succ" data-c="addSucc" data-id="${id}" aria-label="Ajouter une tâche suivante">${options(t.p, T.filter(x => x.id !== id && !next.includes(x) && !Core.wouldLoop(T, id, x.id)), 'Ajouter une tâche suivante')}</select></div></div></section>
      ${notes('task', t)}
      ${m.stone ? '' : `<details class="more" id="s-est" data-raw-open><summary>Estimer la durée en trois points (PERT)</summary><div class="three">${est(t)}</div><p class="hint">${Core.has3(t) ? `Durée attendue : ${dec(mean(t))} ${unit(t)}.${useTe(t, m)}` : 'La durée attendue et la probabilité de tenir la date en découlent.'}</p></details>`}</div>`;
  }
  const taskFoot = id => { const t = App.task(id); return t ? `<span class="l">${ib('trash', 'Supprimer la tâche', `data-a="delTask" data-id="${id}"`)}</span><button class="btn sm" data-a="toKind" data-id="${id}">${t.type === 'jalon' ? 'Changer en tâche' : 'Changer en jalon'}</button><button class="btn sm" data-a="dupTask" data-id="${id}">Dupliquer</button>${U.view === 'gantt' || U.view === 'pert' ? '' : `<button class="btn sm" data-a="show" data-id="${id}">${ico('chart-gantt', 15)}Voir au Gantt</button>`}<button class="btn sm pri" data-a="closeDlg">Terminé</button>` : ''; };

  C.tf = e => {
    const id = e.dataset.id, t = App.task(id), v = e.value, put = o => App.patchTask(id, o); if (!t) return;
    switch (e.dataset.f) {
      case 'name': return v.trim() ? put({ name: v.trim().replace(/\s+/g, ' ').slice(0, 200) }) : App.render();
      case 'lead': return put({ lead: v.trim().slice(0, 60) });
      case 'g': return put({ g: v, o: App.nextO(App.tasksOf(t.p).filter(x => x.g === v)) });
      case 'start': if (!okd(v)) return App.render(); App.moveTo(id, int(v)); return App.dayOff(id, int(v));
      case 'end': if (okd(v)) App.endAt(id, int(v)); return App.render();
      case 'dur': return C.dur(e);
      case 'due': return !v || okd(v) ? put({ due: v || undefined }) : App.render();
      default: {
        const x = Core.typed(t, v)?.dur, n = { eo: t.eo, em: t.em, ep: t.ep, [e.dataset.f]: x };
        if ((n.eo && n.em && n.eo > n.em) || (n.em && n.ep && n.em > n.ep) || (n.eo && n.ep && n.eo > n.ep)) toast('Respectez l’ordre : optimiste, probable, pessimiste.');
        return put(n);
      }
    }
  };
  C.addPred = e => { if (e.value) App.link(e.value, e.dataset.id); App.render(); };
  C.addSucc = e => { if (e.value) App.link(e.dataset.id, e.value); App.render(); };
  A.blk = b => { const t = App.task(b.dataset.id); App.patchTask(t.id, { blocked: !t.blocked, upd: today() }); if (!t.blocked) { App.render(); $('#d-note')?.focus(); toast('Notez la raison du blocage : elle s’affichera à l’accueil.'); } };

  /* ---------- Groupe et projet ---------- */
  function group(id) {
    const g = App.group(id); if (!g) return null;
    const p = App.project(g.p), l = App.tasksOf(g.p).filter(t => t.g === id), pl = App.planOf(g.p), r = Core.progress(l, pl), ms = l.map(t => pl.map[t.id]), gs = App.groupsOf(g.p), k = gs.findIndex(x => x.id === id);
    return `<div class="fi h-${p.hue}"><textarea class="auto t2" rows="1" id="g-name" data-c="name" data-k="group" data-id="${id}" aria-label="Nom du groupe">${esc(g.name)}</textarea>
      <p class="mut">${ms.length ? `Du ${D.short(Math.min(...ms.map(m => m.s)))} au ${D.full(Math.max(...ms.map(m => m.e)))}, ${r.real} % réalisé, ${r.done} sur ${r.n} terminées` : 'Aucune tâche dans ce groupe'}</p>
      <div class="row"><button class="btn sm" id="gu" data-a="mvGroup" data-id="${id}" data-v="-1" ${k ? '' : 'disabled'}>${ico('arrow-up', 15)}Monter</button><button class="btn sm" id="gd" data-a="mvGroup" data-id="${id}" data-v="1" ${k < gs.length - 1 ? '' : 'disabled'}>${ico('arrow-down', 15)}Descendre</button></div>${notes('group', g)}</div>`;
  }
  const hues = (name, val, attr = '') => `<div class="hues" role="radiogroup" aria-label="Couleur du projet">${Object.entries(Couleurs.HUES).map(([k, h]) => `<label class="h-${k}" title="${h.n}"><input type="radio" name="${name}" value="${k}" ${k === val ? 'checked' : ''} ${attr}><i class="c1"></i><i class="c2"></i><i class="c3"></i><span class="vh">${h.n}</span></label>`).join('')}</div>`;
  function projet(id) {
    const p = App.project(id); if (!p) return null; const g = n => `data-c="pf" data-f="${n}" data-id="${id}"`, k = App.projects().indexOf(p), n = App.projects().length, dr = App.drift(p);
    return `<div class="fi h-${p.hue}"><textarea class="auto t2" rows="1" id="p-name" data-c="name" data-k="project" data-id="${id}" aria-label="Nom du projet">${esc(p.name)}</textarea>
      <p class="mut">${App.ending(p)}</p>
      <div class="fd"><span>Couleur</span>${hues('p-hue', p.hue, g('hue'))}<small>Trois nuances, de la plus douce à la plus soutenue, selon la criticité de chaque tâche.</small></div>
      ${field('Objectif du projet', `<textarea class="auto" rows="2" id="p-desc" data-long ${g('desc')} placeholder="En une phrase, le résultat attendu">${esc(p.desc)}</textarea>`)}
      <div class="cols2"><div class="two">${field('Référence', `<input id="p-code" value="${esc(p.code)}" ${g('code')} autocomplete="off">`)}${field('Pilote', `<input id="p-lead" list="people" value="${esc(p.lead)}" ${g('lead')} autocomplete="off">`)}</div>
        <div class="two">${field('Début', `<input type="date" id="p-start" value="${p.start}" ${g('start')}>`)}${field('Fin visée', `<input type="date" id="p-target" value="${p.target || ''}" ${g('target')}>`)}</div></div>
      <section><h3>Calendrier</h3><div class="cols2">${field('Semaine de travail', `<select id="p-days" ${g('days')}>${[5, 6, 7].map(x => `<option value="${x}" ${x === (p.days || 5) ? 'selected' : ''}>${x === 7 ? '7 jours sur 7' : x === 6 ? 'Lundi à samedi' : 'Lundi à vendredi'}</option>`).join('')}</select>`)}${tog('p-hol', p.hol !== false, 'hol', 'Jours fériés français chômés', '', `data-id="${id}"`)}</div></section>
      <section><h3>Planning de référence</h3><p class="mut">${p.base ? `Dates figées le ${D.full(int(p.base.d))}. ${dr > 0 ? `La fin a glissé de ${plural(dr, 'jour')} depuis.` : dr < 0 ? `La fin a avancé de ${plural(-dr, 'jour')} depuis.` : 'La fin n’a pas bougé depuis.'}` : 'Figez les dates du jour pour voir ensuite chaque glissement sur le Gantt.'}</p>
        <div class="row"><button class="btn sm" data-a="freeze" data-id="${id}">${ico('flag', 15)}${p.base ? 'Figer à nouveau' : 'Figer les dates du jour'}</button>${p.base ? `<button class="btn sm gho" data-a="unfreeze" data-id="${id}">Retirer la référence</button>` : ''}</div></section>
      ${notes('project', p)}
      ${n > 1 ? `<section><h3>Ordre dans le menu</h3><div class="row"><button class="btn sm" id="pl" data-a="mvProject" data-id="${id}" data-v="-1" ${k ? '' : 'disabled'}>${ico('arrow-up', 15)}Monter</button><button class="btn sm" id="pr" data-a="mvProject" data-id="${id}" data-v="1" ${k < n - 1 ? '' : 'disabled'}>${ico('arrow-down', 15)}Descendre</button></div></section>` : ''}</div>`;
  }
  C.pf = e => {
    const p = App.project(e.dataset.id), k = e.dataset.f, v = e.value;
    if (k === 'start') {
      if (!okd(v)) return App.render(); const d = int(v) - int(p.start), pl = App.planOf(p.id), held = App.tasksOf(p.id).filter(t => t.start && !pl.map[t.id].by);
      Store.commit(s => { s.patch('projects/' + p.id, { start: v }); held.forEach(t => s.patch('tasks/' + t.id, { start: iso(int(t.start) + d) })); });
      return toast(held.length ? `Projet décalé, avec ${plural(held.length, 'date fixée', 'dates fixées')} à la main` : 'Projet décalé', true);
    }
    if (k === 'target' && v && !okd(v)) return App.render();
    Store.commit(s => s.patch('projects/' + p.id, { [k]: k === 'days' ? +v : k === 'target' ? v || undefined : v.trim().slice(0, 600) }));
  };
  Object.assign(A, {
    hol: b => Store.commit(s => s.patch('projects/' + b.dataset.id, { hol: App.project(b.dataset.id).hol === false })),
    freeze: b => { App.freeze(b.dataset.id); toast('Référence figée. Le Gantt montrera les écarts.', true); },
    unfreeze: b => { Store.commit(s => s.patch('projects/' + b.dataset.id, { base: undefined })); toast('Référence retirée', true); }
  });

  /* ---------- Ouvrir une fiche ---------- */
  const LABEL = { task: id => App.task(id)?.type === 'jalon' ? 'Jalon' : 'Tâche', group: () => 'Groupe', project: () => 'Projet' };
  function open(k, id, at) {
    const kind = { task, group, project: projet }[k]; if (!Store.get(PATH[k] + id)) return;
    openDlg({
      key: 'fiche', again: () => ['fiche', { k, id }], wide: true, over: UI.dlg?.key !== 'fiche', leave: keepNote, cls: 'fiche', html: () => kind(id), title: () => `<span class="ftl h-${App.project(k === 'project' ? id : Store.get(PATH[k] + id)?.p)?.hue}"><i class="dot"></i>${LABEL[k](id)}${k === 'project' ? '' : `<small>${esc(App.project(Store.get(PATH[k] + id)?.p)?.name)}</small>`}</span>`,
      foot: k === 'task' ? () => taskFoot(id) : k === 'group' ? () => { const g = App.group(id), n = g ? App.tasksOf(g.p).filter(t => t.g === id).length : 0; return `<button class="btn sm dan l" data-a="delGroup" data-id="${id}">${ico('trash', 15)}Supprimer${n ? ' avec ' + plural(n, 'tâche') : ''}</button><button class="btn sm pri" data-a="closeDlg">Terminé</button>`; } : () => `<button class="btn sm dan l" data-a="delProject" data-id="${id}">${ico('trash', 15)}Supprimer le projet</button><button class="btn sm" data-a="dupProject" data-id="${id}">Dupliquer</button><button class="btn sm pri" data-a="closeDlg">Terminé</button>`
    });
    if (at) { const s = $('#s-' + (at === 'note' ? 'notes' : at)); s?.scrollIntoView({ block: 'start' }); (at === 'note' ? $('#d-note') : $('select', s))?.focus({ preventScroll: true }); }
    else if (k === 'task') $('#dlg-x')?.focus({ preventScroll: true });
  }
  A.fiche = b => open(b.dataset.k, b.dataset.id, b.dataset.v);
  App.open = open; App.card = card; App.hues = hues;

  /* ---------- À vérifier : ce qui fragilise le planning, avec la correction à côté ---------- */
  const TITLE = { due: 'Échéances dépassées', late: 'En retard', start: 'À démarrer', early: 'Avant le début du projet', link: 'Tâches isolées', lead: 'Sans pilote', crit: 'Criticité à revoir', stone: 'Groupes sans jalon', long: 'Tâches longues' };
  const FIX = { extend: 'Prolonger jusqu’à aujourd’hui', shift: 'Démarrer aujourd’hui', floor: 'Placer au début du projet', link: 'Relier à la précédente', crit: 'Passer en forte', stone: 'Ajouter un jalon' };
  A.check = b => { const id = b.dataset.id; openDlg({ again: () => ['check', { id }], wide: true, title: 'À vérifier', html: () => {
    const p = App.project(id); if (!p) return null; const l = Core.check(p, App.groupsOf(id), App.tasksOf(id), App.planOf(id));
    return `<div class="h-${p.hue}">${l.length ? '' : UI.blank('Rien à signaler', 'Les tâches sont reliées, pilotées et dans les délais.')}
      ${Object.keys(TITLE).map(k => { const x = l.filter(y => y.k === k); return x.length ? `<section class="chs"><h3>${TITLE[k]}<small>${x.length}</small></h3>${x.map(y => `<div class="chk" data-key="${y.id}"><span><button class="lk0" data-a="fiche" data-k="${k === 'stone' ? 'group' : 'task'}" data-id="${y.id}">${esc(y.name)}</button><small>${esc(y.msg)}</small></span>${y.fix === 'lead' ? `<input id="cl-${y.id}" list="people" placeholder="Nommer un pilote" data-c="lead" data-id="${y.id}" aria-label="Pilote de ${esc(y.name)}" autocomplete="off">` : y.fix && !(y.fix === 'extend' && App.task(y.id)?.type === 'jalon') ? `<button class="btn sm" data-a="fix" data-v="${y.fix}" data-id="${y.id}">${FIX[y.fix]}</button>` : ''}</div>`).join('')}</section>` : ''; }).join('')}</div>`; } }); };
  A.fix = b => {
    const id = b.dataset.id, t = App.task(id), v = b.dataset.v, now = App.now();
    if (v === 'extend') App.endAt(id, now);
    if (v === 'shift') App.moveTo(id, now);
    if (v === 'floor') App.moveTo(id, int(App.project(t.p).start));
    if (v === 'crit') App.patchTask(id, { crit: 3 });
    if (v === 'link') { const l = App.tasksOf(t.p), k = l.findIndex(x => x.id === id); if (k > 0) App.link(l[k - 1].id, id); else if (l[1]) App.link(id, l[1].id); }
    if (v === 'stone') { const g = App.group(id), l = App.tasksOf(g.p).filter(x => x.g === id), end = l.filter(x => !l.some(y => (y.deps || []).some(d => d.id === x.id))); App.addTask(g.p, id, { name: g.name + ' : terminé', type: 'jalon' }, { deps: end.map(x => ({ id: x.id, type: 'FS', lag: 0 })) }); }
    toast('Corrigé', true);
  };

  /* ---------- Estimations à trois points de tout le projet, et probabilité de tenir une date ---------- */
  A.risk = b => { const id = b.dataset.id; openDlg({ again: () => ['risk', { id }], wide: true, title: 'Tenir la date', html: () => {
    const p = App.project(id); if (!p) return null; const pl = App.planOf(id), T = App.tasksOf(id), r = Core.risk(T, pl), day = p.target ? int(p.target) : pl.e, c = Math.round(100 * Core.chance(r, pl, day));
    const l = T.filter(t => t.type !== 'jalon' && !Core.done(t)).sort((a, x) => pl.map[a.id].slack - pl.map[x.id].slack || pl.map[a.id].s - pl.map[x.id].s);
    return `<div class="fi h-${p.hue}"><div class="risk">${r.n ? `<p class="big1">${c} %</p><p>de chances de finir au plus tard le <b>${D.day(day)}</b>${p.target ? ', la fin visée' : ', la fin du planning'}.<br><span class="mut">Il y a 9 chances sur 10 de finir avant le ${D.day(pl.cal.toDay(Math.ceil(r.mean + 1.2816 * r.sd) - 1))}.</span></p>` : '<p>Donnez trois durées aux tâches critiques : la meilleure, la probable, la pire. La probabilité de tenir la date s’affichera ici.</p>'}</div>
      ${field('Fin visée', `<input type="date" id="rk-target" value="${p.target || ''}" data-c="pf" data-f="target" data-id="${id}">`, 'Sans date, le calcul porte sur la fin du planning.', 'nar')}
      <h3>Durées, dans l’unité de chaque tâche</h3><p class="mut">Commencez par le chemin critique : lui seul fait bouger la date de fin.</p>
      ${l.map(t => { const m = pl.map[t.id]; return `<section class="es" data-key="${t.id}"><p><b>${esc(t.name)}</b><small>${m.crit ? '<span class="bad">Critique</span>' : `${plural(m.slack, 'jour')} de marge`}, durée retenue ${App.durText(t, m.d)}${App.en(t)}${useTe(t, m)}</small></p><div class="three">${est(t)}</div></section>`; }).join('')}</div>`; } }); };

  /* ---------- Actions des fiches ---------- */
  Object.assign(A, {
    useTe: b => { const t = App.task(b.dataset.id); App.patchTask(t.id, { dur: Core.toDays(t, mean(t)) }); },
    toKind: b => { const t = App.task(b.dataset.id); App.patchTask(t.id, t.type === 'jalon' ? { type: 'tache', dur: 5 } : { type: 'jalon', dur: 0, eq: undefined, u: undefined, ha: undefined, prog: Core.done(t) ? 100 : 0 }); },
    dupTask: b => { const t = App.task(b.dataset.id), id = Store.uid(), l = App.tasksOf(t.p).filter(x => x.g === t.g), n = l[l.indexOf(t) + 1]; Store.commit(s => s.put('tasks/' + id, { ...t, id, name: t.name + ' (copie)', o: n ? (t.o + n.o) / 2 : t.o + 1, prog: 0, fin: undefined, upd: undefined, blocked: false, notes: [], px: undefined, py: undefined })); open('task', id); },
    delTask: b => { const n = App.task(b.dataset.id).name; App.dropTasks([b.dataset.id]); closePop(); if (UI.dlg?.key === 'fiche') closeDlg(); toast(`« ${n} » supprimée`, true); },
    delGroup: b => { const g = App.group(b.dataset.id), ids = App.tasksOf(g.p).filter(t => t.g === g.id).map(t => t.id); if (UI.dlg?.key === 'fiche') closeDlg(); Store.commit(s => { s.del('groups/' + g.id); App.dropTasks(ids); }); toast(`« ${g.name} » supprimé`, true); },
    mvGroup: b => { const g = App.group(b.dataset.id), n = [...App.groupsOf(g.p)], k = n.indexOf(g); n.splice(k, 1); n.splice(k + +b.dataset.v, 0, g); Store.commit(s => n.forEach((x, i) => { if (x.o !== i + 1) s.patch('groups/' + x.id, { o: i + 1 }); })); },
    mvProject: b => { const l = [...App.projects()], k = l.findIndex(x => x.id === b.dataset.id), [p] = l.splice(k, 1); l.splice(k + +b.dataset.v, 0, p); Store.commit(s => l.forEach((x, i) => { if (x.o !== i + 1) s.patch('projects/' + x.id, { o: i + 1 }); })); },
    delProject: b => { const p = App.project(b.dataset.id); closeDlg(true); App.dropProject([p.id]); App.go({ pid: 'all', view: 'accueil' }); toast(`« ${p.name} » supprimé`, true); },
    dupProject: b => {
      const p = App.project(b.dataset.id), id = Store.uid(), map = {}, nid = x => map[x] ??= Store.uid();
      Store.commit(s => {
        s.put('projects/' + id, { ...p, id, demo: undefined, base: undefined, name: p.name + ' (copie)', o: App.nextO(App.projects()) });
        App.groupsOf(p.id).forEach(g => s.put('groups/' + nid(g.id), { ...g, id: nid(g.id), p: id }));
        App.tasksOf(p.id).forEach(t => s.put('tasks/' + nid(t.id), { ...t, id: nid(t.id), p: id, g: nid(t.g), prog: 0, fin: undefined, blocked: false, upd: undefined, deps: (t.deps || []).map(l => ({ ...l, id: nid(l.id) })) }));
      });
      App.go({ pid: id, view: 'gantt' }); open('project', id); toast('Projet dupliqué, avancement remis à zéro', true);
    },
    show: b => { const t = App.task(b.dataset.id); closeDlg(true); U.shut[t.g] = U.shut['p' + t.p] = false; App.go({ pid: App.cur() ? t.p : U.pid, view: 'gantt', sel: t.id }); App.reveal?.(t.id); }
  });
}
