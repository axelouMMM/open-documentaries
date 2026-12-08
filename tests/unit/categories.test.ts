import { describe, expect, test } from 'vitest';
import {
  ancestorsOf,
  countByNode,
  descendantsOf,
  expandCategories,
  flattenTree,
  urlPathOf,
} from '../../src/lib/categories';
import { loadCatalog } from '../../src/lib/data';

const catalog = loadCatalog('tests/fixtures/data');
const flat = flattenTree(catalog.tree);

describe('flattenTree', () => {
  test('records label, parent, depth and path', () => {
    const n = flat.get('front-de-l-est');
    expect(n).toEqual({
      slug: 'front-de-l-est',
      label: "Front de l'Est",
      parent: 'seconde-guerre-mondiale',
      depth: 3,
      path: ['histoire', 'guerre', 'seconde-guerre-mondiale', 'front-de-l-est'],
    });
    expect(flat.get('histoire')?.parent).toBeNull();
    expect(flat.get('histoire')?.depth).toBe(0);
  });
});

describe('navigation helpers', () => {
  test('ancestorsOf returns root→parent without self', () => {
    expect(ancestorsOf('front-de-l-est', flat)).toEqual(['histoire', 'guerre', 'seconde-guerre-mondiale']);
    expect(ancestorsOf('histoire', flat)).toEqual([]);
  });

  test('urlPathOf joins the path', () => {
    expect(urlPathOf('egypte-antique', flat)).toBe('histoire/antiquite/egypte-antique');
  });

  test('descendantsOf includes self and deep children', () => {
    const d = descendantsOf('histoire', flat);
    expect(d.has('histoire')).toBe(true);
    expect(d.has('front-de-l-est')).toBe(true);
    expect(d.has('psychologie')).toBe(false);
  });

  test('expandCategories adds every ancestor once', () => {
    const e = expandCategories(['front-de-l-est', 'seconde-guerre-mondiale'], flat);
    expect(e.sort()).toEqual(['front-de-l-est', 'guerre', 'histoire', 'seconde-guerre-mondiale']);
  });

  test('unknown slugs are tolerated', () => {
    expect(ancestorsOf('nope', flat)).toEqual([]);
    expect(expandCategories(['nope'], flat)).toEqual(['nope']);
  });
});

describe('countByNode', () => {
  const counts = countByNode(catalog.works, flat);

  test('a work attached to two nodes of the same subtree counts once', () => {
    // stalingrad (front-de-l-est), archives (sgm), resistants (sgm + front-de-l-est)
    expect(counts.get('seconde-guerre-mondiale')).toBe(3);
    expect(counts.get('histoire')).toBe(4); // + egypte
  });

  test('unavailable works are not counted', () => {
    // psychologie: titre-hostile (visible) + doc-retire (indisponible)
    expect(counts.get('psychologie')).toBe(1);
    expect(counts.get('science')).toBe(1);
  });

  test('empty nodes count zero', () => {
    const c = countByNode([], flat);
    expect(c.get('histoire')).toBe(0);
  });
});

describe('categoryNodeSchema', () => {
  test('rejette un libellé coupé par une virgule YAML non protégée', async () => {
    const { categoryNodeSchema } = await import('../../src/lib/schema');
    // `label: { fr: Occupation, Vichy & collaboration }` est lu comme deux clés par YAML
    const broken = { slug: 'x', label: { fr: 'Occupation', 'Vichy & collaboration': null } };
    expect(categoryNodeSchema.safeParse(broken).success).toBe(false);
  });
});
