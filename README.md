# Suivi d’heures

Application web installable sur Android pour suivre son temps de travail : horaires, pauses, semaines alternées, jours fériés, congés CA/CAS/HS/RTT, compteurs annuels, dépassements et heures supplémentaires.

L’interface est conçue pour un téléphone Samsung et utilise HTML, CSS et JavaScript, sans dépendance externe. Après sa première ouverture, l’application fonctionne hors ligne et conserve les données localement sur le téléphone.

## Aperçu illustré

[Voir les trois écrans de l’application (PDF)](docs/apercu-application.pdf) : accueil avec agenda mensuel et compteurs, saisie avec totaux, puis historique et réglages.

Cet aperçu utilise des données fictives et présente une version antérieure à la navigation par quatre onglets. Il ne s’agit pas d’une capture de l’application en cours d’exécution.

## Fonctionnalités

- Navigation par quatre onglets : **Agenda**, **Compteurs**, **Totaux** et **Réglages**.
- Onglet **Agenda** avec calendrier mensuel, saisie de la journée puis saisie des congés en dessous.
- Trait rouge sur les jours travaillés, fériés en jaune et absences colorées avec leur code CA, CAS, HS ou RTT.
- CA/CAS/RTT uniquement en journée entière ; HS en journée entière, demi-journée ou heures, avec retrait possible.
- Compteurs CA, CAS, RTT et HS : restant, quota ou heures acquises, solde initial et quantité déjà posée.
- Alternance automatique de deux semaines types et préremplissage du formulaire.
- Jours fériés français de métropole calculés automatiquement, option désactivable.
- Saisie de l’heure d’arrivée et de départ, pause ou journée continue.
- Travail de nuit : un départ plus tôt que l’arrivée est considéré le lendemain, par exemple **19:00–04:00 = 9 h**. Les pauses après minuit sont acceptées et les heures restent rattachées à la date de début.
- Saisie des durées au format **HH:MM**, avec conservation de la compatibilité avec les anciennes valeurs décimales.
- Modification et suppression des journées enregistrées.
- Totaux pour la semaine du lundi au dimanche et pour le mois.
- HS des jours normaux calculées uniquement après **8 h travaillées dans la journée**, ou après **7 h 25 le samedi prévu**, sans calcul hors plage ni seuil hebdomadaire ; règles spéciales conservées sur RL, RC et fériés.
- Report automatique des reliquats positifs **CA, CAS et HS** d’une année à la suivante ; **RTT sans report**.
- Historique regroupé par semaine avec son **numéro ISO** suivi de sa date de début, et export CSV des journées travaillées.
- Bilans annuels cliquables dans **Totaux → Historique** : bouton **2026** et années présentes, avec jours travaillés, heures travaillées, HS acquises avec majorations, HS posées et GESTT remplis.
- Suivi **GESTT** par journée : case dans l’onglet Totaux uniquement pour une saisie manuelle ou un horaire prérempli modifié. Un prérempli inchangé n’a ni case ni pastille ; sinon, la pastille est vert foncé si GESTT est coché et rouge sinon.
- Réglages du contrat, de la conversion des congés, des quotas annuels et du solde initial HS de chaque année.
- Installation sur l’écran d’accueil et fonctionnement hors ligne.

## Semaines alternées

### Semaine A — 47 h 25 prévues

- Lundi au vendredi : **08:00–18:00**, pause **12:00–14:00**, soit 8 h travaillées par jour.
- Samedi : **09:50–13:00** puis **13:45–18:00**, soit 7 h 25.
- Dimanche : repos.

### Semaine B — 31 h 25 prévues

- Lundi : repos.
- Mardi au jeudi : **08:00–18:00**, pause **12:00–14:00**, soit 8 h travaillées par jour.
- Vendredi : **08:00–17:25**, pause **12:00–14:00**, soit 7 h 25.
- Samedi et dimanche : repos.

Dans **Réglages des horaires**, choisir une date quelconque de la **semaine A de référence**. L’application en déduit les semaines A et B suivantes et précédentes. La semaine en cours est proposée par défaut, mais ce réglage doit être vérifié pour que l’alternance corresponde à la réalité.

Les jours fériés français de métropole sont calculés, y compris le lundi de Pâques, l’Ascension et le lundi de Pentecôte. Ils sont affichés en jaune et ne préremplissent aucun horaire. L’option peut être désactivée si elle ne correspond pas à votre situation.

## Congés et compteurs

Pour ajouter une absence, toucher un jour dans l’agenda, puis choisir :

- **Le type** : CA, CAS, HS ou RTT.
- **La durée** : journée entière pour CA/CAS/RTT ; journée entière, demi-journée matin/après-midi ou durée au format **HH:MM** pour HS uniquement.

