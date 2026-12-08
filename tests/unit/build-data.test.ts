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
      expect(`${res.stdout}${res.stderr}`).toContain('categorie-inexistante');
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
      } finally {
        rmSync(res.outDir, { recursive: true, force: true });
      }
    },
  );
});
