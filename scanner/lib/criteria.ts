// Critères objectifs d'entrée au catalogue. Le jugement « est-ce un vrai
// documentaire ? » reste humain (Claude + mainteneur) : ici, seulement le mesurable.

export interface VideoDetails {
  id: string;
  channelId: string;
  title: string;
  duration: number;
  /** Hauteur max en pixels (yt-dlp). null si inconnue (API : seulement hd/sd). */
  maxHeight: number | null;
  /** API officielle : « hd » ou « sd ». */
  definition?: 'hd' | 'sd' | null;
  /** Langue déclarée de la vidéo (peut manquer). */
  language: string | null;
  /** Langues des pistes audio (peut être vide). */
  audioLanguages: string[];
  /**
   * Sous-titres ajoutés à la main. Les sous-titres automatiques n'y figurent jamais.
   * null = des sous-titres existent mais on ne sait pas lesquels (API) : à vérifier.
   */
  manualSubtitles: string[] | null;
  /** not_live | is_live | is_upcoming | was_live | post_live | was_live_or_premiere */
  liveStatus: string | null;
  availability: string | null;
  /** false = lecture impossible dans un lecteur intégré, donc sur le site. */
  embeddable?: boolean | null;
  blockedInFrance?: boolean;
}

export type Verdict =
  | { ok: true; language: 'VF' | 'VOSTFR' | 'VOSTFR-incruste'; flags: string[] }
  | { ok: false; reason: string };

export const MIN_DURATION_SEC = 2400;
/** 720p recadré donne parfois 718 ou 716 lignes : on tolère jusqu'à 700. */
export const MIN_HEIGHT = 700;

const isFr = (code: string | null | undefined) => /^fr\b/i.test(code ?? '');
/** Une « première » (diffusion programmée d'un film déjà monté) ressemble à un ancien direct. */
const PAST_LIVE = new Set(['was_live', 'post_live', 'was_live_or_premiere']);

export function evaluate(v: VideoDetails, channelLanguage: string): Verdict {
  const flags: string[] = [];
  if (v.liveStatus && PAST_LIVE.has(v.liveStatus)) flags.push('ancien-direct-ou-premiere');
  else if (v.liveStatus && v.liveStatus !== 'not_live') return { ok: false, reason: `live (${v.liveStatus})` };
  if (v.availability && v.availability !== 'public') return { ok: false, reason: v.availability };
  if (v.embeddable === false) return { ok: false, reason: 'non intégrable' };
  if (v.blockedInFrance) return { ok: false, reason: 'bloquée en France' };
  if (v.duration < MIN_DURATION_SEC) return { ok: false, reason: 'durée < 40 min' };
  if (v.maxHeight !== null) {
    if (v.maxHeight < MIN_HEIGHT) return { ok: false, reason: `${v.maxHeight}p` };
  } else if (v.definition !== 'hd') {
    return { ok: false, reason: 'SD (< 720p)' };
  }

  if (v.audioLanguages.some(isFr)) return { ok: true, language: 'VF', flags };
  if (v.audioLanguages.length === 0 && (isFr(v.language) || (v.language === null && isFr(channelLanguage)))) {
    return { ok: true, language: 'VF', flags };
  }
  if (v.manualSubtitles === null) return { ok: true, language: 'VOSTFR', flags: [...flags, 'sous-titres-a-verifier'] };
  if (v.manualSubtitles.some(isFr)) return { ok: true, language: 'VOSTFR', flags };
  return { ok: true, language: 'VOSTFR-incruste', flags: [...flags, 'vostfr-incruste-probable'] };
}
