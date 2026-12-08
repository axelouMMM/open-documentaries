# Scanner

Trouve de nouveaux documentaires sur les chaînes approuvées (`data/channels.yaml`).
La curation reste humaine : le scanner mesure, Claude propose, le mainteneur valide.

## Deux sources, une recommandée

| | API officielle YouTube (recommandée) | yt-dlp (secours) |
|---|---|---|
| Coût | 1 unité de quota pour 50 vidéos, 10 000 unités gratuites / jour | 3 à 5 requêtes par vidéo, 15-25 s d'écart |
| Scan général (23 chaînes × 150 vidéos) | ≈ 140 unités, quelques secondes | ≈ 6 h, risque de blocage |
| Risque de blocage d'IP | aucun (quota documenté) | réel : un 429 bloque l'IP des heures |
| Vérifie que la vidéo se lit sur le site | oui (`embeddable`) | oui (`playable_in_embed`) |
| Résolution | « hd » ou « sd » (hd = 720p et plus, convention YouTube non écrite dans la doc) | hauteur exacte |
| Sous-titres manuels | seulement « il y en a » : à confirmer par `recheck` | liste exacte |

Avec une clé d'API, `list` liste **et** détaille en une passe. yt-dlp ne sert plus
qu'à `recheck` : confirmer les sous-titres d'une vidéo en langue étrangère (rare).

### Obtenir la clé (5 min, gratuit, une fois)

Avec le **compte Google secondaire** dédié au projet (jamais le compte principal) :

1. <https://console.cloud.google.com/> → créer un projet « open-documentaries ».
2. *API et services* → *Bibliothèque* → « YouTube Data API v3 » → *Activer*.
3. *API et services* → *Identifiants* → *Créer des identifiants* → *Clé API*.
4. Modifier la clé → *Restrictions relatives aux API* → ne cocher que « YouTube Data API v3 ».
5. Copier `.env.example` en `.env` à la racine du dépôt et y coller la clé :
   `YOUTUBE_API_KEY=…`. Le fichier `.env` n'est jamais versionné.

Aucun moyen de paiement n'est demandé ; au-delà du quota, l'API refuse simplement
jusqu'au lendemain (le scanner se met en pause tout seul jusqu'à la remise à zéro,
minuit heure du Pacifique).

## Règle n° 1 : ne jamais se faire bloquer

- **Coupe-circuit** : au premier 429 / page anti-bot (yt-dlp) ou quota épuisé (API),
  arrêt immédiat. Rien n'est enregistré pour la vidéo en cours.
- **Pauses mémorisées** dans `scanner/state/throttle.json`, séparées pour yt-dlp
  (blocage d'IP, 6 h) et pour l'API (jusqu'à la remise à zéro du quota). Toute
  commande concernée refuse de démarrer avant. Ne pas contourner.
- **yt-dlp lent** : 15 à 25 s au hasard entre deux vidéos, 80 vidéos au plus par
  exécution, au moins 60 min entre deux exécutions de `details`.
- **Rien n'est demandé deux fois** : catalogue, décisions et fiches en cache sont
  exclus d'office.
- **Pré-tri par titre** (`scanner/config.yaml`) : les formats qui ne sont jamais des
  documentaires (débats, interviews, magazines) sont écartés de la revue.

Pas de cookies Google, jamais.

## Déroulé d'un scan

```powershell
npm run scan -- status                         # source, pauses, file d'attente
npm run scan -- list --mode general            # 150 dernières vidéos par chaîne
npm run scan -- list --mode nouveautes         # 50 dernières vidéos par chaîne
npm run scan -- list --channel UCxxxxxxxx      # une seule chaîne
npm run scan -- review                         # candidats qui passent les critères
npm run scan -- recheck <id> <id>…             # sous-titres exacts (yt-dlp)
npm run scan -- mark hors-sujet --reason "débat" <id> <id>…
```

Sans clé d'API, `list` passe par yt-dlp (listing seul), puis :

```powershell
npm run scan -- pending                        # titres à trier, sans aucune requête
npm run scan -- details --minutes 30           # fiches complètes, lentement
```

Ensuite Claude classe les candidats de `review` (catégories, approche, tags,
description, regroupement en séries), écrit `data/works/*.yaml` et l'entrée
`scan` de `data/changelog.yaml`, et marque le reste (`hors-sujet`, `doute`,
`attente`). Les `doute` sont présentés au mainteneur, jamais écartés en silence.

## Critères objectifs (`scanner/lib/criteria.ts`)

| Critère | Règle |
|---|---|
| Durée | ≥ 40 min par vidéo |
| Résolution | ≥ 700 lignes (720p, y compris recadré en 718p), ou « hd » via l'API |
| Lecture sur le site | intégrable (`embeddable`), non bloquée en France |
| Direct | directs en cours et à venir exclus ; anciens directs / premières signalés |
| VF | piste audio française, ou langue inconnue sur une chaîne francophone |
| VOSTFR | audio étranger + sous-titres français **ajoutés à la main** |
| VOSTFR incrusté | audio étranger sans sous-titres FR : signalé « probable », à confirmer |

Les sous-titres automatiques ne comptent jamais.

## Fichiers

| Fichier | Versionné | Rôle |
|---|---|---|
| `scanner/config.yaml` | oui | rythme, arguments yt-dlp, règles de titres |
| `scanner/state/seen.json` | oui | décisions (`hors-sujet`, `doute`, `attente`) avec raison et date |
| `scanner/state/throttle.json` | oui | pauses en cours (yt-dlp, API), dernière exécution |
| `scanner/out/listing.json` | non | listes de vidéos par chaîne (cache) |
| `scanner/out/details.jsonl` | non | fiches complètes récupérées (cache) |
| `scanner/out/scan.log` | non | journal, avec le quota consommé |
| `.env` | non | `YOUTUBE_API_KEY` |

yt-dlp (`winget install yt-dlp`) reste utile pour `recheck` et en secours. Son
chemin peut être forcé avec la variable d'environnement `YTDLP`.
