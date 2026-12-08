# Scanner

Trouve de nouveaux documentaires sur les chaînes approuvées (`data/channels.yaml`).
La curation reste humaine : le scanner mesure, Claude propose, le mainteneur valide.

Deux sources, jamais de cookies :

- **API officielle YouTube (recommandée)** : une clé gratuite dans `.env`. 50 vidéos par
  requête, 10 000 unités de quota gratuites par jour, aucun risque de blocage d'IP.
- **yt-dlp (secours, sans clé)** : lent, voir plus bas.

## Avec l'API officielle

`npm run scan -- list` détecte la clé et fait listing **et** fiches en une passe :
1 unité pour 50 vidéos listées + 1 unité pour 50 fiches, soit ≈ 0,04 unité par vidéo.
Les 23 chaînes en entier (`--mode complet`) tiennent largement dans le quota du jour.

| | API | yt-dlp |
|---|---|---|
| Vitesse | des milliers de vidéos par minute | ≈ 110 vidéos par heure |
| Blocage d'IP | aucun (quota documenté, pause auto jusqu'à la remise à zéro) | réel |
| Résolution | « hd » ou « sd » (hd = 720p et plus, convention non écrite dans la doc) | hauteur exacte |
| Sous-titres manuels | « il y en a » seulement : confirmer avec `recheck` (yt-dlp) | liste exacte |
| Lecture sur le site | `embeddable` | `playable_in_embed` |

### Obtenir la clé (5 min, gratuit, une seule fois)

Avec le **compte Google secondaire** dédié au projet, jamais le compte principal :

1. Ouvrir <https://console.cloud.google.com/>, accepter les conditions, puis
   *Sélectionner un projet* → *Nouveau projet* → nom « open-documentaries » → *Créer*.
2. Menu ☰ → *API et services* → *Bibliothèque* → chercher « YouTube Data API v3 » → *Activer*.
3. *API et services* → *Identifiants* → *+ Créer des identifiants* → *Clé API*.
4. Sur la clé créée : *Modifier* → *Restrictions relatives aux API* → *Restreindre la clé*
   → cocher seulement « YouTube Data API v3 » → *Enregistrer*.
5. À la racine du dépôt : copier `.env.example` en `.env` et coller la clé après
   `YOUTUBE_API_KEY=`. Le fichier `.env` n'est jamais versionné (il est dans `.gitignore`).

Aucun moyen de paiement n'est demandé pour ce quota gratuit. Si le quota est épuisé,
l'API refuse jusqu'au lendemain et le scanner se met en pause seul jusqu'à la remise
à zéro (minuit heure du Pacifique).

## Sans clé : yt-dlp, un entonnoir du moins cher au plus cher

