/** Every user-facing string of the site. Add an `en.ts` with the same keys for an English version. */
export const fr = {
  'site.name': 'open-documentaries',
  tagline: 'Bibliothèque open-source de documentaires disponibles gratuitement',
  'search.placeholder': 'chercher un doc, un sujet, une chaîne…',
  'search.label': 'Rechercher',
  'nav.channels': 'Chaînes',
  'nav.about': 'À propos',
  'nav.github': '★ GitHub',
  'nav.home': 'Accueil',
  'logo.alt': 'Tux avec du pop-corn',

  'sidebar.categories': 'Catégories',
  'sidebar.toggle': 'Catégories & nouveautés',
  'stats.docs': 'docs',
  'stats.channels': 'chaînes',
  'stats.lastScan': 'dernier scan :',
  'stats.thisWeek': 'cette semaine',
  'changelog.title': 'Nouveautés',
  'changelog.all': 'tout l’historique →',
  'changelog.type.scan': 'scan',
  'changelog.type.verif': 'vérif',
  'changelog.type.site': 'site',
  'changelog.pageTitle': 'Nouveautés — tout l’historique',
  'changelog.empty': 'Aucune entrée pour l’instant.',

  'catalog.all': 'Tout le catalogue',
  'catalog.count.one': 'doc',
  'catalog.count.many': 'docs',
  'catalog.sort': 'trier',
  'catalog.view.grille': 'Grille',
  'catalog.view.liste': 'Liste',
  'catalog.more': 'Afficher plus',
  'catalog.loading': 'Chargement du catalogue…',
  'catalog.loadError': 'Impossible de charger le catalogue. Réessaie plus tard.',
  'empty.catalog': 'Aucun documentaire pour l’instant.',
  'empty.results': 'Aucun résultat.',
  reset: 'Réinitialiser les filtres',
  'chip.remove': 'Retirer le filtre',

  'facet.lang': 'langue',
  'facet.dur': 'durée',
  'facet.format': 'format',
  'facet.chaine': 'chaîne',
  'facet.annee': 'mise en ligne',
  'facet.prod': 'année',
  'facet.pays': 'pays',
  'facet.approche': 'approche',
  'facet.siecle': 'période',
  'facet.zone': 'zone',
  'facet.tag': 'tag',

  'sort.recent': 'récents',
  'sort.duree': 'durée',
  'sort.annee': 'année',
  'sort.titre': 'titre',

  'dur.d40-60': '40–60 min',
  'dur.d60-120': '1–2 h',
  'dur.d120+': '+ 2 h',

  'format.unitaire': 'unitaire',
  'format.serie': 'série',

  'approach.enquete': 'enquête',
  'approach.portrait': 'portrait',
  'approach.vulgarisation': 'vulgarisation',
  'approach.archives': 'archives',
  'approach.immersion': 'immersion',
  'approach.docu-fiction': 'docu-fiction',

  'zone.afrique': 'Afrique',
  'zone.amerique-du-nord': 'Amérique du Nord',
  'zone.amerique-latine': 'Amérique latine',
  'zone.asie': 'Asie',
  'zone.europe': 'Europe',
  'zone.moyen-orient': 'Moyen-Orient',
  'zone.oceanie': 'Océanie',
  'zone.poles': 'Pôles',
  'zone.monde': 'Monde',
  'zone.espace': 'Espace',

  'lang.VF': 'VF',
  'lang.VOSTFR': 'VOSTFR',

  'doc.watchOnYoutube': 'Voir sur YouTube ↗',
  'doc.unavailable': 'Ce documentaire n’est plus disponible sur YouTube.',
  'doc.versions': 'Versions',
  'doc.episodes': 'Épisodes',
  'doc.episode': 'Épisode',
  'doc.missingEpisodes': 'Épisodes manquants sur YouTube :',
  'doc.details': 'Fiche',
  'doc.duration': 'Durée',
  'doc.format': 'Format',
  'doc.languages': 'Langues',
  'doc.channels': 'Chaînes',
  'doc.productionYear': 'Année de production',
  'doc.uploadYear': 'Mise en ligne',
  'doc.countries': 'Pays',
  'doc.approaches': 'Approche',
  'doc.period': 'Période',
  'doc.zones': 'Zones',
  'doc.categories': 'Catégories',
  'doc.tags': 'Tags',
  'doc.player': 'Lecteur vidéo',
  'doc.burnedSubs': 'sous-titres incrustés',

  'channels.title': 'Chaînes',
  'channels.intro': 'Les documentaires du catalogue viennent uniquement de ces chaînes, choisies une à une.',
  'channels.empty': 'Aucune chaîne pour l’instant.',

  'about.title': 'À propos',
  'notFound.title': 'Page introuvable',
  'notFound.text': 'Cette page n’existe pas (ou plus).',
  'notFound.back': '← Retour au catalogue',

  'footer.opensource': 'open-source',
  'footer.licenses': 'code MIT · données CC BY-SA',
  'footer.curation': 'curation : humain + Claude',
  'footer.tux': 'Tux : Larry Ewing & The GIMP',
} as const;

export type I18nKey = keyof typeof fr;

export const REPO_URL = 'https://github.com/axelouMMM/open-documentaries';

export function t(key: I18nKey): string {
  return (fr as Record<string, string>)[key] ?? key;
}

const ROMAN: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

function roman(n: number): string {
  let out = '';
  for (const [value, sym] of ROMAN) {
    while (n >= value) {
      out += sym;
      n -= value;
    }
  }
  return out;
}

/** 20 → "XXe siècle", 1 → "Ier siècle", -1 → "Ier siècle av. J.-C." */
export function centuryLabel(c: number): string {
  const n = Math.abs(c);
  const label = `${roman(n)}${n === 1 ? 'er' : 'e'} siècle`;
  return c < 0 ? `${label} av. J.-C.` : label;
}

const countryNames = new Intl.DisplayNames(['fr'], { type: 'region' });

export function countryLabel(code: string): string {
  try {
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Human label for a filter value, e.g. ('approche', 'enquete') → 'enquête'. */
export function facetValueLabel(facet: string, value: string, channelNames?: Map<string, string>): string {
  switch (facet) {
    case 'lang':
      return t(`lang.${value}` as I18nKey);
    case 'dur':
      return t(`dur.${value}` as I18nKey);
    case 'format':
      return t(`format.${value}` as I18nKey);
    case 'approche':
      return t(`approach.${value}` as I18nKey);
    case 'zone':
      return t(`zone.${value}` as I18nKey);
    case 'siecle':
      return centuryLabel(Number(value));
    case 'pays':
      return countryLabel(value);
    case 'annee':
    case 'prod':
      return `années ${value}`;
    case 'chaine':
      return channelNames?.get(value) ?? value;
    default:
      return value;
  }
}
