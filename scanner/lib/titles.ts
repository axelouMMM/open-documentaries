// Pré-tri par titre : écarte les formats qui ne sont jamais des documentaires
// (débats, interviews, magazines…) AVANT toute requête de détails.

export interface TitleRules {
  /** Expressions régulières appliquées à toutes les chaînes. */
  global: string[];
  /** Expressions régulières par identifiant de chaîne. */
  channels: Record<string, string[]>;
}

const cache = new Map<string, RegExp>();
const re = (src: string) => {
  let r = cache.get(src);
  if (!r) cache.set(src, (r = new RegExp(src, 'iu')));
  return r;
};

/** Renvoie le motif qui a déclenché l'exclusion, ou null. */
export function titleSkipReason(title: string, channelId: string, rules: TitleRules): string | null {
  for (const src of [...(rules.channels[channelId] ?? []), ...rules.global]) {
    if (re(src).test(title)) return src;
  }
  return null;
}
