import type { Version, Work } from './schema';

export type DurationBucket = 'd40-60' | 'd60-120' | 'd120+';
export type SiteLanguage = 'VF' | 'VOSTFR';

export function availableVersions(w: Work): Version[] {
  return w.versions.filter((v) => v.status === 'disponible');
}

export function isVisible(w: Work): boolean {
  return availableVersions(w).length > 0;
}

export function primaryVersion(w: Work): Version {
  return availableVersions(w)[0] ?? w.versions[0];
}

export function totalDurationSec(w: Work): number {
  return primaryVersion(w).videos.reduce((sum, v) => sum + v.durationSec, 0);
}

export function episodeCount(w: Work): number {
  return primaryVersion(w).videos.length;
}

export function durationBucket(sec: number): DurationBucket | null {
  if (sec < 2400) return null;
  if (sec < 3600) return 'd40-60';
  if (sec < 7200) return 'd60-120';
  return 'd120+';
}

export function siteLanguage(lang: Version['language']): SiteLanguage {
  return lang === 'VF' ? 'VF' : 'VOSTFR';
}

export function languagesOf(w: Work): SiteLanguage[] {
  const langs = new Set(availableVersions(w).map((v) => siteLanguage(v.language)));
  return (['VF', 'VOSTFR'] as const).filter((l) => langs.has(l));
}

export function channelIdsOf(w: Work): string[] {
  return [...new Set(availableVersions(w).map((v) => v.channel))];
}

export function uploadYear(w: Work): number {
  return Math.min(...w.versions.map((v) => v.uploadedAt.getUTCFullYear()));
}

/** 1942 → 20, 1900 → 19, -50 → -1 (1st century BC). There is no century 0. */
export function centuryOf(year: number): number {
  if (year > 0) return Math.ceil(year / 100);
  return -Math.max(1, Math.ceil(-year / 100));
}

export function centuriesOf(w: Work): number[] {
  if (!w.period) return [];
  const out: number[] = [];
  for (let c = centuryOf(w.period.start); c <= centuryOf(w.period.end); c++) {
    if (c !== 0) out.push(c);
  }
  return out;
}

export function thumbnailUrl(w: Work): string {
  return `https://i.ytimg.com/vi/${primaryVersion(w).videos[0].id}/hqdefault.jpg`;
}
