# Suivi d’heures

Application web installable sur Android pour suivre son temps de travail : heures d’arrivée et de départ, pause du midi, journées continues, dépassements et heures supplémentaires.

L’interface est conçue pour un téléphone Samsung et utilise HTML, CSS et JavaScript, sans dépendance externe. Après sa première ouverture, l’application fonctionne hors ligne et conserve les données localement sur le téléphone.

## Aperçu illustré

[Voir les deux écrans de l’application (PDF)](docs/apercu-application.pdf) : saisie d’une journée, totaux, historique et réglages.

Cet aperçu utilise des données fictives pour illustrer l’interface. Il ne s’agit pas d’une capture de l’application en cours d’exécution.

## Fonctionnalités

- Saisie de la date, de l’heure d’arrivée et de l’heure de départ.
- Pause du midi avec heure de début et de fin, ou case **Journée continue**.
- Modification et suppression des journées enregistrées.
- Totaux pour la semaine du lundi au dimanche et pour le mois.
- Dépassement journalier et heures supplémentaires hebdomadaires.
- Historique regroupé par semaine.
- Export de toutes les journées au format CSV, compatible avec Excel.
- Réglages des durées contractuelles quotidienne et hebdomadaire.
- Installation sur l’écran d’accueil et fonctionnement hors ligne.

## Règles de calcul

- **Temps travaillé** = heure de départ − heure d’arrivée − pause du midi.
- **Dépassement journalier** = temps travaillé − contrat quotidien, uniquement lorsque le résultat est positif.
- **Heures supplémentaires hebdomadaires** = total travaillé du lundi au dimanche − contrat hebdomadaire, uniquement lorsque le résultat est positif.
- Le total mensuel additionne les temps travaillés et affiche séparément la somme des dépassements journaliers.

Les durées contractuelles par défaut sont de **7 h par jour** et **35 h par semaine**. Elles peuvent être modifiées dans **Réglages des horaires**.

## Utilisation

1. Ouvrir **Réglages des horaires** pour adapter les durées contractuelles si nécessaire.
2. Renseigner une journée dans le formulaire, puis toucher **Enregistrer**.
3. Consulter les totaux et l’historique. La date du formulaire permet de changer la semaine et le mois affichés dans l’aperçu.
4. Utiliser **Exporter CSV** pour obtenir une copie des données.

Les données sont enregistrées dans le stockage local du navigateur. Elles ne sont envoyées à aucun serveur. Effacer les données du site dans Chrome les supprime également : penser à faire régulièrement un export CSV.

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

- `index.html` : interface mobile.
- `styles.css` : mise en page tactile et responsive.
- `core.js` : validation et calculs métier.
- `app.js` : interaction, historique et stockage local.
- `manifest.webmanifest` et `sw.js` : installation et mode hors ligne.
- `icons/` : icônes Android 192 × 192 et 512 × 512.
- `docs/apercu-application.pdf` : aperçu illustré de deux écrans avec des données fictives.
- `tests/` : tests automatisés des calculs et des ressources PWA.
