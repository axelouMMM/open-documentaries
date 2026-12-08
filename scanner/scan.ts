// Scanner open-documentaries. Usage : npm run scan -- <commande> [options]
// Voir scanner/README.md pour le déroulé complet et les règles de sécurité.
// Source principale : l'API officielle YouTube (clé gratuite dans .env, 50 vidéos par
// requête). Sans clé : yt-dlp, utilisé avec parcimonie. Jamais de cookies.
import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import YAML from 'yaml';
import { dataDir, loadCatalog } from '../src/lib/data';
import { evaluate, type VideoDetails } from './lib/criteria';
import { pickCandidates, type ListedVideo } from './lib/queue';
import { blockedUntil, cooldownRemainingMs, isBlocked, pauseMs, type BlockState } from './lib/throttle';
import { titleSkipReason, type TitleRules } from './lib/titles';
import { countRequests } from './lib/ytdlp-log';
import { ApiError, YouTubeApi } from './lib/youtube-api';
import { buildWork, workToYaml, type BuiltWork, type WorkSpec } from './lib/work-builder';
import { flattenTree } from '../src/lib/categories';

const ROOT = join(import.meta.dirname, '..');
const STATE = join(ROOT, 'scanner/state'); // versionné : décisions et blocage
const OUT = join(ROOT, 'scanner/out'); // cache local, non versionné
const F = {
  seen: join(STATE, 'seen.json'),
  throttle: join(STATE, 'throttle.json'),
  listing: join(OUT, 'listing.json'),
  details: join(OUT, 'details.jsonl'),
  log: join(OUT, 'scan.log'),
  thumbs: join(OUT, 'thumbs.json'),
};

interface Config {
  pacing: { detailsPauseSec: [number, number]; listPauseSec: [number, number]; maxDetailsPerRun: number; cooldownHours: number };
  ytdlp: { listArgs: string[]; detailsExtractorArgs: string; probeVariants: Record<string, string> };
  titles: TitleRules;
}
type SeenStatus = 'hors-sujet' | 'doute' | 'attente';
interface SeenEntry { s: SeenStatus; r: string; t: string; c: string; d: string }
interface ThrottleState extends BlockState { lastDetailsRunEnd?: string; api?: BlockState }
interface Listing { channels: Record<string, { listedAt: string; videos: ListedVideo[] }> }
interface DetailsRecord extends VideoDetails {
  fetchedAt: string; views: number | null; likes: number | null; uploadDate: string | null;
  description: string; chapters: number; error?: string; requests?: number;
}

const readJson = <T>(f: string, fallback: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : fallback);
const writeJson = (f: string, v: unknown) => writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
mkdirSync(OUT, { recursive: true });
mkdirSync(STATE, { recursive: true });

