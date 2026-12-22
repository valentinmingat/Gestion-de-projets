# Gestion de projets

Site de gestion de projets pour PC : tâches et avancement, Gantt, PERT, Ishikawa (5M) et 5 pourquoi.

Adresse, une fois GitHub Pages activé : https://valentinmingat.github.io/Gestion-de-projets/

## Où sont les données

Les projets sont gardés dans le navigateur de chaque PC. Rien n'est envoyé à GitHub, et un autre PC ou un autre navigateur ne les voit pas.

Pour les mettre à l'abri ou les changer de PC : **Réglages**, puis **Sauvegarder tout** et **Reprendre une sauvegarde**. Vider les données du navigateur efface les projets.

## Mise en ligne

GitHub Pages sert la branche `main`, dossier racine. Chaque modification de `main` met le site à jour.

## Code

HTML, CSS et JavaScript, sans installation ni compilation : ouvrir `index.html` suffit. Tests du calcul de planning, avec Node.js :

```bash
node --test test/*.test.js
```

Police IBM Plex Sans, sous licence SIL Open Font License 1.1 (`js/police-LICENCE.txt`).
