const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../js/core.js');
const P = (o = {}) => ({ id: 'p', start: '2026-01-05', days: 5, hol: true, ...o }); // lundi 5 janvier 2026
const T = (id, dur, deps = [], o = {}) => ({ id, name: id, type: dur ? 'tache' : 'jalon', dur, deps: deps.map(d => typeof d === 'string' ? { id: d, type: 'FS', lag: 0 } : d), ...o });
const span = (pl, id) => [C.toIso(pl.map[id].s), C.toIso(pl.map[id].e)];

test('dates : aller-retour, semaine ISO, jour de semaine', () => {
  assert.equal(C.toIso(C.toInt('2026-02-28') + 1), '2026-03-01');
  assert.equal(C.dow(C.toInt('2026-01-05')), 0);
  assert.equal(C.isoWeek(C.toInt('2026-01-05')), 2);
  assert.equal(C.isoWeek(C.toInt('2027-01-01')), 53);
});
test('jours fériés 2026 : Pâques, Ascension, Pentecôte', () => {
  const h = C.holidays(2026);
  ['2026-04-06', '2026-05-14', '2026-05-25', '2026-12-25'].forEach(d => assert.ok(h.has(C.toInt(d)), d));
  assert.equal(h.size, 11);
});
test('fin → début saute le week-end', () => {
  const pl = C.plan(P(), [T('a', 5), T('b', 3, ['a'])]);
  assert.deepEqual(span(pl, 'a'), ['2026-01-05', '2026-01-09']);
  assert.deepEqual(span(pl, 'b'), ['2026-01-12', '2026-01-14']);
});
test('un jour férié allonge la tâche, sauf si on les ignore', () => {
  assert.deepEqual(span(C.plan(P({ start: '2026-04-03' }), [T('a', 2)]), 'a'), ['2026-04-03', '2026-04-07']);
  assert.deepEqual(span(C.plan(P({ start: '2026-04-03', hol: false }), [T('a', 2)]), 'a'), ['2026-04-03', '2026-04-06']);
});
test('semaine de 7 jours', () => {
  assert.deepEqual(span(C.plan(P({ days: 7 }), [T('a', 8)]), 'a'), ['2026-01-05', '2026-01-12']);
});
test('liens début-début, fin-fin, début-fin et décalages', () => {
  const pl = C.plan(P(), [T('a', 10), T('ss', 3, [{ id: 'a', type: 'SS', lag: 2 }]), T('ff', 4, [{ id: 'a', type: 'FF', lag: 0 }]),
    T('sf', 2, [{ id: 'a', type: 'SF', lag: 5 }]), T('neg', 5, [{ id: 'a', type: 'FS', lag: -2 }])]);
  assert.equal(span(pl, 'ss')[0], '2026-01-07');
  assert.equal(span(pl, 'ff')[1], span(pl, 'a')[1]);
  assert.equal(span(pl, 'sf')[1], '2026-01-09');
  assert.equal(span(pl, 'neg')[0], '2026-01-15');
});
test('chemin critique et marges', () => {
  const pl = C.plan(P(), [T('a', 5), T('b', 10, ['a']), T('c', 3, ['a']), T('d', 2, ['b', 'c'])]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(i => pl.map[i].slack), [0, 0, 7, 0]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(i => pl.map[i].crit), [true, true, false, true]);
  assert.equal(pl.map.c.freeSlack, 7);
  assert.ok(pl.tight({ id: 'b', type: 'FS' }, 'd'));
  assert.ok(!pl.tight({ id: 'c', type: 'FS' }, 'd'));
});
test('marges avec liens début-début et fin-fin', () => {
  const pl = C.plan(P(), [T('a', 10), T('b', 4, [{ id: 'a', type: 'SS', lag: 1 }]), T('c', 6, [{ id: 'a', type: 'FF', lag: 0 }])]);
  assert.equal(pl.map.b.slack, 5);
  assert.equal(pl.map.c.slack, 0);
  assert.equal(pl.map.a.slack, 0);
});
test('jalon : fin de journée après une tâche, début de journée sans prédécesseur', () => {
  const pl = C.plan(P(), [T('go', 0), T('a', 5, ['go']), T('ok', 0, ['a']), T('b', 1, ['ok'])]);
  assert.deepEqual(span(pl, 'go'), ['2026-01-05', '2026-01-05']);
  assert.deepEqual(span(pl, 'a'), ['2026-01-05', '2026-01-09']);
  assert.deepEqual(span(pl, 'ok'), ['2026-01-09', '2026-01-09']);
  assert.deepEqual(span(pl, 'b'), ['2026-01-12', '2026-01-12']);
});
test('« pas avant le » retarde mais ne devance jamais un prédécesseur', () => {
  const a = T('a', 5);
  assert.equal(span(C.plan(P(), [a, T('b', 2, ['a'], { start: '2026-01-20' })]), 'b')[0], '2026-01-20');
  assert.equal(span(C.plan(P(), [a, T('b', 2, ['a'], { start: '2026-01-06' })]), 'b')[0], '2026-01-12');
  assert.equal(span(C.plan(P(), [a, T('j', 0, ['a'], { start: '2026-01-20' })]), 'j')[0], '2026-01-20');
});
test('boucles : détectées avant création, sans blocage si présentes', () => {
  const l = [T('a', 1), T('b', 1, ['a']), T('c', 1, ['b'])];
  assert.deepEqual(C.wouldLoop(l, 'c', 'a'), ['a', 'b', 'c']);
  assert.equal(C.wouldLoop(l, 'a', 'c'), null);
  const pl = C.plan(P(), [T('x', 1, ['y']), T('y', 1, ['x'])]);
  assert.equal(pl.cyc.length, 2); assert.ok(pl.map.x && pl.map.y);
});
test('un prédécesseur supprimé est ignoré', () => {
  assert.equal(span(C.plan(P(), [T('b', 2, ['zz'])]), 'b')[0], '2026-01-05');
});
test('avancement réel et théorique pondérés par la durée', () => {
  const l = [T('a', 5, [], { prog: 100 }), T('b', 15, ['a'], { prog: 0 })], pl = C.plan(P(), l);
  const r = C.progress(l, pl, C.toInt('2026-01-16'));
  assert.equal(r.real, 25); assert.equal(r.plan, 50); assert.equal(r.done, 1); assert.equal(r.late, 0);
  assert.equal(C.status(l[1], pl.map.b, C.toInt('2026-03-01')), 'late');
  assert.equal(C.status(l[1], pl.map.b, C.toInt('2026-01-12')), 'start');
});
test('PERT : durée attendue, écart type, probabilité', () => {
  const l = [T('a', 10, [], { eo: 8, em: 10, ep: 18 }), T('b', 5, ['a'], { eo: 4, em: 5, ep: 6 })], pl = C.plan(P(), l), r = C.risk(l, pl);
  assert.equal(C.te(l[0]), 11); assert.deepEqual(r.path, ['a', 'b']);
  assert.ok(Math.abs(r.mean - pl.end - 1) < 1e-9);
  assert.ok(Math.abs(r.sd - Math.hypot(10 / 6, 2 / 6)) < 1e-9);
  assert.ok(Math.abs(C.phi(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(C.chance(r, pl, pl.cal.toDay(pl.end)) - 0.5) < 1e-6);
});
test('saisie rapide', () => {
  assert.deepEqual(C.parse('usinage carter 10j @Marc après Fonderie'), { type: 'tache', dur: 10, lead: 'Marc', after: 'Fonderie', name: 'Usinage carter' });
  assert.deepEqual(C.parse('Essais 2 semaines @Claire M.'), { type: 'tache', dur: 10, lead: 'Claire M.', after: null, name: 'Essais' });
  assert.equal(C.parse('jalon Revue de conception').type, 'jalon');
  assert.equal(C.parse('jalon: Revue').name, 'Revue');
  assert.equal(C.parse('Monter 3 vérins').dur, null);
  assert.equal(C.parse('Audit > Plan de contrôle 3j').after, 'Plan de contrôle');
});
test('contrôle : isolée, sans pilote, échéance dépassée, groupe sans jalon', () => {
  const l = [T('a', 5, [], { g: 'g', lead: 'X', due: '2026-01-07' }), T('b', 5, [], { g: 'g' })], pl = C.plan(P(), l);
  const k = C.check(P(), [{ id: 'g', name: 'G' }], l, pl, C.toInt('2026-01-05')).map(x => x.k + ':' + x.id);
  ['due:a', 'link:a', 'link:b', 'lead:b', 'stone:g'].forEach(x => assert.ok(k.includes(x), x));
});
test('placement PERT : colonnes par rang, aucun chevauchement', () => {
  const l = [T('a', 1), T('b', 1, ['a']), T('c', 1, ['a']), T('d', 1, ['b', 'c']), T('e', 1, ['a', 'd'])], { xy, routes } = C.layout(l);
  assert.ok(xy.a.x < xy.b.x && xy.b.x === xy.c.x && xy.c.x < xy.d.x && xy.d.x < xy.e.x);
  assert.ok(Math.abs(xy.b.y - xy.c.y) >= 96);
  assert.equal(routes['a>e'].length, 2);
});

test('liste tapée : groupes, durées, pilotes', () => {
  const r = C.parseList('Étude :\n- Analyse des flux 2 sem @Marc\n1) Plans 10j\nJalon Revue de conception\n\n# Réalisation\nUsinage 5j après Plans');
  assert.deepEqual(r.map(x => [x.g, x.name, x.type, x.dur, x.lead]), [['Étude', 'Analyse des flux', 'tache', 10, 'Marc'], ['Étude', 'Plans', 'tache', 10, null], ['Étude', 'Revue de conception', 'jalon', null, null], ['Réalisation', 'Usinage', 'tache', 5, null]]);
  assert.equal(r[3].after, 'Plans');
});
test('tableau Excel avec titres de colonnes, dans le désordre', () => {
  const r = C.parseList('Phase\tResponsable\tTâche\tDurée\tDate de début\tFin\nÉtude\tJulien R.\tAnalyse\t10 j\t05/01/2027\t18/01/2027\n\tSofia L.\tConsultation\t2 sem\t\t\nPose\t\tRéception\t0\t\t');
  assert.deepEqual(r.map(x => [x.g, x.name, x.type, x.dur, x.lead, x.start, x.end]), [['Étude', 'Analyse', 'tache', 10, 'Julien R.', '2027-01-05', '2027-01-18'], ['Étude', 'Consultation', 'tache', 10, 'Sofia L.', null, null], ['Pose', 'Réception', 'jalon', 0, null, null, null]]);
});
test('tableau Excel sans titres : colonnes devinées, lignes de titre seules', () => {
  const r = C.parseList('Étude\t\t\nAnalyse des flux\t10\tMarc\nCahier des charges\t5\tClaire\nPose\t\t\nLivraison\t3\tMarc');
  assert.deepEqual(r.map(x => [x.g, x.name, x.dur, x.lead]), [['Étude', 'Analyse des flux', 10, 'Marc'], ['Étude', 'Cahier des charges', 5, 'Claire'], ['Pose', 'Livraison', 3, 'Marc']]);
});
test('liste : dates impossibles et textes vides ignorés', () => {
  assert.deepEqual(C.parseList(''), []);
  assert.equal(C.parseList('Tâche\tDébut\nMontage\t31/02/2027')[0].start, null);
  assert.equal(C.parseList('Montage du bâti')[0].name, 'Montage du bâti');
});

test('tableau collé : une ligne seule est un titre, un jalon ou une tâche', () => {
  const l = C.parseList('Tâche\tDurée\tPilote\nÉtude\t\t\nPlans\t3\tMarc\nJalon Restitution\t\t\nNettoyage\t\t');
  assert.deepEqual(l.map(x => [x.g, x.name, x.type]), [['Étude', 'Plans', 'tache'], ['Étude', 'Restitution', 'jalon'], ['Étude', 'Nettoyage', 'tache']]);
});

/* ---------- Décalages, durées décimales, travail le samedi ---------- */
const lk = (id, type = 'FS', lag = 0) => ({ id, type, lag }), edit = (l, id, part) => l.map(t => t.id === id ? { ...t, ...part } : t);
test('déplacer une tâche reliée change son décalage, et saisir un décalage la replace', () => {
  const p = P({ start: '2027-01-14' }), l = [T('a', 4), T('b', 5, [lk('a', 'SS', 2)])], pl = C.plan(p, l);
  assert.equal(span(pl, 'b')[0], '2027-01-18');
  const mv = edit(l, 'b', C.onDay(l[1], pl, C.toInt('2027-01-21'))), p2 = C.plan(p, mv);
  assert.deepEqual(mv[1].deps, [lk('a', 'SS', 5)]); assert.equal(mv[1].start, undefined); assert.equal(span(p2, 'b')[0], '2027-01-21');
  assert.equal(span(C.plan(p, edit(mv, 'b', { deps: [lk('a', 'SS', 1)] })), 'b')[0], '2027-01-15');
  assert.equal(C.onDay(mv[1], p2, C.toInt('2027-01-14')).deps[0].lag, 0);
});
test('date posée à la main sur une tâche déjà reliée : le lien affiche le décalage réel, sans rien déplacer', () => {
  const p = P({ start: '2027-01-14' }), l = [T('a', 4), T('b', 5, [lk('a', 'SS', 2)], { start: '2027-01-21' })], pl = C.plan(p, l);
  assert.equal(span(pl, 'b')[0], '2027-01-21'); assert.equal(pl.lag(l[1].deps[0], 'b'), 5);
  const fixed = C.place(l[1], pl, pl.map.b.S); assert.deepEqual(fixed, { start: undefined, deps: [lk('a', 'SS', 5)] });
  assert.deepEqual(span(C.plan(p, edit(l, 'b', fixed)), 'b'), span(pl, 'b'));
});
test('plusieurs prédécesseurs : seul le lien qui tient la tâche change', () => {
  const l = [T('a', 5), T('b', 3), T('c', 2, ['a', 'b'])], pl = C.plan(P(), l), day = d => C.onDay(l[2], pl, C.toInt(d)).deps.map(x => x.lag);
  assert.equal(pl.map.c.by, 'a');
  assert.deepEqual(day('2026-01-14'), [2, 0]); // plus tard : a la retient
  assert.deepEqual(day('2026-01-08'), [-2, 0]); // elle chevauche a, et colle à b
  assert.deepEqual(day('2026-01-07'), [-3, -1]);
});
test('décalage négatif : la tâche peut commencer avant la fin de la précédente, et même avant le projet', () => {
  const l = [T('a', 5), T('b', 2, ['a'])], pl = C.plan(P(), l), t = { ...l[1], ...C.onDay(l[1], pl, C.toInt('2026-01-02')) };
  assert.equal(t.deps[0].lag, -6); const p2 = C.plan(P(), [l[0], t]); assert.equal(span(p2, 'b')[0], '2026-01-02');
  assert.ok(C.check(P(), [], [l[0], t], p2, C.toInt('2026-01-02')).some(x => x.k === 'early' && x.id === 'b'));
});
test('tâche libre : la déplacer change sa date', () => {
  const l = [T('a', 5)], pl = C.plan(P(), l);
  assert.deepEqual(C.onDay(l[0], pl, C.toInt('2026-01-20')), { start: '2026-01-20' }); assert.deepEqual(C.place(l[0], pl, pl.map.a.S), {});
});
test('0,2 jour : la suite commence le même jour, cinq tâches remplissent une journée', () => {
  const l = [T('a', .2), ...['b', 'c', 'd', 'e'].map((x, i) => T(x, .2, ['abcd'[i]])), T('f', 1, ['e'])], pl = C.plan(P(), l);
  'abcde'.split('').forEach(x => assert.deepEqual(span(pl, x), ['2026-01-05', '2026-01-05']));
  assert.equal(C.r2(pl.map.e.F - pl.P0), 1); assert.deepEqual(span(pl, 'f'), ['2026-01-06', '2026-01-06']); assert.ok(l.every(t => pl.map[t.id].crit));
  assert.equal(pl.map.c.a, C.toInt('2026-01-05') + .4);
});
test('durées et décalages décimaux : chevauchent deux jours, franchissent le week-end', () => {
  const pl = C.plan(P(), [T('a', 4.5), T('b', 1.5, ['a']), T('c', .5, [lk('b', 'FS', -.25)]), T('j', 0, ['a'])]);
  assert.deepEqual(span(pl, 'b'), ['2026-01-09', '2026-01-12']); assert.equal(C.r2(pl.map.c.S - pl.P0), 6); assert.deepEqual(span(pl, 'c'), ['2026-01-13', '2026-01-13']); // il ne reste pas assez du lundi pour c
  assert.deepEqual(span(pl, 'j'), ['2026-01-09', '2026-01-09']);
});
test('fin choisie : la durée suit, décimales gardées ; refusée avant le début', () => {
  const l = [T('a', 2.5), T('b', 10, [lk('a', 'FF')])], pl = C.plan(P({ start: '2026-01-12' }), [T('a', 12), T('b', 10, [lk('a', 'FF')])]);
  const one = C.plan(P(), [l[0]]); assert.equal(C.until(l[0], one, C.toInt('2026-01-08')).dur, 3.5); assert.equal(C.until(l[0], one, C.toInt('2026-01-05')).dur, .5); assert.equal(C.until(l[0], one, C.toInt('2026-01-02')), null);
  const u = C.until({ ...l[1] }, pl, pl.map.b.e + 1); assert.equal(u.dur, 11); assert.equal(u.deps[0].lag, 1); // lien fin à fin : le début ne bouge pas, la fin s'éloigne
});
test('bord de barre : la durée tombe sur un nombre entier de jours', () => {
  const l = [T('a', .2), T('b', 3, ['a'])], pl = C.plan(P(), l);
  assert.equal(C.stretch(l[0], pl, 1, 1).dur, 1); assert.equal(C.stretch(l[0], pl, 1, -1).dur, .2); assert.equal(C.stretch(l[1], pl, 1, 1).dur, 4); assert.equal(C.stretch(l[1], pl, 1, -9).dur, 1);
  const s = C.stretch(l[1], pl, -1, 1); assert.equal(s.dur, 2); assert.equal(s.deps[0].lag, 1);
});
test('boutons plus et moins : jour par jour, puis dixième par dixième', () => {
  const run = (d, dir, n) => { const o = []; while (n--) o.push(d = C.step(d, dir)); return o; };
  assert.deepEqual(run(3, -1, 5), [2, 1, .9, .8, .7]); assert.deepEqual(run(.8, 1, 4), [.9, 1, 2, 3]); assert.deepEqual(run(.2, -1, 3), [.1, .1, .1]);
  assert.equal(C.step(2.5, 1), 3); assert.equal(C.step(2.5, -1), 2); assert.equal(C.step(.25, 1), .3); assert.equal(C.step(.25, -1), .2);
});
/* Tâche b de trois jours entre a et c, qui travaille en plus les jours donnés */
const extra = we => ['b', 'c'].map(x => span(C.plan(P(), [T('a', 5), T('b', 3, ['a'], { we }), T('c', 1, ['b'])]), x).join(' '));
test('travail le samedi : seule la tâche concernée en profite', () => {
  assert.deepEqual(extra(), ['2026-01-12 2026-01-14', '2026-01-15 2026-01-15']);
  assert.deepEqual(extra(['sam']), ['2026-01-10 2026-01-13', '2026-01-14 2026-01-14']);
});
test('travail le samedi : dimanches et jours fériés restent chômés, même demandés dans une ancienne version', () => {
  assert.deepEqual(extra(['sam', 'dim']), extra(['sam'])); assert.deepEqual(extra(['dim']), extra()); assert.deepEqual(extra(['fer']), extra());
  assert.deepEqual(span(C.plan(P({ start: '2026-08-15' }), [T('a', 1, [], { we: ['sam', 'fer'] })]), 'a'), ['2026-08-17', '2026-08-17']); // samedi 15 août
  assert.deepEqual([undefined, ['dim'], ['sam'], ['sam', 'dim']].map(we => C.sat({ we })), [false, false, true, true]);
});
test('travail le samedi : décalage compté dans le calendrier de la tâche, un samedi peut être choisi', () => {
  const l = [T('a', 3), T('b', 2, ['a'], { we: ['sam'] })], pl = C.plan(P(), l), t = { ...l[1], ...C.onDay(l[1], pl, C.toInt('2026-01-10')) };
  assert.equal(t.deps[0].lag, 2); assert.deepEqual(span(C.plan(P(), [l[0], t]), 'b'), ['2026-01-10', '2026-01-12']);
});

/* ---------- Horaire : journée, 2×8 ou 3×8 ---------- */
const turn = (t, n) => ({ ...t, ...C.shift(t, n) });
test('horaire : en 2×8 la durée est divisée par deux, en 3×8 par trois, et la suite avance', () => {
  const at = n => { const l = [turn(T('a', 10), n), T('b', 1, ['a'])], pl = C.plan(P(), l); return [pl.map.a.d, C.teams(l[0]), ...span(pl, 'a'), C.toIso(pl.map.b.s)]; };
  assert.deepEqual(at(1), [10, 1, '2026-01-05', '2026-01-16', '2026-01-19']);
  assert.deepEqual(at(2), [5, 2, '2026-01-05', '2026-01-09', '2026-01-12']);
  assert.deepEqual(at(3), [3.33, 3, '2026-01-05', '2026-01-08', '2026-01-09']); // b, d’un jour, ne part pas sur le reste du jeudi
});
test('horaire : aller et retour sans perte, même quand la durée ne tombe pas juste', () => {
  for (const d of [.2, .25, 1, 2.5, 5, 7, 10, 13, 41]) { let t = T('a', d); for (const n of [3, 2, 3, 1]) t = turn(t, n); assert.equal(t.dur, d); assert.equal(t.eq, undefined); assert.equal(C.teams(t), 1); }
});
test('horaire : une durée retouchée en 2×8 compte double en journée', () => {
  assert.equal(turn({ ...turn(T('a', 5), 2), dur: 3 }, 1).dur, 6);
});
test('horaire : les trois estimations suivent la durée, les absentes restent absentes', () => {
  const t = turn(T('a', 6, [], { eo: 4, em: 6, ep: 11 }), 2); assert.deepEqual([t.eo, t.em, t.ep], [2, 3, 5.5]);
  assert.deepEqual(Object.keys(C.shift(T('a', 6, [], { em: 6 }), 3)).sort(), ['dur', 'em', 'eq']);
  assert.deepEqual(turn(turn(T('a', 5, [], { eo: 4, em: 5, ep: 7 }), 3), 1).ep, 7);
});
/* Tâche de dix jours dès le lundi 5, vue le jeudi 8 : trois jours sont passés, sept restent */
const THU = C.toInt('2026-01-08'), past = (t, now = THU) => C.spent(t, C.plan(P(), [t]), now), turnAt = (t, n, now) => ({ ...t, ...C.shift(t, n, past(t, now)) });
test('horaire : sur une tâche commencée, seuls les jours à venir raccourcissent', () => {
  const t = T('a', 10, [], { prog: 25 }); assert.equal(past(t), 3); assert.equal(turnAt(t, 2).dur, 6.5);
  let u = t; for (const n of [3, 2, 3, 1]) u = turnAt(u, n); assert.equal(u.dur, 10); assert.equal(u.eq, undefined);
});
test('horaire : pas encore commencée, toute la durée raccourcit, même si sa date est passée', () => {
  assert.equal(past(T('a', 10)), 0); assert.equal(turnAt(T('a', 10), 2).dur, 5);
  assert.equal(past(T('a', 10, [], { prog: 25, start: '2026-02-02' })), 0);
});
test('horaire : une tâche terminée, ou dont la fin est passée, garde sa durée exacte', () => {
  const late = C.toInt('2026-02-02'), third = turn(T('a', 10, [], { prog: 50 }), 3);
  assert.equal(turnAt(T('a', 10, [], { prog: 100 }), 2).dur, 10); assert.equal(turnAt(T('a', 10, [], { prog: 50 }), 2, late).dur, 10); assert.equal(turnAt(third, 1, late).dur, third.dur);
});
test('horaire : les estimations d’une tâche commencée suivent la même règle', () => {
  const t = turnAt(T('a', 10, [], { prog: 25, eo: 2, em: 9, ep: 13 }), 2); assert.deepEqual([t.eo, t.em, t.ep], [2, 6, 8]);
});
test('horaire : un week-end au milieu ne compte pas dans les jours passés', () => {
  const t = T('a', 10, [], { prog: 25 }); ['2026-01-10', '2026-01-11', '2026-01-12'].forEach(d => assert.equal(past(t, C.toInt(d)), 5, d)); assert.equal(past({ ...t, we: ['sam'] }, C.toInt('2026-01-12')), 6);
});
test('horaire : tenue par sa fin, commencée ou non, la tâche garde sa fin et son lien ; toute la durée change', () => {
  for (const prog of [0, 25]) {
    const l = [T('a', 10), T('b', 10, [{ id: 'a', type: 'FF', lag: 0 }], { prog })], go = (l, n) => [l[0], { ...l[1], ...C.shift(l[1], n, C.spent(l[1], C.plan(P(), l), THU)) }], two = go(l, 2), pl = C.plan(P(), two);
    assert.deepEqual([pl.map.b.d, ...span(pl, 'b')], [5, '2026-01-12', '2026-01-16']); assert.deepEqual(two[1].deps, l[1].deps); assert.equal(go(two, 1)[1].dur, 10);
  }
});
test('horaire : un lien Fin → Fin qui ne tient pas encore la tâche ne fausse pas le retour', () => {
  const l = [T('a', 8), T('b', 10, [{ id: 'a', type: 'FF', lag: 0 }], { prog: 25 })], go = (l, n) => [l[0], { ...l[1], ...C.shift(l[1], n, C.spent(l[1], C.plan(P(), l), THU)) }]; assert.equal(go(go(l, 2), 1)[1].dur, 10);
});
test('horaire : une valeur inconnue vaut une journée', () => {
  [undefined, null, 0, 1, 4, '2', 'x'].forEach(eq => assert.equal(C.teams({ eq }), 1, String(eq)));
});
test('saisie : « 10j en 2x8 » donne l’horaire, une cote « 2x8 » reste dans le nom', () => {
  assert.deepEqual(C.parse('Usinage carter 10j en 2x8 @Marc'), { type: 'tache', dur: 10, eq: 2, lead: 'Marc', after: null, name: 'Usinage carter' });
  assert.deepEqual(C.parse('Usinage après Fonderie 2 sem en 3 × 8'), { type: 'tache', dur: 10, eq: 3, lead: null, after: 'Fonderie', name: 'Usinage' });
  assert.equal(C.parse('Usinage 10j en 2*8').eq, 2); assert.equal(C.parse('Usinage 10 jours en 3X8').eq, 3);
  assert.deepEqual(C.parse('Percer 2x8 mm 3j'), { type: 'tache', dur: 3, lead: null, after: null, name: 'Percer 2x8 mm' });
  assert.equal(C.parse('Passage en 2x8 de la ligne 5j').name, 'Passage en 2x8 de la ligne');
});
test('tableau collé : l’horaire est lu dans sa colonne, avec ou sans titre', () => {
  assert.deepEqual(C.parseList('Tâche\tDurée\tHoraire\nUsinage\t10\t2×8\nPose\t5\tJournée\nFraisage\t3 j\t3 x 8').map(x => [x.name, x.dur, x.eq]), [['Usinage', 10, 2], ['Pose', 5, undefined], ['Fraisage', 3, 3]]);
  assert.deepEqual(C.parseList('Usinage\t10\t2x8\tMarc\nPose\t5\t3x8\tClaire').map(x => [x.name, x.dur, x.eq, x.lead]), [['Usinage', 10, 2, 'Marc'], ['Pose', 5, 3, 'Claire']]);
  assert.deepEqual(C.parseList('- Usinage 10j en 2x8\n- Pose 5j').map(x => [x.name, x.dur, x.eq]), [['Usinage', 10, 2], ['Pose', 5, undefined]]);
});
test('tableau collé : une colonne « Équipe » qui nomme des ateliers ne change rien', () => {
  const l = C.parseList('Équipe\tDurée\nMontage\t5\nCâblage\t3\nPeinture\t2'); assert.deepEqual(l.slice(-3).map(x => [x.name, x.dur, x.eq]), [['Montage', 5, undefined], ['Câblage', 3, undefined], ['Peinture', 2, undefined]]);
});
test('saisie : décimales avec virgule ou point', () => {
  assert.equal(C.parse('Contrôle visuel 0,2j @Marc').dur, .2); assert.equal(C.parse('Contrôle 0.5 jour').dur, .5); assert.equal(C.parse('Essais 1,5 sem').dur, 7.5);
  assert.deepEqual(C.parse('Relevé après Montage 0,25j'), { type: 'tache', dur: .25, lead: null, after: 'Montage', name: 'Relevé' });
  assert.deepEqual(C.parseList('Tâche\tDurée\nRelevé\t0,2 j\nPose\t2,5\nEssai\t0.5 sem').map(x => x.dur), [.2, 2.5, 2.5]);
});

/* ---------- Durées en heures : 8 h par jour et par équipe, heures en centièmes (3,5 h = 3 h 30) ---------- */
const H = (id, h, deps = [], o = {}) => T(id, h / (8 * (o.eq || 1)), deps, { u: 'h', ...o });
test('heures : conversion dans les deux sens, une journée vaut 8 h par équipe', () => {
  assert.equal(C.amount(T('a', 5)), 5);
  assert.equal(C.amount(H('a', 3.5)), 3.5);
  assert.equal(C.amount(T('a', 1, [], { u: 'h', eq: 2 })), 16);
  assert.equal(C.toDays({ u: 'h' }, 3.5), .4375);
  assert.equal(C.toDays({ u: 'h', eq: 3 }, 12), .5);
  assert.equal(C.toDays({}, 3.5), 3.5);
  for (const eq of [1, 2, 3]) for (const h of [.25, 1.33, 3.33, 7.77, 123.45]) assert.equal(C.amount(H('a', h, [], { eq })), h, `${h} h en ${eq} équipes`);
});
test('heures : deux tâches de 4 h tiennent dans la même journée, la troisième passe au lendemain', () => {
  const pl = C.plan(P(), [H('a', 4), H('b', 4, ['a']), H('c', 4, ['b'])]);
  assert.deepEqual(['a', 'b', 'c'].map(i => span(pl, i)[0]), ['2026-01-05', '2026-01-05', '2026-01-06']);
});
test('heures : des tiers de journée (8 h en 3×8) retombent juste en fin de jour', () => {
  const l = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i, all) => H(id, 8, i ? [all[i - 1]] : [], { eq: 3 })), pl = C.plan(P(), l);
  assert.deepEqual(l.map(t => span(pl, t.id)[0].slice(-2)), ['05', '05', '05', '06', '06', '06', '07']);
  assert.deepEqual(l.map(t => span(pl, t.id)[1].slice(-2)), ['05', '05', '05', '06', '06', '06', '07']);
});
test('heures : fin choisie et tâche déplacée, sans perdre les fractions', () => {
  const t = H('a', 3.5), pl = C.plan(P(), [t]), u = C.until(t, pl, C.toInt('2026-01-07'));
  assert.equal(C.amount({ ...t, ...u }), 19.5);
  const a = H('a', 3.5), b = H('b', 2, ['a']), p2 = C.plan(P(), [a, b]), moved = { ...b, ...C.onDay(b, p2, C.toInt('2026-01-08')) };
  assert.equal(span(C.plan(P(), [a, moved]), 'b')[0], '2026-01-08');
});
test('heures : changer d’horaire garde le nombre d’heures, tâche pas commencée, en cours ou finie', () => {
  for (const past of [0, 4, Infinity]) {
    const t = H('a', 80), two = { ...t, ...C.shift(t, 2, past) }, three = { ...two, ...C.shift(two, 3, past) }, back = { ...three, ...C.shift(three, 1, past) };
    assert.deepEqual([two, three, back].map(x => C.amount(x)), [80, 80, 80], 'jours passés : ' + past);
    assert.ok(Math.abs(back.dur - t.dur) < 1e-9);
  }
  assert.equal(C.shift(H('a', 80), 2, 0).dur, 5);
  assert.equal(C.shift(H('a', 80), 2, 4).dur, 7); // 4 jours faits, les 48 h restantes à 16 h par jour
  const t = H('a', 80), two = { ...t, ...C.shift(t, 2, 4) };
  assert.equal(C.toDays(two, 96), 8); // 16 h de plus : un jour de 2×8 de plus
});
test('heures : saisie « 3,5h » ou « 16 heures en 2x8 » dans le nom', () => {
  assert.deepEqual(C.parse('Usinage 3,5h @Marc'), { type: 'tache', dur: .4375, lead: 'Marc', after: null, u: 'h', name: 'Usinage' });
  const r = C.parse('Montage 16 heures en 2x8'); assert.deepEqual([r.dur, r.u, r.eq, r.name], [1, 'h', 2, 'Montage']);
  const s = C.parse('Contrôle après Usinage 2h'); assert.deepEqual([s.dur, s.after, s.name], [.25, 'Usinage', 'Contrôle']);
  assert.equal(C.parse('Essai 10j').u, undefined);
});
test('heures : lues dans un tableau collé, colonne en heures ou valeurs « 16h »', () => {
  const a = C.parseList('Tâche\tDurée (h)\nPerçage\t3,5\nMontage\t16'); assert.deepEqual(a.map(x => [x.name, x.dur, x.u]), [['Perçage', .4375, 'h'], ['Montage', 2, 'h']]);
  const b = C.parseList('Tâche\tDurée\tHoraire\nPerçage\t3,5 h\t\nMontage\t16h\t2x8\nÉtude\t5\t'); assert.deepEqual(b.map(x => [x.dur, x.u, x.eq]), [[.4375, 'h', undefined], [1, 'h', 2], [5, undefined, undefined]]);
  const c = C.parseList('Tâche\tDurée (j ouvrés)\tDurée (h)\nPerçage\t0,44\t3,5\nÉtude\t5\t'); assert.deepEqual(c.map(x => [x.dur, x.u]), [[.4375, 'h'], [5, undefined]]); // l’export du site, recollé
  const d = C.parseList('Perçage\t3,5h\nMontage\t16h'); assert.deepEqual(d.map(x => [x.name, x.dur, x.u]), [['Perçage', .4375, 'h'], ['Montage', 2, 'h']]);
});
test('heures : ce qu’on tape dans le champ durée, avec ou sans unité', () => {
  assert.deepEqual(C.typed({ u: 'h', dur: 1 }, '3,5'), { dur: .4375, u: 'h' });
  assert.deepEqual(C.typed({ dur: 1 }, '4h'), { dur: .5, u: 'h' });
  assert.deepEqual(C.typed({ u: 'h', dur: 1 }, '2 j'), { dur: 2, u: undefined });
  assert.deepEqual(C.typed({ dur: 1 }, '0,5'), { dur: .5, u: undefined });
  assert.deepEqual(C.typed({ dur: 1, eq: 2 }, '8 heures'), { dur: .5, u: 'h' });
  for (const s of ['abc', '0', '-2', '']) assert.equal(C.typed({ dur: 1 }, s), null, s);
  assert.equal(C.typed({ dur: 1 }, '5000').dur, 999);
});
test('heures : une chaîne de petites durées garde des marges exactement nulles, jamais négatives', () => {
  for (const [h, eq] of [[1, 3], [8, 3], [1, 2], [.25, 1], [3.33, 1], [7.77, 3]]) {
    const l = Array.from({ length: 40 }, (_, i) => H('t' + i, h, i ? ['t' + (i - 1)] : [], { eq })), pl = C.plan(P({ days: 7, hol: false }), l); // sans jour chômé : seul l'arrondi est en jeu
    assert.deepEqual(l.map(t => pl.map[t.id].slack).filter(x => x !== 0 && !(x > .001)), [], `${h} h en ${eq} équipes`); assert.equal(pl.map.t39.slack, 0); // ni poussière d’arrondi, ni marge négative
  }
});

