import { describe, expect, test } from 'vitest';
import { durationLabel, escapeHtml, formatDuration, renderCard } from '../../src/lib/card-html';
import { loadCatalog } from '../../src/lib/data';
import { buildIndex } from '../../src/lib/index-build';
import { t } from '../../src/i18n/fr';

const index = buildIndex(loadCatalog('tests/fixtures/data'));
const item = (slug: string) => index.find((i) => i.slug === slug)!;
const BASE = '/open-documentaries/';

describe('formatting', () => {
  test('formatDuration', () => {
    expect(formatDuration(5530)).toBe('1:32:10');
    expect(formatDuration(3124)).toBe('52:04');
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(59)).toBe('0:59');
  });

  test('durationLabel shows episodes × average length for a series', () => {
    expect(durationLabel(item('resistants-ordinaires-2015'))).toBe('3 × 48 min');
    expect(durationLabel(item('stalingrad-la-bataille-2019'))).toBe('1:32:10');
  });

  test('escapeHtml escapes markup and quotes', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('renderCard', () => {
  test('escapes hostile titles', () => {
    const html = renderCard(item('titre-hostile-2021'), 'grille', BASE);
    expect(html).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
    expect(html).not.toContain('<b>');
  });

  test('links to the documentary page under the base path', () => {
    const html = renderCard(item('stalingrad-la-bataille-2019'), 'grille', BASE);
    expect(html).toContain('href="/open-documentaries/doc/stalingrad-la-bataille-2019/"');
  });

  test('one language badge per language', () => {
    const html = renderCard(item('archives-oubliees-troisieme-reich-2008'), 'grille', BASE);
    expect(html.match(/class="badge"/g)).toHaveLength(2);
    expect(html).toContain('>VOSTFR<');
  });

  test('shows the first approach in lowercase, duration, channel and year, tags joined by commas', () => {
    const html = renderCard(item('archives-oubliees-troisieme-reich-2008'), 'grille', BASE);
    expect(html).toContain('<span class="ap">enquête</span>');
    expect(html).toContain('<span class="dur">52:04</span>');
    expect(html).toContain('Chaîne Démo Un · 2008');
    expect(html).toContain('allemagne, propagande');
    expect(html).not.toContain('#');
  });

  test('series card shows the episode label', () => {
    expect(renderCard(item('resistants-ordinaires-2015'), 'grille', BASE)).toContain('3 × 48 min');
  });

  test('list view adds the description, grid view does not', () => {
    const it = item('stalingrad-la-bataille-2019');
    expect(renderCard(it, 'liste', BASE)).toContain('soviétiques et allemandes');
    expect(renderCard(it, 'grille', BASE)).not.toContain('soviétiques et allemandes');
  });

  test('lazy-loaded thumbnail with reserved size', () => {
    const html = renderCard(item('stalingrad-la-bataille-2019'), 'grille', BASE);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('width="480" height="360"');
  });

  test('never shows a score', () => {
    const html = index.map((i) => renderCard(i, 'liste', BASE)).join('');
    expect(html).not.toMatch(/score|▲/);
  });
});

describe('t()', () => {
  test('returns the French label', () => {
    expect(t('approach.enquete')).toBe('enquête');
    expect(t('tagline')).toBe('Bibliothèque open-source de documentaires disponibles gratuitement');
  });

  test('falls back to the key when missing', () => {
    expect(t('nimporte' as never)).toBe('nimporte');
  });
});
