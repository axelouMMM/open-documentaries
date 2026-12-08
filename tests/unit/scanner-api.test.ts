import { describe, expect, test } from 'vitest';
import { parseIsoDuration, uploadsPlaylistIds, apiVideoToRecord, YouTubeApi, ApiError } from '../../scanner/lib/youtube-api';

const apiVideo = (over: Record<string, unknown> = {}) => ({
  id: 'cnTx3Je81ug',
  snippet: { channelId: 'UCwI-JbGNsojunnHbFAc0M4Q', title: 'Fentanyl, la drogue qui menace le monde | ARTE',
    description: "Disponible jusqu'au 08/12/2027\n00:00 Intro\n05:12 Seattle\nSuite…", publishedAt: '2026-12-07T15:00:00Z',
    defaultAudioLanguage: 'fr', liveBroadcastContent: 'none' },
  contentDetails: { duration: 'PT1H30M7S', definition: 'hd', caption: 'false' },
  status: { privacyStatus: 'public', embeddable: true },
  statistics: { viewCount: '153958', likeCount: '965' },
  ...over,
});

describe('parseIsoDuration', () => {
  test('formats de la doc', () => {
    expect(parseIsoDuration('PT15M51S')).toBe(951);
    expect(parseIsoDuration('PT1H30M7S')).toBe(5407);
    expect(parseIsoDuration('P1DT2H')).toBe(93600);
    expect(parseIsoDuration('P0D')).toBe(0);
    expect(parseIsoDuration(undefined)).toBe(0);
  });
});

describe('uploadsPlaylistIds', () => {
  test('vidéos longues seules (UULF) puis toutes les mises en ligne (UU)', () => {
    expect(uploadsPlaylistIds('UCwI-JbGNsojunnHbFAc0M4Q')).toEqual(['UULFwI-JbGNsojunnHbFAc0M4Q', 'UUwI-JbGNsojunnHbFAc0M4Q']);
  });
});

describe('apiVideoToRecord', () => {
  test('vidéo VF standard', () => {
    const r = apiVideoToRecord(apiVideo());
    expect(r).toMatchObject({
      id: 'cnTx3Je81ug', channelId: 'UCwI-JbGNsojunnHbFAc0M4Q', duration: 5407, maxHeight: null, definition: 'hd',
      language: 'fr', audioLanguages: ['fr'], manualSubtitles: [], liveStatus: 'not_live', availability: 'public',
      embeddable: true, blockedInFrance: false, views: 153958, likes: 965, uploadDate: '20261207', chapters: 2, source: 'api',
    });
  });
  test('audio étranger avec sous-titres déclarés : pistes inconnues (null)', () => {
    const v = apiVideo({ contentDetails: { duration: 'PT50M', definition: 'hd', caption: 'true' } });
    (v.snippet as Record<string, unknown>).defaultAudioLanguage = 'en';
    expect(apiVideoToRecord(v).manualSubtitles).toBeNull();
  });
  test('sans sous-titres du tout : liste vide, pas d’inconnue', () => {
    const v = apiVideo();
    (v.snippet as Record<string, unknown>).defaultAudioLanguage = 'en';
    expect(apiVideoToRecord(v).manualSubtitles).toEqual([]);
  });
  test('langue audio absente : null (repli sur la langue de la chaîne)', () => {
    const v = apiVideo();
    delete (v.snippet as Record<string, unknown>).defaultAudioLanguage;
    expect(apiVideoToRecord(v)).toMatchObject({ language: null, audioLanguages: [] });
  });
  test('directs : en cours, à venir, terminé', () => {
    const live = (lbc: string, details?: object) => {
      const v = apiVideo(details ? { liveStreamingDetails: details } : {});
      (v.snippet as Record<string, unknown>).liveBroadcastContent = lbc;
      return apiVideoToRecord(v).liveStatus;
    };
    expect(live('live')).toBe('is_live');
    expect(live('upcoming')).toBe('is_upcoming');
    expect(live('none', { actualStartTime: '2026-12-01T10:00:00Z' })).toBe('was_live_or_premiere');
  });
  test('restrictions régionales', () => {
    const r = (rr: object) => apiVideoToRecord(apiVideo({ contentDetails: { duration: 'PT50M', definition: 'hd', caption: 'false', regionRestriction: rr } })).blockedInFrance;
    expect(r({ blocked: ['FR', 'BE'] })).toBe(true);
    expect(r({ allowed: ['DE'] })).toBe(true);
    expect(r({ allowed: ['FR', 'DE'] })).toBe(false);
  });
});

describe('YouTubeApi', () => {
  const fakeFetch = (routes: Record<string, { status: number; body: unknown }>, calls: string[]) =>
    (async (url: string | URL) => {
      const u = new URL(String(url));
      calls.push(u.pathname.split('/').pop() + '?' + [...u.searchParams].filter(([k]) => k !== 'key').map(([k, v]) => `${k}=${v}`).join('&'));
      const key = Object.keys(routes).find((k) => calls[calls.length - 1].includes(k));
      const r = key ? routes[key] : { status: 404, body: { error: { code: 404, errors: [{ reason: 'playlistNotFound' }] } } };
      return new Response(JSON.stringify(r.body), { status: r.status });
    }) as typeof fetch;

  test('listUploads : pagine, s’arrête à max, compte le quota', async () => {
    const calls: string[] = [];
    const api = new YouTubeApi('CLE', fakeFetch({
      'pageToken=P2': { status: 200, body: { items: [{ contentDetails: { videoId: 'v3' } }] } },
      'playlistId=UULFabc': { status: 200, body: { items: [{ contentDetails: { videoId: 'v1' } }, { contentDetails: { videoId: 'v2' } }], nextPageToken: 'P2' } },
    }, calls));
    expect(await api.listUploads('UCabc', 3)).toEqual(['v1', 'v2', 'v3']);
    expect(api.unitsUsed).toBe(2);
  });

  test('listUploads : se rabat sur UU si UULF n’existe pas', async () => {
    const calls: string[] = [];
    const api = new YouTubeApi('CLE', fakeFetch({
      'playlistId=UUabc': { status: 200, body: { items: [{ contentDetails: { videoId: 'v1' } }] } },
    }, calls));
    expect(await api.listUploads('UCabc', 50)).toEqual(['v1']);
    expect(calls.map((c) => c.match(/playlistId=(\w+)/)?.[1])).toEqual(['UULFabc', 'UUabc']);
  });

  test('videos : lots de 50 identifiants, 1 unité par lot', async () => {
    const calls: string[] = [];
    const ids = Array.from({ length: 120 }, (_, i) => 'id' + i);
    const api = new YouTubeApi('CLE', fakeFetch({ 'videos?': { status: 200, body: { items: [] } } }, calls));
    await api.videos(ids);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toContain('id=' + ids.slice(0, 50).join(','));
    expect(api.unitsUsed).toBe(3);
  });

  test('quota épuisé : ApiError avec la raison, la clé n’apparaît jamais dans le message', async () => {
    const api = new YouTubeApi('SECRETKEY', fakeFetch({ 'videos?': { status: 403, body: { error: { code: 403, message: 'quota', errors: [{ reason: 'quotaExceeded' }] } } } }, []));
    const err = await api.videos(['a']).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).reason).toBe('quotaExceeded');
    expect(String((err as Error).message)).not.toContain('SECRETKEY');
  });
});
