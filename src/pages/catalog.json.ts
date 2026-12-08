import type { APIRoute } from 'astro';
import { loadCatalog } from '../lib/data';
import { buildIndex } from '../lib/index-build';

/** Compact index of every visible work, filtered client-side. */
export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildIndex(loadCatalog())), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
