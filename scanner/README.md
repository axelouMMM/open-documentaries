# Scanner

Trouve de nouveaux documentaires sur les chaînes approuvées (`data/channels.yaml`).
La curation reste humaine : le scanner mesure, Claude propose, le mainteneur valide.

**Aucune clé, aucun compte, aucun cookie.** Uniquement [yt-dlp](https://github.com/yt-dlp/yt-dlp)
(`winget install yt-dlp`), utilisé avec parcimonie.

## La méthode : un entonnoir, du moins cher au plus cher

| Étape | Commande | Coût | Ce qu'on apprend |
|---|---|---|---|
| 1. Listing des chaînes | `list` | ≈ 1 requête pour 30 vidéos | titre, durée |
| 2. Filtre durée ≥ 40 min | automatique | 0 | — |
| 3. Tri par titre | règles `config.yaml` + lecture par Claude (`pending`, `mark`) | 0 | débats, interviews, magazines écartés |
| 4. Fiche de chaque survivant | `details` (goutte-à-goutte) | **1 requête par vidéo** visée | résolution, langue audio, sous-titres manuels, lecture intégrée, date |
| 5. Classement | `review` puis Claude | 0 | catégories, description, séries |

Ce qui nous a fait bloquer le 8 décembre : l'étape 4 faite sans tri préalable, avec
l'extraction complète de yt-dlp (3 à 5 requêtes par vidéo : page web, configurations,
plusieurs « clients ») et seulement 5 s d'écart. Désormais :

- **1 requête par vidéo** : yt-dlp n'interroge qu'un seul client et saute la page web et
  les configurations (`player_skip`, option documentée de yt-dlp). Le choix du client se
  fait **sur mesure** avec `probe`, qui compare les variantes sur une vraie vidéo
  (nombre de requêtes et valeurs obtenues).
- **Goutte-à-goutte** : une vidéo toutes les 25 à 40 s (≈ 110 par heure). C'est lent,
  mais ça peut tourner des heures en arrière-plan sans jamais insister.
- **Tri par titre avant toute fiche** : chaque vidéo écartée par son titre est une
  requête de moins.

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
npm run scan -- mark hors-sujet --reason "débat" <id> <id>…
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
