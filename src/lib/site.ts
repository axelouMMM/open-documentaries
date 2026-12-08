import { isVisible } from './catalog';
import { countByNode, flattenTree, type FlatNode } from './categories';
import { loadCatalog, type Catalog } from './data';
import { buildIndex, type IndexItem } from './index-build';
import type { ChangelogEntry } from './schema';

export type SiteData = {
  catalog: Catalog;
  flat: Map<string, FlatNode>;
  counts: Map<string, number>;
  index: IndexItem[];
  channelNames: Map<string, string>;
  visibleCount: number;
  lastScan: Date | null;
  addedThisWeek: number;
  changelog: ChangelogEntry[];
};

const WEEK_MS = 7 * 24 * 3600 * 1000;

/** Everything pages need, derived once from the data directory. */
export function siteData(now: Date = new Date()): SiteData {
  const catalog = loadCatalog();
  const flat = flattenTree(catalog.tree);
  const visible = catalog.works.filter(isVisible);
  const changelog = [...catalog.changelog].sort((a, b) => b.date.getTime() - a.date.getTime());
  return {
    catalog,
    flat,
    counts: countByNode(catalog.works, flat),
    index: buildIndex(catalog),
    channelNames: new Map(catalog.channels.map((c) => [c.id, c.name])),
    visibleCount: visible.length,
    lastScan: changelog.find((e) => e.type === 'scan')?.date ?? null,
    addedThisWeek: visible.filter((w) => now.getTime() - w.addedAt.getTime() <= WEEK_MS).length,
    changelog,
  };
}

/** 2026-12-08 → "2026-12-08" */
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
