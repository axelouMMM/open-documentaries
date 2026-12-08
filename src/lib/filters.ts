import type { IndexItem } from './index-build';
import { APPROACHES, ZONES } from './schema';

export type SortKey = 'recent' | 'duree' | 'annee' | 'titre';
export type ViewKey = 'grille' | 'liste';

export type FilterState = {
  q: string;
  cat: string | null;
  lang: string[];
  dur: string[];
  format: string[];
  chaine: string[];
  /** decades of first upload, e.g. '2010' */
  annee: string[];
  /** decades of production */
  prod: string[];
  pays: string[];
  approche: string[];
  siecle: string[];
  zone: string[];
  tag: string[];
  sort: SortKey;
  vue: ViewKey;
};

export type ListFacet = Exclude<keyof FilterState, 'q' | 'cat' | 'sort' | 'vue'>;

export const LIST_FACETS: ListFacet[] = [
  'lang',
  'dur',
  'format',
  'chaine',
  'annee',
  'prod',
  'pays',
  'approche',
  'siecle',
  'zone',
  'tag',
];

export const SORT_KEYS: SortKey[] = ['recent', 'duree', 'annee', 'titre'];
export const VIEW_KEYS: ViewKey[] = ['grille', 'liste'];

export const DEFAULT_STATE: FilterState = {
  q: '',
  cat: null,
  lang: [],
  dur: [],
  format: [],
  chaine: [],
  annee: [],
  prod: [],
  pays: [],
  approche: [],
  siecle: [],
  zone: [],
  tag: [],
  sort: 'recent',
  vue: 'grille',
};

const oneOf = (values: readonly string[]) => (v: string) => values.includes(v);

const VALID: Record<ListFacet, (v: string) => boolean> = {
  lang: oneOf(['VF', 'VOSTFR']),
  dur: oneOf(['d40-60', 'd60-120', 'd120+']),
  format: oneOf(['unitaire', 'serie']),
  chaine: (v) => /^UC[A-Za-z0-9_-]{22}$/.test(v),
  annee: (v) => /^-?\d{0,3}0$/.test(v),
  prod: (v) => /^\d{3}0$/.test(v),
  pays: (v) => /^[A-Z]{2}$/.test(v),
  approche: oneOf(APPROACHES),
  siecle: (v) => /^-?[1-9]\d?$/.test(v),
  zone: oneOf(ZONES),
  tag: (v) => v.trim().length > 0 && !v.includes(','),
};

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘]/g, "'");
}

export function parseState(search: string, cat: string | null): FilterState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const state: FilterState = { ...DEFAULT_STATE, cat };
  state.q = params.get('q')?.trim() ?? '';
  for (const facet of LIST_FACETS) {
    const raw = params.get(facet);
    if (!raw) continue;
    state[facet] = [...new Set(raw.split(',').map((v) => v.trim()).filter(VALID[facet]))];
  }
  const sort = params.get('sort');
  if (sort && (SORT_KEYS as string[]).includes(sort)) state.sort = sort as SortKey;
  const vue = params.get('vue');
  if (vue && (VIEW_KEYS as string[]).includes(vue)) state.vue = vue as ViewKey;
  return state;
}

export function serializeState(s: FilterState): string {
  const parts: string[] = [];
  if (s.q) parts.push(`q=${encodeURIComponent(s.q)}`);
  for (const facet of LIST_FACETS) {
    if (s[facet].length) parts.push(`${facet}=${s[facet].map(encodeURIComponent).join(',')}`);
  }
  if (s.sort !== DEFAULT_STATE.sort) parts.push(`sort=${s.sort}`);
  if (s.vue !== DEFAULT_STATE.vue) parts.push(`vue=${s.vue}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

const decade = (year: number) => String(Math.floor(year / 10) * 10);

/** Values an item carries for a facet (used for filtering and for building filter menus). */
export function facetValues(item: IndexItem, facet: ListFacet): string[] {
  switch (facet) {
    case 'lang':
      return item.langs;
    case 'dur':
      return item.bucket ? [item.bucket] : [];
    case 'format':
      return [item.format];
    case 'chaine':
      return item.channels;
    case 'annee':
      return [decade(item.uploadYear)];
    case 'prod':
      return item.productionYear === null ? [] : [decade(item.productionYear)];
    case 'pays':
      return item.countries;
    case 'approche':
      return item.approaches;
    case 'siecle':
      return item.centuries.map(String);
    case 'zone':
      return item.zones;
    case 'tag':
      return item.tags;
  }
}

export function applyFilters(items: IndexItem[], s: FilterState): IndexItem[] {
  const words = normalize(s.q).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (s.cat && !item.categories.includes(s.cat)) return false;
    if (!words.every((w) => item.search.includes(w))) return false;
    for (const facet of LIST_FACETS) {
      const wanted = s[facet];
      if (wanted.length && !facetValues(item, facet).some((v) => wanted.includes(v))) return false;
    }
    return true;
  });
}

const byTitle = (a: IndexItem, b: IndexItem) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });

export function sortItems(items: IndexItem[], sort: SortKey): IndexItem[] {
  const out = [...items];
  switch (sort) {
    case 'recent':
      return out.sort((a, b) => b.addedAt.localeCompare(a.addedAt) || byTitle(a, b));
    case 'duree':
      return out.sort((a, b) => b.durationSec - a.durationSec || byTitle(a, b));
    case 'annee':
      return out.sort(
        (a, b) => (b.productionYear ?? b.uploadYear) - (a.productionYear ?? a.uploadYear) || byTitle(a, b),
      );
    case 'titre':
      return out.sort(byTitle);
  }
}
