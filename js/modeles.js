/* Modèles de projets et projets d'exemple.
   Tâche : [nom, durée (0 = jalon), prédécesseurs (n° de la tâche, ou [n°, type, décalage]), criticité 1-3, options]
   Les numéros comptent les tâches de tout le modèle à partir de 0. */
const MODELES = {
  vide: { name: 'Projet vierge', hint: 'Partir de zéro', groups: [] },
  produit: {
    name: 'Développement produit', hint: 'Du cahier des charges à la présérie', groups: [
      ['Cadrage', [['Lancement du projet', 0, [], 2], ['Recueil du besoin et cahier des charges', 10, [0], 3], ['Analyse de la valeur', 5, [1], 2], ['Revue de lancement', 0, [2], 3]]],
      ['Conception', [['Avant-projet et choix d’architecture', 15, [3], 3], ['Calculs et simulation', 10, [[4, 'SS', 5]], 2], ['AMDEC produit', 5, [4], 2], ['Plans de détail et cotation', 15, [4, 5, 6], 3], ['Revue de conception', 0, [7], 3]]],
      ['Prototype', [['Approvisionnement matière et composants', 20, [8], 2], ['Fabrication du prototype', 10, [9], 3], ['Essais et validation', 15, [10], 3], ['Prototype validé', 0, [11], 3]]],
      ['Présérie', [['Lancement des outillages', 30, [8], 3], ['Fabrication de la présérie', 10, [12, 13], 3], ['Contrôle et dossier de validation', 5, [14], 2], ['Feu vert série', 0, [15], 3]]]]
  },
  indus: {
    name: 'Industrialisation d’une ligne', hint: 'Étude, installation, montée en cadence', groups: [
      ['Étude', [['Analyse des flux et des temps', 10, [], 2], ['Cahier des charges de la ligne', 10, [0], 3], ['Consultation des fournisseurs', 15, [1], 2], ['Choix du fournisseur', 0, [2], 3]]],
      ['Réalisation', [['Étude détaillée par le fournisseur', 20, [3], 2], ['Fabrication des équipements', 40, [4], 3], ['Préparation du bâtiment et des énergies', 15, [4], 2], ['Réception chez le fournisseur', 3, [5], 3]]],
      ['Installation', [['Livraison et mise en place', 5, [6, 7], 3], ['Raccordements et mise en service', 10, [8], 3], ['Formation des opérateurs', 5, [[9, 'SS', 5]], 2], ['Conformité et sécurité', 3, [9], 3], ['Réception sur site', 0, [10, 11], 3]]],
      ['Montée en cadence', [['Production accompagnée', 20, [12], 2], ['Validation de la cadence et du TRS', 5, [13], 3], ['Passage en série', 0, [14], 3]]]]
  },
  machine: {
    name: 'Installation d’une machine', hint: 'De la commande à la mise en production', groups: [
      ['Préparation', [['Commande de la machine', 0, [], 3], ['Plan d’implantation', 5, [0], 2], ['Génie civil et réseaux', 15, [1], 3], ['Évacuation de l’ancien équipement', 3, [2], 1]]],
      ['Installation', [['Livraison', 0, [], 3, { off: 30 }], ['Manutention et mise à niveau', 3, [3, 4], 3], ['Raccordement et mise en service', 5, [5], 3], ['Géométrie et capabilité', 4, [6], 3]]],
      ['Mise en production', [['Formation des utilisateurs', 5, [6], 2], ['Première pièce bonne', 0, [7], 3], ['Plan de maintenance', 5, [6], 1], ['Transfert à la production', 0, [8, 9, 10], 3]]]]
  },
  qualite: {
    name: 'Résolution d’un problème (8D)', hint: 'De l’incident aux actions durables', groups: [
      ['Réagir', [['Constituer l’équipe', 1, [], 2], ['Décrire le problème', 2, [0], 3], ['Actions de sécurisation', 2, [1], 3], ['Client protégé', 0, [2], 3]]],
      ['Comprendre', [['Ishikawa et vérification des causes', 5, [1], 3], ['5 pourquoi sur les causes confirmées', 3, [4], 3], ['Causes racines validées', 0, [5], 3]]],
      ['Corriger', [['Choix des actions correctives', 3, [6], 2], ['Mise en œuvre', 10, [7], 3], ['Vérification de l’efficacité', 10, [8], 2]]],
      ['Pérenniser', [['Mise à jour des standards et AMDEC', 5, [9], 2], ['Clôture et retour d’expérience', 0, [10], 2]]]]
  }
};

