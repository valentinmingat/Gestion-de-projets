/* À lancer avant de publier : node outils/versions.mjs
   Marque chaque fichier que la page charge d'une empreinte de son contenu (js/gantt.js?v=1a2b3c4d). Après une mise en ligne,
   un simple rechargement prend alors les nouveaux fichiers au lieu de ceux que le navigateur a gardés. */
import fs from 'node:fs';
import crypto from 'node:crypto';

const at = f => new URL('../' + f, import.meta.url);
const hash = f => crypto.createHash('sha1').update(fs.readFileSync(at(f))).digest('hex').slice(0, 8);
// d'abord ceux qui chargent des fichiers à la demande : leurs marques changent leur contenu, marqué ensuite dans la page
for (const f of ['js/compte.js', 'js/export.js', 'index.html'])
  fs.writeFileSync(at(f), fs.readFileSync(at(f), 'utf8').replace(/(['"])(js\/[\w-]+\.js|style\.css)(\?v=\w+)?\1/g, (_, q, file) => `${q}${file}?v=${hash(file)}${q}`));
