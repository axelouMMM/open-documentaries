import { t, type I18nKey } from '../i18n/fr';
import type { ViewKey } from './filters';
import type { IndexItem } from './index-build';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 5530 → '1:32:10', 3124 → '52:04' */
export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function durationLabel(i: IndexItem): string {
  if (i.format === 'serie') {
    return `${i.episodes} × ${Math.round(i.durationSec / i.episodes / 60)} min`;
  }
  return formatDuration(i.durationSec);
}

/** Card markup shared by the server render and the client browser script. */
export function renderCard(i: IndexItem, view: ViewKey, base: string): string {
  const e = escapeHtml;
  const badges = i.langs.map((l) => `<span class="badge">${e(l)}</span>`).join('');
  const approach = i.approaches[0] ? t(`approach.${i.approaches[0]}` as I18nKey) : '';
  const year = i.productionYear ?? i.uploadYear;
  const meta = [i.channelNames[0], String(year)].filter(Boolean).map(e).join(' · ');
  const tags = i.tags.length ? `<div class="tags">${e(i.tags.join(', '))}</div>` : '';
  const desc = view === 'liste' ? `<p class="desc">${e(i.description)}</p>` : '';
  return (
    `<a class="card inset card-${view}" href="${e(base)}doc/${e(i.slug)}/">` +
    `<div class="th"><img src="${e(i.thumb)}" alt="" loading="lazy" decoding="async" width="480" height="360">` +
    `<span class="langs">${badges}</span>` +
    (approach ? `<span class="ap">${e(approach)}</span>` : '') +
    `<span class="dur">${e(durationLabel(i))}</span></div>` +
    `<div class="body"><h3 class="ttl">${e(i.title)}</h3>` +
    `<div class="meta">${meta}</div>${tags}${desc}</div>` +
    `</a>`
  );
}
