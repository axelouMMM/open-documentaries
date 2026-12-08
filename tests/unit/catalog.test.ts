import { describe, expect, test } from 'vitest';
import {
  availableVersions,
  centuriesOf,
  centuryOf,
  channelIdsOf,
  durationBucket,
  episodeCount,
  isVisible,
  languagesOf,
  primaryVersion,
  thumbnailUrl,
  totalDurationSec,
  uploadYear,
} from '../../src/lib/catalog';
import { loadCatalog } from '../../src/lib/data';
import type { Work } from '../../src/lib/schema';

const { works } = loadCatalog('tests/fixtures/data');
const get = (slug: string): Work => {
  const w = works.find((x) => x.slug === slug);
  if (!w) throw new Error(slug);
  return w;
};

describe('durationBucket', () => {
  test.each([
    [2399, null],
    [2400, 'd40-60'],
    [3599, 'd40-60'],
    [3600, 'd60-120'],
    [7199, 'd60-120'],
    [7200, 'd120+'],
  ])('%i s → %s', (sec, bucket) => {
    expect(durationBucket(sec)).toBe(bucket);
  });
});

describe('series', () => {
  const w = get('resistants-ordinaires-2015');
  test('counts episodes and sums durations', () => {
    expect(episodeCount(w)).toBe(3);
    expect(totalDurationSec(w)).toBe(3 * 2880);
  });
});

describe('languages and channels', () => {
  test('VOSTFR-incruste is reported as VOSTFR, VF first', () => {
    expect(languagesOf(get('archives-oubliees-troisieme-reich-2008'))).toEqual(['VF', 'VOSTFR']);
    expect(languagesOf(get('egypte-antique-pharaons-2017'))).toEqual(['VOSTFR']);
  });

  test('channels of available versions, deduplicated', () => {
    expect(channelIdsOf(get('archives-oubliees-troisieme-reich-2008'))).toEqual([
      'UCdemoChaineUn000000000a',
      'UCdemoChaineDeux00000000',
    ]);
  });
});

describe('visibility', () => {
  test('a work with no available version is not visible', () => {
    const w = get('doc-retire-2010');
    expect(isVisible(w)).toBe(false);
    expect(availableVersions(w)).toEqual([]);
    expect(languagesOf(w)).toEqual([]);
    expect(primaryVersion(w)).toBe(w.versions[0]);
  });

  test('a work with an available version is visible', () => {
    expect(isVisible(get('stalingrad-la-bataille-2019'))).toBe(true);
  });
});

describe('years and centuries', () => {
  test('uploadYear is the earliest upload', () => {
    expect(uploadYear(get('archives-oubliees-troisieme-reich-2008'))).toBe(2017);
  });

  test.each([
    [1942, 20],
    [2001, 21],
    [1900, 19],
    [1, 1],
    [-50, -1],
    [-2700, -27],
  ])('centuryOf(%i) = %i', (year, c) => {
    expect(centuryOf(year)).toBe(c);
  });

  test('centuriesOf covers the period and skips century 0', () => {
    expect(centuriesOf(get('stalingrad-la-bataille-2019'))).toEqual([20]);
    const w = { ...get('stalingrad-la-bataille-2019'), period: { start: -60, end: 30 } };
    expect(centuriesOf(w)).toEqual([-1, 1]);
    expect(centuriesOf(get('resistants-ordinaires-2015'))).toEqual([]);
  });
});

describe('thumbnailUrl', () => {
  test('uses the first video of the primary version', () => {
    expect(thumbnailUrl(get('stalingrad-la-bataille-2019'))).toBe(
      'https://i.ytimg.com/vi/AAAAAAAAAA1/hqdefault.jpg',
    );
  });
});
