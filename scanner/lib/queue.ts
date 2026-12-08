// Choix des vidéos dont on récupère les détails : uniquement l'inconnu,
// assez long, non exclu par titre, réparti équitablement entre chaînes.
import { MIN_DURATION_SEC } from './criteria';
import { titleSkipReason, type TitleRules } from './titles';

export interface ListedVideo {
  id: string;
  channelId: string;
  title: string;
  duration: number | null;
}

export interface PickOptions {
  /** Identifiants déjà connus : catalogue, décisions enregistrées, détails en cache. */
  known: Set<string>;
  rules: TitleRules;
  max: number;
}

export function pickCandidates(listing: ListedVideo[], opts: PickOptions) {
  const skippedByTitle: { video: ListedVideo; reason: string }[] = [];
  const byChannel = new Map<string, ListedVideo[]>();
  for (const v of listing) {
    if (opts.known.has(v.id) || (v.duration ?? 0) < MIN_DURATION_SEC) continue;
    const reason = titleSkipReason(v.title, v.channelId, opts.rules);
    if (reason) {
      skippedByTitle.push({ video: v, reason });
      continue;
    }
    const q = byChannel.get(v.channelId) ?? [];
    q.push(v);
    byChannel.set(v.channelId, q);
  }
  const queues = [...byChannel.values()];
  const picked: ListedVideo[] = [];
  for (let i = 0; picked.length < opts.max && queues.some((q) => i < q.length); i++) {
    for (const q of queues) {
      if (i < q.length && picked.length < opts.max) picked.push(q[i]);
    }
  }
  return { picked, skippedByTitle };
}
