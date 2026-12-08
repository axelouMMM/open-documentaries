// Scanner open-documentaries. Usage : npm run scan -- <commande> [options]
// Voir scanner/README.md pour le déroulé complet et les règles de sécurité.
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
import { ApiError, YouTubeApi } from './lib/youtube-api';

const ROOT = join(import.meta.dirname, '..');
const STATE = join(ROOT, 'scanner/state'); // versionné : décisions et blocage
const OUT = join(ROOT, 'scanner/out'); // cache local, non versionné
const F = {
  seen: join(STATE, 'seen.json'),
  throttle: join(STATE, 'throttle.json'),
  listing: join(OUT, 'listing.json'),
  details: join(OUT, 'details.jsonl'),
  log: join(OUT, 'scan.log'),
};

interface Config {
  pacing: { detailsPauseSec: [number, number]; listPauseSec: [number, number]; maxDetailsPerRun: number; minGapMinutes: number; cooldownHours: number };
  ytdlp: { extraArgs: string[] };
  titles: TitleRules;
}
type SeenStatus = 'hors-sujet' | 'doute' | 'attente';
interface SeenEntry { s: SeenStatus; r: string; t: string; c: string; d: string }
interface ThrottleState extends BlockState { lastDetailsRunEnd?: string; api?: BlockState }
interface Listing { channels: Record<string, { listedAt: string; videos: ListedVideo[] }> }
interface DetailsRecord extends VideoDetails {
  fetchedAt: string; views: number | null; likes: number | null; uploadDate: string | null;
  description: string; chapters: number; error?: string; source?: 'api' | 'ytdlp';
}

// Clé d'API dans .env (jamais versionné) : YOUTUBE_API_KEY=…
const ENV_FILE = join(import.meta.dirname, '..', '.env');
if (existsSync(ENV_FILE)) {
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const API_KEY = process.env.YOUTUBE_API_KEY || '';

const readJson = <T>(f: string, fallback: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : fallback);
const writeJson = (f: string, v: unknown) => writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
mkdirSync(OUT, { recursive: true });
mkdirSync(STATE, { recursive: true });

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

function ytdlp(args: string[], timeoutMs = 180_000): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(ytdlpPath(), [...config.ytdlp.extraArgs, ...args],
      { env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, maxBuffer: 256 * 1024 * 1024, timeout: timeoutMs },
      (err, stdout, stderr) => resolve({
        ok: !err, stdout: String(stdout),
        stderr: String(stderr).split('\n').filter((l) => l && !l.includes('JavaScript runtime')).join('\n'),
      }));
  });
}

/** Refuse de démarrer pendant un refroidissement. Renvoie false si bloqué. */
/** kind : « scrape » (yt-dlp, blocage d'IP) ou « api » (quota de l'API, indépendant). */
type BlockKind = 'scrape' | 'api';
function guard(kind: BlockKind = 'scrape'): boolean {
  const all = readJson<ThrottleState>(F.throttle, {});
  const t: BlockState = kind === 'api' ? (all.api ?? {}) : all;
  const left = cooldownRemainingMs(t, new Date());
  if (left > 0) {
    log(`REFUS : YouTube nous a limités (${t.reason ?? '429'}). Reprise possible après ${t.blockedUntil} (dans ${Math.ceil(left / 60_000)} min).`);
    return false;
  }
  return true;
}

function trip(reason: string, hours = config.pacing.cooldownHours, kind: BlockKind = 'scrape') {
  const t = readJson<ThrottleState>(F.throttle, {});
  const block = { blockedUntil: blockedUntil(new Date(), hours), reason };
  writeJson(F.throttle, kind === 'api' ? { ...t, api: block } : { ...t, ...block });
  log(`COUPE-CIRCUIT : ${reason}. Arrêt immédiat, reprise dans ${hours.toFixed(1)} h.`);
}

