import type { CategoryNode, Work } from './schema';

export type FlatNode = {
  slug: string;
  label: string;
  parent: string | null;
  depth: number;
  /** slugs from the root down to this node (self included) */
  path: string[];
};

export function flattenTree(tree: CategoryNode[], lang: 'fr' = 'fr'): Map<string, FlatNode> {
  const flat = new Map<string, FlatNode>();
  const walk = (nodes: CategoryNode[], parent: FlatNode | null) => {
    for (const n of nodes) {
      const node: FlatNode = {
        slug: n.slug,
        label: n.label[lang],
        parent: parent?.slug ?? null,
        depth: parent ? parent.depth + 1 : 0,
        path: [...(parent?.path ?? []), n.slug],
      };
      flat.set(n.slug, node);
      walk(n.children, node);
    }
  };
  walk(tree, null);
  return flat;
}

export function ancestorsOf(slug: string, flat: Map<string, FlatNode>): string[] {
  return flat.get(slug)?.path.slice(0, -1) ?? [];
}

export function descendantsOf(slug: string, flat: Map<string, FlatNode>): Set<string> {
  const out = new Set<string>();
  for (const n of flat.values()) if (n.path.includes(slug)) out.add(n.slug);
  return out;
}

export function expandCategories(slugs: string[], flat: Map<string, FlatNode>): string[] {
  const out = new Set<string>();
  for (const s of slugs) {
    for (const a of ancestorsOf(s, flat)) out.add(a);
    out.add(s);
  }
  return [...out];
}

function isAvailable(w: Work): boolean {
  return w.versions.some((v) => v.status === 'disponible');
}

export function countByNode(works: Work[], flat: Map<string, FlatNode>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const slug of flat.keys()) counts.set(slug, 0);
  for (const w of works) {
    if (!isAvailable(w)) continue;
    for (const s of expandCategories(w.categories, flat)) {
      if (counts.has(s)) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
  }
  return counts;
}

export function urlPathOf(slug: string, flat: Map<string, FlatNode>): string {
  return (flat.get(slug)?.path ?? [slug]).join('/');
}
