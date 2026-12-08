import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  SLUG_RE,
  categoryNodeSchema,
  changelogEntrySchema,
  channelSchema,
  workSchema,
  type CategoryNode,
  type ChangelogEntry,
  type Channel,
  type Work,
} from './schema';

export type Catalog = {
  works: Work[];
  channels: Channel[];
  tree: CategoryNode[];
  changelog: ChangelogEntry[];
};

export class CatalogError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`Données du catalogue invalides :\n- ${problems.join('\n- ')}`);
    this.name = 'CatalogError';
    this.problems = problems;
  }
}

export function dataDir(): string {
  return process.env.OD_DATA_DIR ?? 'data';
}

const cache = new Map<string, Catalog>();

function formatIssues(file: string, error: z.ZodError): string[] {
  return error.issues.map((i) => `${file} › ${i.path.join('.') || '(racine)'} : ${i.message}`);
}

function readYaml(file: string, problems: string[]): unknown {
  try {
    return parse(readFileSync(file, 'utf8'));
  } catch (e) {
    problems.push(`${file} : YAML illisible (${(e as Error).message})`);
    return undefined;
  }
}

function parseList<T>(file: string, schema: z.ZodType<T, unknown>, problems: string[]): T[] {
  if (!existsSync(file)) {
    problems.push(`${file} : fichier manquant`);
    return [];
  }
  const raw = readYaml(file, problems) ?? [];
  const result = z.array(schema).safeParse(raw);
  if (!result.success) {
    problems.push(...formatIssues(file, result.error));
    return [];
  }
  return result.data;
}

export function loadCatalog(dir: string = dataDir()): Catalog {
  const memo = process.env.NODE_ENV === 'production';
  const hit = memo ? cache.get(dir) : undefined;
  if (hit) return hit;

  const problems: string[] = [];
  const tree = parseList(join(dir, 'categories.yaml'), categoryNodeSchema, problems);
  const channels = parseList(join(dir, 'channels.yaml'), channelSchema, problems);
  const changelog = parseList(join(dir, 'changelog.yaml'), changelogEntrySchema, problems);

  const works: Work[] = [];
  const worksDir = join(dir, 'works');
  const files = existsSync(worksDir)
    ? readdirSync(worksDir).filter((f) => f.endsWith('.yaml')).sort()
    : [];
  for (const f of files) {
    const file = join(worksDir, f);
    const slug = f.slice(0, -'.yaml'.length);
    if (!SLUG_RE.test(slug)) {
      problems.push(`${file} : nom de fichier « ${slug} » invalide (minuscules, chiffres et tirets)`);
      continue;
    }
    const result = workSchema.safeParse(readYaml(file, problems));
    if (!result.success) {
      problems.push(...formatIssues(file, result.error));
      continue;
    }
    works.push({ ...result.data, slug });
  }

  const catalog: Catalog = { works, channels, tree, changelog };
  problems.push(...validateCatalog(catalog));
  if (problems.length > 0) throw new CatalogError(problems);

  if (memo) cache.set(dir, catalog);
  return catalog;
}

function collectSlugs(nodes: CategoryNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    out.push(n.slug);
    collectSlugs(n.children, out);
  }
  return out;
}

export function validateCatalog(c: Catalog): string[] {
  const problems: string[] = [];

  const slugs = collectSlugs(c.tree);
  const categorySet = new Set<string>();
  for (const s of slugs) {
    if (categorySet.has(s)) problems.push(`categories.yaml : slug de catégorie dupliqué « ${s} »`);
    categorySet.add(s);
  }

  const channelSet = new Set(c.channels.map((ch) => ch.id));
  const workSet = new Set<string>();
  const videoOwner = new Map<string, string>();
  for (const w of c.works) {
    workSet.add(w.slug);
    for (const v of w.versions) {
      for (const vid of v.videos) {
        const owner = videoOwner.get(vid.id);
        if (owner !== undefined) {
          problems.push(
            owner === w.slug
              ? `works/${w.slug}.yaml : vidéo « ${vid.id} » listée plusieurs fois`
              : `works/${w.slug}.yaml : vidéo « ${vid.id} » déjà présente dans works/${owner}.yaml`,
          );
        } else videoOwner.set(vid.id, w.slug);
      }
    }
    for (const cat of w.categories) {
      if (!categorySet.has(cat)) problems.push(`works/${w.slug}.yaml : catégorie inconnue « ${cat} »`);
    }
    for (const v of w.versions) {
      if (!channelSet.has(v.channel)) {
        problems.push(`works/${w.slug}.yaml : chaîne inconnue « ${v.channel} » (absente de channels.yaml)`);
      }
    }
  }

  for (const entry of c.changelog) {
    for (const s of entry.works) {
      if (!workSet.has(s)) problems.push(`changelog.yaml : œuvre inconnue « ${s} »`);
    }
  }
  return problems;
}
