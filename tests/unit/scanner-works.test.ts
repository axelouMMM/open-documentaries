import { describe, expect, test } from 'vitest';
import YAML from 'yaml';
import { buildWork, workToYaml, type SourceRecord, type WorkSpec } from '../../scanner/lib/work-builder';

const rec = (id: string, over: Partial<SourceRecord> = {}): SourceRecord => ({
  id, channelId: 'UCwI-JbGNsojunnHbFAc0M4Q', title: `Titre ${id} | ARTE`, duration: 3000, maxHeight: null,
  definition: 'hd', language: 'fr', audioLanguages: ['fr'], manualSubtitles: [], liveStatus: 'not_live',
  availability: 'public', embeddable: true, uploadDate: '20261207', views: 100, likes: 5, ...over,
});
const records = new Map([
  ['AAAAAAAAAA1', rec('AAAAAAAAAA1')],
  ['AAAAAAAAAA2', rec('AAAAAAAAAA2', { uploadDate: '20261201', views: 50, likes: null })],
  ['AAAAAAAAAA3', rec('AAAAAAAAAA3', { definition: 'sd' })],
  ['AAAAAAAAAA4', rec('AAAAAAAAAA4', { audioLanguages: ['en'], language: 'en', manualSubtitles: null })],
  ['BBBBBBBBBB1', rec('BBBBBBBBBB1', { channelId: 'UCXV7LUI7G1MaKRN18yQ5y7Q' })],
]);
const base: WorkSpec = {
  slug: 'un-doc-2026', title: 'Un doc', description: 'Une description.', approaches: ['enquete'],
  categories: ['histoire'], versions: [{ videos: ['AAAAAAAAAA1'] }],
};
const opts = { records, channelLanguage: () => 'fr', today: '2026-12-08' };

describe('buildWork', () => {
  test('unitaire VF : langue, durée, dates et vues viennent du scan', () => {
    const w = buildWork(base, opts);
    expect(w).toMatchObject({
      title: 'Un doc', format: 'unitaire', addedAt: '2026-12-08', tags: [], countries: [], zones: [],
      versions: [{ channel: 'UCwI-JbGNsojunnHbFAc0M4Q', language: 'VF', videos: [{ id: 'AAAAAAAAAA1', durationSec: 3000 }],
        uploadedAt: '2026-12-07', views: 100, likes: 5, status: 'disponible', checkedAt: '2026-12-08' }],
    });
  });

  test('série : format déduit, titres d’épisodes nettoyés, date la plus ancienne, vues additionnées', () => {
    const w = buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA1', 'AAAAAAAAAA2'], missingEpisodes: [3] }] }, opts);
    expect(w.format).toBe('serie');
    expect(w.versions[0]).toMatchObject({
      videos: [{ id: 'AAAAAAAAAA1', title: 'Titre AAAAAAAAAA1' }, { id: 'AAAAAAAAAA2', title: 'Titre AAAAAAAAAA2' }],
      uploadedAt: '2026-12-01', views: 150, missingEpisodes: [3],
    });
    expect(w.versions[0]).not.toHaveProperty('likes');
  });

  test('titres d’épisodes fournis explicitement', () => {
    const w = buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA1', 'AAAAAAAAAA2'], titles: ['Un', 'Deux'] }] }, opts);
    expect(w.versions[0].videos.map((v) => v.title)).toEqual(['Un', 'Deux']);
  });

  test('plusieurs versions (doublon sur deux chaînes) : une version par chaîne', () => {
    const w = buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA1'] }, { videos: ['BBBBBBBBBB1'] }] }, opts);
    expect(w.versions.map((v) => v.channel)).toEqual(['UCwI-JbGNsojunnHbFAc0M4Q', 'UCXV7LUI7G1MaKRN18yQ5y7Q']);
  });

  test('refuse une vidéo qui ne passe pas les critères', () => {
    expect(() => buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA3'] }] }, opts)).toThrow(/AAAAAAAAAA3.*SD/);
  });

  test('refuse des sous-titres non vérifiés, sauf langue confirmée explicitement', () => {
    expect(() => buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA4'] }] }, opts)).toThrow(/sous-titres-a-verifier/);
    expect(buildWork({ ...base, versions: [{ videos: ['AAAAAAAAAA4'], language: 'VOSTFR' }] }, opts).versions[0].language).toBe('VOSTFR');
  });

  test('refuse une vidéo absente du scan', () => {
    expect(() => buildWork({ ...base, versions: [{ videos: ['ZZZZZZZZZZZ'] }] }, opts)).toThrow(/ZZZZZZZZZZZ/);
  });

  test('refuse ce que le schéma du site refuse (description > 400 caractères)', () => {
    expect(() => buildWork({ ...base, description: 'x'.repeat(401) }, opts)).toThrow(/description/);
  });

  test('YAML relisible, tableaux courts sur une ligne', () => {
    const y = workToYaml(buildWork({ ...base, tags: ['a', 'b'] }, opts));
    expect(y).toContain('tags: [ a, b ]');
    expect(YAML.parse(y).versions[0].videos[0].id).toBe('AAAAAAAAAA1');
  });
});