Une seule absence est enregistrée par date. En ajouter une nouvelle sur un jour déjà concerné propose de remplacer la précédente. Les anciennes journées entières sont migrées en CA ; les anciennes demi-journées ou heures sont migrées en HS pour respecter cette règle.

Les quotas annuels par défaut sont :

- **CA : 25 jours par an**.
- **CAS : 2 jours par an**.
- **RTT : 16 jours par an**.
- **HS : pas de quota fixe**, le solde additionnant les HS calculées automatiquement et le solde initial saisi dans les réglages, puis retranchant les HS posées.

La conversion par défaut est **1 journée de congé = 8 h**. Elle est modifiable dans les réglages, tout comme les quotas. Pour les HS, une demi-journée vaut la moitié de cette valeur. Les absences déjà enregistrées conservent leur durée historique si la conversion change ensuite.

Pour une absence HS en heures, l’heure de fin proposée est réduite du nombre d’heures posées. Si le calcul est incompatible avec la pause ou la journée, l’application demande une saisie manuelle au lieu de produire un total incorrect.

Les compteurs fonctionnent ainsi :

- **CA/CAS restants** = quota annuel converti en heures + report positif de l’année précédente − absences de ce type posées pendant l’année affichée.
- **RTT restants** = quota annuel converti en heures − absences RTT de l’année affichée, sans report automatique.
- **HS restantes** = HS calculées automatiquement + report positif de l’année précédente + solde initial manuel de l’année affichée − HS posées pendant cette année.
- Le **solde initial HS** se saisit dans **Réglages des horaires**, champ **HS déjà acquises**, pour l’année affichée dans l’agenda. Il sert à ajuster manuellement le compteur et reste distinct du report automatique ; il ne faut pas y ressaisir le reliquat déjà reporté.
- Les reports CA/CAS/HS sont calculés année par année à partir de la première année présente dans l’application. Seul un reliquat **positif** est transmis ; un solde négatif n’est pas reporté. Le report d’une année devient le point de départ de l’année suivante, ce qui permet sa reconduction automatique les années suivantes. Les quotas et la conversion actuellement configurés sont utilisés pour ces calculs.
- Un solde négatif est signalé en rouge.

**Les horaires prévus dans l’agenda ne sont pas comptés dans les totaux.** Seules les journées réellement enregistrées avec le bouton **Enregistrer** alimentent les totaux, l’historique et les HS acquises.

## Règles de calcul

- **Temps travaillé** = heure de départ − heure d’arrivée − pause. Un départ plus tôt que l’arrivée est considéré le lendemain.
- **Jour normal** : seules les minutes travaillées **après 8 h dans la journée saisie** ouvrent des HS, pause déduite, y compris pour les minutes après minuit. Le **samedi normal prévu** utilise sa base de **7 h 25 (445 minutes)** au lieu de 8 h. Les horaires A/B ne créent aucune HS à eux seuls : travailler avant, après ou pendant une pause prévue ne suffit pas.
- **Aucun seuil hebdomadaire** : les 39 h sont conservées comme référence indicative, mais dépasser 39 h dans la semaine ne crée pas de HS si aucune journée ne dépasse 8 h.
- **Journée rattachée à un RL, RC ou férié** : toutes les heures travaillées ouvrent des HS, sans déduction de 8 h, avec les taux ci-dessous.
- **Rappel au service sur un jour normal** : seules les heures après 8 h sont comptées, à 100 %. Sur RL, RC ou férié, toutes les heures restent comptées au taux spécial du jour.

Les taux suivants s’appliquent aux minutes ouvrant des HS :

| Situation | Dépassement classique | Rappel au service |
| --- | ---: | ---: |
| Repos légal — dimanche | 200 % | 200 % |
| Repos compensateur — samedi et lundi de repos en petite semaine | 150 % | 150 % |
| Jour férié | 200 % | 200 % |
| Jour ordinaire, seulement après 8 h | 100 % | 100 % |
| Nuit — 22:00 à 05:00, seulement après 8 h hors RL/RC/férié | 150 % | 100 % |

Le taux RL ou férié est prioritaire. Le RC dépend de la semaine : en grande semaine, le lundi et le samedi travaillés sont des jours normaux ; en petite semaine, leurs jours de repos sont RC. Le dimanche reste toujours RL. Les majorations RC et nuit ne s’additionnent pas. Pour une nuit qui traverse minuit, le jour de rattachement détermine si la journée est normale ou spéciale, le seuil de 8 h est calculé sur cette journée saisie et le taux de chaque heure supplémentaire suit sa date réelle. La journée reste rattachée à sa date de saisie dans l’historique, le compteur et le CSV. L’historique et le CSV additionnent les HS de chaque journée, sans répartition ni seuil hebdomadaire.

Exemples :

