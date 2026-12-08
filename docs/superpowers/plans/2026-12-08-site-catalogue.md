# open-documentaries — Plan 1 : dépôt, données et site — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** Mettre en place le dépôt Git, le modèle de données du catalogue et le site statique complet (catalogue filtrable, pages de catégories, pages de docs, nouveautés), puis le publier sur GitHub Pages. Le catalogue réel reste vide jusqu'au premier scan.

**Architecture :** Les données sont des fichiers YAML dans `data/`. Un module Node pur, `src/lib/data.ts`, les charge et les valide (Zod + vérification des références croisées), et le scanner du plan 2 le réutilisera tel quel. Astro génère les pages statiques et un index `catalog.json`. Un script client filtre cet index et rend les fiches avec **la même fonction `renderCard`** que le serveur. L'état des filtres vit dans l'URL.

**Pile technique :** Astro (dernière version stable, en TypeScript strict), Zod, `yaml`, Vitest, Playwright, `@fontsource/inconsolata`, `sharp` (icônes), GitHub Actions et GitHub Pages.

**Spec :** [docs/superpowers/specs/2026-12-08-open-documentaries-design.md](../specs/2026-12-08-open-documentaries-design.md). La maquette visuelle de référence est `.superpowers/brainstorm/1231-1796704245/content/site-mockup-v9.html`. Elle est locale et non versionnée, il faut copier ses valeurs CSS.

**Hors de ce plan (→ plan 2, « scanner ») :** les commandes Claude Code, les scripts yt-dlp, la liste de chaînes de départ (elle demande de vrais ID de chaînes) et les premiers vrais docs.

## Contraintes globales

- **Mainteneur débutant en Git.** Toute commande Git ou GitHub des tâches 0 et 14 est exécutée **avec lui** et expliquée en une ou deux phrases en français : ce qu'elle fait et pourquoi. Aucun push, aucune création de dépôt sans son feu vert.
- Les messages de commit sont en anglais au format conventionnel (`feat:`, `chore:`…) et se terminent par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Langue de l'interface : **français uniquement**. Aucun texte d'interface n'est écrit en dur : tout passe par `src/i18n/fr.ts` (spec §7.7).
- Slugs (œuvres, catégories) : `^[a-z0-9]+(-[a-z0-9]+)*$`. Les slugs de catégorie sont **uniques dans tout l'arbre**.
- Langues stockées : `VF`, `VOSTFR`, `VOSTFR-incruste`. **Côté site et filtres, `VOSTFR-incruste` est traité comme `VOSTFR`.**
- Approches : `enquete`, `portrait`, `vulgarisation`, `archives`, `immersion`, `docu-fiction`.
- Tranches de durée : `d40-60` (2400 ≤ s < 3600), `d60-120` (3600 ≤ s < 7200), `d120+` (s ≥ 7200).
- **Aucune note ni score affiché.** Les vues et likes sont stockés, jamais rendus (§4.4).
- Une œuvre dont **aucune version n'est `disponible`** est exclue des listes, des compteurs et de l'index. Sa page existe toujours, avec un avis « plus disponible », pour garder les URL stables.
- Police : pile CSS `Consolas, "Inconsolata", ui-monospace, monospace`, avec Inconsolata auto-hébergée via `@fontsource/inconsolata` (400, 700). Texte de base 13 px. Titres de fiche : 15 px, 700, `-webkit-text-stroke: 0.5px currentColor`, casse normale.
- Couleurs (maquette v9) : fond `#d4d0c8`, panneau `#e8e6e1`, bleu `#0a246a` → `#1c3c8c`, ombre `#404040`, gris `#808080`, texte secondaire `#5a5a5a`.
- Lecteur intégré : `https://www.youtube-nocookie.com/embed/<id>`. Miniature : `https://i.ytimg.com/vi/<id>/hqdefault.jpg`.
- Hébergement : GitHub Pages en **sous-chemin** `/open-documentaries/` avec `trailingSlash: 'always'`. Tout lien interne passe par `import.meta.env.BASE_URL` (ou par le `base` transmis au client).
- Licences : MIT pour le code (`LICENSE`), CC BY-SA 4.0 pour `data/` (`data/LICENSE`). Crédit de Tux, « Larry Ewing & The GIMP », dans le pied de page et le README.
- `.superpowers/` et `node_modules/` sont ignorés par Git.
- **Écart assumé avec la spec §6.2 :** pas d'Astro content collections. Toutes les données passent par `src/lib/data.ts` (Zod), pour que le scanner Node du plan 2 réutilise exactement le même code. La garantie de la spec est conservée, puisque des données invalides font échouer le build.

## Points de vigilance (Review Focus)

1. **Sous-chemin GitHub Pages.** Sur `…github.io/open-documentaries/`, chaque lien, image, police, `catalog.json` et favicon doit fonctionner. Cette vigilance est couverte par l'e2e de la tâche 10, qui tourne avec le `base` réel.
2. **Catalogue vide**, qui est l'état réel jusqu'au premier scan. Le build doit réussir et l'accueil afficher « Aucun documentaire pour l'instant ». C'est testé dans les tâches 7 et 10.
3. **Filtres sans résultat ou URL trafiquée** (`?lang=XX&sort=foo`). Les paramètres inconnus sont ignorés, le site ne plante pas, et un message « Aucun résultat » apparaît avec un bouton « Réinitialiser les filtres ». C'est testé dans les tâches 5 et 10.
4. **Recherche sans accents ni majuscules.** « egypte » doit trouver « Égypte antique », et « STALINGRAD » doit trouver « Stalingrad ». C'est testé dans la tâche 5.
5. **Texte hostile dans les données.** Un titre contenant `<`, `&` ou des guillemets doit s'afficher tel quel, sans casser le HTML. C'est testé dans la tâche 6 (`renderCard` échappe tout).

