# open-documentaries — Design

*Date : 2026-12-08 · Statut : **validé par le mainteneur** (la typographie pourra être revue plus tard) · Relu par un relecteur « constructeur », réponses du mainteneur intégrées*

## 1. Intention

**open-documentaries** est un annuaire open-source (hébergé sur GitHub) de documentaires de qualité disponibles gratuitement sur YouTube.

Ce qui le distingue d'une simple liste, c'est **une classification très fine** : un arbre de catégories et de sous-catégories précis, combiné à de nombreux filtres. On doit pouvoir descendre jusqu'à `Histoire > Guerre > Seconde Guerre mondiale > Front de l'Est` et ne garder que les docs en VOSTFR de 1 à 2 h, réalisés à partir d'archives.

Pour la v1, on vise un **public francophone** : uniquement des documentaires en français (VF) ou en version originale sous-titrée en français (VOSTFR). Une version anglophone viendra plus tard, et l'architecture doit la rendre facile à ajouter.

La **curation est faite par le mainteneur, avec Claude Code**. C'est lui qui lance des scans depuis ce dépôt quand il veut mettre le catalogue à jour, et il valide ce qui entre. Les contributions du public viendront plus tard.

C'est aussi le premier dépôt Git du mainteneur. La mise en place (Git, GitHub, déploiement) doit être expliquée pas à pas, et l'outillage doit rester léger à maintenir pour une seule personne.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (v1)**
- Un site public, rapide et gratuit à héberger, qui présente le catalogue avec un arbre de catégories à profondeur variable et des filtres combinables.
- Un « scanner » lancé depuis Claude Code, avec plusieurs modes, qui trouve des documentaires éligibles, les décrit, les classe et les propose au mainteneur avant de les ajouter.
- Des données de catalogue lisibles et versionnées dans le dépôt, prêtes à recevoir plus tard des contributions externes via GitHub.

**Non-objectifs (v1)**
- Les soumissions par les visiteurs (formulaire, comptes, modération). On y pensera plus tard, mais rien dans la v1 ne doit l'empêcher.
- La version anglaise (seulement préparée, voir §7.7).
- Les sources autres que YouTube.
- Les commentaires, notes par les utilisateurs, comptes ou favoris côté serveur.
- Un scanner qui tourne seul (cron, robot). Tout scan est lancé et validé par le mainteneur.

**Anti-objectifs (ce qui rendrait le projet raté même s'il « marche »)**
- Un catalogue pollué par des reposts de basse qualité, des extraits ou des vidéos qui ne sont pas des documentaires (conférences, podcasts filmés, débats).
- Des docs étiquetés VOSTFR alors qu'ils n'ont que des sous-titres générés automatiquement.
- Une interface qui imite Windows 98 au point de nuire à la lisibilité. Le rétro est une touche, pas un déguisement.
- Un outillage trop lourd à faire tourner ou à comprendre pour un mainteneur seul qui débute avec Git.

## 3. Critères d'entrée dans le catalogue

Un documentaire entre dans le catalogue seulement s'il remplit **toutes** ces conditions :

1. **Durée ≥ 40 minutes.** Pour une **série**, la règle s'applique à la **durée totale** : une série de 4 × 26 min est acceptée. Un épisode isolé de moins de 40 minutes, qui n'appartient à aucune série retenue, est refusé.
2. **Publié par une chaîne approuvée.** La liste blanche des chaînes est un fichier du dépôt (§6.3). Exemples : ARTE et d'autres chaînes dont le documentaire est le métier. Le scanner peut *suggérer* de nouvelles chaînes, mais seul le mainteneur les ajoute.
3. **Qualité vidéo ≥ 720p disponible.** C'est un garde-fou supplémentaire contre les reposts en 360p.
4. **Langue :**
   - **VF** : la piste audio principale est en français.
   - **VOSTFR** : la piste audio n'est pas en français, et la vidéo a des sous-titres français, de l'une de ces deux sortes :
     - des **sous-titres ajoutés manuellement** par la chaîne, sous forme de piste séparée. yt-dlp les détecte, c'est un critère que les scripts vérifient seuls ;
     - des **sous-titres incrustés dans l'image**. yt-dlp ne peut pas les voir. Quand l'audio n'est pas en français et qu'il n'y a pas de piste FR, Claude estime d'après la description, le titre et la chaîne si des sous-titres sont probablement incrustés. Si oui, le doc est présenté au mainteneur comme **« VOSTFR incrusté probable »**, et c'est le mainteneur qui confirme.
   - Les sous-titres auto-générés ou auto-traduits par YouTube **ne comptent jamais**.
5. **C'est bien un documentaire.** Claude juge à partir du titre, de la description et de la chaîne. En cas de doute (conférence, débat, podcast filmé, compilation), le doc est **signalé au mainteneur**, jamais écarté en silence.

## 4. Classification

### 4.1 Arbre de catégories

- Un **arbre hiérarchique à profondeur variable**, de 2 à 5 niveaux selon ce que le sujet demande. Exemples :
  - `Science > Psychologie > Anxiété`
  - `Histoire > Antiquité > Égypte antique`
  - `Histoire > Guerre > Seconde Guerre mondiale > Front de l'Est > Stalingrad`