/** Heures jusqu'à la remise à zéro du quota de l'API (minuit heure du Pacifique ≤ 09:00 UTC). */
function hoursUntilQuotaReset(now = new Date()): number {
  const next = new Date(now);
  next.setUTCHours(9, 0, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return (next.getTime() - now.getTime()) / 3600_000;
}

function knownIds(): Set<string> {
  const ids = new Set<string>();
  for (const w of catalog.works) for (const v of w.versions) for (const vid of v.videos) ids.add(vid.id);
  for (const id of Object.keys(readJson<Record<string, SeenEntry>>(F.seen, {}))) ids.add(id);
  for (const r of readDetails()) ids.add(r.id);
  return ids;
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

// ---------------------------------------------------------------- commandes

async function cmdList(opts: { channel?: string; depth: number; refreshHours: number }) {
  if (!guard(API_KEY ? 'api' : 'scrape')) return;
  const listing = readJson<Listing>(F.listing, { channels: {} });
  const targets = opts.channel ? channels.filter((c) => c.id === opts.channel) : channels;
  if (targets.length === 0) return log(`Chaîne inconnue : ${opts.channel}`);
  const fresh = (id: string) => {
    const prev = listing.channels[id];
    return prev && Date.now() - new Date(prev.listedAt).getTime() < opts.refreshHours * 3600_000;
  };
  if (API_KEY) return listViaApi(targets.filter((c) => !fresh(c.id)), opts.depth, listing);
  // (sans clé, on passe par yt-dlp : guard('scrape') déjà vérifié ci-dessus)
  log('Pas de YOUTUBE_API_KEY : listing par yt-dlp (lent, voir scanner/README.md).');
  let first = true;
  for (const c of targets) {
    const prev = listing.channels[c.id];
    if (fresh(c.id)) continue;
    if (!first) await sleep(pauseMs(...config.pacing.listPauseSec));
    first = false;
    const r = await ytdlp(['--flat-playlist', '-J', '--playlist-end', String(opts.depth), `https://www.youtube.com/channel/${c.id}/videos`]);
    if (isBlocked(r.stderr)) return trip(`listing ${c.name}`);
    if (!r.ok) { log(`ÉCHEC listing ${c.name} : ${r.stderr.slice(0, 200)}`); continue; }
    const entries = ((JSON.parse(r.stdout) as { entries?: { id: string; title: string; duration?: number }[] }).entries ?? [])
      .map((e) => ({ id: e.id, channelId: c.id, title: e.title, duration: e.duration ?? null }));
    const merged = new Map((prev?.videos ?? []).map((v) => [v.id, v]));
    for (const e of entries) merged.set(e.id, e);
    listing.channels[c.id] = { listedAt: new Date().toISOString(), videos: [...merged.values()] };
    writeJson(F.listing, listing);
    log(`listing ${c.name} : ${entries.length} vidéos, ${entries.filter((e) => (e.duration ?? 0) >= 2400).length} ≥ 40 min`);
  }
}

/**
 * Voie rapide : API officielle. Liste + détails en une passe, 50 vidéos par requête.
 * Seules les vidéos inconnues sont détaillées.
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
      log(`API ${c.name} : ${ids.length} vidéos listées, ${recs.length} nouvelles, ${recs.filter((r) => r.duration >= 2400).length} ≥ 40 min`);
    }
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (['quotaExceeded', 'rateLimitExceeded', 'dailyLimitExceeded', 'userRateLimitExceeded'].includes(e.reason)) {
      trip(`API : ${e.reason}`, e.reason === 'quotaExceeded' || e.reason === 'dailyLimitExceeded' ? hoursUntilQuotaReset() : 1, 'api');
    } else {
      log(`ÉCHEC API : ${e.message} (clé invalide ou API non activée ? voir scanner/README.md)`);
    }
  } finally {
    log(`API : ${added} fiches ajoutées, ${api.unitsUsed} unités de quota utilisées (sur 10 000 / jour)`);
  }
}

/** Re-vérifie des vidéos avec yt-dlp (sous-titres exacts, hauteur exacte). */
async function cmdRecheck(ids: string[]) {
  if (!guard() || ids.length === 0) return;
  for (const [i, id] of ids.entries()) {
    if (i > 0) await sleep(pauseMs(...config.pacing.detailsPauseSec));
    const r = await ytdlp(['-j', '--skip-download', `https://www.youtube.com/watch?v=${id}`], 120_000);
    if (isBlocked(r.stderr)) return trip(`recheck ${id}`);
    if (!r.ok) { log(`erreur ${id} : ${r.stderr.slice(0, 120)}`); continue; }
    const rec = toRecord(JSON.parse(r.stdout));
    appendFileSync(F.details, JSON.stringify(rec) + '\n');
    log(`recheck ${id} : ${rec.maxHeight}p, audio ${rec.audioLanguages.join(',') || '?'}, sous-titres manuels ${rec.manualSubtitles?.join(',') || 'aucun'}`);
  }
}

function allListed(): ListedVideo[] {
  const listing = readJson<Listing>(F.listing, { channels: {} });
  return Object.values(listing.channels).flatMap((c) => c.videos);
}

function cmdPending(max: number) {
  const { picked, skippedByTitle } = pickCandidates(allListed(), { known: knownIds(), rules: config.titles, max });
  let ch = '';
  for (const v of picked.sort((a, b) => a.channelId.localeCompare(b.channelId))) {
    if (v.channelId !== ch) console.log(`\n== ${channelName((ch = v.channelId))}`);
    console.log(`${v.id} | ${Math.round((v.duration ?? 0) / 60)} min | ${v.title}`);
  }
  console.log(`\n${picked.length} à détailler, ${skippedByTitle.length} écartées par titre (config.yaml).`);
}

async function cmdDetails(opts: { minutes: number; max: number }) {
  if (!guard()) return;
  const t = readJson<ThrottleState>(F.throttle, {});
  if (t.lastDetailsRunEnd) {
    const wait = new Date(t.lastDetailsRunEnd).getTime() + config.pacing.minGapMinutes * 60_000 - Date.now();
    if (wait > 0) return log(`REFUS : dernière exécution trop récente, attendre ${Math.ceil(wait / 60_000)} min.`);
  }
  const max = Math.min(opts.max, config.pacing.maxDetailsPerRun);
  const { picked } = pickCandidates(allListed(), { known: knownIds(), rules: config.titles, max });
  const deadline = Date.now() + opts.minutes * 60_000;
  log(`details : ${picked.length} vidéos au programme, ${opts.minutes} min max`);
  let n = 0;
  try {
    for (const v of picked) {
      if (Date.now() > deadline) { log('budget de temps épuisé'); break; }
      if (n > 0) await sleep(pauseMs(...config.pacing.detailsPauseSec));
      const r = await ytdlp(['-j', '--skip-download', `https://www.youtube.com/watch?v=${v.id}`], 120_000);
      if (isBlocked(r.stderr)) { trip(`details ${v.id}`); break; }
      const rec = r.ok ? toRecord(JSON.parse(r.stdout)) : { ...emptyRecord(v), error: r.stderr.slice(0, 300) };
      appendFileSync(F.details, JSON.stringify(rec) + '\n');
      n++;
      if (rec.error) log(`erreur ${v.id} : ${rec.error.slice(0, 120)}`);
    }
  } finally {
    writeJson(F.throttle, { ...readJson<ThrottleState>(F.throttle, {}), lastDetailsRunEnd: new Date().toISOString() });
    log(`details : ${n} fiches récupérées`);
  }
}

function emptyRecord(v: ListedVideo): DetailsRecord {
  return { id: v.id, channelId: v.channelId, title: v.title, duration: v.duration ?? 0, maxHeight: 0, language: null,
    audioLanguages: [], manualSubtitles: [], liveStatus: null, availability: null, fetchedAt: new Date().toISOString(),
    views: null, likes: null, uploadDate: null, description: '', chapters: 0 };
}

interface YtFormat { height?: number; acodec?: string; language?: string }
function toRecord(j: Record<string, any>): DetailsRecord {
  const fm: YtFormat[] = j.formats ?? [];
  return {
    id: j.id, channelId: j.channel_id, title: j.title, duration: j.duration ?? 0,
    maxHeight: Math.max(0, ...fm.map((f) => f.height ?? 0)), language: j.language ?? null,
    audioLanguages: [...new Set(fm.filter((f) => f.acodec && f.acodec !== 'none').map((f) => f.language).filter((l): l is string => !!l))],
    manualSubtitles: Object.keys(j.subtitles ?? {}).filter((k) => k !== 'live_chat'),
    liveStatus: j.live_status ?? null, availability: j.availability ?? null, fetchedAt: new Date().toISOString(),
    views: j.view_count ?? null, likes: j.like_count ?? null, uploadDate: j.upload_date ?? null,
    description: String(j.description ?? '').slice(0, 1500), chapters: (j.chapters ?? []).length,
    embeddable: j.playable_in_embed ?? null, source: 'ytdlp',
  };
}

function cmdReview() {
  const seen = readJson<Record<string, SeenEntry>>(F.seen, {});
  const inCatalog = new Set(catalog.works.flatMap((w) => w.versions.flatMap((v) => v.videos.map((x) => x.id))));
  const rejected: Record<string, number> = {};
  for (const r of readDetails()) {
    if (inCatalog.has(r.id) || seen[r.id]) continue;
    if (titleSkipReason(r.title, r.channelId, config.titles)) { rejected['titre (config.yaml)'] = (rejected['titre (config.yaml)'] ?? 0) + 1; continue; }
    if (r.error) { rejected['erreur'] = (rejected['erreur'] ?? 0) + 1; continue; }
    const lang = channels.find((c) => c.id === r.channelId)?.language ?? 'fr';
    const v = evaluate(r, lang);
    if (!v.ok) { rejected[v.reason] = (rejected[v.reason] ?? 0) + 1; continue; }
    console.log(`## ${r.id} | ${channelName(r.channelId)} | ${Math.round(r.duration / 60)} min | ${r.maxHeight !== null ? r.maxHeight + 'p' : r.definition ?? '?'} | ${v.language}${v.flags.length ? ' ⚠ ' + v.flags.join(',') : ''} | mis en ligne ${r.uploadDate}`);
    console.log(r.title);
    console.log(r.description.replace(/https?:\S+/g, '').replace(/\s+/g, ' ').slice(0, 500) + '\n');
  }
  console.log('Rejetées par les critères :', rejected);
  console.log('⚠ sous-titres-a-verifier : confirmer avec « npm run scan -- recheck <id…> » (yt-dlp, une vidéo à la fois).');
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
  const { picked, skippedByTitle } = pickCandidates(allListed(), { known: knownIds(), rules: config.titles, max: Infinity });
  const apiLeft = cooldownRemainingMs(t.api ?? {}, new Date());
  console.log(API_KEY ? "✓ clé d'API présente : scan par l'API officielle" : "… pas de clé d'API : scan par yt-dlp (lent)");
  console.log(apiLeft > 0 ? `⛔ API en pause jusqu'à ${t.api?.blockedUntil} (${t.api?.reason})` : '✓ API : pas de pause');
  console.log(left > 0 ? `⛔ yt-dlp bloqué jusqu'à ${t.blockedUntil} (${t.reason})` : '✓ yt-dlp : pas de blocage en cours');
  console.log(`dernière exécution details : ${t.lastDetailsRunEnd ?? 'jamais'}`);
  console.log(`chaînes listées : ${Object.keys(listing.channels).length}/${channels.length}`);
  console.log(`en attente de détails : ${picked.length} (+ ${skippedByTitle.length} écartées par titre)`);
  console.log(`fiches détaillées en cache : ${readDetails().length}`);
  const by: Record<string, number> = {};
  for (const e of seen) by[e.s] = (by[e.s] ?? 0) + 1;
  console.log('décisions enregistrées :', by, `| catalogue : ${catalog.works.length} œuvres`);
}

// ---------------------------------------------------------------- entrée

const MODES: Record<string, { depth: number; refreshHours: number }> = {
  general: { depth: 150, refreshHours: 20 },
  nouveautes: { depth: 50, refreshHours: 6 },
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
  case 'review': cmdReview(); break;
  case 'mark': cmdMark(rest[0], values.reason, rest.slice(1)); break;
  case 'status': cmdStatus(); break;
  case 'recheck': await cmdRecheck(rest); break;
  default:
    console.log('Commandes : status | list [--mode general|nouveautes] [--channel UC…] | pending | details [--minutes 30] [--max 80] | review | recheck <id…> | mark <hors-sujet|doute|attente> --reason "…" <id…>');
}