---

## Arborescence

```
.gitignore  LICENSE  README.md  package.json  astro.config.mjs  tsconfig.json
vitest.config.ts  playwright.config.ts
.github/workflows/deploy.yml
data/                     # catalogue réel (vide au départ, sauf arbre + changelog)
  LICENSE  categories.yaml  channels.yaml  changelog.yaml  works/.gitkeep
scripts/make-icons.mjs    # génère favicon / apple-touch / og-image depuis le logo
src/
  assets/logo.png
  i18n/fr.ts              # dictionnaire + t()
  lib/schema.ts           # schémas Zod + types
  lib/data.ts             # chargement + validation des YAML
  lib/categories.ts       # arbre : aplatir, ancêtres, descendants, comptes
  lib/catalog.ts          # champs dérivés d'une œuvre
  lib/index-build.ts      # construction de l'index client (IndexItem[])
  lib/filters.ts          # état des filtres, URL, filtrage, tri, recherche
  lib/card-html.ts        # renderCard() partagé serveur/client + formatage durée
  styles/global.css
  layouts/Base.astro
  components/Header.astro Footer.astro Sidebar.astro CategoryTree.astro
             StatsBox.astro ChangelogPanel.astro CatalogView.astro
  scripts/catalog-browser.ts  scripts/doc-player.ts
  pages/index.astro  pages/c/[...path].astro  pages/doc/[slug].astro
        pages/nouveautes.astro  pages/chaines.astro  pages/a-propos.astro
        pages/catalog.json.ts  pages/404.astro
tests/
  fixtures/data/…         # faux catalogue de démo (ID vidéo factices)
  unit/*.test.ts
  e2e/catalog.spec.ts
```

Variable d'environnement **`OD_DATA_DIR`** : dossier des données, par défaut `data`. Les tests, l'e2e et `npm run dev:demo` utilisent `tests/fixtures/data`.

---

### Tâche 0 : Initialiser le dépôt Git (avec le mainteneur)

**Fichiers :**
- Créer : `.gitignore`
- Déplacer : `logo.png` → `src/assets/logo.png`, `logo.psd` → `design/logo.psd`