/* Transforme un modèle en documents prêts à enregistrer */
function fromModel(groups, project, uid, extra = {}) {
  const out = {}, ids = [], all = groups.flatMap(g => g[1]);
  all.forEach((_, k) => ids[k] = uid());
  out['projects/' + project.id] = project;
  let n = 0;
  groups.forEach(([gname, list, notes], gi) => {
    const gid = uid();
    out['groups/' + gid] = { id: gid, p: project.id, name: gname, o: gi + 1, notes: notes || [] };
    list.forEach(([name, dur, deps, crit = 2, opt = {}]) => {
      const { off, ...o } = opt, id = ids[n];
      out['tasks/' + id] = {
        id, p: project.id, g: gid, o: n + 1, name, type: dur ? 'tache' : 'jalon', dur: dur || 0, crit, prog: 0, lead: '',
        deps: deps.map(d => Array.isArray(d) ? { id: ids[d[0]], type: d[1], lag: d[2] } : { id: ids[d], type: 'FS', lag: 0 }), notes: [], ...o
      };
      if (off != null) out['tasks/' + id].start = Core.toIso(Core.toInt(project.start) + off);
      n++;
    });
  });
  return { docs: out, ids, ...extra };
}

/* Trois projets d'exemple, datés par rapport à aujourd'hui */
function exemples(uid, now = Core.today()) {
  const mon = now - Core.dow(now), at = w => Core.toIso(mon + 7 * w), day = n => Core.toIso(now + n), out = {};
  const note = (n, t) => ({ id: uid(), d: day(n), t });
  const C = 'Claire M.', K = 'Karim B.', J = 'Julien R.', S = 'Sofia L.', D = 'Damien T.';
  const add = (r, p) => { Object.assign(out, r.docs); return r.ids; };

  const p1 = { id: uid(), name: 'Ligne d’assemblage réducteurs R40', code: 'IND-104', hue: 'bleu', lead: C, start: at(-9), days: 5, hol: true, o: 1, demo: true, desc: 'Passer de 40 à 65 réducteurs par jour avec une ligne en U et deux postes de vissage asservi.', notes: [] };
  add(fromModel([
    ['Étude', [
      ['Analyse des flux et des temps', 10, [], 1, { lead: J, prog: 100 }],
      ['Cahier des charges de la ligne', 10, [0], 2, { lead: C, prog: 100 }],
      ['Consultation des fournisseurs', 12, [[1, 'FS', -3]], 2, { lead: S, prog: 100 }],
      ['Choix du fournisseur', 0, [2], 3, { lead: C, prog: 100 }]]],
    ['Réalisation', [
      ['Étude détaillée fournisseur', 15, [3], 2, { lead: J, prog: 50, notes: [note(-6, 'Plan d’implantation reçu, manque la note de calcul du portique.')] }],
      ['Fabrication des équipements', 35, [4], 3, { lead: S, eo: 32, em: 35, ep: 47 }],
      ['Préparation du bâtiment et des énergies', 15, [4], 2, { lead: K, eo: 12, em: 15, ep: 20 }],
      ['Réception chez le fournisseur', 3, [5], 3, { lead: C, eo: 2, em: 3, ep: 5 }]],
      [note(-12, 'Le fournisseur ferme une semaine en fin d’année : délai déjà intégré.')]],
    ['Installation', [
      ['Livraison et mise en place', 5, [6, 7], 3, { lead: K, eo: 4, em: 5, ep: 8 }],
      ['Raccordements et mise en service', 10, [8], 3, { lead: K, eo: 8, em: 10, ep: 15 }],
      ['Formation des opérateurs', 5, [[9, 'SS', 5]], 1, { lead: S }],
      ['Conformité et sécurité', 3, [9], 3, { lead: C }],
      ['Réception sur site', 0, [10, 11], 3, { lead: C, due: Core.toIso(mon + 7 * 17 + 4) }]]],
    ['Montée en cadence', [
      ['Production accompagnée', 15, [12], 2, { lead: J, eo: 12, em: 15, ep: 24 }],
      ['Validation de la cadence et du TRS', 5, [13], 3, { lead: J }],
      ['Passage en série', 0, [14], 3, { lead: C }]]]], p1, uid));

  const p2 = { id: uid(), name: 'Carter allégé C12', code: 'DEV-221', hue: 'vert', lead: S, start: at(-5), days: 5, hol: true, o: 2, demo: true, desc: 'Gagner 18 % de masse sur le carter sans perdre en rigidité.', notes: [] };
  add(fromModel([
    ['Conception', [
      ['Calcul de rigidité du carter actuel', 5, [], 1, { lead: D, prog: 100 }],
      ['Optimisation topologique', 10, [0], 3, { lead: D, prog: 100 }],
      ['Plans de détail et cotation', 12, [1], 2, { lead: S, prog: 50 }],
      ['AMDEC produit', 4, [[2, 'SS', 4]], 2, { lead: C, prog: 0, blocked: true, notes: [note(-2, 'En attente du retour qualité client sur la zone d’appui.')] }],
      ['Revue de conception', 0, [2, 3], 3, { lead: S }]]],
    ['Prototype', [
      ['Outillage de fonderie', 20, [4], 3, { lead: K }],
      ['Usinage de 5 prototypes', 6, [5], 2, { lead: K }],
      ['Mesures tridimensionnelles', 3, [6], 1, { lead: '' }],
      ['Essais d’endurance', 15, [6], 3, { lead: D }],
      ['Prototype validé', 0, [7, 8], 3, { lead: S }]]]], p2, uid));

  const p3 = { id: uid(), name: 'Cotes hors tolérance sur CU-12', code: 'QUA-037', hue: 'orange', lead: J, start: at(-2), days: 5, hol: true, o: 3, demo: true, desc: 'Alésages Ø 52 H7 hors tolérance depuis le changement de lot de barres.', notes: [] };
  const q = add(fromModel([
    ['Réagir', [
      ['Trier le stock et isoler les pièces', 2, [], 3, { lead: J, prog: 100 }],
      ['Contrôle à 100 % en sortie de machine', 3, [0], 2, { lead: K, prog: 100 }],
      ['Client protégé', 0, [1], 3, { lead: J, prog: 100 }]]],
    ['Comprendre', [
      ['Ishikawa et vérification des causes', 4, [1], 3, { lead: J, prog: 50 }],
      ['5 pourquoi sur les causes confirmées', 3, [3], 3, { lead: J }],
      ['Causes racines validées', 0, [4], 3, { lead: J }]]],
    ['Corriger', [
      ['Remplacer la sonde de broche', 3, [5], 3, { lead: K }],
      ['Mettre à jour la gamme de contrôle', 5, [5], 1, { lead: C }],
      ['Suivi de capabilité sur 3 lots', 10, [6, 7], 2, { lead: J }],
      ['Clôture', 0, [8], 2, { lead: J }]]]], p3, uid));

  const f = uid(), w = uid(), c1 = uid(), c2 = uid();
  const cause = (m, t, st = '', id = uid(), up = null) => ({ id, m, t, st, up });
  out['fish/' + f] = {
    id: f, p: p3.id, o: 1, effect: 'Alésages Ø 52 H7 hors tolérance (12 % des pièces)', causes: [
      cause('matiere', 'Dureté variable d’un lot de barres à l’autre', 'non'), cause('matiere', 'Barres stockées dehors, froides au montage'),
      cause('materiel', 'Dérive thermique de la broche', 'oui', c1), cause('materiel', 'Sonde de température en défaut', 'oui', c2, c1), cause('materiel', 'Usure des plaquettes mal suivie'),
      cause('methode', 'Pas de mise en température avant série', 'oui'), cause('methode', 'Contrôle toutes les 20 pièces seulement'),
      cause('main', 'Correcteurs d’outil saisis à la main'), cause('main', 'Deux nouveaux régleurs sur l’équipe de nuit', 'non'),
      cause('milieu', 'Écart de 9 °C entre jour et nuit'), cause('milieu', 'Porte de quai ouverte près de la machine')]
  };
  const n = [uid(), uid(), uid(), uid(), uid(), uid()];
  out['whys/' + w] = {
    id: w, p: p3.id, o: 1, problem: 'La broche dérive de 18 µm après deux heures d’usinage', nodes: [
      { id: n[0], up: null, t: 'La compensation thermique ne corrige plus rien' }, { id: n[1], up: n[0], t: 'La sonde de température renvoie une valeur figée' },
      { id: n[2], up: n[1], t: 'Son câble est coupé dans la chaîne porte-câbles' }, { id: n[3], up: n[2], t: 'Il a été recâblé sans respecter le rayon de courbure' },
      { id: n[4], up: n[3], t: 'Le plan de maintenance ne décrit pas ce remplacement', root: true, task: q[7] }, { id: n[5], up: n[0], t: 'L’alarme de sonde est désactivée depuis la dernière mise à jour' }]
  };
  return out;
}
if (typeof module !== 'undefined') { global.Core ??= require('./core.js'); module.exports = { MODELES, fromModel, exemples }; }
