/* Ishikawa 5M : l'arête de poisson se remplit directement sur le dessin.
   Dessous, la liste des causes à vérifier, à creuser avec les 5 pourquoi et à traiter dans le planning. */
{
  const { $, esc, D, ico, ring, plural, seg, toast, openPop, closePop, FONT } = UI, { U, Views, A, C, S, ST } = App;
  const M5 = [
    { k: 'matiere', n: 'Matière', top: 1, h: 'Ce qui entre dans le procédé', ex: ['Lot ou fournisseur changé', 'Dureté hors plage', 'Cotes du brut variables', 'Pièces oxydées au stockage', 'Références mélangées'] },
    { k: 'materiel', n: 'Matériel', top: 1, h: 'Machines, outillages, moyens de contrôle', ex: ['Outil usé', 'Machine déréglée', 'Bridage instable', 'Moyen de contrôle non étalonné', 'Maintenance en retard'] },
    { k: 'methode', n: 'Méthode', top: 1, h: 'Gammes, consignes, façon de contrôler', ex: ['Gamme absente ou imprécise', 'Conditions de coupe inadaptées', 'Contrôle trop tardif', 'Ordre des opérations', 'Fiche de poste dépassée'] },
    { k: 'main', n: 'Main-d’œuvre', h: 'Les personnes et leur organisation', ex: ['Formation incomplète', 'Consigne mal comprise', 'Relève d’équipe', 'Remplacement de dernière minute', 'Geste difficile à répéter'] },
    { k: 'milieu', n: 'Milieu', h: 'L’environnement du poste', ex: ['Température de l’atelier', 'Vibrations d’une machine voisine', 'Éclairage insuffisant', 'Poussière ou copeaux', 'Poste encombré'] }];
  const STATE = { '': 'À vérifier', oui: 'Confirmée', non: 'Écartée' }, fam = k => M5.find(m => m.k === k) || M5[0];
  const all = p => Store.list('fish').filter(f => f.p === p).sort((a, b) => (a.o || 0) - (b.o || 0)), cur = () => { const l = all(U.pid); return l.find(f => f.id === U.fish[U.pid]) || l[0]; };
  const put = (f, causes) => Store.commit(s => s.patch('fish/' + f.id, { causes })), one = id => cur()?.causes.find(c => c.id === id), edit = (id, part) => { const f = cur(); put(f, f.causes.map(c => c.id === id ? { ...c, ...part } : c)); };
  const whysOf = id => Store.list('whys').find(w => w.from === id);

  /* Plusieurs analyses dans un projet : une pastille par sujet */
  App.sheets = (l, now, name, act) => l.length > 1 ? `<div class="chips shs" role="group" aria-label="Analyse affichée">${l.map(x => `<button class="chip" id="sh-${x.id}" data-a="${act}" data-id="${x.id}" aria-pressed="${x === now}" title="${esc(name(x))}"><span>${esc(name(x)) || 'Sans titre'}</span></button>`).join('')}</div>` : '';

  /* ---------- Dessin ---------- */
  const ctx = document.createElement('canvas').getContext('2d');
  function lines(t, w, font) { ctx.font = font; const o = []; let l = ''; t.replace(/ (?=[%?!:;»°])/g, '\u00a0').split(/ +/).forEach(x => { const n = l ? l + ' ' + x : x; if (ctx.measureText(n).width > w && l) { o.push(l); l = x; } else l = n; }); o.push(l); return o; }
  App.lines = lines;
  /* Les arêtes penchent : plus un texte prend de lignes, moins il reste de place avant l'arête */
  const lean = (k, t, w, font, deep = 0, step = 18) => { let l; for (let n = 1; n < 12; n++) { l = lines(t, w - k * (deep + n * step + 5), font); if (l.length <= n) break; } return l; };
  /* Tête du poisson : le corps le plus grand qui tient, ligne par ligne, dans la courbe */
  const inset = HW => HW < 200 ? 28 : 34;
  function headText(t, HW) {
    const words = t.replace(/ (?=[%?!:;»°)])/g, '\u00a0').replace(/([Ø(«]) /g, '$1\u00a0').split(/ +/);
    for (const z of [22, 20, 18, 16.5, 15]) for (let n = 1; n <= 10; n++) {
      const lh = z * 1.2, hh = Math.max(88, n * lh / 2 + 44); if (hh > 150 && z > 15) break; ctx.font = `600 ${z}px ${FONT}`;
      const right = y => { let x = HW; for (let i = 0; i <= 40; i++) { const u = i / 40, v = 1 - u, by = -hh * v * v * v - 3 * hh * u * v * v - 3 * hh * .66 * u * u * v - 10 * u * u * u; if (-by <= Math.abs(y)) { x = 3 * HW * .475 * u * v * v + 3 * HW * .814 * u * u * v + (HW - 6) * u * u * u; break; } } return x; };
      const o = []; let k = 0; for (let i = 0; i < n && k < words.length; i++) { const y = (i - (n - 1) / 2) * lh, w = Math.min(right(y - z * .5), right(y + z * .5)) - inset(HW) - (HW < 200 ? 14 : 20); let l = ''; while (k < words.length && ctx.measureText(l ? l + ' ' + words[k] : words[k]).width <= w) l = l ? l + ' ' + words[k++] : words[k++]; if (!l) break; o.push(l); }
      if (k === words.length && o.length === n) return { z, lh, hh, head: o };
    }
    const o = lines(t, HW - 84, `600 15px ${FONT}`); if (o.length > 10) o.splice(9, 99, o[9] + '…'); return { z: 15, lh: 18, hh: o.length * 9 + 50, head: o };
  }
  /* W : largeur réelle ; K : couleurs fixes pour l'export en image, sinon celles du thème */
  function draw(f, W, K, hue) {
    const live = !K, q = K?.hue(hue), c = n => !K ? `var(--${n})` : { h1: q[1], h2: q[2], h3: q[3], o3: q.on3, hl: q.line, hs: q.soft, hi: q.ink }[n] || K.v[n], o = [];
    let TILT = W < 820 ? .16 : .24; const slim = W < 820, HW = slim ? 172 : 236, HX = W - HW, X0 = slim ? 32 : 46, COL = (HX - X0 - 6) / 3, L = COL - (slim ? 32 : 40), u = X0 / 46, F1 = '500 14.5px ' + FONT, F2 = '400 13.5px ' + FONT, now = App.now();
    const mk = () => M5.map(m => { const l = f.causes.filter(x => x.m === m.k && !x.up).map(x => { const F = x.st === 'oui' ? '600 14.5px ' + FONT : F1, t = m.top ? lean(TILT, x.t || 'À préciser', L - 10, F) : lines(x.t || 'À préciser', L - 12, F); let deep = 3; const subs = f.causes.filter(y => y.up === x.id).map(y => { const F3 = y.st === 'oui' ? '600 13.5px ' + FONT : F2, t = m.top ? lines(y.t || 'À préciser', L - 34, F3) : lean(TILT, y.t || 'À préciser', L - 32, F3, deep, 17); deep += t.length * 17 + 5; return { c: y, t }; }); return { c: x, t, subs, h1: t.length * 18 + 5, h: t.length * 18 + 18 + subs.reduce((s, y) => s + y.t.length * 17 + 5, 0) }; }); return { m, l, h: l.reduce((s, b) => s + b.h, 0) }; });
    let blocks = mk(); const size = top => Math.max(168, ...blocks.filter(b => !!b.m.top === top).map(b => b.h + 58)), far = (X0 + COL - L - 5) / (size(true) - 40); if (far < TILT) { TILT = far; blocks = mk(); } // arêtes hautes : elles se redressent pour que rien ne sorte à gauche
    const up = size(true), dn = size(false), Y = up + 44, H = up + dn + 88;
    const txt = f.effect || 'Effet à décrire', { z, lh, hh, head } = headText(txt, HW);
    o.push(`<path transform="translate(0 ${Y}) scale(${u.toFixed(2)})" d="M42 0C32 -14 16 -36 6 -46C20 -18 20 18 6 46C16 36 32 14 42 0Z" fill="${c('h3')}"/><path d="M${X0 - 6} ${Y - 1.5}L${HX + 20} ${Y - 5}V${Y + 5}L${X0 - 6} ${Y + 1.5}Z" fill="${c('h3')}"/>`);
    blocks.forEach((b, i) => {
      const T = !!b.m.top, S1 = T ? up : dn, bx = T ? X0 + COL * (i + 1) : X0 + COL * (i - 3 + 1) + COL / 2, dx = S1 * TILT, sg = T ? -1 : 1, yo = Y + sg * S1, at = y => bx - dx * Math.abs(y - Y) / S1;
      o.push(`<path d="M${bx.toFixed(1)} ${Y}L${(bx - dx).toFixed(1)} ${yo}" stroke="${c('h3')}" stroke-width="4" stroke-linecap="round" fill="none"/>`);
      ctx.font = '600 16px ' + FONT; const tw = ctx.measureText(b.m.n).width, lw = tw + (live ? 58 : 34), x0 = bx - dx - lw / 2, y0 = T ? yo - 36 : yo;
      o.push(`<g ${live ? `class="fm" id="fm-${b.m.k}" data-a="addCause" data-m="${b.m.k}" tabindex="0" role="button" aria-label="Ajouter une cause, ${b.m.n}"` : ''}><rect x="${x0.toFixed(1)}" y="${y0}" width="${lw.toFixed(1)}" height="36" rx="18" fill="${c('h3')}"/><text x="${(x0 + 17).toFixed(1)}" y="${y0 + 23.5}" style="font:600 16px ${FONT}" fill="${c('o3')}">${b.m.n}</text>${live ? `<path class="pls" d="M${(x0 + tw + 28).toFixed(1)} ${y0 + 18}h13m-6.5 -6.5v13" stroke="${c('o3')}" stroke-width="2" stroke-linecap="round"/>` : ''}</g>`);
      let y = T ? yo + 18 : Y + 22;
      b.l.forEach(k => {
        const ty = y + k.h1, x2 = at(ty), x1 = x2 - L, ok = k.c.st === 'oui', no = k.c.st === 'non', t = k.c.task && App.task(k.c.task), v = t ? t.prog || 0 : 0;
        const say = (x, tl, tx, ty0, z, st) => `<g ${live ? `class="cs" id="cs-${x.id}" data-a="cause" data-id="${x.id}" tabindex="0" role="button" aria-label="${esc(x.t)}, ${STATE[x.st || ''].toLowerCase()}"` : ''}>${live ? `<rect class="cz1" x="${(tx - 6).toFixed(1)}" y="${ty0 - z - 1}" width="${(L - (tx - x1) + 4).toFixed(1)}" height="${tl.length * (z + 3.5) + 4}" rx="6"/>` : ''}${tl.map((s, j) => `<text x="${tx.toFixed(1)}" y="${ty0 + j * (z + 3.5)}" style="font:${x.st === 'oui' ? 600 : st} ${z}px ${FONT}" fill="${c(x.st === 'non' ? 'muted' : 'ink')}" ${x.st === 'non' ? 'text-decoration="line-through"' : ''}>${esc(s)}</text>`).join('')}</g>`;
        o.push(`<path d="M${x1.toFixed(1)} ${ty}H${x2.toFixed(1)}" stroke="${c(ok ? 'h3' : no ? 'line-strong' : 'hl')}" stroke-width="${ok ? 3 : 1.5}" ${no ? 'stroke-dasharray="3 4"' : ''} stroke-linecap="round" fill="none"/>`, say(k.c, k.t, x1 + 2, y + 15, 14.5, 500));
        /* Au croisement : l'état, ou l'avancement de l'action corrective */
        if (t) { const R = 7.5, C1 = 2 * Math.PI * R; o.push(`<circle cx="${x2.toFixed(1)}" cy="${ty}" r="11" fill="${c('card')}"/><circle cx="${x2.toFixed(1)}" cy="${ty}" r="${R}" fill="none" stroke="${c('hs')}" stroke-width="5"/><circle cx="${x2.toFixed(1)}" cy="${ty}" r="${R}" fill="none" stroke="${c('h3')}" stroke-width="5" stroke-dasharray="${(C1 * v / 100).toFixed(1)} 99" transform="rotate(-90 ${x2.toFixed(1)} ${ty})"/>`); }
        else o.push(`<circle cx="${x2.toFixed(1)}" cy="${ty}" r="${ok ? 8 : 5}" fill="${c(ok ? 'h3' : 'card')}" stroke="${c(no ? 'line-strong' : 'h3')}" stroke-width="2"/>${ok ? `<path d="M${(x2 - 3.2).toFixed(1)} ${ty}l2.4 2.6 4.2 -5" stroke="${c('o3')}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : ''}`);
        let sy = ty + 3; k.subs.forEach(s => { o.push(`<path d="M${(x1 + 8).toFixed(1)} ${sy}V${sy + 9}Q${(x1 + 8).toFixed(1)} ${sy + 12} ${(x1 + 11).toFixed(1)} ${sy + 12}H${(x1 + 18).toFixed(1)}" fill="none" stroke="${c('hl')}" stroke-width="1.5"/>`, say(s.c, s.t, x1 + 24, sy + 16.5, 13.5, 400)); sy += s.t.length * 17 + 5; });
        y += k.h;
      });
      if (!b.l.length && live) { const my = Y + sg * S1 * .52, mx = at(my); o.push(`<g class="cs mt" data-a="addCause" data-m="${b.m.k}" tabindex="-1"><rect class="cz1" x="${(mx - 158).toFixed(1)}" y="${my - 17}" width="148" height="26" rx="6"/><path d="M${(mx - L * .9).toFixed(1)} ${my + 13}H${mx.toFixed(1)}" stroke="${c('line-strong')}" stroke-dasharray="3 5" stroke-width="1.5"/><text x="${(mx - 16).toFixed(1)}" y="${my + 1}" text-anchor="end" style="font:400 14px ${FONT}" fill="${c('muted')}">Ajouter une cause</text></g>`); }
    });
    o.push(`<g ${live ? 'class="fh" id="fh" data-a="effect" tabindex="0" role="button" aria-label="Modifier l’effet observé"' : ''}><path d="M${HX} ${Y - hh}C${HX + HW * .475} ${Y - hh} ${HX + HW * .814} ${Y - hh * .66} ${W - 6} ${Y - 10}Q${W} ${Y} ${W - 6} ${Y + 10}C${HX + HW * .814} ${Y + hh * .66} ${HX + HW * .475} ${Y + hh} ${HX} ${Y + hh}C${HX + 22} ${Y + hh * .45} ${HX + 22} ${Y - hh * .45} ${HX} ${Y - hh}Z" fill="${c('panel')}"/>${head.map((l, i) => `<text x="${HX + inset(HW)}" y="${(Y + z * .34 + (i - (head.length - 1) / 2) * lh).toFixed(1)}" style="font:600 ${z}px ${FONT}" fill="${c('panel-ink')}">${esc(l)}</text>`).join('')}</g>`);
    return { svg: o.join(''), W, H: Math.ceil(H) };
  }

  /* ---------- Page ---------- */
  function action(x, id, act) { // action corrective liée, ou bouton pour la créer
    const t = x.task && App.task(x.task); if (!t) return Store.ro ? '' : `<button class="btn sm" id="ac-${x.id}" data-a="${act}" data-id="${x.id}">${ico('list-plus', 16)}Créer une action</button>`; const m = App.at(t.id), st = Core.status(t, m);
    return `<button class="actn" id="ac-${x.id}" data-a="fiche" data-k="task" data-id="${t.id}">${ring(t.prog || 0, 22, 4)}<span><b>${esc(t.name)}</b><small class="${st === 'late' || st === 'blocked' ? 'bad' : ''}">${ST[st]}, ${st === 'done' ? '' : `fin le ${D.short(m.e)}, `}${esc(t.lead || 'sans pilote')}</small></span></button>`;
  }
  App.actionOf = action;
  function row(c, f) {
    const up = c.up && f.causes.find(x => x.id === c.up), w = whysOf(c.id), root = w?.nodes.filter(n => n.root && n.t)[0];
    return `<li class="cau" data-key="${c.id}"><div class="cn"><textarea class="auto" rows="1" id="ca-${c.id}" data-c="cause" data-id="${c.id}" aria-label="Cause">${esc(c.t)}</textarea><small>${fam(c.m).n}${up ? `, précise « ${esc(up.t)} »` : ''}${root ? `. Cause racine : ${esc(root.t)}` : ''}</small></div>
      ${seg('st-' + c.id, Object.entries(STATE), c.st || '', 'causeSt', 'État de la cause', 'st3', `data-id="${c.id}"`)}
      <div class="ca">${c.st === 'non' ? '' : `<button class="btn sm gho" id="wy-${c.id}" data-a="causeWhy" data-id="${c.id}">${ico('circle-question-mark', 16)}${w ? 'Voir les pourquoi' : '5 pourquoi'}</button>${c.st === 'oui' || c.task ? action(c, c.id, 'causeTask') : ''}`}</div></li>`;
  }
  /* Le dessin remplit la place offerte ; étroit, il se resserre avant d'avoir à défiler */
  const room = () => { const v = $('#view'), cs = getComputedStyle(v), a = Math.min(1408, v.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); return a >= 870 ? a - 50 : Math.max(660, Math.min(819, a - 26)); };
  Views.ishikawa = {
    html() {
      const p = App.cur(), l = all(p.id), f = cur(), W = room();
      const head = App.header({ title: 'Ishikawa', meta: f ? `<span>${plural(f.causes.length, 'cause')}, ${plural(f.causes.filter(c => c.st === 'oui').length, 'confirmée')}</span>` : '<span>Les causes possibles d’un effet, en cinq familles</span>', out: !!f, acts: f ? `<button class="btn pri" id="b-fnew" data-a="fishAdd">${ico('plus', 17)}Nouvel effet</button>` : '' });
      if (!f) { const d = draw({ effect: 'L’effet observé', causes: [] }, W); return `${head}<form class="card ask" data-s="fishNew"><label for="fi-e">Quel effet observez-vous ?</label><div><input id="fi-e" required data-free placeholder="12 % des alésages hors tolérance" autocomplete="off" maxlength="200"><button class="btn pri">Commencer</button></div></form><div class="card fbx ghost${W < 820 ? ' slim' : ''}" inert><svg width="${d.W}" height="${d.H}" viewBox="0 0 ${d.W} ${d.H}">${d.svg}</svg></div>`; }
      const d = draw(f, W), by = k => f.causes.filter(c => (c.st || '') === k);
      const fig = `<div class="card fbx sa${W < 820 ? ' slim' : ''}" id="fbx"><svg id="fish" width="${d.W}" height="${d.H}" viewBox="0 0 ${d.W} ${d.H}" role="group" aria-label="Diagramme d’Ishikawa">${d.svg}</svg></div>`;
      const list = f.causes.length ? [['', 'À vérifier', 'Sur le terrain, avec des mesures : la cause est-elle réelle ?'], ['oui', 'Confirmées', 'À creuser jusqu’à la racine, puis à traiter.'], ['non', 'Écartées', '']].map(([k, n, h]) => { const x = by(k); return x.length ? `<section class="card caus" data-key="cs${k}"><header><h2>${n}<small>${x.length}</small></h2>${h ? `<p class="mut">${h}</p>` : ''}</header><ul>${x.map(c => row(c, f)).join('')}</ul></section>` : ''; }).join('') : `<p class="tipl">${ico('lightbulb', 18)}<span>Cliquez sur une famille pour y ajouter des causes. Notez tout, sans trier : le tri vient ensuite, par la vérification.</span></p>`;
      return `${head}${App.sheets(l, f, x => x.effect, 'fishSel')}${fig}${list}`;
    }
  };

  /* ---------- Saisie ---------- */
  const add = (m, t, up = null) => { const f = cur(), id = Store.uid(), l = [...f.causes], c = { id, m, t, st: '', up }, k = up ? l.findLastIndex(x => x.id === up || x.up === up) : l.length - 1; l.splice(k + 1, 0, c); put(f, l); return id; };
  /* La bulle reste ouverte : on enchaîne les causes d'une même famille */
  A.addCause = b => { const k = b.dataset.m, m = fam(k); openPop(() => document.getElementById('fm-' + k), () => { const f = cur(); if (!f) return null; const has = new Set(f.causes.map(c => UI.norm(c.t))), l = m.ex.filter(x => !has.has(UI.norm(x))); return `<form class="pc" data-s="cause" data-m="${k}"><h3>${m.n}</h3><p class="mut">${m.h}</p><div class="ad"><input id="cn" data-free placeholder="Une cause possible" aria-label="Cause possible" autocomplete="off" maxlength="200"><button class="btn pri" aria-label="Ajouter la cause">${ico('plus', 18)}</button></div>${l.length ? `<p class="mut">Pistes fréquentes, à cliquer</p><div class="chips">${l.map(x => `<button type="button" class="chip" data-key="${esc(x)}" data-a="causeEx" data-m="${k}">${esc(x)}</button>`).join('')}</div>` : ''}</form>`; }, { again: () => ['addCause', { m: k }] }); };
  S.cause = f => { const i = $('#cn'), v = i.value.trim().replace(/\s+/g, ' '); if (!v) return i.focus(); i.value = ''; add(f.dataset.m, v); App.render(); $('#cn')?.focus(); };
  A.causeEx = b => { add(b.dataset.m, b.textContent); App.render(); $('#cn')?.focus(); };
  A.cause = b => { const id = b.dataset.id; openPop(() => document.getElementById('cs-' + id), () => {
    const c = one(id); if (!c) return null; const w = whysOf(id);
    return `<div class="pc"><textarea class="auto qn" rows="1" id="cp-t" data-c="cause" data-id="${id}" aria-label="Cause">${esc(c.t)}</textarea>${seg('cp', Object.entries(STATE), c.st || '', 'causeSt', 'État de la cause', 'wide', `data-id="${id}"`)}
      ${c.up ? '' : `<label class="fd"><span>Famille</span><select id="cp-m" data-c="causeM" data-id="${id}">${M5.map(m => `<option value="${m.k}" ${m.k === c.m ? 'selected' : ''}>${m.n}</option>`).join('')}</select></label>`}
      <div class="mn out">${c.up ? '' : `<button data-a="causeSub" data-id="${id}">${ico('corner-down-right')}Ajouter une précision</button>`}<button data-a="causeWhy" data-id="${id}">${ico('circle-question-mark')}${w ? 'Voir les 5 pourquoi' : 'Creuser avec les 5 pourquoi'}</button>${c.task && App.task(c.task) ? `<button data-a="fiche" data-k="task" data-id="${c.task}">${ico('list-checks')}Voir l’action corrective</button>` : `<button data-a="causeTask" data-id="${id}">${ico('list-plus')}Créer une action corrective</button>`}<button class="dan" data-a="causeDel" data-id="${id}">${ico('trash')}Supprimer</button></div></div>`;
  }, { focus: false }); };
  A.effect = () => openPop(() => $('#fh'), () => cur() ? `<div class="pc"><h3>Effet observé</h3><textarea class="auto" rows="2" id="fi-eff" data-c="effect" aria-label="Effet observé" autofocus maxlength="200">${esc(cur().effect)}</textarea><p class="mut">Un fait mesurable, avec un chiffre et un lieu si possible.</p><div class="row"><button class="btn sm dan" data-a="fishDel">${ico('trash', 15)}Supprimer cet Ishikawa</button></div></div>` : null, { right: true });
  const newFish = effect => { const id = Store.uid(); Store.commit(s => s.put('fish/' + id, { id, p: U.pid, o: App.nextO(all(U.pid)), effect, causes: [] })); U.fish[U.pid] = id; App.render(); };
  S.fishNew = () => { const v = $('#fi-e').value.trim(); if (v) newFish(v); };
  S.fishMore = () => { const v = $('#fn-e').value.trim(); if (!v) return; closePop(false); newFish(v); };
  Object.assign(C, {
    effect: e => { const v = e.value.trim().replace(/\s+/g, ' '); if (v) Store.commit(s => s.patch('fish/' + cur().id, { effect: v })); },
    cause: e => { const v = e.value.trim().replace(/\s+/g, ' '); if (v) edit(e.dataset.id, { t: v }); else e.value = e.defaultValue; },
    causeM: e => { const f = cur(), id = e.dataset.id; put(f, f.causes.map(c => c.id === id || c.up === id ? { ...c, m: e.value } : c)); }
  });
  Object.assign(A, {
    fishSel: b => { U.fish[U.pid] = b.dataset.id; App.render(); },
    causeSt: b => edit(b.dataset.id, { st: b.dataset.v }),
    causeSub: b => { const c = one(b.dataset.id), id = add(c.m, 'Précision', c.id); App.render(); A.cause({ dataset: { id } }); const t = $('#cp-t'); t?.focus(); t?.select(); },
    causeDel: b => { const f = cur(), id = b.dataset.id; closePop(false); put(f, f.causes.filter(c => c.id !== id && c.up !== id)); toast('Cause supprimée', true); },
    causeWhy: b => { const c = one(b.dataset.id), old = whysOf(c.id), id = old?.id || Store.uid(); if (!old) Store.commit(s => s.put('whys/' + id, { id, p: U.pid, o: App.nextO(Store.list('whys').filter(w => w.p === U.pid)), problem: c.t, from: c.id, nodes: [] })); U.whys[U.pid] = id; App.go({ view: 'pourquoi' }); $('#wn-new')?.focus(); },
    causeTask: b => { const c = one(b.dataset.id), f = cur(); closePop(false); Store.commit(() => { const t = App.action(c.t, 'Ishikawa : ' + f.effect); edit(c.id, { task: t, ...(c.st ? {} : { st: 'oui' }) }); }); App.render(); App.open('task', one(c.id).task); toast('Action ajoutée au planning. Donnez-lui un pilote et une durée.'); },
    fishAdd: () => openPop(() => $('#b-fnew'), () => `<form class="pc" data-s="fishMore"><h3>Nouvel effet</h3><p class="mut">Un Ishikawa par effet observé.</p><textarea class="auto" rows="2" id="fn-e" data-free data-long autofocus placeholder="12 % des alésages hors tolérance" aria-label="Effet observé" maxlength="200"></textarea><div class="row"><button class="btn sm pri">Créer l’Ishikawa</button></div></form>`, { right: true, again: () => ['fishAdd'] }),
    fishDel: () => { closePop(false); Store.commit(s => s.del('fish/' + cur().id)); toast('Ishikawa supprimé', true); }
  });

  /* ---------- Export ---------- */
  App.draws.ishikawa = (W = 1240) => { const f = cur(), p = App.cur(); return { name: 'ishikawa ' + p.name, title: p.name, sub: 'Ishikawa', w: W, h: draw(f, W, { v: {}, hue: () => ({}) }, p.hue).H, at: App.draws.ishikawa, max: .8, body: K => draw(f, W, K, p.hue).svg }; };
}