- **Un doc peut être rattaché à plusieurs nœuds.** Un doc sur le débarquement peut figurer à la fois sous `Histoire > Guerre > Seconde Guerre mondiale` et sous `Histoire > XXe siècle`.
- Un doc rattaché à un nœud apparaît aussi quand on consulte n'importe lequel de ses ancêtres. `Histoire` montre tous les docs d'histoire.
- **Arbre de départ :** Claude en rédige un d'une dizaine de grandes branches (Science, Histoire, Géopolitique, Société, Arts & culture, Nature, Technologie…). Le mainteneur le corrige avant le premier scan.
- **Croissance :** quand un doc ne trouve pas de place adaptée, le scanner propose un nouveau nœud. Le mainteneur valide avant qu'il soit créé.
- Chaque nœud a un identifiant stable (slug, ex. `seconde-guerre-mondiale`) et un libellé affiché. Le slug sert dans les URL. Le libellé est traduisible (§7.7).

### 4.2 Une fiche = un film (ou une série), avec ses versions

**Une entrée du catalogue représente une œuvre**, c'est-à-dire un documentaire ou une série, **et non une vidéo YouTube.** Une œuvre a une ou plusieurs **versions** : par exemple la VF publiée par ARTE et la VOSTFR publiée par une autre chaîne approuvée, ou deux mises en ligne du même film.