/* ---------- Journée de 7 h ou de 8 h, au choix dans les réglages ---------- */
const seven = fn => () => { C.setDay(7); try { fn(); } finally { C.setDay(8); } };
test('journée : 8 h par défaut, 7 h au choix, toute autre valeur vaut 8', () => {
  assert.equal(C.HPD, 8);
  for (const [v, h] of [[7, 7], ['7', 7], [8, 8], [12, 8], [undefined, 8], [0, 8]]) { C.setDay(v); assert.equal(C.HPD, h, String(v)); }
});
test('journée de 7 h : saisie, lecture et planning comptent 7 h par équipe', seven(() => {
  assert.equal(C.toDays({ u: 'h' }, 7), 1);
  assert.equal(C.amount({ u: 'h', dur: 1 }), 7);
  assert.equal(C.amount({ u: 'h', dur: 1, eq: 2 }), 14);
  assert.equal(C.parse('Usinage 14h').dur, 2);
  assert.equal(C.parseList('Tâche\tDurée (h)\nPerçage\t3,5')[0].dur, .5);
  assert.equal(C.typed({ dur: 1 }, '21h').dur, 3);
  const pl = C.plan(P(), [T('a', 14 / 7, [], { u: 'h', hd: 7 })]);
  assert.deepEqual(span(pl, 'a'), ['2026-01-05', '2026-01-06']);
}));
test('journée de 7 h : les heures déjà saisies restent, les jours s’ajustent, et retour sans perte', () => {
  const t = { id: 'a', type: 'tache', dur: 2, u: 'h', eo: 1, em: 2, ep: 3 }; // saisie en journées de 8 h : 16 h
  C.setDay(7); const x = { ...t, ...C.level(t) };
  try {
    assert.equal(x.hd, 7); assert.ok(Math.abs(x.dur - 16 / 7) < 1e-8, String(x.dur));
    assert.deepEqual([C.amount(x), C.amount(x, x.eo), C.amount(x, x.em), C.amount(x, x.ep)], [16, 8, 16, 24]);
    assert.equal(C.level(x), null);
  } finally { C.setDay(8); }
  const back = { ...x, ...C.level(x) };
  assert.ok(Math.abs(back.dur - 2) < 1e-8 && Math.abs(back.em - 2) < 1e-8, String(back.dur)); assert.equal(C.amount(back), 16);
});
test('journée de 7 h : une tâche terminée garde ses jours et ses heures', () => {
  const t = { id: 'a', type: 'tache', dur: 2, u: 'h', prog: 100 };
  C.setDay(7); const x = { ...t, ...C.level(t) };
  try { assert.deepEqual([x.dur, x.hd, C.amount(x)], [2, 7, 16]); } finally { C.setDay(8); }
  const back = { ...x, ...C.level(x) };
  assert.deepEqual([back.dur, back.hd, back.ha, C.amount(back)], [2, 8, undefined, 16]);
});
test('journée de 7 h : après un changement d’horaire en cours de tâche, les heures restent', () => {
  const t = H('a', 80), two = { ...t, ...C.shift(t, 2, 4) };
  C.setDay(7);
  try { const x = { ...two, ...C.level(two) }; assert.equal(C.amount(x), 80); assert.ok(x.dur > two.dur); } finally { C.setDay(8); }
});
test('journée de 7 h : les tâches en jours et les jalons ne changent pas', seven(() => {
  assert.equal(C.level({ type: 'tache', dur: 5 }), null);
  assert.equal(C.level({ type: 'jalon', dur: 0 }), null);
}));

