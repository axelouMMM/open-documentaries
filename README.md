<p align="center"><img src="src/assets/logo.png" alt="Tux avec du pop-corn" width="120"></p>

# open-documentaries

**Bibliothèque open-source de documentaires disponibles gratuitement**, en français (VF) ou sous-titrés en français (VOSTFR).

Le site : **https://axeloummm.github.io/open-documentaries/**

Il existe déjà beaucoup de listes de documentaires. Ce projet se distingue par une **classification très fine** : un arbre de catégories qui peut descendre jusqu'à 5 niveaux (`Histoire › Guerre › Seconde Guerre mondiale › Front de l'Est`), et de nombreux filtres combinables (langue, durée, approche, période, zone, pays, année…). On peut partager une recherche filtrée par simple lien.

## Ce qui entre dans le catalogue

Un documentaire n'est ajouté que s'il remplit **toutes** ces conditions :

1. **Au moins 40 minutes.** Pour une série, la règle porte sur la durée totale.
2. **Publié par une chaîne approuvée**, dont le documentaire est le métier, comme ARTE. Les reposts sont exclus. La liste est dans [`data/channels.yaml`](data/channels.yaml).
3. **Disponible au moins en 720p.**
4. **En VF, ou en VOSTFR** avec des sous-titres français ajoutés par la chaîne ou incrustés dans l'image. Les sous-titres générés automatiquement par YouTube ne comptent pas.
5. **Un vrai documentaire** : pas de conférence, de débat, de podcast filmé ni de compilation.

Le site n'attribue aucune note aux documentaires.

## Lancer le site en local

Il faut [Node.js](https://nodejs.org/) 20.19 ou plus récent.

```bash
npm install
npm run dev:demo   # site avec un faux catalogue de démonstration
npm run dev        # site avec le vrai catalogue (data/)
```

Le site s'ouvre ensuite sur http://localhost:4321/open-documentaries/.

| Commande | Rôle |
|---|---|
| `npm test` | tests unitaires (Vitest) |
| `npm run test:e2e` | tests dans un navigateur (Playwright, sur le catalogue de démo) |
| `npm run check` | vérification des types |
| `npm run build` | génère le site statique dans `dist/` |

À chaque push sur `main`, GitHub Actions lance les tests puis publie le site sur GitHub Pages.

## Organisation des données

Tout le catalogue vit dans le dossier [`data/`](data/), en fichiers texte YAML :

| Fichier | Contenu |
|---|---|
| `data/works/<slug>.yaml` | une fiche par documentaire ou par série |
| `data/categories.yaml` | l'arbre des catégories |
| `data/channels.yaml` | la liste des chaînes approuvées |
| `data/changelog.yaml` | le journal des nouveautés |

Si une fiche est invalide (champ manquant, catégorie ou chaîne inconnue…), **la construction du site échoue** avec un message qui indique le fichier fautif. Une fiche invalide ne peut donc pas casser le site en silence.

Exemple de fiche, `data/works/stalingrad-la-bataille-2019.yaml` :

```yaml
title: Stalingrad, la bataille qui a fait basculer la guerre
description: Le récit des six mois de siège, à partir d'archives soviétiques et allemandes.  # 400 caractères max.
format: unitaire              # unitaire | serie
approaches: [archives]        # enquete | portrait | vulgarisation | archives | immersion | docu-fiction
categories: [front-de-l-est]  # slugs de data/categories.yaml (les catégories parentes sont implicites)
tags: [urss, "1942", siège]   # mots-clés libres
productionYear: 2019          # optionnel
countries: [DE, FR]           # pays de production, codes ISO (optionnel)
period: { start: 1942, end: 1943 }  # période traitée, années négatives = av. J.-C. (optionnel)
zones: [europe]               # afrique | amerique-du-nord | amerique-latine | asie | europe | moyen-orient | oceanie | poles | monde | espace
addedAt: 2026-12-05           # date d'ajout au catalogue
versions:                     # une même œuvre peut avoir plusieurs versions (VF, VOSTFR, autre chaîne…)
  - channel: UCxxxxxxxxxxxxxxxxxxxxxx   # ID de chaîne présent dans data/channels.yaml
    language: VF              # VF | VOSTFR | VOSTFR-incruste
    videos: [{ id: dQw4w9WgXcQ, durationSec: 5530 }]   # plusieurs vidéos, dans l'ordre, pour une série
    uploadedAt: 2020-03-01
    status: disponible        # disponible | indisponible
    checkedAt: 2026-12-05
```

## Le scanner

Le scanner servira à trouver de nouveaux documentaires depuis Claude Code, avec plusieurs modes : général, nouveautés, thématique, par chaîne et vérification des liens. Il arrivera dans une prochaine étape.

## Licences

- **Code** : [MIT](LICENSE).
- **Données du catalogue** (`data/`) : [CC BY-SA 4.0](data/LICENSE).
- Les vidéos restent la propriété de leurs auteurs et sont hébergées par YouTube.
- **Logo** : Tux a été créé par Larry Ewing avec The GIMP. Ici, il tient un pot de pop-corn.
