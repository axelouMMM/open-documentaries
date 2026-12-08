// Client minimal de l'API officielle YouTube Data v3 (clé d'API, lecture seule).
// Coûts (doc officielle) : playlistItems.list et videos.list = 1 unité par appel,
// 50 éléments par appel. Quota gratuit : 10 000 unités par jour.
import type { VideoDetails } from './criteria';

const BASE = 'https://www.googleapis.com/youtube/v3/';

export interface ApiRecord extends VideoDetails {
  fetchedAt: string;
  views: number | null;
  likes: number | null;
  /** AAAAMMJJ, comme yt-dlp. */
  uploadDate: string | null;
  description: string;
  chapters: number;
  source: 'api';
}

export class ApiError extends Error {
  constructor(public status: number, public reason: string, message: string) {
    super(message);
  }
}

/** Durée ISO 8601 (PT1H2M3S, P1DT2H, P0D) en secondes. */
export function parseIsoDuration(s: string | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s ?? '');
  if (!m) return 0;
  const [, d, h, mi, se] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + mi * 60 + se;
}

/**
 * Playlists des mises en ligne d'une chaîne. « UULF » (vidéos longues seulement,
 * sans Shorts ni directs) n'est pas documenté : on l'essaie d'abord, puis « UU ».
 */
export function uploadsPlaylistIds(channelId: string): string[] {
  const suffix = channelId.slice(2);
  return ['UULF' + suffix, 'UU' + suffix];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function apiVideoToRecord(v: any): ApiRecord {
  const sn = v.snippet ?? {};
  const cd = v.contentDetails ?? {};
  const st = v.status ?? {};
  const audio: string | undefined = sn.defaultAudioLanguage;
  const rr = cd.regionRestriction;
  const lbc: string = sn.liveBroadcastContent ?? 'none';
  const num = (x: unknown) => (x === undefined ? null : Number(x));
  return {
    id: v.id,
    channelId: sn.channelId,
    title: sn.title ?? '',
    duration: parseIsoDuration(cd.duration),
    maxHeight: null,
    definition: cd.definition ?? null,
    language: audio ?? null,
    audioLanguages: audio ? [audio] : [],
    // Audio français : les sous-titres n'importent pas. Sinon, « caption: true »
    // ne dit pas quelles pistes existent (ni si l'automatique compte) : inconnu.
    manualSubtitles: cd.caption === 'true' && !/^fr\b/i.test(audio ?? '') ? null : [],
    liveStatus: lbc === 'live' ? 'is_live' : lbc === 'upcoming' ? 'is_upcoming' : v.liveStreamingDetails ? 'was_live_or_premiere' : 'not_live',
    availability: st.privacyStatus ?? null,
    embeddable: st.embeddable ?? null,
    blockedInFrance: Boolean(rr && ((rr.allowed && !rr.allowed.includes('FR')) || rr.blocked?.includes('FR'))),
    fetchedAt: new Date().toISOString(),
    views: num(v.statistics?.viewCount),
    likes: num(v.statistics?.likeCount),
    uploadDate: sn.publishedAt ? String(sn.publishedAt).slice(0, 10).replaceAll('-', '') : null,
    description: String(sn.description ?? '').slice(0, 1500),
    chapters: (String(sn.description ?? '').match(/^\s*\d{1,2}:\d{2}(?::\d{2})?\s/gm) ?? []).length,
    source: 'api',
  };
}

export class YouTubeApi {
  unitsUsed = 0;
  constructor(private key: string, private fetchFn: typeof fetch = fetch) {}

  private async get(endpoint: string, params: Record<string, string>): Promise<any> {
    const url = new URL(endpoint, BASE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('key', this.key);
    this.unitsUsed += 1;
    const res = await this.fetchFn(url);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const reason = body?.error?.errors?.[0]?.reason ?? `http${res.status}`;
      throw new ApiError(res.status, reason, `API YouTube ${endpoint} : ${res.status} ${reason}`);
    }
    return body;
  }

  /** Identifiants des dernières mises en ligne, du plus récent au plus ancien. */
  async listUploads(channelId: string, max: number): Promise<string[]> {
    for (const playlistId of uploadsPlaylistIds(channelId)) {
      try {
        const ids: string[] = [];
        let pageToken: string | undefined;
        do {
          const body = await this.get('playlistItems', {
            part: 'contentDetails', playlistId, maxResults: String(Math.min(50, max - ids.length)),
            ...(pageToken ? { pageToken } : {}),
          });
          for (const it of body.items ?? []) ids.push(it.contentDetails.videoId);
          pageToken = body.nextPageToken;
        } while (pageToken && ids.length < max);
        return ids.slice(0, max);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) continue;
        throw e;
      }
    }
    return [];
  }

  async videos(ids: string[]): Promise<ApiRecord[]> {
    const out: ApiRecord[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const body = await this.get('videos', {
        part: 'snippet,contentDetails,status,statistics,liveStreamingDetails', id: ids.slice(i, i + 50).join(','), maxResults: '50',
      });
      for (const v of body.items ?? []) out.push(apiVideoToRecord(v));
    }
    return out;
  }
}