/* ---------- Tâches d'au plus un jour et jours non travaillés (le 9 janvier 2026 est un vendredi) ---------- */
const from = pl => id => [...span(pl, id).map(d => d.slice(5)), C.r2(pl.map[id].S - pl.P0)];
test('week-end : une tâche d’au plus un jour qui ne finit pas le vendredi commence le lundi', () => {
  const pl = C.plan(P(), [T('a', 4.8), T('b', .5, ['a']), T('c', .2, ['b'])]), at = from(pl);
  assert.deepEqual(at('b'), ['01-12', '01-12', 5]); assert.deepEqual(at('c'), ['01-12', '01-12', 5.5]);
  assert.deepEqual(['a', 'b', 'c'].map(i => C.r2(pl.map[i].slack)), [0, 0, 0]); // a mène à la fin : ses heures libres du vendredi ne sont pas une marge
  assert.deepEqual(['a', 'b', 'c'].map(i => !!pl.map[i].jump), [false, true, false]);
});
test('week-end : rien ne bouge si la tâche finit le vendredi ; le samedi travaillé compte comme un jour', () => {
  assert.deepEqual(from(C.plan(P(), [T('a', 4.5), T('b', .5, ['a'])]))('b'), ['01-09', '01-09', 4.5]);
  assert.deepEqual(span(C.plan(P(), [T('a', 4.8), T('b', .5, ['a'], { we: ['sam'] })]), 'b'), ['2026-01-10', '2026-01-10']); // le samedi est travaillé
});
test('jour férié : une tâche courte n’est pas coupée non plus', () => {
  assert.deepEqual(from(C.plan(P({ start: '2026-05-11' }), [T('a', 2.8), T('b', .5, ['a'])]))('b'), ['05-15', '05-15', 3]); // jeudi 14 mai : Ascension
});
test('week-end : la marge d’une tâche courte s’arrête à ce qui tient avant le week-end', () => {
  const pl = C.plan(P(), [T('a', 4), T('b', .5, ['a']), T('c', 5.2)]);
  assert.deepEqual(['a', 'b'].map(i => C.r2(pl.map[i].slack)), [0, .5]); // a, de quatre jours pleins, ne peut pas partir en cours de journée
});
test('week-end : posée sur un vendredi, une tâche y tient entière, en commençant plus tôt dans la journée', () => {
  const put = (a, d, day) => { const l = [T('a', a), T('b', d, ['a'])], pl = C.plan(P(), l), t = { ...l[1], ...C.onDay(l[1], pl, C.toInt(day)) }; return from(C.plan(P(), [l[0], t]))('b'); };
  assert.deepEqual(put(1.7, .71, '2026-01-09'), ['01-09', '01-09', 4]);
  assert.deepEqual(put(1.7, 3, '2026-01-07'), ['01-07', '01-09', 2]); // trois jours posés le mercredi : jusqu’au vendredi
  assert.deepEqual(put(1.7, 3, '2026-01-08'), ['01-08', '01-12', 3]); // posée le jeudi, elle passe forcément le week-end
  assert.deepEqual(put(4.7, .5, '2026-01-09'), ['01-12', '01-12', 5]); // a finit trop tard le vendredi
  assert.deepEqual(put(1.7, .71, '2026-01-07'), ['01-07', '01-07', 2]);
});

