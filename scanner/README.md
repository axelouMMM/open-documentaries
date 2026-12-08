# Scanner

Trouve de nouveaux documentaires sur les chaînes approuvées (`data/channels.yaml`).
La curation reste humaine : le scanner mesure, Claude propose, le mainteneur valide.

## Règle n° 1 : ne jamais se faire bloquer

YouTube répond `429 Too Many Requests` quand on va trop vite, et bloque alors l'IP
pendant longtemps (au moins plusieurs dizaines de minutes, souvent des heures).
Le scanner est conçu pour ne jamais insister :

- **Coupe-circuit** : au premier 429 ou à la première page « confirmez que vous
  n'êtes pas un robot », arrêt immédiat. Rien n'est enregistré pour la vidéo en cours.
- **Refroidissement mémorisé** : la date de reprise est écrite dans
  `scanner/state/throttle.json` (6 h par défaut). Toute commande réseau refuse de
  démarrer avant. Ne pas contourner : supprimer ce fichier prolonge le blocage.
- **Rythme lent** : 15 à 25 s au hasard entre deux vidéos, 80 vidéos au plus
  par exécution, au moins 60 min entre deux exécutions de `details`.
- **Rien n'est demandé deux fois** : catalogue, décisions et fiches en cache sont
  exclus d'office.
- **Pré-tri par titre** avant toute requête de détail : les formats qui ne sont
  jamais des documentaires (débats, interviews, magazines) sont écartés par
  `scanner/config.yaml`, puis Claude écarte les autres non-documentaires à la lecture
  des titres (`mark hors-sujet`).

Pas de cookies Google. Si un jour c'est nécessaire : un compte Google secondaire
dédié, jamais le compte principal.

## Déroulé d'un scan

```powershell
npm run scan -- status                         # blocage ? file d'attente ?
npm run scan -- list --mode general            # 150 dernières vidéos par chaîne (≈ 1 requête / 30 vidéos)
npm run scan -- list --mode nouveautes         # 30 dernières vidéos par chaîne
npm run scan -- list --channel UCxxxxxxxx      # une seule chaîne
npm run scan -- pending                        # titres à trier, sans aucune requête
npm run scan -- mark hors-sujet --reason "débat" <id> <id>…
npm run scan -- details --minutes 30           # fiches complètes (résolution, langues, sous-titres)
npm run scan -- review                         # candidats qui passent les critères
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
| Direct | les directs et rediffusions de live sont exclus |
| VF | piste audio française, ou langue inconnue sur une chaîne francophone |
| VOSTFR | audio étranger + sous-titres français **ajoutés à la main** |
| VOSTFR incrusté | audio étranger sans sous-titres FR : signalé « probable », à confirmer |

Les sous-titres automatiques ne comptent jamais.

## Fichiers

| Fichier | Versionné | Rôle |
|---|---|---|
| `scanner/config.yaml` | oui | rythme, arguments yt-dlp, règles de titres |
| `scanner/state/seen.json` | oui | décisions (`hors-sujet`, `doute`, `attente`) avec raison et date |
| `scanner/state/throttle.json` | oui | blocage en cours, dernière exécution |
| `scanner/out/listing.json` | non | listes de vidéos par chaîne (cache) |
| `scanner/out/details.jsonl` | non | fiches complètes récupérées (cache) |
| `scanner/out/scan.log` | non | journal |

yt-dlp doit être installé (`winget install yt-dlp`). Le chemin peut être forcé
avec la variable d'environnement `YTDLP`.
