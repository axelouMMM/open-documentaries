// Critères objectifs d'entrée au catalogue. Le jugement « est-ce un vrai
// documentaire ? » reste humain (Claude + mainteneur) : ici, seulement le mesurable.

export interface VideoDetails {
  id: string;
  channelId: string;
  title: string;
  duration: number;
  maxHeight: number;
  /** Langue déclarée de la vidéo (peut manquer). */
  language: string | null;
  /** Langues des pistes audio (peut être vide). */
  audioLanguages: string[];
  /** Sous-titres ajoutés à la main. Les sous-titres automatiques n'y figurent jamais. */
  manualSubtitles: string[];
  liveStatus: string | null;
  availability: string | null;
}

export type Verdict =
  | { ok: true; language: 'VF' | 'VOSTFR' | 'VOSTFR-incruste'; flags: string[] }
  | { ok: false; reason: string };

export const MIN_DURATION_SEC = 2400;
/** 720p recadré donne parfois 718 ou 716 lignes : on tolère jusqu'à 700. */
export const MIN_HEIGHT = 700;

const isFr = (code: string | null | undefined) => /^fr\b/i.test(code ?? '');

export function evaluate(v: VideoDetails, channelLanguage: string): Verdict {
  if (v.liveStatus && v.liveStatus !== 'not_live') return { ok: false, reason: `live (${v.liveStatus})` };
  if (v.availability && v.availability !== 'public') return { ok: false, reason: v.availability };
  if (v.duration < MIN_DURATION_SEC) return { ok: false, reason: 'durée < 40 min' };
  if (v.maxHeight < MIN_HEIGHT) return { ok: false, reason: `${v.maxHeight}p` };

  if (v.audioLanguages.some(isFr)) return { ok: true, language: 'VF', flags: [] };
  if (v.audioLanguages.length === 0 && (isFr(v.language) || (v.language === null && isFr(channelLanguage)))) {
    return { ok: true, language: 'VF', flags: [] };
  }
  if (v.manualSubtitles.some(isFr)) return { ok: true, language: 'VOSTFR', flags: [] };
  return { ok: true, language: 'VOSTFR-incruste', flags: ['vostfr-incruste-probable'] };
}
