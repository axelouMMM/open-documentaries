import { describe, expect, test } from 'vitest';
import { CatalogError, loadCatalog } from '../../src/lib/data';

const FIXTURES = 'tests/fixtures/data';

describe('loadCatalog — valid fixtures', () => {
  const catalog = loadCatalog(FIXTURES);

  test('loads every works, channels and changelog entry', () => {
    expect(catalog.works).toHaveLength(6);
    expect(catalog.channels).toHaveLength(2);
    expect(catalog.changelog).toHaveLength(3);
  });

  test('work slug equals its file name', () => {
    const slugs = catalog.works.map((w) => w.slug).sort();
    expect(slugs).toContain('stalingrad-la-bataille-2019');
    expect(slugs).toContain('titre-hostile-2021');
  });

  test('keeps hostile characters in titles untouched', () => {
    const w = catalog.works.find((x) => x.slug === 'titre-hostile-2021');
    expect(w?.title).toBe('A <b> & "c" : l\'anxiété au quotidien');
  });

  test('applies defaults for optional lists', () => {
    const w = catalog.works.find((x) => x.slug === 'doc-retire-2010');
    expect(w?.tags).toEqual([]);
    expect(w?.countries).toEqual([]);
    expect(w?.zones).toEqual([]);
  });

  test('parses dates', () => {
    const w = catalog.works.find((x) => x.slug === 'stalingrad-la-bataille-2019');
    expect(w?.addedAt).toBeInstanceOf(Date);
    expect(w?.addedAt.toISOString().slice(0, 10)).toBe('2026-12-05');
  });
});

describe('loadCatalog — empty catalogue', () => {
  test('returns no works without error', () => {
    const c = loadCatalog('tests/fixtures/empty');
    expect(c.works).toEqual([]);
    expect(c.channels).toEqual([]);
  });
});

describe('loadCatalog — invalid data', () => {
  const cases: [string, string][] = [
    ['langue-inconnue', 'doc-fr'],
    ['categorie-inexistante', 'categorie-inexistante'],
    ['chaine-inexistante', 'UCinconnuInconnu00000000'],
    ['slug-categorie-duplique', 'histoire'],
    ['unitaire-deux-videos', 'doc-deux'],
    ['fichier-slug-invalide', 'Mon Doc'],
    ['video-dupliquee', 'DUPLIQUEE01'],
  ];

  test.each(cases)('%s raises a CatalogError naming %s', (dir, needle) => {
    let error: unknown;
    try {
      loadCatalog(`tests/fixtures/invalid/${dir}`);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(CatalogError);
    const problems = (error as CatalogError).problems.join('\n');
    expect(problems).toContain(needle);
    expect((error as CatalogError).message).toContain(needle);
  });
});

describe('real data/ directory', () => {
  test('is valid and has the starter category tree', () => {
    const c = loadCatalog('data');
    expect(c.tree.map((n) => n.slug)).toEqual([
      'science',
      'histoire',
      'geopolitique',
      'societe',
      'economie',
      'arts-culture',
      'nature-environnement',
      'technologie',
      'sante',
      'religions-croyances',
      'voyages',
    ]);
  });
});

describe('review fixes', () => {
  test('a tag containing a comma is rejected by the schema', async () => {
    const { workSchema } = await import('../../src/lib/schema');
    const base = {
      title: 'T', description: 'D', format: 'unitaire', approaches: ['archives'], categories: ['histoire'],
      addedAt: '2026-12-01',
      versions: [{ channel: 'UCdemoChaineUn000000000a', language: 'VF', videos: [{ id: 'AAAAAAAAAA1', durationSec: 3000 }],
        uploadedAt: '2020-01-01', status: 'disponible', checkedAt: '2026-12-01' }],
    };
    expect(workSchema.safeParse({ ...base, tags: ['Paris, 1968'] }).success).toBe(false);
    expect(workSchema.safeParse({ ...base, tags: ['Paris 1968'] }).success).toBe(true);
  });
});
