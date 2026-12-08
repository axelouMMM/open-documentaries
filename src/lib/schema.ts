import { z } from 'zod';

export const LANGUAGES = ['VF', 'VOSTFR', 'VOSTFR-incruste'] as const;
export const APPROACHES = [
  'enquete',
  'portrait',
  'vulgarisation',
  'archives',
  'immersion',
  'docu-fiction',
] as const;
export const ZONES = [
  'afrique',
  'amerique-du-nord',
  'amerique-latine',
  'asie',
  'europe',
  'moyen-orient',
  'oceanie',
  'poles',
  'monde',
  'espace',
] as const;
export const CHANGELOG_TYPES = ['scan', 'verif', 'site'] as const;

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const slugSchema = z.string().regex(SLUG_RE, 'slug invalide (minuscules, chiffres et tirets)');

const date = z.coerce.date();
const countryCode = z.string().regex(/^[A-Z]{2}$/, 'code pays ISO à 2 lettres attendu');

export const videoSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'ID vidéo YouTube invalide'),
  title: z.string().optional(),
  durationSec: z.number().int().positive(),
});

export const versionSchema = z.object({
  channel: z.string().min(1),
  language: z.enum(LANGUAGES),
  videos: z.array(videoSchema).min(1),
  playlistId: z.string().optional(),
  uploadedAt: date,
  views: z.number().int().nonnegative().optional(),
  likes: z.number().int().nonnegative().optional(),
  status: z.enum(['disponible', 'indisponible']),
  checkedAt: date,
  missingEpisodes: z.array(z.number().int().positive()).optional(),
});

export const workSchema = z
  .object({
    title: z.string().min(1),
    description: z.string().max(400),
    format: z.enum(['unitaire', 'serie']),
    approaches: z.array(z.enum(APPROACHES)).min(1),
    categories: z.array(slugSchema).min(1),
    tags: z
      .array(
        z
          .union([z.string(), z.number()])
          .transform(String)
          .pipe(z.string().regex(/^[^,]+$/, 'un tag ne peut pas contenir de virgule')),
      )
      .default([]),
    productionYear: z.number().int().min(1890).max(2100).optional(),
    countries: z.array(countryCode).default([]),
    period: z
      .object({ start: z.number().int(), end: z.number().int() })
      .refine((p) => p.start <= p.end, 'period.start doit être ≤ period.end')
      .optional(),
    zones: z.array(z.enum(ZONES)).default([]),
    addedAt: date,
    versions: z.array(versionSchema).min(1),
  })
  .superRefine((w, ctx) => {
    if (w.format !== 'unitaire') return;
    w.versions.forEach((v, i) => {
      if (v.videos.length !== 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['versions', i, 'videos'],
          message: 'un documentaire unitaire doit avoir exactement 1 vidéo par version',
        });
      }
    });
  });

export const channelSchema = z.object({
  id: z.string().regex(/^UC[A-Za-z0-9_-]{22}$/, 'ID de chaîne YouTube invalide'),
  name: z.string().min(1),
  handle: z.string().optional(),
  country: countryCode,
  language: z.string().regex(/^[a-z]{2}$/, 'code langue ISO 639-1 attendu'),
  notes: z.string().optional(),
});

export type CategoryNode = { slug: string; label: { fr: string }; children: CategoryNode[] };

export const categoryNodeSchema: z.ZodType<CategoryNode, unknown> = z.lazy(() =>
  z.object({
    slug: slugSchema,
    label: z.object({ fr: z.string().min(1) }).strict(),
    children: z.array(categoryNodeSchema).default([]),
  }),
);

export const changelogEntrySchema = z.object({
  date,
  type: z.enum(CHANGELOG_TYPES),
  text: z.string().min(1),
  works: z.array(slugSchema).default([]),
});

export type Video = z.infer<typeof videoSchema>;
export type Version = z.infer<typeof versionSchema>;
export type Channel = z.infer<typeof channelSchema>;
export type ChangelogEntry = z.infer<typeof changelogEntrySchema>;
export type Work = z.infer<typeof workSchema> & { slug: string };
export type Language = (typeof LANGUAGES)[number];
export type Approach = (typeof APPROACHES)[number];
export type Zone = (typeof ZONES)[number];
