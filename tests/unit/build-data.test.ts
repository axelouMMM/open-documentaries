import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

function build(dataDir: string) {
  const outDir = mkdtempSync(join(tmpdir(), 'od-build-'));
  const res = spawnSync('npx', ['astro', 'build', '--outDir', outDir], {
    env: { ...process.env, OD_DATA_DIR: dataDir, NODE_ENV: 'production' },
    encoding: 'utf8',
    shell: true,
  });
  return { ...res, outDir };
}

describe('astro build and catalogue data', () => {
  test(
    'fails with an explicit message when data is invalid',
    { timeout: 180_000 },
    () => {
      const res = build('tests/fixtures/invalid/categorie-inexistante');
      rmSync(res.outDir, { recursive: true, force: true });
      expect(res.status).not.toBe(0);
      expect(`${res.stdout}${res.stderr}`).toContain('catégorie inconnue « categorie-inexistante »');
    },
  );

  test(
    'succeeds with an empty catalogue and publishes an empty index',
    { timeout: 180_000 },
    () => {
      const res = build('tests/fixtures/empty');
      try {
        expect(res.status, res.stderr).toBe(0);
        expect(JSON.parse(readFileSync(join(res.outDir, 'catalog.json'), 'utf8'))).toEqual([]);
        expect(readFileSync(join(res.outDir, 'index.html'), 'utf8')).toContain('Aucun documentaire pour l’instant.');
      } finally {
        rmSync(res.outDir, { recursive: true, force: true });
      }
    },
  );

  test(
    'publishes a sitemap listing every documentary and category page',
    { timeout: 180_000 },
    () => {
      const res = build('tests/fixtures/data');
      try {
        expect(res.status, res.stderr).toBe(0);
        const sitemap = readFileSync(join(res.outDir, 'sitemap-0.xml'), 'utf8');
        expect(sitemap).toContain('/open-documentaries/doc/stalingrad-la-bataille-2019/');
        expect(sitemap).toContain('/open-documentaries/c/histoire/guerre/');
        expect(readFileSync(join(res.outDir, 'index.html'), 'utf8')).toContain('sitemap-index.xml');
      } finally {
        rmSync(res.outDir, { recursive: true, force: true });
      }
    },
  );
});
