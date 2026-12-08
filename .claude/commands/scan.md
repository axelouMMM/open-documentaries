---
description: Lancer un scan de documentaires (général, nouveautés ou une chaîne)
argument-hint: "[general|nouveautes|UC…] [minutes]"
---

Scan demandé : $ARGUMENTS (par défaut : general 240).

Lis d'abord `scanner/README.md` et respecte ses règles de sécurité à la lettre.
Ne relance jamais une commande refusée pour cause de blocage, et ne modifie jamais
`scanner/state/throttle.json` pour contourner un refroidissement. Parle en français.

1. `npm run scan -- status`. Note la source (API si une clé est dans `.env`, sinon yt-dlp)
   et les pauses en cours. Si la source utilisée est en pause, dis-le et arrête-toi là.
   Ne lis jamais `.env` et n'affiche jamais la clé.
2. `npm run scan -- list` avec `--mode general`, `--mode nouveautes`, `--mode complet`
   (API seulement) ou `--channel <id>`. **Avec l'API, les fiches arrivent en même temps :
   saute les étapes 3 et 4** (sauf `mark hors-sujet` des titres évidents avant `review`).
3. `npm run scan -- pending` : lis tous les titres et marque `hors-sujet` ce qui n'est
   manifestement pas un documentaire (débat, plateau, entretien, magazine, téléréalité,
   conférence). Chaque titre écarté ici économise une requête. Si un même format revient
   souvent, propose une règle dans `scanner/config.yaml`. Les cas douteux restent en file.
4. `npm run scan -- hd` (pré-tri HD par miniature, aucune requête vers YouTube), puis
   `npm run scan -- details --minutes <minutes>` en arrière-plan (goutte-à-goutte).
   Dans `mark`, mettre `--` avant les identifiants (certains commencent par « - »).
5. `npm run scan -- review`, puis classe chaque candidat :
   - documentaire certain → `data/works/<slug>.yaml` (une œuvre = un travail ;
     les épisodes d'une même série sont regroupés ; description ≤ 400 caractères,
     écrite à partir de la description YouTube, sans rien inventer) ;
   - pas un documentaire → `mark hors-sujet` ;
   - douteux → `mark doute` avec la question à trancher ;
   - épisode isolé d'une série dont d'autres épisodes sont en file → `mark attente`.
   Une fiche incomplète (date de mise en ligne absente, etc.) → `recheck <id>`.
6. Ajoute l'entrée `scan` dans `data/changelog.yaml`, lance `npm run build` et `npm test`.
7. Présente au mainteneur : œuvres ajoutées, doutes, rejets par critère, requêtes
   consommées. Commit et push seulement après sa validation.