| Étape | Commande | Coût | Ce qu'on apprend |
|---|---|---|---|
| 1. Listing des chaînes | `list` | ≈ 1 requête pour 30 vidéos | titre, durée |
| 2. Filtre durée ≥ 40 min | automatique | 0 | — |
| 3. Tri par titre | règles `config.yaml` + lecture par Claude (`pending`, `mark`) | 0 | débats, interviews, magazines écartés |
| 3 bis. Pré-tri HD par miniature | `hd` | **0 requête vers YouTube** (serveur d'images `i.ytimg.com`) | « HD probable » ou non |
| 4. Fiche de chaque survivant | `details` (goutte-à-goutte) | **3 requêtes par vidéo** (mesuré) | résolution, langue audio, sous-titres manuels, lecture intégrée, date |
| 5. Classement | `review` puis Claude | 0 | catégories, description, séries |

Mesures du 8 décembre 2026 :

- **Premier scan** : 23 listings puis 48 fiches complètes à 5 s d'écart, en environ
  8 minutes. Bloqué (429) après 4 minutes de fiches.
- **Essai suivant**, 30 min après : environ 25 requêtes en 6 minutes. Re-bloqué.
  Juste après un blocage, la tolérance de YouTube est très basse : il faut
  vraiment attendre la fin du refroidissement.
- **Coût d'une fiche** (`probe`) : 3 requêtes avec l'extraction complète. Les variantes
  allégées (`player_skip`) échouent avec la version actuelle de yt-dlp, et l'option
  `lang=fr` fait disparaître la date de mise en ligne.

- **Miniatures** : la grande miniature (`maxresdefault.jpg`) existe pour les 48 vidéos
  HD connues et manque pour une vidéo 240p. YouTube ne la génère que pour la HD, par
  convention non documentée : c'est un pré-tri (« HD probable »), confirmé ensuite par
  `details`. Une vidéo sans grande miniature n'est pas demandée à YouTube.
- **Sites parallèles** (Invidious, Piped) étudiés et écartés : une seule instance publique
  Invidious accepte les appels d'API, ses règles imposent de limiter le trafic automatisé,
  et elle ne donne ni la langue audio, ni la distinction sous-titres manuels/automatiques,
  ni l'intégrabilité.

D'où la méthode :

- **Tri par titre avant toute fiche** : c'est le levier principal, chaque vidéo
  écartée par son titre économise 3 requêtes.
- **Goutte-à-goutte** : une vidéo toutes les 25 à 40 s (≈ 110 par heure, soit environ
  5 requêtes par minute, contre plus de 30 lors du premier blocage). C'est lent,
  mais ça peut tourner des heures en arrière-plan sans jamais insister.
- **Re-mesurer** avec `probe` après chaque mise à jour de yt-dlp : si une variante
  à 1 requête refonctionne, il suffit de la mettre dans `config.yaml`.

## Règle n° 1 : ne jamais se faire bloquer

- **Coupe-circuit** : au premier 429 ou à la première page « confirmez que vous
  n'êtes pas un robot », arrêt immédiat. Rien n'est enregistré pour la vidéo en cours.
- **Refroidissement mémorisé** dans `scanner/state/throttle.json` (6 h par défaut).
  Toute commande réseau refuse de démarrer avant. Ne pas contourner : insister
  prolonge le blocage.
- **Rien n'est demandé deux fois** : catalogue, décisions et fiches en cache sont
  exclus d'office.
- **Chaque requête est comptée** (journal verbeux de yt-dlp) et le total s'affiche
  dans `scanner/out/scan.log`.

## Déroulé d'un scan

```powershell
npm run scan -- status                         # blocage ? file d'attente ? durée estimée ?
npm run scan -- list --mode general            # 150 dernières vidéos par chaîne
npm run scan -- list --mode nouveautes         # 30 dernières vidéos par chaîne
npm run scan -- list --channel UCxxxxxxxx      # une seule chaîne
npm run scan -- pending                        # titres à trier, sans aucune requête
npm run scan -- mark hors-sujet --reason "débat" -- <id> <id>…   # « -- » : certains id commencent par « - »
npm run scan -- hd                             # pré-tri HD par miniature, 0 requête vers YouTube
npm run scan -- details --minutes 240          # fiches, goutte-à-goutte, 4 h max
npm run scan -- review                         # candidats qui passent les critères
npm run scan -- recheck <id>…                  # extraction complète d'une fiche douteuse
npm run scan -- probe <id>                     # mesurer les variantes d'extraction
```

Puis Claude classe les candidats de `review` (catégories, approche, tags,
description, regroupement en séries), écrit `data/works/*.yaml` et l'entrée
`scan` de `data/changelog.yaml`, et marque le reste (`hors-sujet`, `doute`,
`attente`). Les `doute` sont présentés au mainteneur, jamais écartés en silence.

## Critères objectifs (`scanner/lib/criteria.ts`)

| Critère | Règle |
|---|---|
| Durée | ≥ 40 min par vidéo |
| Résolution | ≥ 700 lignes (720p, y compris recadré en 718p) |
| Lecture sur le site | la vidéo doit accepter le lecteur intégré |
| Direct | directs en cours et à venir exclus ; anciens directs et premières signalés |
| VF | piste audio française, ou langue inconnue sur une chaîne francophone |
| VOSTFR | audio étranger + sous-titres français **ajoutés à la main** |
| VOSTFR incrusté | audio étranger sans sous-titres FR : signalé « probable », à confirmer |

Les sous-titres automatiques ne comptent jamais.

## Fichiers

| Fichier | Versionné | Rôle |
|---|---|---|
| `scanner/config.yaml` | oui | rythme, arguments yt-dlp, variantes de `probe`, règles de titres |
| `scanner/state/seen.json` | oui | décisions (`hors-sujet`, `doute`, `attente`) avec raison et date |
| `scanner/state/throttle.json` | oui | blocage en cours, dernière exécution |
| `scanner/out/listing.json` | non | listes de vidéos par chaîne (cache) |
| `scanner/out/details.jsonl` | non | fiches récupérées, avec leur coût en requêtes (cache) |
| `scanner/out/scan.log` | non | journal |

Le chemin de yt-dlp peut être forcé avec la variable d'environnement `YTDLP`.