/* ---------- Une tâche ne prend pas sur le jour suivant parce que la précédente finit en cours de journée ---------- */
test('fin de journée : après une tâche de 5 h, une tâche de 7 h part le lendemain matin et finit le soir même', seven(() => {
  const H7 = (id, h, deps) => T(id, h / 7, deps, { u: 'h', hd: 7 }), l = [H7('a', 5), H7('b', 7, ['a']), H7('c', 7, ['b'])], pl = C.plan(P(), l);
  assert.deepEqual(l.map(t => from(pl)(t.id)), [['01-05', '01-05', 0], ['01-06', '01-06', 1], ['01-07', '01-07', 2]]);
  assert.deepEqual(from(C.plan(P(), [H7('a', 5), H7('b', 2, ['a'])]))('b'), ['01-05', '01-05', .71]); // le reste du jour suffit
}));
test('fin de journée : une tâche longue démarre en cours de journée seulement si elle n’occupe pas un jour de plus', () => {
  assert.deepEqual(from(C.plan(P(), [T('a', .5), T('b', 1.5, ['a'])]))('b'), ['01-05', '01-06', .5]);
  assert.deepEqual(from(C.plan(P(), [T('a', .5), T('b', 1.7, ['a'])]))('b'), ['01-06', '01-07', 1]);
});
test('fin de journée : déplacer la tâche suivante garde un décalage en jours entiers', () => {
  const l = [T('a', 1.7), T('b', 1, ['a'])], pl = C.plan(P(), l), t = { ...l[1], ...C.onDay(l[1], pl, C.toInt('2026-01-08')) };
  assert.equal(t.deps[0].lag, 1); assert.deepEqual(from(C.plan(P(), [l[0], t]))('b'), ['01-08', '01-08', 3]);
  assert.equal(C.until(l[1], pl, C.toInt('2026-01-08')).deps[0].lag, 0); // changer la fin ne touche pas au décalage
});

