---
description: Lancer un scan de documentaires (général, nouveautés ou une chaîne)
argument-hint: "[general|nouveautes|UC…] [minutes]"
---

Scan demandé : $ARGUMENTS (par défaut : general).

Lis d'abord `scanner/README.md` et respecte ses règles de sécurité à la lettre.
Ne relance jamais une commande refusée pour cause de pause, et ne modifie jamais
`scanner/state/throttle.json` pour la contourner. Ne lis ni n'affiche jamais `.env`.

1. `npm run scan -- status`. Note la source (API ou yt-dlp) et les pauses en cours.
   Si la source utilisée est en pause, dis-le et arrête-toi là.
2. `npm run scan -- list` avec `--mode general`, `--mode nouveautes` ou `--channel <id>`.
   - **Avec clé d'API** : la liste et les détails arrivent en une passe. Passe à l'étape 4.
   - **Sans clé** : étape 3.
3. (yt-dlp seulement) `npm run scan -- pending` : lis les titres et marque
   `hors-sujet` ce qui n'est manifestement pas un documentaire (débat, plateau,
   entretien, magazine, téléréalité, conférence). Puis
   `npm run scan -- details --minutes <minutes>` en arrière-plan.
4. `npm run scan -- review`. Pour les candidats marqués `sous-titres-a-verifier`,
   `npm run scan -- recheck <id…>` (yt-dlp, si pas en pause). Puis classe chaque candidat :
   - documentaire certain → `data/works/<slug>.yaml` (une œuvre = un travail ;
     les épisodes d'une même série sont regroupés ; description ≤ 400 caractères,
     écrite à partir de la description YouTube, sans rien inventer) ;
   - pas un documentaire → `mark hors-sujet` ;
   - douteux → `mark doute` avec la question à trancher ;
   - épisode isolé d'une série dont d'autres épisodes sont en file → `mark attente`.
   Si un même format non documentaire revient souvent, propose une règle dans
   `scanner/config.yaml`.
5. Ajoute l'entrée `scan` dans `data/changelog.yaml`, lance `npm run build` et `npm test`.
6. Présente au mainteneur : œuvres ajoutées, doutes, rejets par critère, quota consommé.
   Commit et push seulement après sa validation.