- Chaque **version** porte ses propres informations : chaîne, langue (`VF` / `VOSTFR` / `VOSTFR incrusté`), ID vidéo YouTube (ou liste ordonnée des ID d'épisodes pour une série), date de mise en ligne, vues, likes, statut de disponibilité.
- Le **filtre de langue** montre l'œuvre si **au moins une** de ses versions disponibles correspond. Même logique pour le filtre de chaîne.
- Le **dédoublonnage** du scanner se fait par œuvre et non par ID vidéo. Avant de créer une fiche, Claude vérifie si l'œuvre existe déjà, en s'appuyant sur le titre, la durée, l'année et la chaîne. Si c'est le cas, il propose d'**ajouter une version** à la fiche existante.
- **Séries :** Claude regroupe les épisodes en s'appuyant de préférence sur une **playlist YouTube** de la chaîne, et à défaut sur les titres (« épisode 2/4 », numérotation…). Les vidéos parasites d'une playlist (bandes-annonces, bonus) sont écartées. Si un épisode déjà présent comme doc isolé se révèle faire partie d'une série, le scanner propose de **fusionner** la fiche dans la série. Une série partiellement disponible reste acceptée, avec les épisodes manquants signalés sur la fiche.

### 4.3 Informations sur chaque œuvre (et filtres correspondants)

| Information | Source | Filtre sur le site |
|---|---|---|
| Titre, description courte | YouTube, la description est résumée par Claude | recherche texte |
| Versions (voir §4.2) : chaîne, langue, ID vidéo(s), etc. | YouTube | langue et chaîne (sur au moins une version) |
| Durée (totale pour une série) | YouTube | oui, par tranches : 40–60 min, 1–2 h, + 2 h |
| Format : unitaire ou série (avec le nombre d'épisodes) | YouTube et Claude | oui |
| Année de mise en ligne (de la version la plus ancienne) | YouTube | oui (« année ») |
| **Année de production** | Claude, à partir de la description ou du générique, laissée vide si inconnue | oui |
| **Pays d'origine** de la production | Claude, laissé vide si inconnu | oui |
| **Approche** : enquête, portrait, vulgarisation, archives, immersion, docu-fiction/reconstitution (une ou plusieurs) | Claude, validé par le mainteneur | **oui, filtre dédié** (ce n'est pas un tag) |
| Période traitée (siècle ou intervalle d'années, surtout pour l'histoire) | Claude | oui |
| Zone géographique traitée | Claude | oui |
| **Tags libres** : personnes, lieux, événements (« Napoléon », « Tchernobyl ») | Claude | recherche texte et clic sur un tag |
| Catégories (un ou plusieurs nœuds de l'arbre) | Claude, validé par le mainteneur | navigation dans l'arbre |
| Vues, likes (par version) | YouTube, rafraîchis à chaque scan | — (stockés mais **non affichés**, voir §4.4) |
| Date d'ajout au catalogue | scanner | tri « ajoutés récemment » |
| Date de dernière vérification, statut de chaque version | scanner | une œuvre dont aucune version n'est disponible est masquée |

Le mainteneur a écarté pour la v1 les filtres suivants : réalisateur, niveau (grand public ou pointu), avertissement de contenu, coup de cœur, disponibilité limitée.

### 4.4 Pas de note

- **Le site n’affiche aucune note ni aucun score.** C’est une décision du mainteneur : l’idée d’un score likes/vues a été envisagée puis abandonnée.
- Le scanner enregistre quand même les vues et les likes de chaque version, car ils ne coûtent rien à récupérer et laissent la porte ouverte, mais rien n’est calculé ni montré.

## 5. Le scanner

### 5.1 Principe

Le scanner n'est **pas un robot autonome**. C'est un ensemble de **commandes Claude Code** (skills ou slash commands dans `.claude/`) appuyées sur des **scripts** du dépôt :

- Les **scripts** font le travail mécanique et vérifiable : lister les vidéos d'une chaîne, récupérer les métadonnées avec **yt-dlp** (durée, résolutions, pistes audio, sous-titres manuels ou automatiques, vues, likes, date), appliquer les critères objectifs du §3 (durée, chaîne, 720p, audio FR ou piste de sous-titres FR manuelle), écarter les vidéos dont l'ID est déjà dans le catalogue.
- **Claude** fait le travail qui demande du jugement : est-ce un documentaire, VOSTFR incrusté probable, est-ce une nouvelle version d'une œuvre déjà présente, regroupement en série, quelles catégories, quelle approche, période, zone, tags, année et pays de production, description courte.
- **Le mainteneur valide.** Le scanner présente un récapitulatif des propositions (docs à ajouter, docs signalés, nouvelles catégories, nouvelles chaînes suggérées). Le mainteneur accepte, modifie ou rejette. Ensuite seulement, les fichiers sont écrits et un commit est préparé.

### 5.2 Modes

| Mode | Ce qu'il fait |
|---|---|
| **général** | Parcourt le catalogue des chaînes approuvées à la recherche de docs éligibles qui ne sont pas encore dans le catalogue. |
| **nouveautés** | Seulement les vidéos publiées par les chaînes approuvées depuis N jours (par défaut 7). |
| **thématique** | Cherche des docs sur un sujet donné (« la guerre froide ») chez les chaînes approuvées. |
| **chaîne** | Parcourt tout le catalogue d'une chaîne précise. Si elle n'est pas encore approuvée, il propose de l'ajouter. |
| **vérification** | Repasse sur les docs existants : vidéo supprimée ou privée, sous-titres FR retirés, mise à jour des vues et likes. |

D'autres modes pourront être ajoutés facilement. La structure doit le permettre sans tout réécrire.

### 5.3 Limites de scan

Chaque lancement accepte une **limite**, au choix :
- **de temps** (« scanne pendant 20 minutes ») ;
- **de nombre** (« arrête-toi après 50 docs éligibles trouvés »).

En l'absence de limite, une valeur par défaut raisonnable s'applique (choix du constructeur). Le scanner doit pouvoir **reprendre** un scan général interrompu sans tout recommencer, par exemple en mémorisant jusqu'où il est allé dans chaque chaîne.

### 5.4 Contraintes

- yt-dlp est une dépendance externe à installer sur la machine du mainteneur (Windows 11). L'installation doit être documentée.
- Il faut rester **poli avec YouTube** : requêtes espacées, pas de parallélisme agressif. Un scan peut être lent, ce n'est pas grave.
- Pas de clé d'API YouTube nécessaire en v1.
- **Pas de cookies de compte Google en v1.** yt-dlp tourne de façon anonyme. Si YouTube se met à bloquer les requêtes, le scanner doit le détecter, s'arrêter proprement en sauvegardant sa position, et l'expliquer au mainteneur. Le plan B, documenté mais pas activé, consiste à utiliser les cookies d'un **compte Google secondaire dédié**, jamais le compte principal du mainteneur.
- Claude tourne dans la session Claude Code du mainteneur. Aucun appel à une API payante n'est fait par les scripts eux-mêmes.

## 6. Données dans le dépôt

### 6.1 Principe

Toutes les données sont des **fichiers texte versionnés** dans le dépôt. Chaque mise à jour est un commit qu'on peut relire et annuler. Quand les contributions externes seront ouvertes, quelqu'un pourra modifier ou ajouter un fichier et proposer une pull request, sans rien changer à l'architecture.

### 6.2 Documentaires

- **Un fichier par œuvre** (une série compte pour une seule œuvre), en YAML. Le fichier porte un **slug lisible et stable** dérivé du titre et de l'année, par exemple `stalingrad-la-bataille-2019.yaml`. Ce n'est pas un ID YouTube, puisqu'une œuvre peut avoir plusieurs vidéos. Le slug sert aussi dans l'URL de la page.
- Les champs suivent le modèle des §4.2 et §4.3, et leur schéma est validé au build (Astro content collections avec un schéma Zod). Un fichier invalide fait échouer le build plutôt que de casser le site en silence.

### 6.3 Fichiers de référence

- `changelog.yaml` : le journal des nouveautés (§7.4).
- `channels.yaml` : la liste blanche des chaînes approuvées (ID YouTube, nom, pays, langue habituelle, notes du mainteneur).
- `categories.yaml` : l'arbre des catégories (slug, libellé, enfants).
- Un fichier d'état du scanner (positions de reprise, date du dernier scan par chaîne). Il est versionné ou ignoré selon le choix du constructeur.

## 7. Le site

### 7.1 Technique

- Il est généré avec **Astro**, en site statique : pas de serveur, pas de base de données.
- Il est hébergé sur **GitHub Pages** et déployé automatiquement par **GitHub Actions** à chaque push sur la branche principale.
- **Filtres et recherche côté navigateur.** Au build, Astro produit un index JSON compact du catalogue, que la page parcourt en JavaScript. L'état des filtres est reflété dans l'URL, pour qu'un lien vers « Seconde Guerre mondiale + VOSTFR + 1–2 h » soit partageable.
- **Pages générées :** une page par nœud de catégorie, et une page par documentaire. Les deux sont indexables par les moteurs de recherche.
- **Échelle visée :** quelques milliers d'œuvres. Un index JSON unique chargé par le navigateur suffit à ce volume. Au-delà, il faudra découper l'index et surveiller le temps de build, ce qui n'est pas à faire en v1.

### 7.2 Direction visuelle (validée sur maquette)

Une mise en page web moderne avec une **touche rétro « 98 × terminal »** :
- un fond gris chaud (≈ `#d4d0c8`), des panneaux en léger relief biseauté, des bandeaux de titre bleu marine (≈ `#0a246a`) ;
- **police : Consolas, avec Inconsolata en secours.** La pile CSS est `Consolas, "Inconsolata", monospace`. Les visiteurs sous Windows voient Consolas, déjà installée. Les autres voient **Inconsolata**, une police libre inspirée de Consolas, **auto-hébergée** dans le site. Consolas elle-même n’est jamais distribuée par le site, à cause de sa licence Microsoft. Le texte de base fait 13 px. Les **titres des fiches font 15 px, en gras (700) épaissi** (`-webkit-text-stroke: 0.5px`), et gardent leur **casse normale** (pas de majuscules). Pas de police sans-serif. IBM Plex Mono, JetBrains Mono et Inconsolata seule ont été essayées puis écartées ;
- le rétro reste un clin d'œil : aucune fausse fenêtre déplaçable, aucun faux bureau.

**Logo :** `logo.png`, fourni par le mainteneur (1280 × 1518, fond transparent) : Tux, le manchot de Linux, tenant un pot de pop-corn. Sa source `logo.psd` est aussi fournie. Il apparaît dans l'en-tête à côté du mot `open-documentaries`, et il sert à générer le favicon et l'image de partage sur les réseaux sociaux. Le constructeur en produit des versions optimisées pour le web, car l'original pèse 400 Ko.

Les maquettes de référence se trouvent dans `.superpowers/brainstorm/` (fichier `site-mockup-v9.html` pour la page complète validée, `style-b-v3.html` pour la variante liste).

### 7.3 Page catalogue (et page de catégorie)

- **En-tête :** logo (Tux) et nom `open-documentaries` avec un curseur de terminal qui clignote. En dessous, le slogan **« Bibliothèque open-source de documentaires disponibles gratuitement »**. Puis la barre de recherche (raccourci `/`) et les liens Chaînes, À propos, GitHub.
- **Colonne de gauche :**
  - l'arbre des catégories, dépliable, avec le nœud courant en surbrillance et le nombre de docs par nœud ;
  - un encart de stats : nombre de docs, nombre de chaînes, date du dernier scan, ajouts de la semaine ;
  - le panneau **Nouveautés** (§7.4), qui remplit le reste de la colonne.
- Le menu de tri (ajoutés récemment par défaut, durée, année de production, titre) se trouve dans la barre d'outils de la zone principale.
- **Zone principale :**
  - un bandeau avec le fil d'Ariane (`Histoire › Guerre › Seconde G.M.`) et le nombre de docs ;
  - les filtres actifs en puces qu'on retire d'un clic, et des boutons « + filtre » pour en ajouter ;
  - les docs, avec une **bascule grille / liste** (grille par défaut).
- **Fiche en grille :** miniature YouTube 16:9 portant trois étiquettes : le ou les badges de langue en haut à gauche, l'**approche** en bas à gauche (petite étiquette grise en relief, en minuscules, par exemple « archives »), et la durée en bas à droite (une série affiche « 3 × 48 min »). Sous la miniature viennent le titre complet, une ligne de méta (chaîne, année) et les **tags** en petit texte gris séparés par des virgules (pas de `#`).
- **Fiche en liste :** mêmes informations, avec la miniature à gauche et la description courte en plus.
- Les miniatures viennent directement des URL de miniatures YouTube.

### 7.4 Nouveautés (changelog)

- C'est un journal public de **chaque mise à jour**. Il couvre :
  - les scans validés (« +18 docs : Histoire (7), Science (5)… », nouvelle chaîne ajoutée) ;
  - les vérifications (docs retirés, versions indisponibles) ;
  - les changements du site lui-même (nouvelle fonctionnalité, nouvelle catégorie).
- Chaque entrée a une date, un type (`scan`, `vérif`, `site`) et un texte court. Les docs ajoutés sont cliquables depuis l'entrée correspondante, ou depuis sa page de détail.
- Il est affiché dans la colonne de gauche avec les 5 dernières entrées, et il dispose d'une page « tout l'historique ».
- **Source :** un fichier de données versionné (par exemple `changelog.yaml`). Le scanner y **ajoute automatiquement une entrée** à chaque scan validé, dans le même commit que les docs. Les entrées `site` sont ajoutées à la main (ou par Claude) quand on livre une évolution du site.

### 7.5 Page documentaire

*Proposition, à confirmer :* le titre, le lecteur YouTube intégré (en mode `youtube-nocookie`) avec un lien vers YouTube, un **sélecteur de version** si l'œuvre en a plusieurs (« VF · ARTE » / « VOSTFR · Chaîne X »), toutes les métadonnées du §4.3, les catégories cliquables, les tags cliquables, et pour une série la liste ordonnée des épisodes.

### 7.6 Mobile

Le site est utilisable sur téléphone. Sur écran étroit, l'arbre passe dans un menu repliable, et la grille se réduit à une ou deux colonnes. Les détails sont laissés au constructeur.

### 7.7 Préparation de la version anglaise

- Tous les textes de l'interface sont dans un fichier de traductions, aucun n'est écrit en dur.
- Les libellés des catégories sont prévus pour être traduits, les slugs restent stables.
- Le site français est à la racine. L'ajout d'une version anglaise (par exemple sous `/en/`, avec un catalogue filtré sur les docs en anglais) ne doit pas demander de restructurer le projet. Rien d'anglais n'est construit en v1.

## 8. Projet open-source et premier dépôt Git

- Le dépôt GitHub s'appelle **`open-documentaries`**. Le site sera servi à l'adresse GitHub Pages par défaut, en attendant un éventuel nom de domaine.
- Le mainteneur débute avec Git : chaque étape (`git init`, premier commit, création du dépôt sur GitHub, push, activation de Pages) lui est expliquée au moment où on la fait. Il lui faut un compte GitHub. L'outil `gh` sera installé au moment voulu.
- Le README présente le projet, explique comment lancer le site en local, comment lancer le scanner, et documente les critères d'entrée (§3).
- *Licences proposées :* **MIT** pour le code, **CC BY-SA 4.0** pour les données du catalogue.
- **Crédit du logo :** Tux a été créé par Larry Ewing avec The GIMP. Sa licence autorise l'usage et la modification, à condition de créditer Larry Ewing et The GIMP. Le README (et le pied de page du site) doit le mentionner.
- `.superpowers/` est ajouté au `.gitignore`.

## 9. Approches envisagées

| Approche | Avantages | Inconvénients | Décision |
|---|---|---|---|
| **Site statique Astro + données en fichiers + scanner yt-dlp piloté par Claude Code** | Gratuit (GitHub Pages), une vraie page par doc et par catégorie (référencement), structure propre pour 5 niveaux de catégories, 2 affichages et une future version anglaise, contributions futures par pull request | Une étape de build à apprendre (automatisée) | **Retenue** par le mainteneur |
| Une page HTML/JS faite main, qui charge un gros fichier JSON | Le plus simple au départ, aucun outil | Une seule page pour Google, le code devient vite ingérable avec la profondeur de l'arbre, l'i18n et la bascule grille/liste | Écartée |
| Application avec base de données (Next.js + Supabase) | Prête pour les soumissions du public | Un serveur à payer et à maintenir alors que la curation est manuelle en v1 | Écartée (à revoir le jour où les contributions publiques arriveront) |

Pour la récupération des métadonnées, **yt-dlp** a été préféré à l'**API YouTube Data** : pas de clé ni de quota, et accès direct aux résolutions et à la distinction entre sous-titres manuels et automatiques.

## 10. Laissé au constructeur

- L'arborescence exacte du projet, les noms de fichiers et de dossiers.
- Le langage des scripts du scanner (Node/TypeScript, cohérent avec Astro, est suggéré).
- L'interface de validation des propositions du scanner dans Claude Code (format du récapitulatif, façon d'accepter ou de rejeter).
- La liste de chaînes de départ : Claude la propose et le mainteneur la corrige, comme pour l'arbre des catégories.
- Les limites de scan par défaut et le mécanisme de reprise (§5.3).
- Le format précis de l'index JSON côté client et de la recherche texte.
- Les tranches exactes des filtres de période et de zone géographique.
- Les détails responsive (§7.6).