/* ---------- Chemin critique : la suite continue de ce qui fixe la date de fin (planning de la capture, journée de 7 h) ---------- */
test('chemin critique : continu du début à la fin, malgré les heures libres en fin de journée', seven(() => {
  const d = (id, dur, deps) => T(id, dur, deps), h = (id, n, deps) => T(id, n / 7, deps, { u: 'h', hd: 7 }), fs = (id, l) => lk(id, 'FS', l);
  const l = [d('sablage', 2.5), h('controle', 1.25, ['sablage']), h('reprises', 5.5, ['controle']), d('final', 0, ['reprises']),
    d('sabAcc', 1, [fs('final', .54)]), d('phosAcc', 1, [fs('sabAcc', 1)]), h('grain', 5, [fs('phosAcc', 3)]), h('rouge', 4, [fs('phosAcc', 3)]),
    h('jaune', 5, ['grain']), h('fin', 1.5, [fs('rouge', 1), 'jaune']), h('masquage', 2, ['final'])];
  const pl = C.plan(P({ start: '2027-01-04' }), l), path = ['sablage', 'controle', 'reprises', 'final', 'sabAcc', 'phosAcc', 'grain', 'jaune', 'fin'];
  assert.deepEqual(['sabAcc', 'phosAcc', 'grain', 'jaune', 'fin'].map(i => C.toIso(pl.map[i].s).slice(5)), ['01-11', '01-13', '01-19', '01-20', '01-20']);
  assert.deepEqual(l.filter(t => pl.map[t.id].crit).map(t => t.id).sort(), [...path].sort());
  assert.deepEqual(path.slice(1).map((id, i) => pl.tight(l.find(t => t.id === id).deps.find(x => x.id === path[i]), id)), path.slice(1).map(() => true));
  assert.deepEqual(path.map(i => [pl.map[i].slack, pl.map[i].LS - pl.map[i].S, pl.map[i].le - pl.map[i].e]), path.map(() => [0, 0, 0]));
  assert.ok(pl.map.rouge.slack > .1 && !pl.tight(l[9].deps[0], 'fin')); assert.ok(pl.map.masquage.slack > 1);
  assert.deepEqual(C.risk(l, pl).path, path);
}));
test('chemin critique : une tâche sans marge qui ne mène pas à la fin n’est pas surlignée', () => {
  const pl = C.plan(P(), [T('a', 4), T('b', .5, ['a']), T('c', 5.2)]);
  assert.deepEqual(['a', 'b', 'c'].map(i => pl.map[i].crit), [false, false, true]);
});

