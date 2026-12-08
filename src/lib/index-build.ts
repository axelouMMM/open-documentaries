import {
  centuriesOf,
  channelIdsOf,
  durationBucket,
  episodeCount,
  isVisible,
  languagesOf,
  thumbnailUrl,
  totalDurationSec,
  uploadYear,
  type DurationBucket,
  type SiteLanguage,
} from './catalog';
import { expandCategories, flattenTree } from './categories';
import type { Catalog } from './data';
import { normalize } from './filters';
import type { Work } from './schema';

export type IndexItem = {
  slug: string;
  title: string;
  description: string;
  format: 'unitaire' | 'serie';
  episodes: number;
  durationSec: number;
  bucket: DurationBucket | null;
  langs: SiteLanguage[];
  channels: string[];
  channelNames: string[];
  uploadYear: number;
  productionYear: number | null;
  countries: string[];
  approaches: string[];
  centuries: number[];
  zones: string[];
  tags: string[];
  /** own categories + all their ancestors */
  categories: string[];
  /** YYYY-MM-DD */
  addedAt: string;
  thumb: string;
  /** normalized title + description + tags + channel names */
  search: string;
};

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function buildIndex(c: Catalog): IndexItem[] {
  const flat = flattenTree(c.tree);
  const channelName = new Map(c.channels.map((ch) => [ch.id, ch.name]));
  return c.works.filter(isVisible).map((w: Work) => {
    const durationSec = totalDurationSec(w);
    const channels = channelIdsOf(w);
    const channelNames = channels.map((id) => channelName.get(id) ?? id);
    return {
      slug: w.slug,
      title: w.title,
      description: w.description,
      format: w.format,
      episodes: episodeCount(w),
      durationSec,
      bucket: durationBucket(durationSec),
      langs: languagesOf(w),
      channels,
      channelNames,
      uploadYear: uploadYear(w),
      productionYear: w.productionYear ?? null,
      countries: w.countries,
      approaches: w.approaches,
      centuries: centuriesOf(w),
      zones: w.zones,
      tags: w.tags,
      categories: expandCategories(w.categories, flat),
      addedAt: isoDate(w.addedAt),
      thumb: thumbnailUrl(w),
      search: normalize([w.title, w.description, ...w.tags, ...channelNames].join(' ')),
    };
  });
}
