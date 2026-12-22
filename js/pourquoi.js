/* 5 pourquoi : chaque réponse descend d'une marche, jusqu'à une cause sur laquelle on peut agir. */
{
  const { $, esc, ico, ib, plural, toast, openPop, closePop } = UI, { U, Views, A, C, S } = App;
  const all = p => Store.list('whys').filter(f => f.p === p).sort((a, b) => (a.o || 0) - (b.o || 0)), cur = () => { const l = all(U.pid); return l.find(f => f.id === U.whys[U.pid]) || l[0]; };
  const put = nodes => Store.commit(s => s.patch('whys/' + cur().id, { nodes })), kids = (w, id) => w.nodes.filter(n => (n.up || null) === id), node = id => cur()?.nodes.find(n => n.id === id);
  const depth = n => { let d = 1; for (let x = n; x?.up; x = node(x.up)) d++; return d; };
  /* Cause de l'Ishikawa dont part l'analyse */
  const source = w => { for (const f of Store.list('fish')) { const c = w.from && f.causes.find(x => x.id === w.from); if (c) return { f, c }; } return null; };

  function step(w, n, d) {
    const k = kids(w, n.id), last = !k.length, full = !!n.t;
    return `<li data-key="${n.id}"><div class="why${n.root ? ' root' : ''}"><i class="no" aria-hidden="true">${d}</i><div class="wt"><label for="wn-${n.id}">${n.root ? 'Cause racine' : 'Pourquoi ?'}</label><textarea class="auto" rows="1" id="wn-${n.id}" data-c="why" data-enter="whyNext" data-id="${n.id}" placeholder="Parce que…" aria-label="Réponse au pourquoi ${d}">${esc(n.t)}</textarea></div>${ib('ellipsis', 'Autres actions', `id="wm-${n.id}" data-a="whyMenu" data-id="${n.id}"`)}
      ${last && full && !Store.ro ? `<div class="wa">${n.root ? App.actionOf(n, n.id, 'whyTask') : `<button class="btn sm${d >= 5 ? '' : ' pri'}" data-a="whyAdd" data-up="${n.id}" id="wa-${n.id}">${ico('corner-down-right', 16)}Pourquoi ?</button><button class="btn sm${d >= 5 ? ' pri' : ''}" data-a="whyRoot" data-id="${n.id}" id="wr-${n.id}">${ico('target', 16)}C’est la cause racine</button>`}</div>` : ''}</div>
      ${k.length ? `<ol>${k.map(x => step(w, x, d + 1)).join('')}</ol>` : ''}</li>`;
  }
  const end = s => s.trim().replace(/[.\s]+$/, ''), low = s => /^\p{Lu}[\p{Ll}\s’']/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
  const chain = (w, n) => { const o = []; for (let x = n; x; x = w.nodes.find(y => y.id === x.up)) if (x.t) o.push(x.t); return o; };
  Views.pourquoi = {
    html() {
      const p = App.cur(), l = all(p.id), w = cur(), roots = w ? w.nodes.filter(n => n.root && n.t) : [];
      const head = App.header({ title: '5 pourquoi', meta: w ? `<span>${roots.length ? plural(roots.length, 'cause racine', 'causes racines') : 'Cause racine à trouver'}</span>` : '<span>Du problème à sa cause racine, une question à la fois</span>', out: !!w, acts: w ? `<button class="btn pri" id="b-wnew" data-a="whyMore">${ico('plus', 17)}Nouveau problème</button>` : '' });
      if (!w) {
        const c = Store.list('fish').filter(f => f.p === p.id).flatMap(f => f.causes.filter(x => x.st !== 'non' && x.t)).sort((a, b) => (b.st === 'oui') - (a.st === 'oui')).slice(0, 8);
        return `${head}<form class="card ask" data-s="whyNew"><label for="wy-p">Quel problème voulez-vous expliquer ?</label><div><input id="wy-p" required data-free placeholder="La broche dérive de 18 µm après deux heures" autocomplete="off" maxlength="200"><button class="btn pri">Commencer</button></div>${c.length ? `<p class="mut">Ou partez d’une cause de l’Ishikawa</p><div class="chips">${c.map(x => `<button type="button" class="chip" data-key="${x.id}" data-a="whyFrom" data-id="${x.id}"><span>${esc(x.t)}</span></button>`).join('')}</div>` : ''}</form>
          <ol class="stairs ghost" inert>${[1, 2, 3, 4, 5].map(i => `<li style="margin-left:calc(${i - 1}*var(--st))"><div class="why${i === 5 ? ' root' : ''}"><i class="no">${i}</i><div class="wt"><label>${i === 5 ? 'Cause racine' : 'Pourquoi ?'}</label><span>${i === 5 ? 'Celle sur laquelle vous pouvez agir' : 'Parce que…'}</span></div></div></li>`).join('')}</ol>`;
      }
      const top = kids(w, null), src = source(w);
      return `${head}${App.sheets(l, w, x => x.problem, 'whySel')}<div class="wys"><div>
        <section class="panel pbm"><label for="wy-pb">Problème constaté</label><textarea class="auto" rows="1" id="wy-pb" data-c="whyPb" maxlength="300">${esc(w.problem)}</textarea>${src ? `<button class="lk" data-a="whySrc" id="wy-src">${ico('fish', 16)}Cause relevée sur l’Ishikawa</button>` : ''}</section>
        <ol class="stairs">${top.map(n => step(w, n, 1)).join('')}</ol>
        ${top.length ? '' : `<form class="why new" data-s="whyFirst"><i class="no" aria-hidden="true">1</i><div class="wt"><label for="wn-new">Pourquoi ?</label><input id="wn-new" data-free placeholder="Parce que…" autocomplete="off" maxlength="300"></div><button class="btn pri">Répondre</button></form>`}</div>
        <aside class="card rel"><h2>${roots.length ? 'Relecture' : 'Bien descendre'}</h2>${roots.length ? `<p class="mut">Lisez à l’envers. Si une phrase sonne faux, le maillon juste avant est à revoir.</p>${roots.map(n => { const c = [...chain(w, n), w.problem]; return `<ol class="rlc" data-key="${n.id}">${c.map((x, i) => `<li>${i ? '<em>donc</em> ' + esc(low(end(x))) : esc(end(x))}${i === c.length - 1 ? '.' : ','}</li>`).join('')}</ol>`; }).join('')}` : '<ul class="adv"><li>Répondez par un fait vérifié, pas par une supposition.</li><li>Cherchez dans le procédé plutôt que chez les personnes.</li><li>Arrêtez-vous quand vous tenez une cause sur laquelle vous pouvez agir. Cinq est un repère, pas une règle.</li></ul>'}</aside></div>`;
    }
  };
  const make = (problem, from) => { const id = Store.uid(); Store.commit(s => s.put('whys/' + id, { id, p: U.pid, o: App.nextO(all(U.pid)), problem, from, nodes: [] })); U.whys[U.pid] = id; App.render(); $('#wn-new')?.focus(); };
  S.whyNew = () => { const v = $('#wy-p').value.trim(); if (v) make(v); };
  S.whyMore = () => { const v = $('#wm-t').value.trim(); if (v) { closePop(false); make(v); } };
  S.whyFirst = () => { const i = $('#wn-new'), v = i.value.trim(); if (!v) return i.focus(); const id = Store.uid(); put([{ id, up: null, t: v }]); App.render(); const a = $('#wa-' + id); a?.focus({ preventScroll: true }); see(a); };
  Object.assign(C, { whyPb: e => { const v = e.value.trim().replace(/\s+/g, ' '); if (v) Store.commit(s => s.patch('whys/' + cur().id, { problem: v })); else e.value = e.defaultValue; }, why: e => put(cur().nodes.map(n => n.id === e.dataset.id ? { ...n, t: e.value.trim().replace(/\s+/g, ' ') } : n)) });
  const see = e => e?.closest('.why')?.scrollIntoView({ block: 'nearest' });
  const answer = (up, after) => { const id = Store.uid(), l = [...cur().nodes], n = { id, up: up || null, t: '' }; if (after) l.splice(l.findIndex(x => x.id === after) + 1, 0, n); else l.push(n); put(l); App.render(); const t = $('#wn-' + id); t?.focus({ preventScroll: true }); see(t); };
  Object.assign(A, {
    whySel: b => { U.whys[U.pid] = b.dataset.id; App.render(); },
    whyFrom: b => { const c = Store.list('fish').flatMap(f => f.causes).find(x => x.id === b.dataset.id); make(c.t, c.id); },
    whySrc: () => { const s = source(cur()); if (s) { U.fish[U.pid] = s.f.id; App.go({ view: 'ishikawa' }); } },
    whyAdd: b => answer(b.dataset.up),
    /* Entrée au bout d'une réponse : la question suivante arrive, jusqu'à la cinquième */
    whyNext: e => { const n = node(e.dataset.id); App.render(); if (!n?.t) return; if (n.root || kids(cur(), n.id).length) return; if (depth(n) < 5) answer(n.id); else { const r = $('#wr-' + n.id); r?.focus({ preventScroll: true }); see(r); } },
    whyRoot: b => { closePop(false); put(cur().nodes.map(n => n.id === b.dataset.id ? { ...n, root: !n.root } : n)); App.render(); const a = $('#ac-' + b.dataset.id); a?.focus({ preventScroll: true }); see(a); },
    whyMenu: b => { const id = b.dataset.id, a = b.id; openPop(() => document.getElementById(a), () => { const n = node(id); if (!n) return null; const last = !kids(cur(), id).length; return `<div class="mn"><button data-a="whySide" data-id="${id}">${ico('list-plus')}Ajouter une autre réponse</button>${last && n.t ? `<button data-a="whyRoot" data-id="${id}">${ico('target')}${n.root ? 'Ce n’est pas la cause racine' : 'C’est la cause racine'}</button>` : ''}${n.root ? `<button data-a="whyDeep" data-id="${id}">${ico('corner-down-right')}Continuer à creuser</button>` : ''}<hr><button class="dan" data-a="whyDel" data-id="${id}">${ico('trash')}Supprimer${last ? '' : ' avec la suite'}</button></div>`; }, { cls: 'menu', right: true }); },
    whySide: b => { const n = node(b.dataset.id); closePop(false); answer(n.up, n.id); },
    whyDeep: b => { const id = b.dataset.id; closePop(false); Store.commit(() => { put(cur().nodes.map(n => n.id === id ? { ...n, root: false } : n)); answer(id); }); App.render(); },
    whyDel: b => { const w = cur(), out = new Set([b.dataset.id]); let k = 0; while (k !== out.size) { k = out.size; w.nodes.forEach(n => { if (out.has(n.up)) out.add(n.id); }); } closePop(false); put(w.nodes.filter(n => !out.has(n.id))); toast(plural(out.size, 'réponse supprimée', 'réponses supprimées'), true); },
    whyTask: b => { const w = cur(), id = b.dataset.id, n = node(id); Store.commit(() => { const t = App.action(n.t || w.problem, '5 pourquoi : ' + w.problem); put(cur().nodes.map(x => x.id === id ? { ...x, task: t } : x)); }); App.render(); App.open('task', node(id).task); toast('Action ajoutée au planning. Donnez-lui un pilote et une durée.'); },
    whyMore: () => openPop(() => $('#b-wnew'), () => `<div class="pc"><form class="pc" data-s="whyMore"><h3>Nouveau problème</h3><textarea class="auto" rows="2" id="wm-t" data-free data-long autofocus placeholder="La broche dérive de 18 µm après deux heures" aria-label="Problème constaté" maxlength="300"></textarea><div class="row"><button class="btn sm pri">Commencer</button></div></form><div class="mn out"><button class="dan" data-a="whyDrop">${ico('trash')}Supprimer l’analyse affichée</button></div></div>`, { right: true, again: () => ['whyMore'] }),
    whyDrop: () => { closePop(false); Store.commit(s => s.del('whys/' + cur().id)); toast('Analyse supprimée', true); }
  });

  /* ---------- Export ---------- */
  App.draws.pourquoi = () => {
    const w = cur(), p = App.cur(), W = 1040, ST = 44, F = '600 16px ' + UI.FONT, o = [], pb = App.lines(w.problem, W - 72, '600 22px ' + UI.FONT), hp = 60 + pb.length * 29; let y = hp + 14;
    const walk = (up, d, from) => kids(w, up).forEach(n => {
      const x = (d - 1) * ST, t = n.task && App.task(n.task), l = App.lines(n.t || 'À préciser', W - x - 112, F), h = 48 + l.length * 23 + (t ? 26 : 0); o.push({ n, d, x, y, h, l, t, from }); const at = { x, y: y + h }; y += h + 14; walk(n.id, d + 1, at);
    });
    walk(null, 1, null);
    return {
      name: '5 pourquoi ' + p.name, title: p.name, sub: '5 pourquoi', w: W, h: y - 14, cuts: o.map(x => x.y - 7), body: K => {
        const v = K.v, q = K.hue(p.hue), tx = (x, y, t, st, c = '') => `<text x="${x}" y="${y}" class="${c}" style="${st}">${esc(t)}</text>`, f = c => `fill:${c}`;
        return `<rect width="${W}" height="${hp}" rx="24" fill="${v.panel}"/>${tx(36, 36, 'Problème constaté', f(v['panel-muted']))}${pb.map((l, i) => tx(36, 66 + i * 29, l, `font-size:22px;${f(v['panel-ink'])}`, 's')).join('')}${o.map(({ n, d, x, y, h, l, t, from }) => {
          const m = t && App.at(t.id);
          return `${from ? `<path d="M${from.x + 22} ${from.y}V${y + 24}Q${from.x + 22} ${y + 34} ${from.x + 32} ${y + 34}H${x}" fill="none" stroke="${v['line-strong']}" stroke-width="1.5"/>` : ''}<rect x="${x}" y="${y}" width="${W - x}" height="${h}" rx="18" fill="${n.root ? q.soft : v['card-2']}" stroke="${n.root ? q.line : v.line}"/>${tx(x + 30, y + 46, String(d), `font-size:28px;${f(q.ink)}`, 's')}${tx(x + 76, y + 27, n.root ? 'Cause racine' : 'Pourquoi ?', `${f(n.root ? q.ink : v.muted)}${n.root ? ';font-weight:600' : ''}`)}${l.map((s, i) => tx(x + 76, y + 50 + i * 23, s, 'font-size:16px;font-weight:600')).join('')}${t ? tx(x + 76, y + h - 15, `Action : ${t.name}, ${t.lead || 'sans pilote'}, ${Core.done(t) ? 'terminée' : 'fin le ' + UI.D.long(m.e)}`, f(v.muted)) : ''}`;
        }).join('')}`;
      }
    };
  };
}