// Clé d'API dans .env à la racine (jamais versionné) : YOUTUBE_API_KEY=…
const ENV_FILE = join(ROOT, '.env');
if (existsSync(ENV_FILE)) {
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const API_KEY = process.env.YOUTUBE_API_KEY || '';

function log(msg: string) {
  const line = `[${new Date().toISOString().slice(0, 19).replace('T', ' ')}] ${msg}`;
  console.log(line);
  appendFileSync(F.log, line + '\n');
}

const config = YAML.parse(readFileSync(join(ROOT, 'scanner/config.yaml'), 'utf8')) as Config;
const catalog = loadCatalog(dataDir());
const channels = catalog.channels;
const channelName = (id: string) => channels.find((c) => c.id === id)?.name ?? id;

function ytdlpPath(): string {
  if (process.env.YTDLP) return process.env.YTDLP;
  const winget = join(process.env.LOCALAPPDATA ?? '', 'Microsoft/WinGet/Packages/yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe/yt-dlp.exe');
  return existsSync(winget) ? winget : 'yt-dlp';
}

interface YtResult { ok: boolean; stdout: string; stderr: string; requests: number }
function ytdlp(args: string[], timeoutMs = 180_000): Promise<YtResult> {
  return new Promise((resolve) => {
    execFile(ytdlpPath(), ['-v', ...args],
      { env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, maxBuffer: 256 * 1024 * 1024, timeout: timeoutMs },
      (err, stdout, stderr) => {
        const raw = String(stderr);
        resolve({
          ok: !err, stdout: String(stdout), requests: countRequests(raw),
          stderr: raw.split('\n').filter((l) => l && !l.startsWith('[debug]') && !l.includes('JavaScript runtime')).join('\n'),
        });
      });
  });
}

/** Arguments d’extraction d’une vidéo (voir config.yaml : 3 requêtes mesurées). */
const detailsArgs = (id: string, extractorArgs = config.ytdlp.detailsExtractorArgs) =>
  ['-j', '--skip-download', '--no-playlist', '--extractor-args', extractorArgs, `https://www.youtube.com/watch?v=${id}`];

/** « scrape » : blocage d'IP côté yt-dlp. « api » : quota de l'API, indépendant. */
type BlockKind = 'scrape' | 'api';

/** Refuse de démarrer pendant une pause. Renvoie false si bloqué. */
function guard(kind: BlockKind = 'scrape'): boolean {
  const all = readJson<ThrottleState>(F.throttle, {});
  const t: BlockState = kind === 'api' ? (all.api ?? {}) : all;
  const left = cooldownRemainingMs(t, new Date());
  if (left > 0) {
    log(`REFUS (${kind}) : ${t.reason ?? '429'}. Reprise possible après ${t.blockedUntil} (dans ${Math.ceil(left / 60_000)} min).`);
    return false;
  }
  return true;
}

function trip(reason: string, hours = config.pacing.cooldownHours, kind: BlockKind = 'scrape') {
  const t = readJson<ThrottleState>(F.throttle, {});
  const block = { blockedUntil: blockedUntil(new Date(), hours), reason };
  writeJson(F.throttle, kind === 'api' ? { ...t, api: block } : { ...t, ...block });
  log(`COUPE-CIRCUIT (${kind}) : ${reason}. Arrêt immédiat, reprise dans ${hours.toFixed(1)} h.`);
}

/** Heures jusqu'à la remise à zéro du quota de l'API (minuit heure du Pacifique ≤ 09:00 UTC). */
function hoursUntilQuotaReset(now = new Date()): number {
  const next = new Date(now);
  next.setUTCHours(9, 0, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return (next.getTime() - now.getTime()) / 3600_000;
}

/** Fiches en cache ; pour un même identifiant, la plus récente l'emporte. */
function readDetails(): DetailsRecord[] {
  if (!existsSync(F.details)) return [];
  const byId = new Map<string, DetailsRecord>();
  for (const l of readFileSync(F.details, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l) as DetailsRecord;
    byId.set(r.id, r);
  }
  return [...byId.values()];
}

function knownIds(): Set<string> {
  const ids = new Set<string>();
  for (const w of catalog.works) for (const v of w.versions) for (const vid of v.videos) ids.add(vid.id);
  for (const id of Object.keys(readJson<Record<string, SeenEntry>>(F.seen, {}))) ids.add(id);
  for (const r of readDetails()) ids.add(r.id);
  return ids;
}

function allListed(): ListedVideo[] {
  const listing = readJson<Listing>(F.listing, { channels: {} });
  return Object.values(listing.channels).flatMap((c) => c.videos);
}

interface YtFormat { height?: number; acodec?: string; language?: string }
function toRecord(j: Record<string, any>, requests: number): DetailsRecord {
  const fm: YtFormat[] = j.formats ?? [];
  return {
    id: j.id, channelId: j.channel_id, title: j.title, duration: j.duration ?? 0,
    maxHeight: Math.max(0, ...fm.map((f) => f.height ?? 0)), language: j.language ?? null,
    audioLanguages: [...new Set(fm.filter((f) => f.acodec && f.acodec !== 'none').map((f) => f.language).filter((l): l is string => !!l))],
    manualSubtitles: Object.keys(j.subtitles ?? {}).filter((k) => k !== 'live_chat'),
    liveStatus: j.live_status ?? null, availability: j.availability ?? null, embeddable: j.playable_in_embed ?? null,
    fetchedAt: new Date().toISOString(), views: j.view_count ?? null, likes: j.like_count ?? null,
    uploadDate: j.upload_date ?? null, description: String(j.description ?? '').slice(0, 1500),
    chapters: (j.chapters ?? []).length, requests,
  };
}

function errorRecord(v: ListedVideo, error: string): DetailsRecord {
  return { id: v.id, channelId: v.channelId, title: v.title, duration: v.duration ?? 0, maxHeight: 0, language: null,
    audioLanguages: [], manualSubtitles: [], liveStatus: null, availability: null, fetchedAt: new Date().toISOString(),
    views: null, likes: null, uploadDate: null, description: '', chapters: 0, error };
}

// ---------------------------------------------------------------- commandes

/**
 * Voie rapide : API officielle. Liste + détails en une passe, 50 vidéos par requête
 * (1 unité de quota chacune). Seules les vidéos inconnues sont détaillées.
 */
async function listViaApi(targets: typeof channels, depth: number, listing: Listing) {
  const api = new YouTubeApi(API_KEY);
  const known = knownIds();
  let added = 0;
  try {
    for (const c of targets) {
      const ids = await api.listUploads(c.id, depth);
      const fresh = ids.filter((id) => !known.has(id));
      const recs = await api.videos(fresh);
      for (const r of recs) {
        appendFileSync(F.details, JSON.stringify(r) + '\n');
        known.add(r.id);
      }
      added += recs.length;
      const merged = new Map((listing.channels[c.id]?.videos ?? []).map((v) => [v.id, v]));
      for (const r of recs) merged.set(r.id, { id: r.id, channelId: c.id, title: r.title, duration: r.duration });
      listing.channels[c.id] = { listedAt: new Date().toISOString(), videos: [...merged.values()] };
      writeJson(F.listing, listing);
      log(`API ${c.name} : ${ids.length} vidéos listées, ${recs.length} nouvelles fiches, ${recs.filter((r) => r.duration >= 2400).length} ≥ 40 min`);
    }
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (['quotaExceeded', 'dailyLimitExceeded'].includes(e.reason)) trip(`API : ${e.reason}`, hoursUntilQuotaReset(), 'api');
    else if (['rateLimitExceeded', 'userRateLimitExceeded'].includes(e.reason)) trip(`API : ${e.reason}`, 1, 'api');
    else log(`ÉCHEC API : ${e.message} (clé invalide ou API non activée ? voir scanner/README.md)`);
  } finally {
    log(`API : ${added} fiches ajoutées, ${api.unitsUsed} unités de quota utilisées (sur 10 000 / jour)`);
  }
}

/** Listing des chaînes. Avec clé : API (listing + fiches). Sans clé : yt-dlp, ≈ 1 requête pour 30 vidéos. */
async function cmdList(opts: { channel?: string; depth: number; refreshHours: number }) {
  const listing = readJson<Listing>(F.listing, { channels: {} });
  const targets = opts.channel ? channels.filter((c) => c.id === opts.channel) : channels;
  if (targets.length === 0) return log(`Chaîne inconnue : ${opts.channel}`);
  if (API_KEY) {
    if (!guard('api')) return;
    return listViaApi(targets, opts.depth, listing);
  }
  if (!guard()) return;
  log("Pas de YOUTUBE_API_KEY dans .env : listing par yt-dlp (lent, voir scanner/README.md).");
  let first = true;
  let requests = 0;
  for (const c of targets) {
    const prev = listing.channels[c.id];
    if (prev && Date.now() - new Date(prev.listedAt).getTime() < opts.refreshHours * 3600_000) continue;
    if (!first) await sleep(pauseMs(...config.pacing.listPauseSec));
    first = false;
    const r = await ytdlp([...config.ytdlp.listArgs, '--flat-playlist', '-J', '--playlist-end', String(opts.depth), `https://www.youtube.com/channel/${c.id}/videos`]);
    requests += r.requests;
    if (isBlocked(r.stderr)) return trip(`listing ${c.name}`);
    if (!r.ok) { log(`ÉCHEC listing ${c.name} : ${r.stderr.slice(0, 200)}`); continue; }
    const entries = ((JSON.parse(r.stdout) as { entries?: { id: string; title: string; duration?: number }[] }).entries ?? [])
      .map((e) => ({ id: e.id, channelId: c.id, title: e.title, duration: e.duration ?? null }));
    const merged = new Map((prev?.videos ?? []).map((v) => [v.id, v]));
    for (const e of entries) merged.set(e.id, e);
    listing.channels[c.id] = { listedAt: new Date().toISOString(), videos: [...merged.values()] };
    writeJson(F.listing, listing);
    log(`listing ${c.name} : ${entries.length} vidéos, ${entries.filter((e) => (e.duration ?? 0) >= 2400).length} ≥ 40 min (${r.requests} requêtes)`);
  }
  log(`listing terminé : ${requests} requêtes au total`);
}

/** Vidéos dont la grande miniature n'existe pas : probablement pas en HD. */
function sdProbable(): Set<string> {
  const t = readJson<Record<string, number>>(F.thumbs, {});
  return new Set(Object.entries(t).filter(([, code]) => code === 404).map(([id]) => id));
}

/** Ce qu'on ne demande plus à YouTube : déjà connu, ou miniature non HD. */
const queueKnown = () => new Set([...knownIds(), ...sdProbable()]);

/**
 * Pré-tri HD sans toucher à YouTube : la grande miniature (maxresdefault) n'est
 * générée que pour les vidéos HD. Mesuré le 8 décembre 2026 : présente pour 48/48
 * vidéos HD, absente pour une vidéo 240p. Signal « probable », confirmé ensuite par
 * « details ». Serveur d'images i.ytimg.com, distinct des serveurs qui nous bloquent.
 */
async function cmdHd() {
  const thumbs = readJson<Record<string, number>>(F.thumbs, {});
  const { picked } = pickCandidates(allListed(), { known: knownIds(), rules: config.titles, max: Infinity });
  const todo = picked.filter((v) => thumbs[v.id] === undefined);
  log(`hd : ${todo.length} miniatures à vérifier`);
  let hd = 0, sd = 0;
  for (const [i, v] of todo.entries()) {
    if (i > 0) await sleep(pauseMs(0.5, 1));
    const res = await fetch(`https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`, { method: 'HEAD' });
    if (res.status === 429) { log('hd : 429 sur le serveur d\'images, arrêt'); break; }
    thumbs[v.id] = res.status;
    if (res.status === 200) hd++; else sd++;
    if ((i + 1) % 50 === 0) writeJson(F.thumbs, thumbs);
  }
  writeJson(F.thumbs, thumbs);
  log(`hd : ${hd} HD probables, ${sd} sans grande miniature (écartées de « details »)`);
}

function cmdPending(max: number) {
  const { picked, skippedByTitle } = pickCandidates(allListed(), { known: queueKnown(), rules: config.titles, max });
  let ch = '';
  for (const v of picked.sort((a, b) => a.channelId.localeCompare(b.channelId))) {
    if (v.channelId !== ch) console.log(`\n== ${channelName((ch = v.channelId))}`);
    console.log(`${v.id} | ${Math.round((v.duration ?? 0) / 60)} min | ${v.title}`);
  }
  console.log(`\n${picked.length} à détailler, ${skippedByTitle.length} écartées par titre (config.yaml).`);
}

/**
 * Goutte-à-goutte : une vidéo toutes les 25 à 40 s (≈ 110 / h), 3 requêtes chacune,
 * jusqu'au budget de temps. Peut tourner des heures en arrière-plan.
 */
async function cmdDetails(opts: { minutes: number; max: number }) {
  if (!guard()) return;
  const max = Math.min(opts.max, config.pacing.maxDetailsPerRun);
  const { picked } = pickCandidates(allListed(), { known: queueKnown(), rules: config.titles, max });
  const deadline = Date.now() + opts.minutes * 60_000;
  log(`details : ${picked.length} vidéos au programme, ${opts.minutes} min max`);
  let n = 0;
  let requests = 0;
  try {
    for (const v of picked) {
      if (Date.now() > deadline) { log('budget de temps épuisé'); break; }
      if (n > 0) await sleep(pauseMs(...config.pacing.detailsPauseSec));
      const r = await ytdlp(detailsArgs(v.id), 120_000);
      requests += r.requests;
      if (isBlocked(r.stderr)) { trip(`details ${v.id}`); break; }
      const rec = r.ok ? toRecord(JSON.parse(r.stdout), r.requests) : errorRecord(v, r.stderr.slice(0, 300));
      appendFileSync(F.details, JSON.stringify(rec) + '\n');
      n++;
      if (rec.error) log(`erreur ${v.id} : ${rec.error.slice(0, 120)}`);
      if (n % 20 === 0) log(`… ${n} fiches, ${requests} requêtes (${(requests / n).toFixed(1)} par vidéo)`);
    }
  } finally {
    writeJson(F.throttle, { ...readJson<ThrottleState>(F.throttle, {}), lastDetailsRunEnd: new Date().toISOString() });
    log(`details : ${n} fiches, ${requests} requêtes${n ? ` (${(requests / n).toFixed(1)} par vidéo)` : ''}`);
  }
}

/**
 * Mesure, sur une vidéo, le coût de chaque variante de config.yaml et ce qu'elle
 * renvoie. Permet de choisir la variante la plus légère qui ne perd rien d'utile.
 */
async function cmdProbe(id: string) {
  if (!guard() || !id) return;
  const rows: Record<string, unknown>[] = [];
  let first = true;
  for (const [name, extractorArgs] of Object.entries(config.ytdlp.probeVariants)) {
    if (!first) await sleep(pauseMs(...config.pacing.detailsPauseSec));
    first = false;
    const r = await ytdlp(detailsArgs(id, extractorArgs), 120_000);
    if (isBlocked(r.stderr)) { trip(`probe ${id}`); break; }
    if (!r.ok) { rows.push({ variante: name, requêtes: r.requests, erreur: r.stderr.slice(0, 80) }); continue; }
    const rec = toRecord(JSON.parse(r.stdout), r.requests);
    rows.push({
      variante: name, requêtes: r.requests, hauteur: rec.maxHeight, audio: rec.audioLanguages.join(',') || '-',
      'st manuels': rec.manualSubtitles?.join(',') || '-', intégrable: rec.embeddable, direct: rec.liveStatus,
      'mise en ligne': rec.uploadDate ?? 'ABSENTE', vues: rec.views ?? 'absentes', description: rec.description ? 'oui' : 'ABSENTE',
    });
  }
  console.table(rows);
  console.log('Choisir la variante la moins coûteuse qui donne les mêmes valeurs que la référence, puis la mettre dans ytdlp.detailsExtractorArgs.');
}

/** Re-vérifie des vidéos avec l'extraction complète (en cas de doute sur une fiche allégée). */
async function cmdRecheck(ids: string[]) {
  if (!guard() || ids.length === 0) return;
  for (const [i, id] of ids.entries()) {
    if (i > 0) await sleep(pauseMs(...config.pacing.detailsPauseSec));
    const r = await ytdlp(detailsArgs(id, config.ytdlp.probeVariants['complet (référence)'] ?? 'youtube:lang=fr'), 120_000);
    if (isBlocked(r.stderr)) return trip(`recheck ${id}`);
    if (!r.ok) { log(`erreur ${id} : ${r.stderr.slice(0, 120)}`); continue; }
    const rec = toRecord(JSON.parse(r.stdout), r.requests);
    appendFileSync(F.details, JSON.stringify(rec) + '\n');
    log(`recheck ${id} : ${rec.maxHeight}p, audio ${rec.audioLanguages.join(',') || '?'}, sous-titres manuels ${rec.manualSubtitles?.join(',') || 'aucun'} (${r.requests} requêtes)`);
  }
}

/** Candidats : fiches en cache, ni au catalogue ni décidées, qui passent les critères. */
function candidates() {
  const seen = readJson<Record<string, SeenEntry>>(F.seen, {});
  const inCatalog = new Set(loadCatalog(dataDir()).works.flatMap((w) => w.versions.flatMap((v) => v.videos.map((x) => x.id))));
  const rejected: Record<string, number> = {};
  const bump = (k: string) => (rejected[k] = (rejected[k] ?? 0) + 1);
  const ok: { r: DetailsRecord; language: string; flags: string[] }[] = [];
  for (const r of readDetails()) {
    if (inCatalog.has(r.id) || seen[r.id]) continue;
    if (r.error) { bump('erreur'); continue; }
    if (titleSkipReason(r.title, r.channelId, config.titles)) { bump('titre (config.yaml)'); continue; }
    const v = evaluate(r, channels.find((c) => c.id === r.channelId)?.language ?? 'fr');
    if (!v.ok) { bump(v.reason); continue; }
    ok.push({ r, language: v.language, flags: v.flags });
  }
  return { ok, rejected };
}

function cmdReview(opts: { channel?: string; max: number; descLen: number }) {
  const { ok, rejected } = candidates();
  const list = ok.filter((c) => !opts.channel || c.r.channelId === opts.channel)
    .sort((a, b) => a.r.channelId.localeCompare(b.r.channelId) || a.r.title.localeCompare(b.r.title));
  for (const { r, language, flags } of list.slice(0, opts.max)) {
    console.log(`## ${r.id} | ${channelName(r.channelId)} | ${Math.round(r.duration / 60)} min | ${r.maxHeight !== null ? r.maxHeight + 'p' : (r.definition ?? '?')} | ${language}${flags.length ? ' ⚠ ' + flags.join(',') : ''} | mis en ligne ${r.uploadDate ?? '?'}`);
    console.log(r.title);
    console.log(r.description.replace(/https?:\S+/g, '').replace(/[#@]\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, opts.descLen) + '\n');
  }
  console.log(`${list.length} candidat(s)${list.length > opts.max ? ` (${opts.max} affichés)` : ''}. Rejetées par les critères :`, rejected);
}

/** Mots significatifs d'un titre, sans accents ni suffixes de chaîne. */
function titleWords(t: string): Set<string> {
  const base = t.split(/\s*[|•]\s*/)[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const stop = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'et', 'en', 'au', 'aux', 'a', 'l', 'd', 'the', 'of', 'documentaire', 'complet', 'reportage', 'integrale', 'full', 'documentary']);
  return new Set(base.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !stop.has(w)));
}

/** Repère le même documentaire sur plusieurs chaînes (titre proche, durée à ±5 %). */
function cmdDupes() {
  const fresh = loadCatalog(dataDir());
  const pool = [
    ...candidates().ok.map(({ r }) => ({ id: r.id, ch: r.channelId, title: r.title, dur: r.duration, where: 'candidat' })),
    ...fresh.works.flatMap((w) => w.versions.flatMap((v) => v.videos.length === 1
      ? [{ id: v.videos[0].id, ch: v.channel, title: w.title, dur: v.videos[0].durationSec, where: `catalogue:${w.slug}` }] : [])),
  ];
  const words = pool.map((p) => titleWords(p.title));
  const done = new Set<number>();
  let groups = 0;
  for (let i = 0; i < pool.length; i++) {
    if (done.has(i)) continue;
    const group = [i];
    for (let j = i + 1; j < pool.length; j++) {
      if (done.has(j) || pool[j].ch === pool[i].ch) continue;
      const a = words[i], b = words[j];
      const inter = [...a].filter((w) => b.has(w)).length;
      const jac = inter / (a.size + b.size - inter || 1);
      if (jac >= Number(process.env.DUPES_JAC ?? 0.6) && Math.abs(pool[i].dur - pool[j].dur) <= 0.05 * pool[i].dur) group.push(j);
    }
    if (group.length < 2) continue;
    groups++;
    group.forEach((k) => done.add(k));
    console.log(`\n== groupe ${groups}`);
    for (const k of group) console.log(`${pool[k].id} | ${channelName(pool[k].ch)} | ${Math.round(pool[k].dur / 60)} min | ${pool[k].where} | ${pool[k].title}`);
  }
  console.log(`\n${groups} groupe(s) de doublons probables.`);
}

interface AddFile {
  works?: WorkSpec[];
  marks?: { status: SeenStatus; reason: string; ids: string[] }[];
}

/**
 * Ajoute au catalogue les œuvres décidées dans un fichier YAML (voir README).
 * Tout est vérifié d'abord ; rien n'est écrit s'il reste une seule erreur.
 */
function cmdAdd(file: string, changelogText: string) {
  const spec = YAML.parse(readFileSync(file, 'utf8')) as AddFile;
  const works = spec.works ?? [];
  // Catalogue et arbre relus ici : categories.yaml a pu changer depuis le démarrage.
  const fresh = loadCatalog(dataDir());
  const flat = flattenTree(fresh.tree);
  const inCatalog = new Map<string, string>();
  for (const w of fresh.works) for (const v of w.versions) for (const x of v.videos) inCatalog.set(x.id, w.slug);
  const records = new Map(readDetails().map((r) => [r.id, r]));
  const chLang = (id: string) => channels.find((c) => c.id === id)?.language ?? 'fr';
  const errors: string[] = [];
  const built: [string, BuiltWork][] = [];
  const slugs = new Set<string>();
  for (const w of works) {
    try {
      if (slugs.has(w.slug)) throw new Error('slug en double dans le fichier');
      slugs.add(w.slug);
      if (existsSync(join(ROOT, 'data/works', `${w.slug}.yaml`))) throw new Error('fichier déjà existant');
      const unknown = w.categories.filter((c) => !flat.has(c));
      if (unknown.length) throw new Error(`catégories inconnues : ${unknown.join(', ')}`);
      for (const v of w.versions) for (const id of v.videos) {
        if (inCatalog.has(id)) throw new Error(`vidéo ${id} déjà dans « ${inCatalog.get(id)} »`);
      }
      built.push([w.slug, buildWork(w, { records, channelLanguage: chLang, today: today() })]);
    } catch (e) {
      errors.push(`${w.slug} : ${(e as Error).message}`);
    }
  }
  if (errors.length) {
    console.log(`${errors.length} erreur(s), rien n'a été écrit :\n- ${errors.join('\n- ')}`);
    process.exitCode = 1;
    return;
  }
  for (const [slug, w] of built) writeFileSync(join(ROOT, 'data/works', `${slug}.yaml`), workToYaml(w));
  for (const m of spec.marks ?? []) cmdMark(m.status, m.reason, m.ids);
  if (built.length && changelogText) {
    const f = join(ROOT, 'data/changelog.yaml');
    const doc = YAML.parseDocument(readFileSync(f, 'utf8'));
    const items = doc.contents as YAML.YAMLSeq<YAML.YAMLMap>;
    let entry = items.items.find((e) => String(e.get('date')) === today() && e.get('type') === 'scan' && e.get('text') === changelogText);
    if (!entry) {
      entry = doc.createNode({ date: today(), type: 'scan', text: changelogText, works: [] }) as YAML.YAMLMap;
      items.items.unshift(entry);
    }
    const list = entry.get('works') as YAML.YAMLSeq;
    for (const [slug] of built) list.add(slug);
    writeFileSync(f, doc.toString({ lineWidth: 0 }));
  }
  log(`add : ${built.length} œuvre(s) écrite(s)${changelogText ? `, journal « ${changelogText} »` : ''}`);
}

function cmdMark(status: string, reason: string, ids: string[]) {
  if (!['hors-sujet', 'doute', 'attente'].includes(status)) throw new Error('statut : hors-sujet | doute | attente');
  const seen = readJson<Record<string, SeenEntry>>(F.seen, {});
  const titles = new Map([...allListed(), ...readDetails()].map((v) => [v.id, v]));
  for (const id of ids) {
    const v = titles.get(id);
    seen[id] = { s: status as SeenStatus, r: reason, t: v?.title ?? '', c: v?.channelId ?? '', d: today() };
  }
  writeJson(F.seen, Object.fromEntries(Object.entries(seen).sort(([a], [b]) => a.localeCompare(b))));
  log(`${ids.length} vidéo(s) marquée(s) « ${status} » : ${reason}`);
}

function cmdStatus() {
  const t = readJson<ThrottleState>(F.throttle, {});
  const left = cooldownRemainingMs(t, new Date());
  const seen = Object.values(readJson<Record<string, SeenEntry>>(F.seen, {}));
  const listing = readJson<Listing>(F.listing, { channels: {} });
  const { picked, skippedByTitle } = pickCandidates(allListed(), { known: queueKnown(), rules: config.titles, max: Infinity });
  const perHour = Math.round(3600 / ((config.pacing.detailsPauseSec[0] + config.pacing.detailsPauseSec[1]) / 2 + 3));
  const apiLeft = cooldownRemainingMs(t.api ?? {}, new Date());
  console.log(API_KEY ? "✓ clé d'API présente : « list » passe par l'API officielle" : "… pas de clé d'API dans .env : « list » passe par yt-dlp (lent)");
  if (API_KEY) console.log(apiLeft > 0 ? `⛔ API en pause jusqu'à ${t.api?.blockedUntil} (${t.api?.reason})` : '✓ API : pas de pause');
  console.log(left > 0 ? `⛔ yt-dlp bloqué jusqu'à ${t.blockedUntil} (${t.reason})` : '✓ yt-dlp : pas de blocage en cours');
  console.log(`dernière exécution details : ${t.lastDetailsRunEnd ?? 'jamais'}`);
  console.log(`chaînes listées : ${Object.keys(listing.channels).length}/${channels.length}`);
  console.log(`en attente de détails : ${picked.length} (+ ${skippedByTitle.length} écartées par titre) ≈ ${(picked.length / perHour).toFixed(1)} h au rythme actuel`);
  console.log(`fiches détaillées en cache : ${readDetails().length} | miniatures non HD écartées : ${sdProbable().size}`);
  const by: Record<string, number> = {};
  for (const e of seen) by[e.s] = (by[e.s] ?? 0) + 1;
  console.log('décisions enregistrées :', by, `| catalogue : ${catalog.works.length} œuvres`);
}

// ---------------------------------------------------------------- entrée

const MODES: Record<string, { depth: number; refreshHours: number }> = {
  general: { depth: 150, refreshHours: 20 },
  nouveautes: { depth: 30, refreshHours: 6 },
  // Toutes les vidéos de chaque chaîne : raisonnable seulement avec l'API.
  complet: { depth: 100_000, refreshHours: 20 },
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    mode: { type: 'string', default: 'general' },
    channel: { type: 'string' },
    depth: { type: 'string' },
    minutes: { type: 'string', default: '30' },
    max: { type: 'string' },
    reason: { type: 'string', default: '' },
    changelog: { type: 'string' },
    desc: { type: 'string' },
  },
});
const [cmd, ...rest] = positionals;
const mode = MODES[values.mode] ?? MODES.general;

switch (cmd) {
  case 'list':
    await cmdList({ channel: values.channel, depth: Number(values.depth ?? mode.depth), refreshHours: values.channel ? 0 : mode.refreshHours });
    break;
  case 'pending': cmdPending(Number(values.max ?? 10_000)); break;
  case 'details': await cmdDetails({ minutes: Number(values.minutes), max: Number(values.max ?? config.pacing.maxDetailsPerRun) }); break;
  case 'probe': await cmdProbe(rest[0]); break;
  case 'hd': await cmdHd(); break;
  case 'recheck': await cmdRecheck(rest); break;
  case 'review': cmdReview({ channel: values.channel, max: Number(values.max ?? 10_000), descLen: Number(values.desc ?? 700) }); break;
  case 'dupes': cmdDupes(); break;
  case 'mark': cmdMark(rest[0], values.reason, rest.slice(1)); break;
  case 'add': cmdAdd(rest[0], values.changelog ?? ''); break;
  case 'status': cmdStatus(); break;
  default:
    console.log('Commandes : status | list [--mode general|nouveautes|complet] [--channel UC…] | pending | hd | details [--minutes 30] [--max N] | probe <id> | recheck <id…> | review | mark <hors-sujet|doute|attente> --reason "…" <id…>');
}