- [ ] **Étape 1 : vérifier l'identité Git.** Lancer `git config --global user.name` et `git config --global user.email`. Si l'une est vide, demander au mainteneur quelles valeurs utiliser (son nom et l'e-mail de son compte GitHub), et lui expliquer que Git signe chaque commit avec. Ne jamais inventer ces valeurs.
- [ ] **Étape 2 : créer `.gitignore`** avec `node_modules/`, `dist/`, `.astro/`, `.superpowers/`, `test-results/`, `playwright-report/`, `.env*`.
- [ ] **Étape 3 : déplacer les logos** aux chemins ci-dessus.
- [ ] **Étape 4 : `git init -b main`.** Expliquer : « Ça transforme le dossier en dépôt Git, qui va enregistrer l'historique de chaque modification. »
- [ ] **Étape 5 : premier commit.** Lancer `git add .gitignore docs src/assets/logo.png design/logo.psd`, puis `git status`, et montrer au mainteneur ce qui va être enregistré. Ensuite :
  ```
  git commit -m "chore: initial commit with design spec, plan and logo"
  ```
  Vérifier avec `git log --oneline`, qui doit afficher 1 commit.

### Tâche 1 : Squelette Astro + outillage de test

**Fichiers :** créer `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `tests/unit/smoke.test.ts`, `src/pages/index.astro` (temporaire).

**Interfaces, ce que la tâche produit :** scripts npm `dev`, `dev:demo`, `build`, `build:demo`, `preview`, `check`, `test`, `test:e2e`.

- [ ] **Étape 1 :** créer le projet Astro, modèle minimal, TypeScript strict, à la racine : `npm create astro@latest . -- --template minimal --typescript strict --no-git --install`. Ajouter ensuite :
  - en dépendances : `zod`, `yaml`, `@fontsource/inconsolata` ;
  - en dépendances de dev : `vitest`, `@playwright/test`, `sharp`, `@astrojs/check`, `typescript`, `cross-env`.

  Puis lancer `npx playwright install chromium`.
- [ ] **Étape 2 : `astro.config.mjs`** avec `site: process.env.SITE ?? 'https://USERNAME.github.io'` (remplacé à la tâche 14), `base: '/open-documentaries'`, `trailingSlash: 'always'`, `build.format: 'directory'`.
- [ ] **Étape 3 : scripts npm.**
  - `dev:demo` / `build:demo` : la même commande, préfixée de `cross-env OD_DATA_DIR=tests/fixtures/data`.
  - `check` : `astro check`.
  - `test` : `vitest run`.
  - `test:e2e` : `playwright test`.
  - `playwright.config.ts` : `webServer` = `npm run build:demo && npm run preview -- --port 4321`, `baseURL` = `http://localhost:4321/open-documentaries/`, Chromium seulement.
- [ ] **Étape 4 :** écrire `tests/unit/smoke.test.ts`, qui vérifie que `expect(1 + 1).toBe(2)`.
- [ ] **Étape 5 :** lancer `npm test`, puis `npm run build`. Résultat attendu : 1 test réussi, build terminé sans erreur.
- [ ] **Étape 6 :** commit `chore: scaffold Astro project with Vitest and Playwright`.

### Tâche 2 : Schémas et chargement des données

**Fichiers :** créer `src/lib/schema.ts`, `src/lib/data.ts`, `tests/fixtures/data/{categories,channels,changelog}.yaml`, `tests/fixtures/data/works/*.yaml` (6 œuvres), `tests/unit/data.test.ts`, et `tests/fixtures/invalid/…` (un dossier par cas invalide).

**Interfaces, ce que la tâche produit :**
```ts
// schema.ts
export const LANGUAGES = ['VF', 'VOSTFR', 'VOSTFR-incruste'] as const;
export const APPROACHES = ['enquete','portrait','vulgarisation','archives','immersion','docu-fiction'] as const;
export const ZONES = ['afrique','amerique-du-nord','amerique-latine','asie','europe','moyen-orient',
  'oceanie','poles','monde','espace'] as const;
export const slugSchema: z.ZodString;            // regex des contraintes globales
export const videoSchema;   // { id: /^[A-Za-z0-9_-]{11}$/, title?: string, durationSec: int > 0 }
export const versionSchema; // { channel: string, language: enum LANGUAGES, videos: video[] (min 1),
                            //   playlistId?: string, uploadedAt: date, views?: int>=0, likes?: int>=0,
                            //   status: 'disponible'|'indisponible', checkedAt: date,
                            //   missingEpisodes?: int[] }
export const workSchema;    // { title: string(min 1), description: string(max 400), format: 'unitaire'|'serie',
                            //   approaches: enum APPROACHES[] (min 1), categories: slug[] (min 1),
                            //   tags: string[] = [], productionYear?: int 1890..2100,
                            //   countries: /^[A-Z]{2}$/[] = [], period?: {start:int,end:int} (start<=end),
                            //   zones: enum ZONES[] = [], addedAt: date, versions: version[] (min 1) }
                            //   + règle : format 'unitaire' ⇒ chaque version a exactement 1 vidéo
export const channelSchema; // { id: /^UC[A-Za-z0-9_-]{22}$/, name, handle?: string, country: /^[A-Z]{2}$/,
                            //   language: string (code ISO 639-1), notes?: string }
export const categoryNodeSchema; // récursif { slug, label: { fr: string }, children: node[] = [] }
export const changelogEntrySchema; // { date: date, type: 'scan'|'verif'|'site', text: string, works: slug[] = [] }
export type Video, Version, Channel, CategoryNode, ChangelogEntry; // z.infer
export type Work = z.infer<typeof workSchema> & { slug: string };   // slug = nom du fichier sans .yaml

// data.ts
export type Catalog = { works: Work[]; channels: Channel[]; tree: CategoryNode[]; changelog: ChangelogEntry[] };
export class CatalogError extends Error { problems: string[] }
export function dataDir(): string;                      // process.env.OD_DATA_DIR ?? 'data'
export function loadCatalog(dir?: string): Catalog;     // synchrone, mémorisé par dir
export function validateCatalog(c: Catalog): string[];  // références croisées, [] si OK
```

**Ce que valide `validateCatalog` :**
- les slugs de catégorie sont uniques ;
- chaque `work.categories[i]` existe dans l'arbre ;
- chaque `version.channel` existe dans `channels` ;
- chaque `changelog.works[i]` existe ;
- chaque nom de fichier d'œuvre respecte la regex des slugs.

`loadCatalog` rassemble **tous** les problèmes, erreurs Zod préfixées du chemin du fichier et erreurs de références croisées, puis lève une seule `CatalogError` qui les liste.

**Fixtures :** un arbre de démo (`histoire > guerre > seconde-guerre-mondiale > front-de-l-est`, `histoire > antiquite > egypte-antique`, `science > psychologie`), 2 chaînes factices, 3 entrées de changelog, et 6 œuvres couvrant :
- une série de 3 épisodes ;
- une œuvre avec deux versions VF et VOSTFR ;
- une version en `VOSTFR-incruste` ;
- une œuvre entièrement `indisponible` ;
- un titre contenant `<`, `&` et `"` ;
- une œuvre rattachée à deux catégories du même sous-arbre ;
- le titre « Égypte antique : … ».

Les ID vidéo sont factices mais valides (11 caractères).

- [ ] **Étape 1 :** écrire `tests/unit/data.test.ts` :
  - `loadCatalog('tests/fixtures/data')` renvoie 6 œuvres, 2 chaînes et 3 entrées de changelog ;
  - le slug de chaque œuvre est égal au nom de son fichier ;
  - pour chaque dossier `tests/fixtures/invalid/<cas>`, `expect(() => loadCatalog(dir)).toThrow(CatalogError)` et `problems` contient le texte attendu. Cas à couvrir : `langue-inconnue` (`language: FR`), `categorie-inexistante`, `chaine-inexistante`, `slug-categorie-duplique`, `unitaire-deux-videos`, `fichier-slug-invalide` (`Mon Doc.yaml`) ;
  - `loadCatalog` sur un dossier sans aucune œuvre (seulement l'arbre, les chaînes vides et le changelog vide) renvoie `works: []` sans erreur.
- [ ] **Étape 2 :** lancer `npx vitest run tests/unit/data.test.ts`. Résultat attendu : ÉCHEC (module introuvable).
- [ ] **Étape 3 :** implémenter `schema.ts` puis `data.ts`, avec `yaml.parse` et `fs.readFileSync`. Les œuvres viennent de `works/*.yaml`. `channels.yaml` et `changelog.yaml` sont des listes YAML, `categories.yaml` est une liste de nœuds racines.
- [ ] **Étape 4 :** relancer le même test. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: catalog data schemas, loader and cross-reference validation`.

### Tâche 3 : Arbre des catégories + arbre de départ

**Fichiers :** créer `src/lib/categories.ts`, `tests/unit/categories.test.ts`, `data/categories.yaml`, `data/channels.yaml` (`[]`), `data/changelog.yaml`, `data/works/.gitkeep`, `data/LICENSE`.

**Interfaces :**
- Consomme : `CategoryNode`, `Work` (tâche 2).
- Produit :
```ts
export type FlatNode = { slug: string; label: string; parent: string | null; depth: number; path: string[] }; // path : slugs racine→soi
export function flattenTree(tree: CategoryNode[], lang?: 'fr'): Map<string, FlatNode>;
export function ancestorsOf(slug: string, flat: Map<string, FlatNode>): string[];   // racine→parent, sans soi
export function descendantsOf(slug: string, flat: Map<string, FlatNode>): Set<string>; // soi inclus
export function expandCategories(slugs: string[], flat: Map<string, FlatNode>): string[]; // slugs + tous leurs ancêtres, dédoublonnés
export function countByNode(works: Work[], flat: Map<string, FlatNode>): Map<string, number>; // œuvres visibles comptées une seule fois par nœud
export function urlPathOf(slug: string, flat: Map<string, FlatNode>): string;      // 'histoire/guerre/seconde-guerre-mondiale'
```

- [ ] **Étape 1 :** écrire les tests :
  - `ancestorsOf('front-de-l-est')` vaut `['histoire','guerre','seconde-guerre-mondiale']` ;
  - `urlPathOf('egypte-antique')` vaut `'histoire/antiquite/egypte-antique'` ;
  - `descendantsOf('histoire')` contient `'front-de-l-est'` ;
  - `countByNode` : l'œuvre rattachée à deux nœuds du même sous-arbre compte **1** pour `histoire`, et l'œuvre indisponible compte **0** partout ;
  - `expandCategories(['front-de-l-est'])` contient `'histoire'`.
- [ ] **Étape 2 :** lancer `npx vitest run tests/unit/categories.test.ts`. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter. `countByNode` dépend de `isVisible`, qui arrive à la tâche 4. Ici, considérer une œuvre comme visible si au moins une version est `disponible`, et le remplacer par l'import de `isVisible` à la tâche 4.
- [ ] **Étape 4 :** relancer. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 : rédiger l'arbre de départ `data/categories.yaml`.** Dix racines : `science`, `histoire`, `geopolitique`, `societe`, `economie`, `arts-culture`, `nature-environnement`, `technologie`, `sante`, `religions-croyances`. Chaque racine a 3 à 8 enfants pertinents, et 2 à 4 niveaux là où c'est naturel (par exemple `histoire > guerre > seconde-guerre-mondiale > front-de-l-est`, `science > psychologie > anxiete`, `science > espace`). Créer aussi `data/changelog.yaml` avec une entrée `site` datée du jour de la livraison (« Ouverture du site »), et `data/LICENSE` avec la mention CC BY-SA 4.0 et un lien vers le texte officiel.
- [ ] **Étape 6 : point d'arrêt mainteneur.** Montrer l'arbre sous forme indentée et appliquer ses corrections. La spec §4.1 demande que le mainteneur corrige l'arbre avant le premier scan.
- [ ] **Étape 7 :** lancer `npm test`, qui doit tout réussir, puis commit `feat: category tree helpers and starter category tree`.

### Tâche 4 : Champs dérivés d'une œuvre

**Fichiers :** créer `src/lib/catalog.ts`, `tests/unit/catalog.test.ts`. Modifier `src/lib/categories.ts` pour importer `isVisible`.

**Interfaces, ce que la tâche produit :**
```ts
export type DurationBucket = 'd40-60' | 'd60-120' | 'd120+';
export function availableVersions(w: Work): Version[];
export function isVisible(w: Work): boolean;
export function primaryVersion(w: Work): Version;   // 1re version disponible, sinon versions[0]
export function totalDurationSec(w: Work): number;  // somme des vidéos de primaryVersion
export function episodeCount(w: Work): number;      // nb de vidéos de primaryVersion
export function durationBucket(sec: number): DurationBucket | null; // < 2400 ⇒ null
export function languagesOf(w: Work): ('VF' | 'VOSTFR')[]; // versions disponibles, incrusté⇒VOSTFR, dédoublonné, VF d'abord
export function channelIdsOf(w: Work): string[];    // versions disponibles, dédoublonné
export function uploadYear(w: Work): number;        // plus petite année de uploadedAt
export function centuryOf(year: number): number;    // 1942→20, 2001→21, 1900→19, -50→-1
export function centuriesOf(w: Work): number[];     // siècles couverts par period, [] si absent
export function thumbnailUrl(w: Work): string;      // https://i.ytimg.com/vi/<1re vidéo de primaryVersion>/hqdefault.jpg
```

- [ ] **Étape 1 :** écrire les tests avec les valeurs de la spec :
  - `durationBucket(2399)` vaut `null`, `2400` donne `'d40-60'`, `3600` donne `'d60-120'`, `7199` donne `'d60-120'`, `7200` donne `'d120+'` ;
  - la série de 3 épisodes : `episodeCount` vaut 3 et `totalDurationSec` vaut la somme des épisodes ;
  - l'œuvre VF + VOSTFR-incruste : `languagesOf` vaut `['VF','VOSTFR']` ;
  - l'œuvre indisponible : `isVisible` vaut `false` ;
  - `centuriesOf` avec `{start:1939,end:1945}` vaut `[20]`, et avec `{start:-60,end:30}` vaut `[-1, 1]` (il n'y a pas de siècle 0) ;
  - `thumbnailUrl` commence par `https://i.ytimg.com/vi/`.
- [ ] **Étape 2 :** lancer le test. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter, et brancher `isVisible` dans `countByNode`.
- [ ] **Étape 4 :** lancer `npm test`. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: derived work fields (duration, languages, centuries, thumbnails)`.

### Tâche 5 : Index client, filtres, recherche, tri

**Fichiers :** créer `src/lib/index-build.ts`, `src/lib/filters.ts`, `tests/unit/filters.test.ts`.

**Interfaces :**
- Consomme : `Catalog` (tâche 2), `flattenTree`/`expandCategories` (tâche 3), les fonctions de la tâche 4.
- Produit :
```ts
// index-build.ts
export type IndexItem = {
  slug: string; title: string; description: string; format: 'unitaire' | 'serie';
  episodes: number; durationSec: number; bucket: DurationBucket | null;
  langs: ('VF' | 'VOSTFR')[]; channels: string[]; channelNames: string[];
  uploadYear: number; productionYear: number | null; countries: string[];
  approaches: string[]; centuries: number[]; zones: string[]; tags: string[];
  categories: string[];   // propres + ancêtres (expandCategories)
  addedAt: string;        // 'YYYY-MM-DD'
  thumb: string; search: string; // search = normalize(title + description + tags + channelNames)
};
export function buildIndex(c: Catalog): IndexItem[];  // œuvres visibles uniquement

// filters.ts
export type SortKey = 'recent' | 'duree' | 'annee' | 'titre';
export type ViewKey = 'grille' | 'liste';
export type FilterState = {
  q: string; cat: string | null;
  lang: string[]; dur: string[]; format: string[]; chaine: string[];
  annee: string[];   // décennies de mise en ligne, ex. '2010'
  prod: string[];    // décennies de production
  pays: string[]; approche: string[]; siecle: string[]; zone: string[]; tag: string[];
  sort: SortKey; vue: ViewKey;
};
export const DEFAULT_STATE: FilterState;  // q:'', cat:null, listes vides, sort:'recent', vue:'grille'
export function normalize(s: string): string;   // minuscules + suppression des diacritiques (NFD)
export function parseState(search: string, cat: string | null): FilterState;
export function serializeState(s: FilterState): string; // '' si défaut ; clés dans l'ordre du type ; valeurs jointes par ','
export function applyFilters(items: IndexItem[], s: FilterState): IndexItem[];
export function sortItems(items: IndexItem[], sort: SortKey): IndexItem[];
```

**Sémantique :**
- ET entre facettes, OU à l'intérieur d'une facette ;
- `q` : chaque mot normalisé doit apparaître dans `search` ;
- `cat` : `item.categories.includes(cat)` ;
- `annee` / `prod` : décennie = `Math.floor(year / 10) * 10` ;
- tri `recent` : `addedAt` décroissant puis titre ;
- tri `duree` : décroissant ;
- tri `annee` : `productionYear ?? uploadYear` décroissant ;
- tri `titre` : `localeCompare(…, 'fr')`.

`cat` ne vient jamais de la query : c'est le chemin de la page qui la fournit.

- [ ] **Étape 1 :** écrire les tests :
  - **aller-retour :** `parseState(serializeState(s), null)` est égal à `s` pour un état chargé ;
  - **URL trafiquée :** `parseState('?lang=XX&sort=foo&zzz=1', null)` est égal à `DEFAULT_STATE` (valeurs inconnues ignorées pour `lang`, `dur`, `format`, `approche`, `sort`, `vue`) ;
  - **accents :** `applyFilters(index, {...DEFAULT_STATE, q:'egypte'})` trouve l'œuvre « Égypte antique », et `q:'STALINGRAD'` trouve la sienne ;
  - **combinaison :** `lang:['VOSTFR']` + `dur:['d60-120']` ne renvoie que les œuvres qui satisfont les deux ;
  - **OU interne :** `lang:['VF','VOSTFR']` renvoie l'union ;
  - **catégorie :** `cat:'histoire'` inclut l'œuvre rattachée seulement à `front-de-l-est` ;
  - `buildIndex` exclut l'œuvre indisponible et ne contient aucune clé `views` ni `likes` ;
  - chacun des 4 tris donne l'ordre attendu sur les fixtures.
- [ ] **Étape 2 :** lancer le test. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** lancer `npm test`. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: client index, URL filter state, search and sorting`.

### Tâche 6 : Dictionnaire FR + rendu des fiches

**Fichiers :** créer `src/i18n/fr.ts`, `src/lib/card-html.ts`, `tests/unit/card-html.test.ts`.

**Interfaces, ce que la tâche produit :**
```ts
// fr.ts
export const fr: Record<string, string>; // toutes les chaînes d'interface, plus les libellés :
//   approach.enquete='enquête', approach.docu-fiction='docu-fiction', …, zone.*, dur.d40-60='40–60 min',
//   dur.d60-120='1–2 h', dur.d120+='+ 2 h', sort.recent='récents', sort.duree='durée',
//   sort.annee='année', sort.titre='titre', format.serie='série', format.unitaire='unitaire',
//   tagline='Bibliothèque open-source de documentaires disponibles gratuitement',
//   empty.catalog='Aucun documentaire pour l'instant.', empty.results='Aucun résultat.', reset='Réinitialiser les filtres', …
export type I18nKey = keyof typeof fr;
export function t(key: I18nKey): string;   // clé manquante ⇒ renvoie la clé (jamais d'exception)

// card-html.ts
export function escapeHtml(s: string): string;
export function formatDuration(sec: number): string;  // 5530→'1:32:10', 3124→'52:04'
export function durationLabel(i: IndexItem): string;  // série : `${episodes} × ${Math.round(durationSec/episodes/60)} min`
export function renderCard(i: IndexItem, view: ViewKey, base: string): string;
```

**Contenu de `renderCard`, structure de la maquette v9 :**
- le tout est un `<a class="card inset" href="${base}doc/${slug}/">` ;
- `.th`, avec l'image `loading="lazy"`, `width="480"`, `height="270"` et `alt=""` ;
- `.lang`, avec un badge par langue ;
- `.ap`, avec le libellé de la 1re approche en minuscules ;
- `.dur`, avec `durationLabel` ;
- `.ttl` pour le titre ;
- `.meta`, avec `channelNames[0] · (productionYear ?? uploadYear)` ;
- `.tags`, avec les tags joints par `", "` ;
- en vue `liste` uniquement, un `.desc` avec la description.

Tout texte venant des données passe par `escapeHtml`.

- [ ] **Étape 1 :** écrire les tests :
  - le titre `A <b> & "c"` donne une sortie qui contient `A &lt;b&gt; &amp; &quot;c&quot;` et pas `<b>` ;
  - la série donne `3 × 48 min` ;
  - l'œuvre VF + VOSTFR a deux badges ;
  - `liste` contient la description et `grille` ne la contient pas ;
  - le href est `/open-documentaries/doc/<slug>/` quand `base='/open-documentaries/'` ;
  - `formatDuration(5530)` vaut `'1:32:10'` et `formatDuration(3124)` vaut `'52:04'` ;
  - `t('nimporte')` vaut `'nimporte'`.
- [ ] **Étape 2 :** lancer le test. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** lancer le test. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: French UI dictionary and shared card renderer`.

### Tâche 7 : Endpoint `catalog.json` + échec du build sur données invalides

**Fichiers :** créer `src/pages/catalog.json.ts`, `tests/unit/build-data.test.ts`.

**Interfaces :**
- Consomme : `loadCatalog`, `buildIndex`.
- Produit : `GET {base}catalog.json`, qui renvoie `IndexItem[]` en JSON compact.

- [ ] **Étape 1 :** écrire un test qui lance un `astro build` dans un processus enfant (via `execa` ou `child_process`), avec `OD_DATA_DIR=tests/fixtures/invalid/categorie-inexistante` :
  - le code de sortie est différent de 0 ;
  - stderr contient `categorie-inexistante`.

  Le même test avec un dossier de données vide doit donner un code de sortie 0, et `dist/catalog.json` doit valoir `[]`. Ce test est lent : le marquer `{ timeout: 120_000 }`.
- [ ] **Étape 2 :** lancer le test. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter l'endpoint `export const GET`, qui renvoie `new Response(JSON.stringify(buildIndex(loadCatalog())))`. `CatalogError` remonte, et son `message` liste les `problems`.
- [ ] **Étape 4 :** relancer le test. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: catalog.json endpoint; invalid data fails the build`.

### Tâche 8 : Mise en page de base, en-tête, pied de page, icônes

**Fichiers :** créer `src/styles/global.css`, `src/layouts/Base.astro`, `src/components/Header.astro`, `src/components/Footer.astro`, `scripts/make-icons.mjs`, et `public/favicon-32.png`, `public/apple-touch-icon.png`, `public/og-image.png` (générés). Remplacer `src/pages/index.astro` par un contenu temporaire qui utilise `Base`.

**Interfaces, ce que la tâche produit :**
- `<Base title: string, description?: string>` contient le slot principal et un slot `sidebar`, et inclut le header et le footer.
- Les classes CSS utilitaires `.bevel`, `.inset`, `.btn`, `.panel-t`, `.chip`, `.chip.on`, `.chip.add` reprennent les valeurs de la maquette v9.

**Contenu :**
- `global.css` importe `@fontsource/inconsolata/400.css` et `700.css`, et reprend les tokens et la typo des contraintes globales.
- Le header, comme la maquette v9 :
  - le logo via `<Image src={logo} height={58} width={49} alt="Tux avec du pop-corn">` d'`astro:assets` ;
  - le nom `open<i>-documentaries</i>` suivi d'un curseur clignotant, avec `@media (prefers-reduced-motion: reduce)` qui coupe l'animation ;
  - le slogan `t('tagline')` ;
  - un `<input id="search" type="search">` précédé de `>` et suivi de `<kbd>/</kbd>` ;
  - les liens Chaînes, À propos et GitHub. L'URL du dépôt est une constante `REPO_URL` dans `src/i18n/fr.ts`, remplie à la tâche 14.
- Le footer contient les licences et le crédit « Tux : Larry Ewing & The GIMP ».
- `make-icons.mjs` produit, avec `sharp`, depuis `src/assets/logo.png` :
  - un PNG 32×32 ;
  - un PNG 180×180 ;
  - un PNG 1200×630, avec le logo centré, haut de 420 px, sur fond `#d4d0c8`.

  Il est lancé une fois à la main, et ses sorties sont versionnées. Le `<head>` référence ces fichiers via `BASE_URL`.
- [ ] **Étape 1 :** implémenter, puis lancer `node scripts/make-icons.mjs` et `npm run dev:demo`.
- [ ] **Étape 2 :** vérification visuelle dans le panneau navigateur, comparée à la maquette v9. Le logo ne décale rien (taille réservée), Consolas s'affiche sous Windows, et Inconsolata est bien chargée : `document.fonts` doit montrer `Inconsolata 400 loaded` après avoir forcé la pile `font-family: "Inconsolata"` dans la console.
- [ ] **Étape 3 :** lancer `npm run check && npm test`. Résultat attendu : 0 erreur.
- [ ] **Étape 4 :** commit `feat: base layout, header, footer and icons`.

### Tâche 9 : Colonne latérale (arbre, stats, nouveautés) + page Nouveautés

**Fichiers :** créer `src/components/Sidebar.astro`, `CategoryTree.astro`, `StatsBox.astro`, `ChangelogPanel.astro`, `src/pages/nouveautes.astro`.

**Interfaces :**
- Consomme : `flattenTree`, `countByNode`, `urlPathOf`, `loadCatalog`, `t`.
- Produit : `<Sidebar current: string | null>`.

**Contenu :**
- **L'arbre** est rendu en `<ul>` imbriqués, avec un lien par nœud vers `${base}c/${urlPathOf(slug)}/` et le compte entre parenthèses. Les ancêtres du nœud courant sont ouverts, les autres fermés, avec `<details>`/`<summary>` (pas de JS). Le nœud courant porte `aria-current="page"` et la surbrillance bleue. Les nœuds à 0 doc restent affichés, en gris.
- **L'encart de stats** montre :
  - le nombre d'œuvres visibles ;
  - le nombre de chaînes ;
  - la date de la dernière entrée `scan` du changelog, ou `—` s'il n'y en a pas ;
  - le nombre d'œuvres dont `addedAt` tombe dans les 7 jours précédant la date du build.
- **Le panneau Nouveautés** montre les 5 dernières entrées (date, type en couleur selon la maquette v9 : `scan` vert, `verif` ambre affiché « vérif », `site` bleu, texte) et un lien « tout l'historique → » vers `${base}nouveautes/`.
- **La page `nouveautes`** liste toutes les entrées, de la plus récente à la plus ancienne. Sous chaque entrée, ses `works` apparaissent en liens vers les pages des docs.
- **Sur mobile** (moins de 800 px), toute la colonne passe dans un `<details>` « Catégories & nouveautés », replié.
- [ ] **Étape 1 :** implémenter.
- [ ] **Étape 2 :** lancer `npm run build:demo`. Vérifier que le build réussit et que `dist/nouveautes/index.html` contient le texte des 3 entrées de fixture.
- [ ] **Étape 3 :** commit `feat: sidebar with category tree, stats and changelog`.

### Tâche 10 : Pages catalogue + navigateur client

**Fichiers :** créer `src/components/CatalogView.astro`, `src/scripts/catalog-browser.ts`, `src/pages/c/[...path].astro`, `tests/e2e/catalog.spec.ts`. Remplacer `src/pages/index.astro`.

**Interfaces :**
- Consomme : `buildIndex`, `applyFilters`, `sortItems`, `parseState`, `serializeState`, `renderCard`, `t`, `flattenTree`, `urlPathOf`.
- Produit : `<CatalogView cat: string | null>`, et `initCatalogBrowser(root: HTMLElement): void`, qui lit `data-base` et `data-cat` sur `root`.

**Contenu :**
- `index.astro` affiche `<CatalogView cat={null}>`, avec « Tout le catalogue » dans le bandeau.
- `c/[...path].astro` : `getStaticPaths` crée un chemin par nœud (`urlPathOf`). Le bandeau affiche le fil d'Ariane (libellés des ancêtres en liens, séparés par ` › `, puis le nœud courant) et le nombre d'œuvres.
- **Rendu côté serveur (SEO et sans JS) :** les 48 premières fiches de la catégorie, triées `recent`, via `renderCard(…, 'grille', base)` avec `set:html`.
- **La barre d'outils** contient :
  - les puces des filtres actifs, chacune avec un `×` qui la retire ;
  - un bouton `+ <facette>` par facette, qui ouvre un `<details>` à cases à cocher. Les options sont les valeurs présentes dans l'index de la page courante, avec leur libellé tiré de `fr.ts` ;
  - le menu de tri ;
  - la bascule grille/liste.
- **Le script client :**
  1. il récupère `${base}catalog.json` ;
  2. il construit l'état avec `parseState(location.search, cat)` ;
  3. sur chaque changement, il applique `applyFilters` puis `sortItems`, rend les 60 premières fiches avec un bouton « Afficher plus » (+60), et lance `history.replaceState` avec `serializeState` ;
  4. la recherche s'applique après 150 ms sans frappe, et la touche `/` place le curseur dans `#search`, sauf si un champ est déjà actif ;
  5. avec 0 résultat, il affiche `t('empty.results')` et un bouton `t('reset')`, qui remet `DEFAULT_STATE` en gardant `cat` ;
  6. avec un catalogue vide, il affiche `t('empty.catalog')`, et le rendu serveur affiche le même message.
- Sur la page d'accueil, une recherche porte sur tout le catalogue. Sur une page de catégorie, elle reste limitée à cette catégorie.
- [ ] **Étape 1 :** écrire `tests/e2e/catalog.spec.ts`, avec les fixtures et le `base` réel :
  - `/open-documentaries/` affiche 5 fiches : 6 œuvres, moins l'indisponible ;
  - un clic sur le filtre VOSTFR fait passer l'URL à `?lang=VOSTFR` et ne laisse que les œuvres VOSTFR ;
  - `page.reload()` conserve le filtre ;
  - `/open-documentaries/?lang=XX&sort=foo` affiche les 5 fiches sans erreur dans la console ;
  - avec `q` = `zzzz`, le message « Aucun résultat. » apparaît, et un clic sur « Réinitialiser les filtres » fait revenir 5 fiches ;
  - un clic sur `Histoire` dans l'arbre, puis sur `Seconde Guerre mondiale`, mène à une URL `/open-documentaries/c/histoire/guerre/seconde-guerre-mondiale/` dont le fil d'Ariane contient `Histoire › Guerre` ;
  - appuyer sur `/` donne le focus à `#search` ;
  - le titre hostile s'affiche littéralement ;
  - aucune requête ne renvoie 404 (écouter `page.on('response')`) ;
  - la bascule « liste » affiche les descriptions, et l'URL contient `vue=liste`.
- [ ] **Étape 2 :** lancer `npm run test:e2e`. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** relancer `npm run test:e2e`. Résultat attendu : tout réussit. Lancer aussi `npm run check && npm test`.
- [ ] **Étape 5 :** commit `feat: catalogue and category pages with client-side filtering`.

### Tâche 11 : Page documentaire

**Fichiers :** créer `src/pages/doc/[slug].astro`, `src/scripts/doc-player.ts`. Modifier `tests/e2e/catalog.spec.ts`.

**Interfaces :**
- Consomme : `loadCatalog`, les fonctions de la tâche 4, `ancestorsOf`, `urlPathOf`, `formatDuration`, `t`.
- Produit : les pages `${base}doc/<slug>/`, une par œuvre, **indisponibles comprises**.

**Contenu :**
- le titre ;
- un `<iframe src="https://www.youtube-nocookie.com/embed/<id>" loading="lazy" allowfullscreen title=…>` sur la 1re vidéo de `primaryVersion` ;
- un **sélecteur de version** (boutons « VF · ARTE », « VOSTFR · Chaîne X »), rendu seulement s'il y a plus d'une version disponible. `doc-player.ts` change la source de l'iframe et la liste d'épisodes ;
- pour une série, la liste ordonnée des épisodes, avec leur titre et leur durée, cliquables, et la mention des épisodes manquants si `missingEpisodes` est rempli ;
- un lien « Voir sur YouTube » ;
- un tableau de métadonnées : durée, format, langues, chaînes, année de production, pays, approches, période, zones. Les champs absents sont omis ;
- les catégories en fils d'Ariane cliquables ;
- les tags, en liens vers `${base}?tag=<tag>` ;
- la description ;
- si `!isVisible(w)` : un avis « Ce documentaire n'est plus disponible sur YouTube. » et pas d'iframe ;
- les balises `<meta property="og:*">` avec la miniature.
- [ ] **Étape 1 :** ajouter à l'e2e :
  - la page de l'œuvre VF + VOSTFR a une iframe dont la `src` commence par `https://www.youtube-nocookie.com/embed/`, et un clic sur le bouton VOSTFR change la `src` ;
  - la page de la série liste 3 épisodes ;
  - la page de l'œuvre indisponible affiche l'avis et n'a pas d'iframe ;
  - un clic sur un tag mène à l'accueil filtré.
- [ ] **Étape 2 :** lancer l'e2e. Résultat attendu : ÉCHEC.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** relancer l'e2e. Résultat attendu : RÉUSSI.
- [ ] **Étape 5 :** commit `feat: documentary page with version selector and episodes`.

### Tâche 12 : Pages Chaînes, À propos, 404

**Fichiers :** créer `src/pages/chaines.astro`, `src/pages/a-propos.astro`, `src/pages/404.astro`.

**Contenu :**
- **`chaines`** liste les chaînes approuvées : nom, pays, et nombre d'œuvres visibles en lien vers `${base}?chaine=<id>`. Sans chaîne, elle affiche un message.
- **`a-propos`** présente le but du projet, les critères d'entrée de la spec §3 reformulés pour le public, la curation « humain + Claude », les licences, le crédit de Tux et le lien GitHub.
- **`404`** suit le même gabarit, avec un lien vers l'accueil.
- [ ] **Étape 1 :** implémenter.
- [ ] **Étape 2 :** ajouter à l'e2e : le lien « À propos » du header répond 200 et contient « 40 minutes ». Lancer `npm run test:e2e`, qui doit réussir.
- [ ] **Étape 3 :** commit `feat: channels, about and 404 pages`.

### Tâche 13 : README, licence, CI et déploiement

**Fichiers :** créer `README.md`, `LICENSE` (MIT, au nom choisi par le mainteneur à la tâche 0), `.github/workflows/deploy.yml`.

**Contenu :**
- **Le workflow** se déclenche sur un push sur `main` et sur `workflow_dispatch`. Il comporte :
  - un job `test` : `actions/checkout`, `actions/setup-node` (Node 20), `npm ci`, `npm run check`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e` ;
  - un job `deploy` (`needs: test`), qui utilise `withastro/action` puis `actions/deploy-pages`, avec les permissions `pages: write` et `id-token: write`.

  Prendre la **dernière version majeure** de chaque action au moment de l'exécution, à vérifier sur le GitHub Marketplace.
- **Le README, en français :**
  - le pitch, avec une capture d'écran à ajouter après la mise en ligne ;
  - « Lancer le site en local » : `npm install`, `npm run dev:demo` ;
  - l'organisation de `data/` et le format d'une fiche, avec un exemple YAML commenté ;
  - les critères d'entrée de la spec §3 ;
  - « Le scanner », avec la mention « arrive dans une prochaine étape » ;
  - les licences et le crédit de Tux.
- [ ] **Étape 1 :** écrire les fichiers.
- [ ] **Étape 2 :** lancer `npm run check && npm test && npm run build`. Résultat attendu : tout est vert.
- [ ] **Étape 3 :** commit `docs: README and licenses; ci: test and deploy to GitHub Pages`.

### Tâche 14 : Publier sur GitHub (avec le mainteneur)

- [ ] **Étape 1 :** demander au mainteneur son nom d'utilisateur GitHub. S'il n'a pas de compte, il le crée lui-même sur github.com, Claude ne crée pas de compte. Remplacer `USERNAME` dans `astro.config.mjs` et `REPO_URL` dans `fr.ts`, puis committer : `chore: set GitHub Pages URL`.
- [ ] **Étape 2 :** installer `gh` avec `winget install --id GitHub.cli` et expliquer ce que c'est. Le mainteneur lance **lui-même** `gh auth login`, puisque c'est son compte.
- [ ] **Étape 3 :** une fois son accord obtenu, lancer `gh repo create open-documentaries --public --source . --remote origin --push`. Expliquer : « Ça crée le dépôt public sur GitHub et y envoie tout l'historique. »
- [ ] **Étape 4 :** activer Pages avec la source « GitHub Actions » : `gh api -X POST repos/<user>/open-documentaries/pages -f build_type=workflow`, ou via Settings → Pages.
- [ ] **Étape 5 :** lancer `gh run watch`, qui doit montrer les jobs `test` et `deploy` en vert. Ouvrir `https://<user>.github.io/open-documentaries/` dans le panneau navigateur. Le site doit afficher « Aucun documentaire pour l'instant. », l'arbre et la nouveauté « Ouverture du site », sans aucune erreur 404 dans l'onglet réseau.
- [ ] **Étape 6 :** ajouter une capture d'écran au README, puis commit et push : `docs: add screenshot`.
