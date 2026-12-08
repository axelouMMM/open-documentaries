import { describe, expect, test } from 'vitest';
import { evaluate, type VideoDetails } from '../../scanner/lib/criteria';
import { titleSkipReason, type TitleRules } from '../../scanner/lib/titles';
import { isBlocked, cooldownRemainingMs, blockedUntil, pauseMs } from '../../scanner/lib/throttle';
import { pickCandidates, type ListedVideo } from '../../scanner/lib/queue';
import { countRequests } from '../../scanner/lib/ytdlp-log';

const base: VideoDetails = {
  id: 'AAAAAAAAAAA', channelId: 'UCwI-JbGNsojunnHbFAc0M4Q', title: 'Un documentaire', duration: 3000,
  maxHeight: 1080, language: 'fr', audioLanguages: ['fr'], manualSubtitles: [],
  liveStatus: 'not_live', availability: 'public',
};

describe('evaluate (critères objectifs)', () => {
  test('VF : audio français, 1080p, 50 min', () => {
    expect(evaluate(base, 'fr')).toEqual({ ok: true, language: 'VF', flags: [] });
  });
  test('rejette sous 40 min', () => {
    expect(evaluate({ ...base, duration: 2399 }, 'fr')).toEqual({ ok: false, reason: 'durée < 40 min' });
  });
  test('accepte 718p (720p recadré), rejette 480p', () => {
    expect(evaluate({ ...base, maxHeight: 718 }, 'fr').ok).toBe(true);
    expect(evaluate({ ...base, maxHeight: 480 }, 'fr')).toEqual({ ok: false, reason: '480p' });
  });
  test('rejette les directs en cours et à venir', () => {
    expect(evaluate({ ...base, liveStatus: 'is_live' }, 'fr')).toEqual({ ok: false, reason: 'live (is_live)' });
    expect(evaluate({ ...base, liveStatus: 'is_upcoming' }, 'fr')).toEqual({ ok: false, reason: 'live (is_upcoming)' });
  });
  test('ancien direct (ou première) : gardé mais signalé, jamais écarté en silence', () => {
    expect(evaluate({ ...base, liveStatus: 'was_live' }, 'fr')).toEqual({ ok: true, language: 'VF', flags: ['ancien-direct-ou-premiere'] });
    expect(evaluate({ ...base, liveStatus: 'post_live' }, 'fr')).toMatchObject({ flags: ['ancien-direct-ou-premiere'] });
  });
  test('vidéo non intégrable : rejetée, le site la lit dans un lecteur intégré', () => {
    expect(evaluate({ ...base, embeddable: false }, 'fr')).toEqual({ ok: false, reason: 'non intégrable' });
  });
  test('rejette une vidéo non publique', () => {
    expect(evaluate({ ...base, availability: 'unlisted' }, 'fr')).toEqual({ ok: false, reason: 'unlisted' });
  });
  test("langue audio inconnue sur une chaîne francophone : VF", () => {
    expect(evaluate({ ...base, language: null, audioLanguages: [] }, 'fr')).toMatchObject({ ok: true, language: 'VF' });
  });
  test('audio étranger + sous-titres FR manuels : VOSTFR', () => {
    expect(evaluate({ ...base, language: 'en', audioLanguages: ['en'], manualSubtitles: ['en', 'fr-FR'] }, 'fr'))
      .toEqual({ ok: true, language: 'VOSTFR', flags: [] });
  });
  test('audio étranger sans sous-titres FR : VOSTFR incrusté probable, signalé', () => {
    expect(evaluate({ ...base, language: 'en', audioLanguages: ['en'] }, 'fr'))
      .toEqual({ ok: true, language: 'VOSTFR-incruste', flags: ['vostfr-incruste-probable'] });
  });
  test('les sous-titres automatiques ne comptent jamais (absents de manualSubtitles)', () => {
    expect(evaluate({ ...base, language: 'de', audioLanguages: ['de'], manualSubtitles: [] }, 'fr'))
      .toMatchObject({ language: 'VOSTFR-incruste' });
  });
});

describe('titleSkipReason (pré-tri par titre)', () => {
  const rules: TitleRules = {
    global: ['\\bbande[- ]annonce\\b'],
    channels: { UCHGFbA0KWBgf6gMbyUCZeCQ: ["Lundi C'est Politique"] },
  };
  test('règle de chaîne, insensible à la casse', () => {
    expect(titleSkipReason('Invité | LCP, LUNDI C\'EST POLITIQUE', 'UCHGFbA0KWBgf6gMbyUCZeCQ', rules))
      .toBe("Lundi C'est Politique");
  });
  test('la règle d\'une chaîne ne s\'applique pas aux autres', () => {
    expect(titleSkipReason("Lundi c'est politique", 'UCwI-JbGNsojunnHbFAc0M4Q', rules)).toBeNull();
  });
  test('règle globale', () => {
    expect(titleSkipReason('Bande-annonce du film', 'UCwI-JbGNsojunnHbFAc0M4Q', rules)).toBe('\\bbande[- ]annonce\\b');
  });
  test('titre normal : rien', () => {
    expect(titleSkipReason('Fentanyl, la drogue qui menace le monde', 'UCwI-JbGNsojunnHbFAc0M4Q', rules)).toBeNull();
  });
});