- Mardi **08:00–18:00 avec la pause 12:00–14:00** : 8 h travaillées, **0 HS**.
- Mardi **08:00–18:00 en continu** : 10 h travaillées, donc les 2 h après 8 h comptent à 100 %, soit **2 h de HS**.
- Mardi **06:00–08:00**, même hors de la plage prévue : 2 h travaillées, **0 HS**.
- **Samedi prévu, 09:50–18:00 avec la pause 13:00–13:45** : 7 h 25 travaillées, **0 HS**. En terminant à **18:30** avec la même pause : 7 h 55 travaillées, donc **30 minutes de HS à 100 %**.
- **Semaine A de 47 h 25** sans aucune journée au-delà de sa base quotidienne : **0 HS**, malgré le dépassement des 39 h.
- **Lundi RC de petite semaine, 09:00–12:00** : 3 h à 150 %, soit **4 h 30 de HS**.
- Mardi **19:00–04:00 en continu** : 9 h travaillées ; seule la dernière heure, après 8 h, compte à 150 % la nuit, soit **1 h 30 de HS**. En **rappel au service**, cette dernière heure compte à 100 %, soit **1 h de HS**.
- **31 décembre normal, 19:00–04:00**, avec le 1er janvier férié : 9 h travaillées ; les 8 premières sont normales, même après minuit. Seule l’heure de 03:00 à 04:00 est une HS, majorée à 200 % parce qu’elle est effectuée le 1er, soit **2 h de HS**. La journée reste comptée le **31 décembre**.
- Dimanche **09:00–12:00** : 3 h à 200 %, soit **6 h de HS**.

La durée journalière par défaut reste de **8 h**, avec une base de **7 h 25 pour le samedi normal prévu**, et la référence hebdomadaire de **39 h**. Cette dernière n’entre plus dans le calcul des HS. Les anciennes données utilisant l’ancien défaut de 7 h sont migrées une fois vers 8 h.

## Saisie des durées

Les champs de durée utilisent le format **HH:MM** : `08:00` pour 8 h, `07:30` pour 7 h 30 et `202:06` pour 202 h 06. Les heures peuvent dépasser 24 dans le contrat hebdomadaire et le solde initial HS. Les minutes doivent être comprises entre `00` et `59`.

Les anciennes saisies décimales comme `7,5` ou `202.1` restent acceptées. Les quotas CA/CAS/RTT restent exprimés en jours.

## Utilisation

1. Ouvrir l’onglet **Réglages** pour vérifier le contrat journalier de **08:00**, la référence hebdomadaire indicative, la semaine A de référence, la conversion des congés, les quotas et, si nécessaire, le solde initial HS de l’année.
2. Dans l’onglet **Agenda**, toucher un jour pour afficher son horaire prévu.
3. Vérifier les heures préremplies dans le formulaire **Enregistrer une journée**, les modifier si nécessaire, puis toucher **Enregistrer**. Cocher **Rappel au service** lorsque la journée correspond à ce régime. Utiliser la carte **Saisir un congé** située en dessous pour ajouter une absence.
4. Consulter l’onglet **Compteurs** pour les soldes et l’onglet **Totaux** pour les synthèses et l’historique. Toucher le bouton **2026** ou une autre année dans l’historique pour ouvrir son bilan annuel. Lorsque vous modifiez un horaire prérempli ou saisissez une journée sans préremplissage, cocher **GESTT** si le logiciel GESTT est rempli ; la pastille de la date devient vert foncé dans l’agenda. Un horaire prérempli enregistré sans modification n’affiche pas GESTT. Utiliser **Exporter CSV** pour obtenir une copie des journées travaillées saisies.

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

À chaque nouvelle version, incrémenter `CACHE_NAME` dans `sw.js`, les paramètres `?v=` des ressources dans `index.html` et `app.js`, ainsi que le numéro affiché dans le pied de page. En ligne, les ressources sont rechargées depuis le serveur ; hors ligne, la dernière copie en cache est utilisée.

Pour un essai local sur une machine de développement :

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Ouvrir ensuite `http://127.0.0.1:8080` dans un navigateur.

## Structure

- `index.html` : quatre pages à onglets, agenda, formulaires, compteurs, totaux et réglages.
- `styles.css` : navigation mobile, mise en page tactile, agenda, absences et codes couleur.
- `core.js` : validation, calculs, semaines alternées, jours fériés et HS acquises.
- `app.js` : navigation, agenda, types de congés, soldes, préremplissage, historique et stockage local.
- `manifest.webmanifest` et `sw.js` : installation et mode hors ligne.
- `icons/` : icônes Android 192 × 192 et 512 × 512.
- `docs/apercu-application.pdf` : aperçu illustré de trois écrans avec des données fictives.
- `tests/` : tests automatisés des calculs, des congés, des soldes et des ressources PWA.
