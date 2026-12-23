const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const read = f => fs.readFileSync(path.join(__dirname, '..', f));

/* Le navigateur garde les fichiers un moment : sans empreinte à jour, une mise en ligne ne se voit pas au rechargement */
test('chaque fichier chargé porte l’empreinte de son contenu (sinon : node outils/versions.mjs)', () => {
  const refs = ['index.html', 'js/compte.js', 'js/export.js'].flatMap(f => [...String(read(f)).matchAll(/(['"])((?:js\/[\w-]+\.js|style\.css)(?:\?v=\w+)?)\1/g)].map(m => [f, m[2]]));
  assert.equal(refs.length, 24);
  assert.deepEqual(refs.filter(([, r]) => { const [file, v] = r.split('?v='); return v !== crypto.createHash('sha1').update(read(file)).digest('hex').slice(0, 8); }), []);
});