describe('throttle (sécurité anti-blocage)', () => {
  test('détecte 429 et la page anti-bot', () => {
    expect(isBlocked('WARNING: HTTP Error 429: Too Many Requests')).toBe(true);
    expect(isBlocked("ERROR: Sign in to confirm you're not a bot")).toBe(true);
    expect(isBlocked('ERROR: Video unavailable')).toBe(false);
  });
  test('cooldown : bloqué jusqu\'à la date enregistrée, puis libre', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const until = blockedUntil(now, 6);
    expect(until).toBe('2026-12-08T16:00:00.000Z');
    expect(cooldownRemainingMs({ blockedUntil: until }, now)).toBe(6 * 3600_000);
    expect(cooldownRemainingMs({ blockedUntil: until }, new Date('2026-12-08T16:00:01Z'))).toBe(0);
    expect(cooldownRemainingMs({}, now)).toBe(0);
  });
  test('pause aléatoire bornée', () => {
    expect(pauseMs(15, 25, () => 0)).toBe(15_000);
    expect(pauseMs(15, 25, () => 0.999999)).toBeLessThanOrEqual(25_000);
  });
});

describe('pickCandidates (file de récupération)', () => {
  const v = (id: string, channelId: string, duration: number | null = 3000, title = 'Doc ' + id): ListedVideo =>
    ({ id, channelId, title, duration });
  const listing = [v('a1', 'A'), v('a2', 'A'), v('a3', 'A'), v('b1', 'B'), v('c1', 'C', 1200), v('b2', 'B', null)];
  const noRules: TitleRules = { global: [], channels: {} };

  test('round-robin entre chaînes, garde ≥ 40 min, plafonné', () => {
    const r = pickCandidates(listing, { known: new Set(), rules: noRules, max: 3 });
    expect(r.picked.map((x) => x.id)).toEqual(['a1', 'b1', 'a2']);
  });
  test('ignore le déjà connu (catalogue, décisions, détails en cache)', () => {
    const r = pickCandidates(listing, { known: new Set(['a1', 'b1']), rules: noRules, max: 10 });
    expect(r.picked.map((x) => x.id)).toEqual(['a2', 'a3']);
  });
  test('écarte par titre et le rapporte', () => {
    const rules: TitleRules = { global: ['^Doc a2$'], channels: {} };
    const r = pickCandidates(listing, { known: new Set(), rules, max: 10 });
    expect(r.picked.map((x) => x.id)).toEqual(['a1', 'b1', 'a3']);
    expect(r.skippedByTitle).toEqual([{ video: listing[1], reason: '^Doc a2$' }]);
  });
});


describe('countRequests (journal verbeux de yt-dlp)', () => {
  test('compte chaque téléchargement réseau, ignore le reste', () => {
    const log = [
      '[debug] Command-line config: [...]',
      '[youtube] Extracting URL: https://www.youtube.com/watch?v=leTEsIg2Yf4',
      '[youtube] leTEsIg2Yf4: Downloading webpage',
      '[youtube] leTEsIg2Yf4: Downloading tv client config',
      '[youtube] leTEsIg2Yf4: Downloading tv player API JSON',
      '[youtube] leTEsIg2Yf4: Downloading m3u8 information',
      '[info] leTEsIg2Yf4: Downloading 1 format(s): 137+140',
      'WARNING: [youtube] No supported JavaScript runtime could be found.',
    ].join('\n');
    expect(countRequests(log)).toBe(4);
  });
});

describe('evaluate (champs issus de l’API officielle)', () => {
  test('vidéo non intégrable : rejetée, le site l’intègre en iframe', () => {
    expect(evaluate({ ...base, embeddable: false }, 'fr')).toEqual({ ok: false, reason: 'non intégrable' });
  });
  test('bloquée en France : rejetée', () => {
    expect(evaluate({ ...base, blockedInFrance: true }, 'fr')).toEqual({ ok: false, reason: 'bloquée en France' });
  });
  test('hauteur inconnue : « hd » passe, « sd » est rejeté', () => {
    expect(evaluate({ ...base, maxHeight: null, definition: 'hd' }, 'fr').ok).toBe(true);
    expect(evaluate({ ...base, maxHeight: null, definition: 'sd' }, 'fr')).toEqual({ ok: false, reason: 'SD (< 720p)' });
  });
  test('ancien direct ou première : gardé mais signalé', () => {
    expect(evaluate({ ...base, liveStatus: 'was_live_or_premiere' }, 'fr'))
      .toEqual({ ok: true, language: 'VF', flags: ['ancien-direct-ou-premiere'] });
  });
  test('audio étranger, sous-titres inconnus : VOSTFR à vérifier', () => {
    expect(evaluate({ ...base, language: 'en', audioLanguages: ['en'], manualSubtitles: null }, 'fr'))
      .toEqual({ ok: true, language: 'VOSTFR', flags: ['sous-titres-a-verifier'] });
  });
});
