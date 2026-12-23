/* Thèmes et réglages. */
{
  const { esc, ico, seg, tog, field, kbd, toast } = UI, { U, P, Views, A, C } = App;

  /* Vignette d'un thème : la page en miniature, avec trois projets et leurs nuances */
  function thumb(id) {
    const { v, hues } = Couleurs.theme(id), b = (h, l, r) => `<span style="margin-left:${l}%;margin-right:${r}%">${[1, 2, 3].map(i => `<i style="background:${hues[h][i]}"></i>`).join('')}</span>`;
    return `<span class="th" aria-hidden="true" style="background:${v.canvas};color:${v.ink}"><span class="th1" style="border-color:${v.line}"><i style="background:${v.panel}"></i><i style="background:${v.line}"></i><i style="background:${v.line}"></i></span>
      <span class="th2"><em style="color:${v['accent-ink']}">Aa</em><span class="th3" style="background:${v.panel}"><i style="background:${v['panel-muted']}"></i><i style="background:${v['panel-line']}"></i></span><span class="th4" style="background:${v.card};border-color:${v.line}">${b('bleu', 0, 34)}${b('vert', 22, 16)}${b('orange', 40, 0)}</span></span></span>`;
  }
  Views.themes = {
    free: 1,
    html() {
      const l = Couleurs.PALETTES.filter(p => U.pal === 'tous' || p.dark === (U.pal === 'sombres')), night = Couleurs.night() && P.night;
      return `${App.header({ title: 'Thèmes', scoped: false, meta: '<span>Les couleurs de chaque projet s’adaptent au thème choisi.</span>', acts: seg('pal', [['tous', 'Tous'], ['clairs', 'Clairs'], ['sombres', 'Sombres']], U.pal, 'pal', 'Afficher') })}
        <ul class="ths">${l.map(p => `<li data-key="${p.id}"><button class="thc" id="th-${p.id}" data-a="theme" data-id="${p.id}" aria-pressed="${P.theme === p.id}">${thumb(p.id)}<span class="thn">${esc(p.name)}${P.theme === p.id ? ico('check', 16) : ''}</span></button></li>`).join('')}</ul>
        <section class="card night"><div>${tog('night', P.night, 'night', 'Changer de thème la nuit', night ? 'Votre appareil est en mode sombre : c’est ce thème qui s’affiche en ce moment.' : 'Quand votre appareil passe en mode sombre, la page prend le thème choisi ici.')}</div>
          ${P.night ? `<div class="chips" role="group" aria-label="Thème de nuit">${Couleurs.PALETTES.filter(p => p.dark).map(p => `<button class="chip" id="nt-${p.id}" data-a="nightTheme" data-id="${p.id}" aria-pressed="${P.night === p.id}"><i style="background:${p.canvas};box-shadow:inset 0 0 0 3px ${p.accent}"></i>${esc(p.name)}</button>`).join('')}</div>` : ''}</section>`;
    }
  };
  Object.assign(A, {
    pal: b => { U.pal = b.dataset.v; App.render(); },
    theme: b => { const p = Couleurs.palette(b.dataset.id); App.setPrefs({ theme: p.id, ...(Couleurs.night() && P.night ? { night: p.dark ? p.id : null } : {}) }); }, // en mode sombre, le choix s'applique tout de suite
    night: () => App.setPrefs({ night: P.night ? null : 'foret' }), nightTheme: b => App.setPrefs({ night: b.dataset.id })
  });

  const KEYS = [['1 à 6', 'Passer d’un outil à l’autre'], ['/', 'Rechercher une tâche, un projet, une action'], ['n', 'Nouvelle tâche'], ['p', 'Faire le point : revue des tâches du moment'], ['r', 'Compte rendu'], ['Ctrl Z', 'Annuler'], ['Ctrl Y', 'Rétablir'], ['Alt ↑ ↓', 'Déplacer une tâche dans la liste'], ['c', 'Gantt et PERT : chemin critique'], ['t', 'Gantt : revenir à aujourd’hui'], ['← →', 'Gantt : décaler la barre sélectionnée d’un jour'], ['Maj ← →', 'Gantt : allonger ou raccourcir la barre'], ['+ −', 'Gantt et PERT : zoom']];
  Views.reglages = {
    free: 1,
    html() {
      const demo = App.projects().some(p => p.demo), n = App.projects().length;
      return `${App.header({ title: 'Réglages', scoped: false })}<div class="sets"><div>
        <section class="card"><h2>Vous</h2><div class="two">${field('Prénom', `<input id="s-name" value="${esc(P.name)}" data-c="pref" data-f="name" maxlength="40" autocomplete="given-name">`, 'Pour l’accueil.')}
          ${field('Votre nom de pilote', `<input id="s-me" list="people" value="${esc(P.me)}" data-c="pref" data-f="me" maxlength="60" autocomplete="off">`, 'Proposé d’office dans vos nouveaux projets.')}</div></section>
        <section class="card"><h2>Saisie</h2>${tog('s-chain', U.chain, 'chain', 'Enchaîner les nouvelles tâches', 'Une tâche ajoutée au bas d’un groupe se relie à la précédente.')}</section>
        <section class="card"><h2>Durées en heures</h2><div class="fd"><span>Journée de travail, par équipe</span>${seg('s-hpd', [[7, '7 h'], [8, '8 h']], Core.HPD, 'hpd', 'Heures de travail par jour et par équipe', 'wide')}<small>En 2×8 elle compte ${2 * Core.HPD} h, en 3×8 ${3 * Core.HPD} h. Changer ne touche pas aux heures saisies : le nombre de jours s’ajuste, sauf pour les tâches terminées.</small></div></section>${typeof Compte === 'undefined' ? '' : Compte.card()}</div>
        <section class="card"><h2>Données</h2><p class="mut">${Store.mode === 'db' ? 'Vos projets sont enregistrés avec cette page, au fil de vos modifications.' : typeof Compte !== 'undefined' && Compte.on() ? 'Vos projets sont gardés dans ce navigateur et dans votre compte. Une sauvegarde reste utile avant un grand changement.' : 'Vos projets sont gardés dans ce navigateur, sur cet appareil. Pensez à faire des sauvegardes.'}</p>
          <div class="row"><button class="btn" data-a="saveJson" ${n ? '' : 'disabled'}>${ico('download', 16)}Sauvegarder tout</button><button class="btn" data-a="openFile">${ico('upload', 16)}Reprendre une sauvegarde</button><button class="btn" data-a="saveCsv" ${n ? '' : 'disabled'}>${ico('file-spreadsheet', 16)}Exporter vers Excel</button></div>
          <p class="mut">L’export vers Excel suit le projet affiché, ou tous s’ils le sont. ${demo ? '<button class="lk" data-a="dropDemo">Retirer les projets d’exemple</button>' : '<button class="lk" data-a="demo">Ajouter les projets d’exemple</button>'}</p></section>
        <section class="card"><h2>Raccourcis clavier</h2><dl class="keys">${KEYS.map(([k, t]) => `<div><dt>${k.split(' ').map(x => x === 'à' ? 'à' : kbd(x)).join(' ')}</dt><dd>${t}</dd></div>`).join('')}</dl></section></div>`;
    }
  };
  C.pref = e => App.setPrefs({ [e.dataset.f]: e.value.trim() });
  A.chain = () => { U.chain = !U.chain; App.render(); };
  A.hpd = b => { const h = +b.dataset.v; if (h === Core.HPD || Store.ro) return; App.setDay(h); toast(`Journée de ${h} h`, true); };
}
