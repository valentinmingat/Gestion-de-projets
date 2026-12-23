const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../js/couleurs.js');
const at = (a, b, min, what) => assert.ok(C.contrast(a, b) >= min - 1e-9, `${what} : ${C.contrast(a, b).toFixed(2)} au lieu de ${min}`);

test('contraste et mélange : valeurs de référence', () => {
  assert.ok(Math.abs(C.contrast('#000000', '#FFFFFF') - 21) < 1e-9);
  assert.ok(Math.abs(C.contrast('#777777', '#FFFFFF') - 4.48) < .01);
  assert.equal(C.mix('#000000', '#FFFFFF', .25), '#BFBFBF');
});
test('identifiants uniques, repli sur le thème par défaut', () => {
  assert.equal(new Set(C.PALETTES.map(p => p.id)).size, 23);
  assert.equal(C.palette('disparu').id, 'lin');
});
for (const p of C.PALETTES) test('thème « ' + p.name + ' » : textes, contours et nuances de projet lisibles', () => {
  const { v, hues } = C.theme(p.id), surf = [v.canvas, v.card, v['card-2']], hover = surf.map(s => C.mix(v.ink, s, .06));
  for (const k of ['ink', 'muted', 'accent-ink', 'accent-2-ink', 'danger']) for (const b of [...surf, ...hover]) at(v[k], b, 4.5, k + ' sur ' + b);
  at(v.muted, v.track, 4.5, 'texte secondaire sur sélecteur'); at(v.ink, v.seg, 4.5, 'segment choisi'); at(v.muted, v['accent-soft'], 4.5, 'texte secondaire sur accent doux'); at(v['accent-ink'], v['accent-soft'], 4.5, 'accent sur accent doux');
  at(v['on-accent'], v.accent, 4.5, 'bouton'); at(v['on-accent-2'], v['accent-2'], 4.5, 'bouton secondaire');
  for (const k of ['panel-ink', 'panel-muted', 'panel-accent', 'panel-alert']) at(v[k], v.panel, 4.5, k);
  for (const b of surf) at(v['line-strong'], b, 3, 'contour des champs');
  assert.equal(C.lum(v.canvas) < .1, p.dark);
  for (const [k, o] of Object.entries(hues)) {
    for (const i of [1, 2, 3]) at(o['on' + i], o[i], 4.5, k + ' nuance ' + i);
    for (const b of [v.card, v.canvas]) at(o.line, b, 3, k + ' contour');
    for (const b of [...surf, o.soft]) at(o.ink, b, 4.5, k + ' texte');
    at(v.ink, o.soft, 4.5, k + ' fond doux');
    /* trois nuances bien distinctes, de la plus douce à la plus soutenue */
    assert.ok(C.contrast(o[1], o[2]) > 1.6 && C.contrast(o[2], o[3]) > 1.45, k + ' : nuances trop proches ' + C.contrast(o[1], o[2]).toFixed(2) + ' ' + C.contrast(o[2], o[3]).toFixed(2));
  }
});

for (const p of C.PALETTES) test('thème « ' + p.name + ' » : priorité haute foncée, priorité basse claire', () => {
  const { v, hues } = C.theme(p.id);
  for (const [k, o] of Object.entries(hues)) {
    assert.ok(C.lum(o[1]) > C.lum(o[2]) && C.lum(o[2]) > C.lum(o[3]), k + ' : ' + [o[1], o[2], o[3]].join(' '));
    for (const b of [v.card, v.canvas]) at(o[3], b, 2, k + ' : priorité haute visible sur le fond');
    at(o.strong, v.card, 4, k + ' : nuance des dessins'); at(o.onStrong, o.strong, 4.5, k + ' : texte sur la nuance des dessins');
  }
});
