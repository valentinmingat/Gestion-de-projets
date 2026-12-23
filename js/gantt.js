/* Gantt : tableau à gauche, barres à droite. On déplace, on étire, on relie et on dessine directement sur le planning. */
{
  const { $, esc, D, ico, ib, plural, val, dec, seg, tog, blank, morph, tip, toast } = UI, { U, Views, A } = App;
  const HH = 58, RH = 40, ZOOM = { tout: 75, jours: 100, semaines: 120 / 7, mois: 200 * 12 / 365.25 }, MOIS = 8 /* px par jour : en deçà, l’en-tête est en mois */, iso = Core.toIso, int = Core.toInt;
  let G = null, aim = null, from = null, draft = null, moved = false, seen = '', shown = null;

  /* ---------- Lignes affichées et échelle de temps ---------- */
  function rowsOf(print) {
    const rows = [], all = !App.cur(), h = print ? 34 : RH;
    App.scope().forEach(p => {
      const pl = App.planOf(p.id), T = App.tasksOf(p.id), pk = 'p' + p.id;
      if (all) rows.push({ k: 'p', p, pl, l: T, id: p.id, name: p.name, key: pk, shut: !!U.shut[pk] });
      if (all && U.shut[pk]) return;
      App.groupsOf(p.id).forEach(g => {
        const l = T.filter(t => t.g === g.id), key = (all ? 'a' : 'g') + g.id, shut = U.shut[key] ?? all;
        rows.push({ k: 'g', p, pl, g, l, id: g.id, name: g.name, key, shut, d: all });
        if (shut) return; l.forEach(t => rows.push({ k: 't', p, pl, t, id: t.id, name: t.name, m: pl.map[t.id] }));
        if (!print && !Store.ro) rows.push({ k: 'a', p, pl, g, id: g.id, key: 'add' + g.id });
      });
    });
    rows.forEach((r, i) => { r.y = i * h; });
    return rows;
  }
  function scale(rows, avail, fit) { // fit : tout le planning dans la largeur donnée (l’image exportée)
    const now = App.now(), pls = [...new Set(rows.map(r => r.pl))]; let a = Infinity, b = -Infinity;
    pls.forEach(pl => { a = Math.min(a, pl.s); b = Math.max(b, pl.e); });
    const first = a, last = b; // premier et dernier jour planifiés
    rows.forEach(r => { if (r.m && U.crit) b = Math.max(b, r.m.le); if (r.t?.due) b = Math.max(b, int(r.t.due)); const x = U.ref && r.p.base?.t[r.id]; if (x) { a = Math.min(a, int(x[0])); b = Math.max(b, int(x[1])); } });
    if (now > b && now - b < 45) b = now; if (now < a && a - now < 45) a = now;
    a -= 4; b += 6; const tail = 90;
    const ppd = fit ? Math.max(1.2, Math.min(34, (avail - tail) / (b - a))) : U.ppd || ZOOM.tout; // sans échelle choisie : « Tout voir »
    b = Math.max(b + Math.ceil(tail / ppd), a + Math.ceil(avail / ppd));
    return { a, b, ppd, x: d => (d - a) * ppd, W: fit ? Math.floor(Math.max(avail, (b - a) * ppd - ppd)) : Math.round((b - a) * ppd), now, first, last };
  }
  const months = (a, b, step = 1) => { const r = [], d = new Date(a * 864e5); let y = d.getUTCFullYear(), m = Math.floor(d.getUTCMonth() / step) * step; for (; ; m += step) { const n = Date.UTC(y, m, 1) / 864e5; if (n > b) break; r.push(n); } return r; };
  const weeks = s => { const w = []; for (let n = s.a - Core.dow(s.a); n < s.b; n += 7) w.push(n); return w; };
  const year = n => String(new Date(n * 864e5).getUTCFullYear()), px = v => Math.round(v * 10) / 10;

  function header(s) {
    const at = s.x(s.now) + s.ppd / 2, week = 'S' + Core.isoWeek(s.now); let tag = s.ppd >= 18 ? String(new Date(s.now * 864e5).getUTCDate()) : D.short(s.now);
    /* L'étiquette du jour prend la place du mois ou de la semaine qu'elle recouvrirait, et rappelle alors la semaine */
    const half = () => tag.length * 3.5 + 10, under = (x, t) => x < at + half() && x + 8 + t.length * 7 > at - half();
    if (s.ppd >= 9 && s.ppd < 18 && under(Math.max(0, s.x(s.now - Core.dow(s.now))), week)) tag = `${week}, ${tag}`;
    const cell = (l, f, cls, more) => l.map((n, i) => { const x = Math.max(0, s.x(n)), w = (i + 1 < l.length ? s.x(l[i + 1]) : s.W) - x; let t = f(n, w); if (t && cls === 'wk' && under(x, t)) t = ''; return w > 0 ? `<span class="${cls}" data-key="${cls + n}" style="left:${px(x)}px;width:${px(w)}px">${t ? `<b>${t}${more && w > 112 ? `<small>${more(n)}</small>` : ''}</b>` : ''}</span>` : ''; }).join('');
    const fit = (w, ...t) => t.find(x => x.length * 7.4 + 10 < w) || '';
    let top, low;
    if (s.ppd >= 18) { top = cell(weeks(s), (n, w) => fit(w * 1.1, 'S' + Core.isoWeek(n)), 'mo', n => `${D.mon(n + 3)} ${year(n + 3)}`); const d = []; for (let n = s.a; n < s.b; n++) d.push(n); low = cell(d, n => String(new Date(n * 864e5).getUTCDate()), 'dy'); }
    else if (s.ppd >= MOIS) { top = cell(months(s.a, s.b), (n, w) => fit(w * .92, UI.cap(D.month(n)), UI.cap(D.mon(n))), 'mo'); low = cell(weeks(s), (n, w) => fit(w * 1.15, 'S' + Core.isoWeek(n)), 'wk'); }
    else { top = cell(months(s.a, s.b, 12), n => year(n), 'mo'); low = cell(months(s.a, s.b, s.ppd < 1.6 ? 3 : 1), (n, w) => fit(w * 1.1, UI.cap(D.mon(n)), UI.cap(D.mon(n))[0]), 'wk'); }
    return `<div class="g1">${top}</div><div class="g2">${low}</div>${s.now >= s.a && s.now <= s.b ? `<span class="nw0" style="left:${px(at)}px">${tag}</span>` : ''}`;
  }

  /* ---------- Géométrie des barres et des liens ---------- */
  const TINY = 26; // en dessous, une barre n'a pas la place de ses poignées
  /* Une barre va de l'instant où la tâche commence à celui où elle finit : sa largeur suit sa durée (hors jours chômés) */
  const box = (r, s, h = RH) => { const a = s.x(r.m.a), y = r.y + h / 2; return r.m.stone ? { x1: a - 10, x2: a + 10, y, c: a } : { x1: a + 1, x2: Math.max(a + 8, s.x(r.m.b) - 1), y }; };
  /* Un lien sort du bord s1 (1 = droite, -1 = gauche) et arrive au bord s2 */
  function wire(x1, y1, s1, x2, y2, s2, h) {
    const g = 9, a = x1 + s1 * g, b = x2 + s2 * (g + 3), mid = y1 + (Math.sign(y2 - y1) || 1) * h / 2, end = x2 + s2 * 2;
    if (s1 === s2) { const c = s1 > 0 ? Math.max(a, b) : Math.min(a, b); return [[x1, y1], [c, y1], [c, y2], [end, y2]]; }
    if (s1 > 0 ? b >= a : b <= a) return [[x1, y1], [a, y1], [a, y2], [end, y2]];
    return [[x1, y1], [a, y1], [a, mid], [b, mid], [b, y2], [end, y2]];
  }
  function path(p, r = 7) { // coins arrondis
    let d = `M${px(p[0][0])} ${px(p[0][1])}`;
    for (let i = 1; i < p.length - 1; i++) {
      const [x0, y0] = p[i - 1], [x, y] = p[i], [x1, y1] = p[i + 1], l0 = Math.hypot(x - x0, y - y0), l1 = Math.hypot(x1 - x, y1 - y), k = Math.min(r, l0 / 2, l1 / 2); if (k < .5) { d += `L${px(x)} ${px(y)}`; continue; }
      d += `L${px(x - (x - x0) / l0 * k)} ${px(y - (y - y0) / l0 * k)}Q${px(x)} ${px(y)} ${px(x + (x1 - x) / l1 * k)} ${px(y + (y1 - y) / l1 * k)}`;
    }
    const e = p.at(-1); return d + `L${px(e[0])} ${px(e[1])}`;
  }
  const head = (x, y, s2) => `M${px(x)} ${px(y)}l${s2 * 7} -4.5v9z`;
  function links(rows, s, h) {
    const at = {}, l = []; rows.forEach(r => { if (r.k === 't') at[r.id] = r; });
    rows.forEach(r => (r.t?.deps || []).forEach(d => { const f = at[d.id]; if (!f) return; const a = box(f, s, h), b = box(r, s, h), s1 = d.type[0] === 'F' ? 1 : -1, s2 = d.type[1] === 'S' ? -1 : 1, x2 = s2 > 0 ? b.x2 : b.x1; l.push({ f, r, hot: r.pl.tight(d, r.id), d: path(wire(s1 > 0 ? a.x2 : a.x1, a.y, s1, x2, b.y, s2, h)), h: head(x2, b.y, s2) }); }));
    return l.sort((a, b) => a.hot - b.hot);
  }

  /* ---------- Dessin ---------- */
  const label = (t, m, now) => { const st = Core.status(t, m, now); return st === 'blocked' ? [m.stone ? 'Bloqué' : 'Bloquée', 1] : st === 'late' ? [m.stone ? D.short(m.e) + ', en retard' : 'En retard', 1] : U.crit && !m.crit && st !== 'done' ? [`marge ${dec(m.slack)} j`, 0] : m.stone ? [D.short(m.e), 0] : [[t.lead, App.x8(t)].filter(Boolean).join(', '), 0]; };
  /* Samedis chômés par le projet que la tâche travaille quand même : [premier jour, nombre] */
  const extra = r => { const l = []; if (r.t && Core.sat(r.t)) for (let n = r.m.s; n <= r.m.e; n++) if (r.m.cal.isWork(n) && !r.pl.cal.isWork(n)) { const z = l.at(-1); if (z && z[0] + z[1] === n) z[1]++; else l.push([n, 1]); } return l; };
  function chart(rows, s) {
    const h = RH, H = rows.length * h, o = [], crit = U.crit;
    if (s.ppd >= MOIS) { const cal = rows[0].pl.cal; let run = null; for (let n = s.a; n <= s.b; n++) { const off = n < s.b && !cal.isWork(n); if (off && run == null) run = n; if (!off && run != null) { const x = s.x(run), w = Math.min(s.W, s.x(n)) - x; if (w > 0) o.push(`<i class="off" data-key="o${run}" style="left:${px(x)}px;width:${px(w)}px"></i>`); run = null; } } }
    if (s.ppd >= 40) for (let n = s.a + 1; n < s.b; n++) o.push(`<i class="off ml" data-key="dl${n}" style="left:${px(s.x(n))}px"></i>`); // colonnes larges : un trait par jour
    if (s.ppd < MOIS) months(s.a, s.b).forEach(n => { if (s.x(n) > 0 && s.x(n) < s.W - 1) o.push(`<i class="off ml" data-key="m${n}" style="left:${px(s.x(n))}px"></i>`); });
    rows.forEach(r => { if (r.k === 'p' || r.k === 'g') o.push(`<i class="band ${r.k}" data-key="r${r.key}" style="top:${r.y}px"></i>`); if (r.k === 't' && r.id === U.sel) o.push(`<i class="band on h-${r.p.hue}" data-key="sel" style="top:${r.y}px"></i>`); });
    if (s.ppd >= MOIS) rows.forEach(r => extra(r).forEach(([a, n]) => o.push(`<i class="wee h-${r.p.hue}" data-key="w${r.id + a}" style="left:${px(s.x(a))}px;width:${px(n * s.ppd)}px;top:${r.y}px"></i>`)));
    if (s.now >= s.a && s.now <= s.b) o.push(`<i class="now" data-key="now" style="left:${px(s.x(s.now) + s.ppd / 2)}px"></i>`);
    const ls = links(rows, s, h);
    o.push(`<svg class="lks" data-key="links" width="${s.W}" height="${H}" aria-hidden="true">${ls.map(l => `<g data-key="${l.f.id}-${l.r.id}" class="lnk${crit ? l.hot ? ' hot' : ' dim' : ''}" data-link data-from="${l.f.id}" data-to="${l.r.id}"><path class="hit" d="${l.d}"/><path class="ln1" d="${l.d}"/><path class="hd1" d="${l.h}"/></g>`).join('')}</svg>`);
    rows.forEach(r => {
      const y = r.y + h / 2;
      if (r.k === 'a') return o.push(`<div class="draw" data-key="d${r.id}" data-draw="${r.id}" data-p="${r.p.id}" style="top:${r.y}px"><span>Tracez une barre ici pour ajouter une tâche</span></div>`);
      if (r.k !== 't') {
        if (!r.l.length) return; const ms = r.l.map(t => r.pl.map[t.id]), x1 = s.x(Math.min(...ms.map(m => m.a))), w = Math.max(8, s.x(Math.max(...ms.map(m => m.b))) - x1), pr = Core.progress(r.l, r.pl, s.now), far = r.shut && r.l.some(t => t.type === 'jalon' && s.x(r.pl.map[t.id].a) > x1 + w - 10);
        o.push(`<div class="sum ${r.k}${far ? ' far' : ''} h-${r.p.hue}" data-key="s${r.key}" style="transform:translate(${px(x1)}px,${y}px);width:${px(w)}px"><u style="width:${pr.real}%"></u><b>${pr.real} %</b></div>`);
        if (r.shut) r.l.filter(t => t.type === 'jalon').forEach(t => { const m = r.pl.map[t.id], x = s.x(m.a); o.push(`<button class="dm h-${r.p.hue} c3${Core.done(t) ? ' ok' : ''}" id="dm-${t.id}" style="transform:translate(${px(x)}px,${y}px)" data-a="card" data-id="${t.id}" title="${esc(t.name)}, ${D.full(m.e)}" aria-label="Jalon ${esc(t.name)}, ${D.full(m.e)}"></button>`); });
        return;
      }
      const { t, m } = r, b = box(r, s, h), done = Core.done(t), w = b.x2 - b.x1, off = crit && !m.crit, [lab, bad] = label(t, m, s.now), inside = !m.stone && !bad && lab && !(crit && !m.crit) && lab.length * 6.9 + (done ? 34 : 18) < w, base = U.ref && r.p.base?.t[t.id];
      if (base) { const bx = s.x(int(base[0])), be = s.x(int(base[1]) + 1); o.push(m.stone ? `<i class="bs dia" data-key="b${t.id}" style="transform:translate(${px(be - 5)}px,${r.y + h - 11}px) rotate(45deg)"></i>` : `<i class="bs" data-key="b${t.id}" style="transform:translate(${px(bx)}px,${r.y + h - 6}px);width:${px(Math.max(3, be - bx))}px"></i>`); }
      if (crit && m.slack > 0 && !done) o.push(`<i class="slk h-${r.p.hue}" data-key="k${t.id}" style="transform:translate(${px(b.x2)}px,${y}px);width:${px(Math.max(0, s.x(m.lb) - b.x2))}px"></i>`);
      if (t.due) { const x = s.x(int(t.due) + 1), over = m.e > int(t.due); o.push(`<i class="due${over ? ' over' : ''}" data-key="e${t.id}" style="transform:translate(${px(x)}px,${r.y}px);height:${h}px" title="Échéance : ${D.full(int(t.due))}">${ico('flag', 12)}</i>`); }
      const cls = `h-${r.p.hue} c${t.crit || 2}${r.id === U.sel ? ' sel' : ''}${crit && m.crit ? ' hot' : ''}${off ? ' dim' : ''}${aim === t.id ? ' aim' : ''}${done ? ' ok' : ''}`, say = `${m.stone ? 'Jalon' : 'Tâche'} ${esc(t.name)}, ${m.stone ? D.long(m.e) : `du ${D.long(m.s)} au ${D.long(m.e)}, ${t.prog || 0} %${App.en(t) && ',' + App.en(t)}${extra(r).length ? ', samedi travaillé' : ''}`}`;
      const ports = Store.ro ? '' : '<u class="prt l" data-port="-1"></u><u class="prt" data-port="1"></u>';
      if (m.stone) o.push(`<div class="b st1 ${cls}" id="b-${t.id}" data-bar="${t.id}" data-a="bar" role="button" tabindex="0" aria-label="${say}" style="transform:translate(${px(b.x1)}px,${px(y - 10)}px)"><i></i>${done ? ico('check', 12) : ''}${ports}</div>`);
      else o.push(`<div class="b ${cls}${w < TINY ? ' tiny' : ''}" id="b-${t.id}" data-bar="${t.id}" data-a="bar" role="button" tabindex="0" aria-label="${say}" style="--x:${px(b.x1)};--w:${px(w)};transform:translate(${px(b.x1)}px,${px(y - 13)}px);width:${px(w)}px">${done && w > 22 ? ico('check', 14) : ''}${inside ? `<span>${esc(lab)}</span>` : ''}${w > 26 && !done ? `<em><u style="width:${t.prog || 0}%"></u></em>` : ''}${Store.ro ? '' : '<u class="rz l" data-rs="-1"></u><u class="rz" data-rs="1"></u>'}${ports}</div>`);
      if (lab && !inside) o.push(`<span class="bl${bad ? ' bad' : ''}" data-key="l${t.id}" style="transform:translate(${px(Math.max(b.x2, crit && m.slack > 0 && !done ? s.x(m.lb) : 0) + 14)}px,${y}px)">${esc(lab)}</span>`);
    });
    if (draft) o.push(`<div class="b new h-${draft.p.hue} c2" data-key="draft" style="transform:translate(${px(s.x(draft.s) + 1)}px,${draft.y + h / 2 - 13}px);width:${px((draft.e + 1 - draft.s) * s.ppd - 2)}px"></div>`);
    return o.join('');
  }
  function left(rows) {
    const h = RH;
    return rows.map(r => {
      const hue = 'h-' + r.p.hue, st = `style="height:${h}px"`, fold = r.key && r.k !== 'a' ? ib(r.shut ? 'chevron-right' : 'chevron-down', (r.shut ? 'Déplier ' : 'Replier ') + r.name, `id="gf-${r.key}" data-a="fold" data-id="${r.key}" data-d="${r.d ? 1 : 0}" aria-expanded="${!r.shut}"`, 16) : '';
      if (r.k === 'p') return `<div class="gl p ${hue}" data-key="${r.key}" ${st}>${fold}<i class="dot"></i><button class="lk0 nm" data-a="pick" data-id="${r.id}" id="gp-${r.id}" title="N’afficher que ce projet">${esc(r.name)}</button>${ib('ellipsis', 'Fiche du projet ' + r.name, `data-a="fiche" data-k="project" data-id="${r.id}" id="gpm-${r.id}"`, 16)}</div>`;
      if (r.k === 'g') return `<div class="gl g ${hue}" data-key="${r.key}" data-grow="${r.id}" data-p="${r.p.id}" ${st}>${fold}<input class="nm" id="gn-${r.id}" value="${esc(r.name)}" data-c="name" data-k="group" data-id="${r.id}" aria-label="Nom du groupe">${ib('ellipsis', 'Fiche du groupe ' + r.name, `data-a="fiche" data-k="group" data-id="${r.id}" id="gm-${r.id}"`, 16)}</div>`;
      if (r.k === 'a') return `<div class="gl a" data-key="${r.key}" ${st}>${App.adder(r.p.id, r.id)}</div>`;
      return `<div class="gl t ${hue}${r.id === U.sel ? ' on' : ''}" data-key="${r.id}" data-row="${r.id}" data-p="${r.p.id}" ${st}><span class="grip" title="Glisser pour déplacer, ou Alt + flèches">${ico('grip-vertical', 15)}</span><button class="sw c${r.t.crit || 2}${r.m.stone ? ' dia' : ''}" id="gs-${r.id}" data-a="critPop" data-id="${r.id}" aria-label="Criticité ${App.CRIT[r.t.crit || 2].toLowerCase()}, modifier" title="Criticité ${App.CRIT[r.t.crit || 2].toLowerCase()}"></button>
        <input class="nm" id="gt-${r.id}" value="${esc(r.name)}" title="${esc(r.name)}" data-c="name" data-k="task" data-id="${r.id}" aria-label="Nom de la tâche">${r.m.stone ? '<span class="du">jalon</span>' : `${App.x8(r.t) && `<small class="tn">${App.x8(r.t)}</small>`}<label class="du"><input id="gd-${r.id}" type="text" inputmode="decimal" data-dur maxlength="7" value="${val(Core.amount(r.t, r.m.d))}" data-c="dur" data-id="${r.id}" aria-label="Durée de ${esc(r.name)} en ${r.t.u === 'h' ? 'heures' : 'jours ouvrés'}">${r.t.u === 'h' ? 'h' : 'j'}</label>`}${ib('ellipsis', 'Fiche de ' + r.name, `data-a="fiche" data-k="task" data-id="${r.id}" id="go-${r.id}"`, 16)}</div>`;
    }).join('');
  }

  const width = () => Math.max(200, Math.min(620, U.gl || (innerWidth > 1300 ? 384 : Math.max(250, Math.min(336, innerWidth * .31)))));
  let bar = 0; // largeur de la barre de défilement, quand le système en affiche une
  Views.gantt = {
    fit: true,
    html() {
      const rows = rowsOf(), p = App.cur(), any = rows.length > 0, L = width(), view = $('#view'), pad = 2 * parseFloat(getComputedStyle(view).paddingLeft || 0), s = any ? scale(rows, Math.max(180, view.clientWidth - pad - L - 3 - bar)) : null; G = { rows, s, L };
      const crit = App.scope().reduce((n, x) => n + App.tasksOf(x.id).filter(t => t.type !== 'jalon' && App.at(t.id).crit).length, 0), n = p ? Core.check(p, App.groupsOf(p.id), App.tasksOf(p.id), App.planOf(p.id)).length : 0, z = !U.ppd ? '0' : String(Object.values(ZOOM).find(v => v === U.ppd) ?? 'x'), dr = p ? App.drift(p) : 0;
      const meta = p ? `<span>${App.until(p)}</span>${p.base && U.ref && dr ? `<span class="dr${dr > 0 ? ' bad' : ''}">${dr > 0 ? '+' : '−'} ${plural(Math.abs(dr), 'jour')} sur la référence</span>` : ''}` : '';
      return `${App.header({ title: 'Gantt', meta, out: true, off: !any, add: true })}
        <div class="tb" role="toolbar" aria-label="Affichage du Gantt">${seg('z', [[0, 'Tout voir'], [ZOOM.jours, 'Jours'], [ZOOM.semaines, 'Semaines'], [ZOOM.mois, 'Mois']], z, 'zoom', 'Échelle')}<button class="btn sm" id="b-now" data-a="toToday">Aujourd’hui</button>
          ${tog('b-crit', U.crit, 'critical', 'Chemin critique').replace('class="tog"', 'class="tog in"')}${App.leadTag(App.scope())}${p?.base ? tog('b-ref', U.ref, 'refer', 'Référence').replace('class="tog"', 'class="tog in"') : ''}
          <span class="sp"></span>${p && !p.base && any ? `<button class="btn sm gho alt" id="b-freeze" data-a="freeze" data-id="${p.id}" aria-label="Figer la référence" title="Figer la référence : garder les dates du jour pour mesurer les glissements">${ico('flag', 16)}<span>Figer la référence</span></button>` : ''}${p ? `<button class="btn sm${n ? '' : ' gho'}" id="b-check" data-a="check" data-id="${p.id}">À vérifier <b class="cnt">${n}</b></button>` : ''}</div>
        ${U.crit && any ? `<p class="cap" id="cap"><b class="bad">Entouré de rouge</b> : ${plural(crit, 'tâche')} sans marge. Tout retard sur l’une d’elles repousse la fin. En pointillés, la marge des autres.</p>` : ''}
        ${any ? `<div id="gantt" class="card${L < 280 ? ' nodu' : ''}" style="--l:${L}px;--rh:${RH}px;--sx:${$('#gantt')?.scrollLeft || 0}" data-ppd="${s.ppd}"><div class="gin" style="width:${L + s.W}px"><div class="gco" style="height:${HH}px"><span>Tâche</span><span>Durée</span><u id="gsz" title="Glisser pour élargir"></u></div><div class="ghd" style="width:${s.W}px;height:${HH}px" aria-hidden="true">${header(s)}</div><div class="gle" data-rows>${left(rows)}${p && !Store.ro ? `<button class="gl n" data-key="ng" data-a="addGroup" id="b-group" style="height:${RH}px">${ico('folder-plus', 16)}<span>Ajouter un groupe</span></button>` : ''}</div><div id="gchart" style="width:${s.W}px;height:${rows.length * RH}px" role="group" aria-label="Diagramme de Gantt">${chart(rows, s)}</div></div></div>`
          : blank('Le planning est vide', 'Ajoutez une première tâche, ou collez une liste depuis Excel. Les tâches s’enchaînent toutes seules.', `<button class="btn pri" data-a="newTask">${ico('plus', 17)}Nouvelle tâche</button><button class="btn" data-a="newTask" data-k="liste">${ico('file-spreadsheet', 17)}Coller une liste</button>`)}
        ${App.linkBar()}`;
    },
    after() { const g = $('#gantt'), k = U.pid + '|' + U.ppd, w = g ? g.offsetWidth - g.clientWidth - 2 * g.clientLeft : bar; if (w !== bar) { bar = w; return App.render(); } // à l'ouverture : « Tout voir », et un projet dont on est hors des dates, partent de la première tâche ; sinon d'aujourd'hui
      if (g && (g !== shown || !seen.startsWith(U.pid + '|'))) { if (U.ppd && G.s.now >= G.s.first && G.s.now <= G.s.last) toToday(g); else toStart(g); shown = g; } seen = k; },
    escape: () => App.unlinker()
  };
  document.addEventListener('scroll', e => { if (e.target.id === 'gantt') e.target.style.setProperty('--sx', e.target.scrollLeft); }, true);
  const toToday = g => { g.scrollLeft = G.s.x(App.now()) - (g.clientWidth - G.L) * .35; };
  const toStart = g => { g.scrollLeft = G.s.x(G.s.first - 1); };
  /* Fait défiler jusqu'à une tâche ; déplie son groupe au besoin */
  App.reveal = id => {
    if (U.view !== 'gantt') return document.querySelector(`[data-row="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    const t = App.task(id); if (!t) return; if (!G.rows.some(r => r.id === id)) { U.shut['p' + t.p] = false; U.shut[(App.cur() ? 'g' : 'a') + t.g] = false; App.render(); }
    const g = $('#gantt'), r = G.rows.find(x => x.id === id); if (!g || !r) return; const b = box(r, G.s), vw = g.clientWidth - G.L;
    if (b.x1 < g.scrollLeft || b.x1 > g.scrollLeft + vw - 60) g.scrollLeft = b.x1 - vw * .3; if (r.y < g.scrollTop || r.y > g.scrollTop + g.clientHeight - HH - RH * 1.5) g.scrollTop = r.y - g.clientHeight * .4;
  };
  function zoomTo(ppd, keep) { // garde le même jour sous le curseur, ou au centre
    const g = $('#gantt'); if (!g) { U.ppd = ppd; return App.render(); } const off = keep ?? (g.clientWidth - G.L) / 2, day = G.s.a + (g.scrollLeft + off) / G.s.ppd;
    U.ppd = ppd; App.render(); const n = $('#gantt'); if (!n) return;
    // « Tout voir », ou un centre hors des dates du projet (qui donnerait un écran vide) : repartir de la première tâche
    if (ppd && (keep != null || (day >= G.s.first && day <= G.s.last + 1))) n.scrollLeft = (day - G.s.a) * G.s.ppd - off; else toStart(n);
  }
  Object.assign(A, {
    zoom: b => zoomTo(+b.dataset.v), critical: () => { U.crit = !U.crit; App.render(); }, refer: () => { U.ref = !U.ref; App.render(); },
    toToday: () => { if ($('#gantt')) toToday($('#gantt')); },
    bar: b => {
      if (moved) return; const id = b.dataset.bar;
      if (App.linkTo(id)) return;
      U.sel = id; App.render(); App.card(id, () => anchor(id));
    },
    linkOff: () => App.unlinker()
  });
  /* Relier en deux clics, au Gantt comme au PERT : la première tâche est choisie, on désigne la suivante */
  App.linker = id => { from = id; App.render(); };
  App.unlinker = () => { if (!from) return false; from = null; App.render(); return true; };
  App.linkTo = id => { if (!from) return false; const f = from; from = null; const r = App.link(f, id); if (r) toast(r, true); App.render(); return true; };
  App.linkBar = () => { const f = from && App.task(from); return f && f.p === U.pid || f && !App.cur() ? `<div class="lkb" id="lkb" role="status"><span>Cliquez sur la tâche qui doit suivre <b>${esc(f.name)}</b></span><button class="btn sm pn" data-a="linkOff">Annuler</button></div>` : ''; };
  function anchor(id) { // partie visible de la barre
    const b = document.getElementById('b-' + id), g = $('#gantt'); if (!b || !g) return null; const r = b.getBoundingClientRect(), v = g.getBoundingClientRect(), left = Math.min(v.right - 40, Math.max(r.left, v.left + G.L + 8));
    return { left, right: Math.max(left, Math.min(r.right, v.right)), top: Math.max(v.top + HH, r.top), bottom: Math.min(v.bottom, r.bottom) };
  }

  /* ---------- Gestes : déplacer, étirer, relier, dessiner, élargir le tableau ---------- */
  const redraw = () => { G.rows = rowsOf(); morph($('#gchart'), chart(G.rows, G.s)); G.rows.forEach(r => { const i = r.k === 't' && !r.m.stone && document.getElementById('gd-' + r.id); if (i && i.value !== val(Core.amount(r.t, r.m.d))) i.value = val(Core.amount(r.t, r.m.d)); }); };
  function gesture(e, el, move, end) {
    const x0 = e.clientX, y0 = e.clientY; let raf = 0; moved = false;
    const mv = ev => {
      if (!moved) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; try { el.setPointerCapture(e.pointerId); } catch { } el.classList.add('busy'); }
      const g = $('#gantt'), r = g?.getBoundingClientRect(); if (r) { if (ev.clientX > r.right - 26) g.scrollLeft += 14; else if (ev.clientX < r.left + G.L + 14) g.scrollLeft -= 14; }
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => move(ev));
    };
    const up = ev => {
      cancelAnimationFrame(raf); el.classList.remove('busy'); for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) removeEventListener(n, f);
      tip(e, ''); end(ev, moved && ev.type === 'pointerup'); setTimeout(() => { moved = false; }, 0);
    };
    for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) addEventListener(n, f);
  }
  const dayAt = ev => { const r = $('#gchart').getBoundingClientRect(); return Math.floor(G.s.a + (ev.clientX - r.left) / G.s.ppd); };
  function over(ev, p, id) { // tâche visée, et de quel côté
    const r = $('#gchart').getBoundingClientRect(), x = ev.clientX - r.left, row = G.rows[Math.floor((ev.clientY - r.top) / RH)]; if (!row || row.k !== 't' || row.id === id || row.p.id !== p) return null;
    const b = box(row, G.s); return x > b.x1 - 26 && x < b.x2 + 26 ? { row, b, side: x < (b.x1 + b.x2) / 2 ? -1 : 1 } : null;
  }
  document.addEventListener('pointerdown', e => {
    const c = e.target.closest?.('#gchart,#gsz'); if (!c || e.button || !e.isPrimary || U.view !== 'gantt') return;
    if (c.id === 'gsz') { const w = G.L, x = e.clientX; return gesture(e, c, ev => { U.gl = Math.round(w + ev.clientX - x); App.render(); }, () => App.render()); }
    if (Store.ro || from) return; const bar = e.target.closest('[data-bar]'), dr = e.target.closest('[data-draw]');
    if (dr) {
      const row = G.rows.find(r => r.k === 'a' && r.id === dr.dataset.draw), a = dayAt(e), cal = row.pl.cal;
      return gesture(e, dr, ev => { const b = dayAt(ev); draft = { p: row.p, y: row.y, s: cal.toDay(cal.toIdx(Math.min(a, b))), e: Math.max(a, b) }; draft.e = Math.max(draft.s, cal.toDay(cal.toIdx(draft.e + 1) - 1)); redraw(); tip(ev, `<b>${D.span(draft.s, draft.e)}</b>, ${cal.toIdx(draft.e + 1) - cal.toIdx(draft.s)} j ouvrés`); }, (_, ok) => {
        const d = draft; draft = null; if (!ok || !d) return redraw(); const n = Math.max(1, cal.toIdx(d.e + 1) - cal.toIdx(d.s)), id = App.addTask(row.p.id, row.id, { name: 'Nouvelle tâche', dur: n }, { start: iso(d.s), deps: [] });
        U.sel = id; App.render(); const i = document.getElementById('gt-' + id); i?.focus({ preventScroll: true }); i?.select();
      });
    }
    if (!bar) return;
    const id = bar.dataset.bar, t = App.task(id), pl = App.planOf(t.p), m = pl.map[id], port = e.target.closest('[data-port]'), rs = e.target.closest('[data-rs]'), x0 = e.clientX, g = $('#gantt'), sc = g.scrollLeft, shift = ev => Math.round((ev.clientX - x0 + g.scrollLeft - sc) / G.s.ppd);
    if (port) {
      const side = +port.dataset.port, b = box(G.rows.find(r => r.id === id), G.s);
      return gesture(e, c, ev => {
        const o = over(ev, t.p, id), r = c.getBoundingClientRect(); aim = o?.row.id || null; redraw(); const x1 = side > 0 ? b.x2 + 6 : b.x1 - 6, x2 = o ? (o.side < 0 ? o.b.x1 - 4 : o.b.x2 + 4) : ev.clientX - r.left, y2 = o ? o.b.y : ev.clientY - r.top, mid = Math.max(24, Math.abs(x2 - x1) / 2);
        $('.lks', c).insertAdjacentHTML('beforeend', `<path class="pull" d="M${x1} ${b.y}C${x1 + side * mid} ${b.y} ${x2 + (o ? o.side : -side) * mid} ${y2} ${x2} ${y2}"/>`);
        tip(ev, o ? `<b>${esc(o.row.name)}</b><br>${Core.TYPES[(side > 0 ? 'F' : 'S') + (o.side < 0 ? 'S' : 'F')]}` : 'Lâchez sur la tâche à relier');
      }, (ev, ok) => { const o = ok && over(ev, t.p, id); aim = null; const r = o && App.link(id, o.row.id, (side > 0 ? 'F' : 'S') + (o.side < 0 ? 'S' : 'F')); if (r) toast(r, true); App.render(); });
    }
    let n = 0; const was = App.holder(id, pl);
    gesture(e, c, ev => {
      n = shift(ev); const part = rs ? Core.stretch(t, pl, +rs.dataset.rs, n) : Core.onDay(t, pl, m.s + n);
      App.ghost = { id, p: t.p, part }; redraw(); const z = App.planOf(t.p), k = z.map[id], d = z.e - pl.e, l = part.deps?.find(x => x.id === k.by);
      tip(ev, `<b>${m.stone ? D.week(k.e) : D.span(k.s, k.e)}</b>${m.stone ? '' : ', ' + App.durSaid(t, k.d)}${l && (!rs || l.id !== was?.id || l.lag !== was.lag) ? `<br>${esc(UI.cap(App.lagText(l, id)))}` : ''}${d ? `<br>Fin du projet : ${D.short(z.e)} (${d > 0 ? '+' : '−'} ${Math.abs(d)} j)` : ''}`);
    }, (_, ok) => {
      const gh = App.ghost; App.ghost = null; if (!ok || !gh) return ok === false && gh ? redraw() : undefined;
      if (rs) App.patchTask(id, gh.part); else if (n) App.moveTo(id, m.s + n);
      U.sel = id; App.render();
    });
  });
  /* Bulle d'un lien : type, décalage, tâche à insérer. La même sert au PERT. */
  App.linkPop = (at, a, b) => UI.openPop(at, () => {
    const x = App.task(a), y = App.task(b), l = y?.deps?.find(d => d.id === a); if (!x || !l) return null;
    /* Le lien qui fixe la date se lit tel quel ; pour un autre, on dit l'écart constaté et quelle tâche tient la date */
    const pl = App.planOf(y.p), by = App.holder(b, pl), s = !by ? '' : by.id === a ? `« ${y.name} » ${App.lagText(by, b)}.` : `En fait, « ${y.name} » ${App.lagText(l, b, Core.r2(pl.gap(l, b)))} : sa date est fixée par « ${App.task(by.id).name} ».`;
    return `<div class="pc"><h3>Lien</h3><p>De <b>${esc(x.name)}</b> vers <b>${esc(y.name)}</b></p><div class="two">${UI.field('Type', `<select id="lp-t" data-c="lkType" data-from="${a}" data-to="${b}">${Object.entries(Core.TYPES).map(([k, n]) => `<option value="${k}" ${k === l.type ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${UI.field('Décalage, ' + App.days(y), `<input type="text" inputmode="decimal" maxlength="7" id="lp-l" value="${val(pl.lag(l, b))}" data-c="lkLag" data-i="lkLag" data-from="${a}" data-to="${b}" autocomplete="off">`)}</div>
      <p id="lp-s">${esc(s)}</p><p class="mut">Un nombre négatif fait se chevaucher les deux tâches.</p><div class="row"><button class="btn sm" data-a="between" data-from="${a}" data-to="${b}">${ico('plus', 15)}Insérer une tâche</button><button class="btn sm dan" data-a="unlink" data-from="${a}" data-to="${b}">${ico('trash', 15)}Supprimer le lien</button></div></div>`;
  }, { focus: false });
  A.between = b => { // coupe le lien en deux autour d'une nouvelle tâche
    const { from: a, to: c } = b.dataset, id = Store.uid();
    UI.closePop(false); App.between(a, c, id, U.view === 'pert' ? App.spot(a, c) : {});
    U.sel = id; App.render(); App.reveal(id); App.card(id, () => U.view === 'gantt' ? anchor(id) : document.getElementById('n-' + id)); const q = $('#q-name'); q?.focus(); q?.select();
  };
  document.addEventListener('click', e => { const l = e.target.closest?.('#gchart [data-link]'); if (l) { const r = { left: e.clientX, right: e.clientX, top: e.clientY - 6, bottom: e.clientY + 6 }; App.linkPop(() => r, l.dataset.from, l.dataset.to); } });
  document.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey) || !e.target.closest?.('#gantt')) return; e.preventDefault(); zoomTo(Math.max(1.2, Math.min(200, G.s.ppd * Math.exp(-e.deltaY * .003))), e.clientX - $('#gantt').getBoundingClientRect().left - G.L); }, { passive: false });
  document.addEventListener('focusin', e => { const r = e.target.closest?.('.gl.t'); if (!r || U.view !== 'gantt' || App.ghost) return; if (U.sel !== r.dataset.row) { U.sel = r.dataset.row; App.render(); } App.reveal(r.dataset.row); });
  App.Keys.gantt = e => {
    const id = document.activeElement?.dataset?.bar || U.sel, t = id && App.task(id), k = e.key, d = { ArrowRight: 1, ArrowLeft: -1 }[k];
    if (t && d && !Store.ro) { const m = App.at(id), c = m.cal; if (e.shiftKey) { if (!m.stone) App.patchTask(id, { dur: App.stepDur(App.task(id), m.d, d) }, 'dur' + id); } else App.moveTo(id, c.toDay(c.toIdx(m.s) + d), 'jour' + id); return true; }
    if (t && (k === 'Delete' || k === 'Backspace')) { A.delTask({ dataset: { id } }); return true; }
    if (k === '+' || k === '=') { zoomTo(Math.min(200, G.s.ppd * 1.4)); return true; } if (k === '-') { zoomTo(Math.max(1.2, G.s.ppd / 1.4)); return true; }
    if (k === 't') { A.toToday(); return true; } if (k === 'c') { A.critical(); return true; }
    return false;
  };

  /* ---------- Export ---------- */
  App.draws.gantt = (W = 1640) => {
    const rows = rowsOf(true), h = 34, W0 = 320, y0 = 42, s = scale(rows, W - W0, true), H = rows.length * h, p = App.cur(), cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
    return {
      name: 'gantt ' + (p?.name || 'tous les projets'), title: p?.name || 'Tous les projets', sub: p ? App.ending(p) : '', w: W0 + s.W, h: y0 + H + 10, at: App.draws.gantt, head: y0,
      cuts: rows.filter((r, i) => i && (rows[i - 1].k === 't' || rows[i - 1].shut)).map(r => y0 + r.y), // jamais juste sous un titre de groupe
      body: K => {
        const v = K.v, o = [], tx = (x, y, t, st = '', c = '') => `<text x="${px(x)}" y="${px(y)}" class="${c}" style="${st}">${esc(t)}</text>`;
        if (s.ppd >= 5) { const cal = rows[0].pl.cal; for (let n = s.a; n < s.b; n++) if (!cal.isWork(n)) o.push(`<rect x="${px(W0 + s.x(n))}" y="${y0}" width="${px(Math.max(0, Math.min(s.ppd, s.W - s.x(n))))}" height="${H}" fill="${v['card-2']}"/>`); rows.forEach(r => { if (r.k === 't') extra(r).forEach(([n, k]) => o.push(`<rect x="${px(W0 + s.x(n))}" y="${y0 + r.y}" width="${px(k * s.ppd)}" height="${h}" fill="${K.hue(r.p.hue).soft}"/>`)); }); }
        months(s.a, s.b, s.ppd < 1.6 ? 3 : 1).forEach((n, i, l) => { const x = Math.max(0, s.x(n)), w = (i + 1 < l.length ? s.x(l[i + 1]) : s.W) - x; if (x) o.push(`<path d="M${px(W0 + x)} 2V${y0 + H}" stroke="${v.line}"/>`); const t = w > 110 ? UI.cap(D.month(n)) : w > 38 ? UI.cap(D.mon(n)) : ''; if (t) o.push(tx(W0 + x + 6, 14, t, '', 's')); });
        const every = [1, 2, 4].find(k => k * 7 * s.ppd >= 28); if (every) weeks(s).forEach((n, i) => { const x = s.x(n); if (i % every || x < 0) return; o.push(`<path d="M${px(W0 + x)} 24V${y0}" stroke="${v.line}"/>`); if (s.W - x > 26) o.push(tx(W0 + x + 4, 36, 'S' + Core.isoWeek(n), `font-size:11px;fill:${v.muted}`)); });
        rows.forEach(r => { o.push(`<path d="M0 ${y0 + r.y + h}H${W0 + s.W}" stroke="${v.line}"/>`); if (r.k !== 't') o.push(`<rect y="${y0 + r.y}" width="${W0 + s.W}" height="${h}" fill="${v['card-2']}"/>`); o.push(tx(r.k === 't' ? 30 : r.k === 'g' ? 14 : 6, y0 + r.y + h / 2 + 5, cut(r.name, r.k === 't' ? 38 : 34), r.k === 'p' ? 'font-size:16px' : '', r.k === 't' ? '' : 's')); });
        o.push(`<path d="M0 ${y0}H${W0 + s.W}" stroke="${v['line-strong']}"/>`);
        links(rows, s, h).forEach(l => { const c = U.crit && l.hot ? v.danger : v['line-strong']; o.push(`<g transform="translate(${W0} ${y0})" fill="none" opacity="${U.crit && !l.hot ? .4 : 1}"><path d="${l.d}" stroke="${c}" stroke-width="${U.crit && l.hot ? 2 : 1.3}"/><path d="${l.h}" fill="${c}"/></g>`); });
        if (s.now >= s.a && s.now <= s.b) { const x = W0 + s.x(s.now) + s.ppd / 2; o.push(`<path d="M${px(x)} ${y0 - 4}V${y0 + H}" stroke="${v.accent}" stroke-width="2"/>`); }
        rows.forEach(r => {
          const q = K.hue(r.p.hue), y = y0 + r.y + h / 2; if (r.k !== 't') { if (!r.l.length) return; const ms = r.l.map(t => r.pl.map[t.id]), x1 = W0 + s.x(Math.min(...ms.map(m => m.a))), w = Math.max(8, s.x(Math.max(...ms.map(m => m.b))) - (x1 - W0)), pr = Core.progress(r.l, r.pl, s.now).real, t = r.k === 'p' ? 10 : 6; o.push(`<rect x="${px(x1)}" y="${y - t / 2}" width="${px(w)}" height="${t}" rx="${t / 2}" fill="${q.soft}" stroke="${q.line}" stroke-width=".75"/><rect x="${px(x1)}" y="${y - t / 2}" width="${px(w * pr / 100)}" height="${t}" rx="${t / 2}" fill="${q.line}"/>`, tx(x1 + w + 10, y + 5, pr + ' %', '', 's')); if (r.shut) r.l.filter(x => x.type === 'jalon').forEach(x => { const c = W0 + s.x(r.pl.map[x.id].a); o.push(`<path d="M${px(c)} ${y - 8}l8 8-8 8-8-8z" fill="${q[3]}" stroke="${v.card}" stroke-width="1.5"/>`); }); return; }
          const { t, m } = r, b = box({ ...r, y: 0 }, s, 0), c = t.crit || 2, hot = U.crit && m.crit, dim = U.crit && !m.crit ? .5 : 1, w = b.x2 - b.x1, [lab, bad] = label(t, m, s.now), inside = !m.stone && !bad && lab.length * 7.2 + 18 < w;
          o.push(`<g opacity="${dim}">${m.stone ? `<path d="M${px(W0 + b.c)} ${y - 10}l10 10-10 10-10-10z" fill="${q[c]}" ${hot ? `stroke="${v.danger}" stroke-width="2.5"` : ''}/>` : `<rect x="${px(W0 + b.x1)}" y="${y - 12}" width="${px(w)}" height="24" rx="${Math.min(7, w / 3)}" fill="${q[c]}" ${hot ? `stroke="${v.danger}" stroke-width="2.5"` : ''}/>${w > 26 && t.prog ? `<rect x="${px(W0 + b.x1 + 8)}" y="${y + 6}" width="${px((w - 16) * t.prog / 100)}" height="2.5" rx="1.25" fill="${q['on' + c]}"/>` : ''}`}${lab ? tx(W0 + (inside ? b.x1 + 9 : b.x2 + 17), y + (inside ? 2.5 : 5), lab, `font-size:13px;fill:${inside ? q['on' + c] : bad ? v.danger : v.muted}`, inside ? '' : 'halo') : ''}</g>`);
        });
        return o.join('');
      }
    };
  };
}
