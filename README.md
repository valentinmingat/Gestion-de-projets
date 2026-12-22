# Gestion de projets

Site de gestion de projets pour PC : tâches et avancement, Gantt, PERT, Ishikawa (5M) et 5 pourquoi.

Adresse, une fois GitHub Pages activé : https://valentinmingat.github.io/Gestion-de-projets/

## Où sont les données

Les projets sont gardés dans le navigateur de chaque PC. Rien n'est envoyé à GitHub.

Pour les retrouver sur plusieurs PC : **Réglages**, **Synchronisation**, **Activer**, sur chaque PC, avec la même adresse e-mail. Sans cela, vider les données du navigateur efface les projets. **Sauvegarder tout** et **Reprendre une sauvegarde** restent disponibles dans tous les cas.

## Synchronisation

- Elle utilise le projet Firebase du tableau de bord (`dashboard-perso-ee458`) : même compte, mêmes règles d'accès. Rien n'est chargé ni envoyé tant qu'elle n'est pas activée.
- Rangement : `users/{compte}/apps/pilotage/docs/{type~id}`, un document par projet, groupe, tâche ou analyse. La règle `users/{userId}/{document=**}` du dépôt `Dashboard_perso` les réserve à leur compte. À ce niveau, ils ne déclenchent pas ses fonctions de notification.
- Local d'abord : tout marche hors ligne, les modifications partent au retour du réseau. Si deux PC ont modifié le même élément, la modification la plus récente gagne.
- Code : `js/synchro.js` (règles, testées), `js/compte.js` (connexion et écran), `js/firebase.js` (Firebase, fichier généré).
- Pour reconstruire `js/firebase.js` après un changement dans `outils/firebase.mjs` :

```bash
npm install --no-save firebase@13.5.1 esbuild && npx esbuild outils/firebase.mjs --bundle --minify --format=iife --global-name=Fire --charset=utf8 --target=es2022 --define:EMULATEUR=false --outfile=js/firebase.js
```

## Mise en ligne

GitHub Pages sert la branche `main`, dossier racine. Chaque modification de `main` met le site à jour.

## Code

HTML, CSS et JavaScript, sans installation ni compilation : ouvrir `index.html` suffit. Tests du calcul de planning, avec Node.js :

```bash
node --test test/*.test.js
```

Police IBM Plex Sans, sous licence SIL Open Font License 1.1 (`js/police-LICENCE.txt`).
