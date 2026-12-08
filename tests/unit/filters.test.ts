import { describe, expect, test } from 'vitest';
import { loadCatalog } from '../../src/lib/data';
import {
  DEFAULT_STATE,
  applyFilters,
  normalize,
  parseState,
  serializeState,
  sortItems,
  type FilterState,
} from '../../src/lib/filters';
import { buildIndex } from '../../src/lib/index-build';

const index = buildIndex(loadCatalog('tests/fixtures/data'));
const slugs = (items: { slug: string }[]) => items.map((i) => i.slug).sort();
const state = (s: Partial<FilterState>): FilterState => ({ ...DEFAULT_STATE, ...s });

describe('buildIndex', () => {
  test('contains only visible works', () => {
    expect(index).toHaveLength(5);
    expect(slugs(index)).not.toContain('doc-retire-2010');
  });

  test('never exposes views or likes', () => {
    const json = JSON.stringify(index);
    expect(json).not.toContain('views');
    expect(json).not.toContain('likes');
  });

  test('expands categories with ancestors and resolves channel names', () => {
    const s = index.find((i) => i.slug === 'stalingrad-la-bataille-2019')!;
    expect(s.categories).toEqual(
      expect.arrayContaining(['histoire', 'guerre', 'seconde-guerre-mondiale', 'front-de-l-est']),
    );
    expect(s.channelNames).toEqual(['Chaîne Démo Un']);
    expect(s.addedAt).toBe('2026-12-05');
    expect(s.bucket).toBe('d60-120');
  });
});

describe('URL state', () => {
  test('round-trips a loaded state', () => {
    const s = state({
      q: 'guerre froide',
      lang: ['VF', 'VOSTFR'],
      dur: ['d60-120'],
      format: ['serie'],
      chaine: ['UCdemoChaineUn000000000a'],
      annee: ['2010'],
      prod: ['2000'],
      pays: ['FR'],
      approche: ['archives', 'enquete'],
      siecle: ['20', '-1'],
      zone: ['europe'],
      tag: ['urss'],
      sort: 'titre',
      vue: 'liste',
    });
    expect(parseState(serializeState(s), null)).toEqual(s);
  });

  test('default state serializes to an empty string', () => {
    expect(serializeState(DEFAULT_STATE)).toBe('');
  });

  test('ignores tampered or unknown parameters', () => {
    expect(parseState('?lang=XX&sort=foo&vue=bar&dur=d1&format=zz&approche=nope&zzz=1', null)).toEqual(
      DEFAULT_STATE,
    );
  });

  test('cat comes from the page, never from the query', () => {
    expect(parseState('?cat=science', 'histoire').cat).toBe('histoire');
  });

  test('accepts the search with or without leading "?"', () => {
    expect(parseState('lang=VF', null).lang).toEqual(['VF']);
  });
});

describe('normalize', () => {
  test('lowercases and strips accents', () => {
    expect(normalize('Égypte ANTIQUE — Siège')).toBe('egypte antique — siege');
  });
});

describe('applyFilters', () => {
  test('search ignores accents and case', () => {
    expect(slugs(applyFilters(index, state({ q: 'egypte' })))).toEqual(['egypte-antique-pharaons-2017']);
    expect(slugs(applyFilters(index, state({ q: 'STALINGRAD' })))).toEqual(['stalingrad-la-bataille-2019']);
  });

  test('every search word must match', () => {
    expect(applyFilters(index, state({ q: 'stalingrad pharaons' }))).toEqual([]);
  });

  test('search also looks at tags and channel names', () => {
    expect(slugs(applyFilters(index, state({ q: 'maquis' })))).toEqual(['resistants-ordinaires-2015']);
    expect(applyFilters(index, state({ q: 'demo deux' })).length).toBe(3);
  });

  test('values inside one facet are OR-ed', () => {
    expect(applyFilters(index, state({ lang: ['VF', 'VOSTFR'] }))).toHaveLength(5);
  });

  test('facets are AND-ed', () => {
    // VOSTFR: archives (incrusté), egypte; 60–120 min: stalingrad, egypte
    expect(slugs(applyFilters(index, state({ lang: ['VOSTFR'], dur: ['d60-120'] })))).toEqual([
      'egypte-antique-pharaons-2017',
    ]);
  });

  test('category includes works attached to descendants', () => {
    expect(slugs(applyFilters(index, state({ cat: 'histoire' })))).toEqual([
      'archives-oubliees-troisieme-reich-2008',
      'egypte-antique-pharaons-2017',
      'resistants-ordinaires-2015',
      'stalingrad-la-bataille-2019',
    ]);
  });

  test('decade, century, approach, tag and format facets', () => {
    expect(slugs(applyFilters(index, state({ prod: ['2010'] })))).toEqual([
      'egypte-antique-pharaons-2017',
      'resistants-ordinaires-2015',
      'stalingrad-la-bataille-2019',
    ]);
    expect(slugs(applyFilters(index, state({ siecle: ['-1'] })))).toEqual(['egypte-antique-pharaons-2017']);
    expect(slugs(applyFilters(index, state({ approche: ['enquete'] })))).toEqual([
      'archives-oubliees-troisieme-reich-2008',
    ]);
    expect(slugs(applyFilters(index, state({ tag: ['urss'] })))).toEqual(['stalingrad-la-bataille-2019']);
    expect(slugs(applyFilters(index, state({ format: ['serie'] })))).toEqual(['resistants-ordinaires-2015']);
  });
});

describe('sortItems', () => {
  test('recent: addedAt descending', () => {
    expect(sortItems(index, 'recent').map((i) => i.slug)).toEqual([
      'stalingrad-la-bataille-2019',
      'archives-oubliees-troisieme-reich-2008',
      'resistants-ordinaires-2015',
      'egypte-antique-pharaons-2017',
      'titre-hostile-2021',
    ]);
  });

  test('duree: longest first', () => {
    expect(sortItems(index, 'duree')[0].slug).toBe('resistants-ordinaires-2015'); // 8640 s
    expect(sortItems(index, 'duree')[1].slug).toBe('titre-hostile-2021'); // 8000 s
  });

  test('annee: production year descending', () => {
    expect(sortItems(index, 'annee').map((i) => i.slug)).toEqual([
      'titre-hostile-2021',
      'stalingrad-la-bataille-2019',
      'egypte-antique-pharaons-2017',
      'resistants-ordinaires-2015',
      'archives-oubliees-troisieme-reich-2008',
    ]);
  });

  test('titre: French alphabetical order', () => {
    expect(sortItems(index, 'titre').map((i) => i.slug)).toEqual([
      'titre-hostile-2021',
      'egypte-antique-pharaons-2017',
      'archives-oubliees-troisieme-reich-2008',
      'resistants-ordinaires-2015',
      'stalingrad-la-bataille-2019',
    ]);
  });

  test('does not mutate its input', () => {
    const before = index.map((i) => i.slug);
    sortItems(index, 'titre');
    expect(index.map((i) => i.slug)).toEqual(before);
  });
});

describe('review fixes', () => {
  test('normalize folds French ligatures so "coeur" finds "cœur"', () => {
    expect(normalize('Le Cœur des hommes — ŒDIPE, æther')).toBe('le coeur des hommes — oedipe, aether');
  });

  test('a comma in the URL always separates values, which are trimmed', () => {
    expect(parseState('?tag=Paris%2C%201968', null).tag).toEqual(['Paris', '1968']);
  });
});
