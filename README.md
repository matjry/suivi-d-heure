# Suivi d’heures

Application web installable sur Android pour suivre son temps de travail : horaires, pauses, semaines alternées, jours fériés, congés, dépassements et heures supplémentaires.

L’interface est conçue pour un téléphone Samsung et utilise HTML, CSS et JavaScript, sans dépendance externe. Après sa première ouverture, l’application fonctionne hors ligne et conserve les données localement sur le téléphone.

## Aperçu illustré

[Voir les trois écrans de l’application (PDF)](docs/apercu-application.pdf) : accueil avec agenda mensuel, saisie avec totaux, puis historique et réglages.

Cet aperçu utilise des données fictives pour illustrer l’interface. Il ne s’agit pas d’une capture de l’application en cours d’exécution.

## Fonctionnalités

- Page d’accueil avec agenda mensuel et navigation entre les mois.
- Trait rouge sur les jours travaillés, fériés en jaune et congés en vert.
- Congés à la journée entière, le matin ou l’après-midi, avec retrait possible.
- Alternance automatique de deux semaines types et préremplissage du formulaire.
- Jours fériés français de métropole calculés automatiquement, option désactivable.
- Saisie de l’heure d’arrivée et de départ, pause du midi ou journée continue.
- Modification et suppression des journées enregistrées.
- Totaux pour la semaine du lundi au dimanche et pour le mois.
- Dépassement journalier et heures supplémentaires hebdomadaires.
- Historique regroupé par semaine et export CSV des journées travaillées.
- Réglages des durées contractuelles quotidienne et hebdomadaire.
- Installation sur l’écran d’accueil et fonctionnement hors ligne.

## Semaines alternées et absences

### Semaine A — 47 h 25 prévues

- Lundi au vendredi : **08:00–18:00**, pause **12:00–14:00**, soit 8 h travaillées par jour.
- Samedi : **09:50–13:00** puis **13:45–18:00**, soit 7 h 25.
- Dimanche : repos.

### Semaine B — 39 h 25 prévues

- Lundi au jeudi : **08:00–18:00**, pause **12:00–14:00**.
- Vendredi : **08:00–17:25**, pause **12:00–14:00**, soit 7 h 25.
- Samedi et dimanche : repos.

Dans **Réglages des horaires**, choisir une date quelconque de la **semaine A de référence**. L’application en déduit les semaines A et B suivantes et précédentes. La semaine en cours est proposée par défaut, mais ce réglage doit être vérifié pour que l’alternance corresponde à la réalité.

Les jours fériés français de métropole sont calculés, y compris le lundi de Pâques, l’Ascension et le lundi de Pentecôte. Ils sont affichés en jaune et ne préremplissent aucun horaire. L’option peut être désactivée si elle ne correspond pas à votre situation.

Pour ajouter un congé, toucher un jour dans l’agenda puis choisir **Congé entier**, **Demi-journée matin** ou **Demi-journée après-midi**. Une demi-journée adapte l’horaire proposé : par exemple, un congé le matin sur une journée 08:00–18:00 avec pause 12:00–14:00 propose de travailler 14:00–18:00.

**Les horaires prévus dans l’agenda ne sont pas comptés dans les totaux.** Seules les journées réellement enregistrées avec le bouton **Enregistrer** alimentent les totaux et l’historique.

## Règles de calcul

- **Temps travaillé** = heure de départ − heure d’arrivée − pause.
- **Dépassement journalier** = temps travaillé − contrat quotidien, uniquement lorsque le résultat est positif.
- **Heures supplémentaires hebdomadaires** = total travaillé du lundi au dimanche − contrat hebdomadaire, uniquement lorsque le résultat est positif.
- Le total mensuel additionne les temps travaillés et affiche séparément la somme des dépassements journaliers.

Les durées contractuelles par défaut sont de **7 h par jour** et **35 h par semaine**. Elles peuvent être modifiées dans **Réglages des horaires** et ne sont pas déduites automatiquement des semaines types.

## Utilisation

1. Ouvrir **Réglages des horaires** pour vérifier le contrat et choisir la semaine A de référence.
2. Dans l’agenda, toucher un jour pour afficher son horaire prévu ou ajouter un congé.
3. Vérifier les heures préremplies dans le formulaire, les modifier si nécessaire, puis toucher **Enregistrer**.
4. Consulter les totaux et l’historique. Utiliser **Exporter CSV** pour obtenir une copie des journées travaillées saisies.

Les données sont enregistrées dans le stockage local du navigateur. Elles ne sont envoyées à aucun serveur. Effacer les données du site dans Chrome les supprime également.

## Installation sur Android

1. Publier les fichiers du projet sur un hébergement HTTPS. GitHub Pages peut être utilisé s’il est disponible pour ce dépôt : **Settings → Pages → Deploy from a branch**, puis sélectionner `main` et `/ (root)` après fusion de la pull request.
2. Ouvrir l’adresse publiée dans Chrome sur le Samsung.
3. Ouvrir le menu **⋮**, puis choisir **Ajouter à l’écran d’accueil**.
4. Confirmer avec **Installer** ou **Ajouter**.

La première ouverture doit se faire en ligne pour mettre en cache l’application. Les ouvertures suivantes peuvent se faire hors ligne.

## Développement et vérifications

Aucun paquet npm n’est nécessaire.

```bash
npm test
npm run check
```

Pour un essai local sur une machine de développement :

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Ouvrir ensuite `http://127.0.0.1:8080` dans un navigateur.

## Structure

- `index.html` : agenda, interface mobile et formulaires.
- `styles.css` : mise en page tactile, agenda et codes couleur.
- `core.js` : validation, calculs, semaines alternées et jours fériés.
- `app.js` : agenda, congés, préremplissage, historique et stockage local.
- `manifest.webmanifest` et `sw.js` : installation et mode hors ligne.
- `icons/` : icônes Android 192 × 192 et 512 × 512.
- `docs/apercu-application.pdf` : aperçu illustré de trois écrans avec des données fictives.
- `tests/` : tests automatisés des calculs, de l’agenda et des ressources PWA.