/* ---------- Temps de traversée : la durée du chemin critique, en jours travaillés ---------- */
test('traversée : du début du chemin critique à la fin, délais et fraction du dernier jour compris', seven(() => {
  const d = (id, dur, deps) => T(id, dur, deps), h = (id, n, deps) => T(id, n / 7, deps, { u: 'h', hd: 7 }), fs = (id, l) => lk(id, 'FS', l);
  const l = [d('sablage', 2.5), h('controle', 1.25, ['sablage']), h('reprises', 5.5, ['controle']), d('final', 0, ['reprises']),
    d('sabAcc', 1, [fs('final', .54)]), d('phosAcc', 1, [fs('sabAcc', 1)]), h('grain', 5, [fs('phosAcc', 3)]), h('jaune', 5, ['grain']), h('fin', 1.5, ['jaune'])];
  assert.equal(C.lead(C.plan(P({ start: '2027-01-04' }), l)), 12.93); // 12 jours ouvrés du 4 au 19, puis 6 h 30 sur 7 le 20
}));
test('traversée : week-ends non comptés, samedi travaillé compté, projet sans tâche', () => {
  const of = l => C.lead(C.plan(P(), l));
  assert.equal(of([T('a', 1), T('b', 1, [lk('a', 'FS', 3)])]), 5);
  assert.equal(of([T('a', 5), T('b', 1, ['a'])]), 6);
  assert.equal(of([T('a', 4), T('b', 2, ['a'], { we: ['sam'] })]), 6);
  assert.equal(of([T('x', 5), T('a', 2), T('b', 3, ['a'])]), 5);
  assert.equal(of([]), null);
});
