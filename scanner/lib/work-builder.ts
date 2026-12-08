// Transforme une décision de curation (WorkSpec) en fiche d'œuvre prête à écrire
// dans data/works/<slug>.yaml. Langue, durées, dates et vues viennent du scan ;
// tout est validé par le schéma du site avant écriture.
import YAML from 'yaml';
import { workSchema, type Language } from '../../src/lib/schema';
import { evaluate, type VideoDetails } from './criteria';

export interface SourceRecord extends VideoDetails {
  uploadDate: string | null;
  views: number | null;
  likes: number | null;
}

export interface VersionSpec {
  /** Identifiants des vidéos, dans l'ordre des épisodes. Toutes de la même chaîne. */
  videos: string[];
  /** Titres d'épisodes (séries). Par défaut : titre YouTube sans ses suffixes « | … ». */
  titles?: string[];
  missingEpisodes?: number[];
  /** Langue confirmée à la main (sous-titres vérifiés, incrustation constatée). */
  language?: Language;
}

export interface WorkSpec {
  slug: string;
  title: string;
  description: string;
  format?: 'unitaire' | 'serie';
  approaches: string[];
  categories: string[];
  tags?: string[];
  productionYear?: number;
  countries?: string[];
  period?: { start: number; end: number };
  zones?: string[];
  versions: VersionSpec[];
}

export interface BuildOptions {
  records: Map<string, SourceRecord>;
  channelLanguage: (channelId: string) => string;
  /** AAAA-MM-JJ */
  today: string;
}

export interface BuiltVersion {
  channel: string;
  language: Language;
  videos: { id: string; title?: string; durationSec: number }[];
  uploadedAt: string;
  views?: number;
  likes?: number;
  status: 'disponible';
  checkedAt: string;
  missingEpisodes?: number[];
}

export interface BuiltWork {
  title: string;
  description: string;
  format: 'unitaire' | 'serie';
  approaches: string[];
  categories: string[];
  tags: string[];
  productionYear?: number;
  countries: string[];
  period?: { start: number; end: number };
  zones: string[];
  addedAt: string;
  versions: BuiltVersion[];
}

const ymd = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
export const cleanEpisodeTitle = (t: string) => t.split(/\s*\|\s*/)[0].trim();

function buildVersion(v: VersionSpec, format: 'unitaire' | 'serie', opts: BuildOptions): BuiltVersion {
  const recs = v.videos.map((id) => {
    const r = opts.records.get(id);
    if (!r) throw new Error(`vidéo ${id} absente du scan`);
    return r;
  });
  const channel = recs[0].channelId;
  if (recs.some((r) => r.channelId !== channel)) throw new Error(`version ${v.videos.join(',')} : vidéos de chaînes différentes`);
  let language: Language | undefined = v.language;
  for (const r of recs) {
    const verdict = evaluate(r, opts.channelLanguage(r.channelId));
    if (!verdict.ok) throw new Error(`vidéo ${r.id} refusée par les critères : ${verdict.reason}`);
    if (!v.language) {
      if (verdict.flags.includes('sous-titres-a-verifier')) throw new Error(`vidéo ${r.id} : sous-titres-a-verifier (confirmer puis préciser language)`);
      language ??= verdict.language;
    }
  }
  const dates = recs.map((r) => r.uploadDate).filter((d): d is string => !!d).sort();
  if (dates.length === 0) throw new Error(`version ${v.videos.join(',')} : date de mise en ligne inconnue`);
  const sum = (k: 'views' | 'likes') => (recs.every((r) => r[k] !== null) ? recs.reduce((n, r) => n + (r[k] ?? 0), 0) : undefined);
  const views = sum('views');
  const likes = sum('likes');
  return {
    channel,
    language: language!,
    videos: recs.map((r, i) => ({
      id: r.id,
      ...(format === 'serie' ? { title: v.titles?.[i] ?? cleanEpisodeTitle(r.title) } : {}),
      durationSec: r.duration,
    })),
    uploadedAt: ymd(dates[0]),
    ...(views !== undefined ? { views } : {}),
    ...(likes !== undefined ? { likes } : {}),
    status: 'disponible',
    checkedAt: opts.today,
    ...(v.missingEpisodes?.length ? { missingEpisodes: v.missingEpisodes } : {}),
  };
}

export function buildWork(spec: WorkSpec, opts: BuildOptions): BuiltWork {
  const format = spec.format ?? (spec.versions.some((v) => v.videos.length > 1) ? 'serie' : 'unitaire');
  const work: BuiltWork = {
    title: spec.title,
    description: spec.description,
    format,
    approaches: spec.approaches,
    categories: spec.categories,
    tags: spec.tags ?? [],
    ...(spec.productionYear ? { productionYear: spec.productionYear } : {}),
    countries: spec.countries ?? [],
    ...(spec.period ? { period: spec.period } : {}),
    zones: spec.zones ?? [],
    addedAt: opts.today,
    versions: spec.versions.map((v) => buildVersion(v, format, opts)),
  };
  const check = workSchema.safeParse(work);
  if (!check.success) {
    throw new Error(`${spec.slug} : ${check.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')}`);
  }
  return work;
}

/** YAML lisible : tableaux de valeurs simples et petits objets sur une ligne. */
export function workToYaml(work: BuiltWork): string {
  const doc = new YAML.Document(work);
  YAML.visit(doc, {
    Seq(_, n) {
      if (n.items.every((i) => YAML.isScalar(i))) n.flow = true;
    },
    Map(_, n, path) {
      if (path.length > 4) n.flow = true;
    },
  });
  return doc.toString({ lineWidth: 0 });
}
