import { facetValueLabel, t, type I18nKey } from '../i18n/fr';
import { renderCard } from '../lib/card-html';
import {
  DEFAULT_STATE,
  LIST_FACETS,
  applyFilters,
  facetValues,
  parseState,
  serializeState,
  sortItems,
  type FilterState,
  type ListFacet,
  type SortKey,
  type ViewKey,
} from '../lib/filters';
import type { IndexItem } from '../lib/index-build';

const PAGE_SIZE = 60;
/** Facets offered as "+ filtre" menus, in display order ('tag' only appears as an active chip). */
const MENU_FACETS: ListFacet[] = ['lang', 'dur', 'approche', 'format', 'siecle', 'zone', 'pays', 'prod', 'annee', 'chaine'];
const FIXED_ORDER: Partial<Record<ListFacet, string[]>> = {
  lang: ['VF', 'VOSTFR'],
  dur: ['d40-60', 'd60-120', 'd120+'],
  format: ['unitaire', 'serie'],
};

const el = <T extends HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel);

function sortValues(facet: ListFacet, values: string[], label: (v: string) => string): string[] {
  const fixed = FIXED_ORDER[facet];
  if (fixed) return fixed.filter((v) => values.includes(v));
  if (facet === 'siecle' || facet === 'prod' || facet === 'annee') return values.sort((a, b) => Number(a) - Number(b));
  return values.sort((a, b) => label(a).localeCompare(label(b), 'fr'));
}

export async function initCatalogBrowser(root: HTMLElement): Promise<void> {
  const base = root.dataset.base ?? '/';
  const cat = root.dataset.cat || null;
  const results = el<HTMLElement>(root, '#results')!;
  const status = el<HTMLElement>(root, '#status')!;
  const count = el<HTMLElement>(root, '#count')!;
  const chips = el<HTMLElement>(root, '#chips')!;
  const facets = el<HTMLElement>(root, '#facets')!;
  const sortSelect = el<HTMLSelectElement>(root, '#sort')!;
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const more = el<HTMLButtonElement>(root, '#more')!;
  const search = document.getElementById('search') as HTMLInputElement | null;

  let items: IndexItem[];
  try {
    const res = await fetch(`${base}catalog.json`);
    if (!res.ok) throw new Error(String(res.status));
    items = (await res.json()) as IndexItem[];
  } catch {
    status.innerHTML = `<p>${t('catalog.loadError')}</p>`;
    return;
  }

  const pageItems = cat ? items.filter((i) => i.categories.includes(cat)) : items;
  const channelNames = new Map<string, string>();
  for (const i of items) i.channels.forEach((id, k) => channelNames.set(id, i.channelNames[k] ?? id));
  const label = (facet: ListFacet, v: string) => facetValueLabel(facet, v, channelNames);

  let state: FilterState = parseState(location.search, cat);
  let shown = PAGE_SIZE;

  // ---- facet menus (built once; only checkbox states change) ----
  for (const facet of MENU_FACETS) {
    const counts = new Map<string, number>();
    for (const i of pageItems) for (const v of facetValues(i, facet)) counts.set(v, (counts.get(v) ?? 0) + 1);
    if (counts.size === 0) continue;
    const values = sortValues(facet, [...counts.keys()], (v) => label(facet, v));
    const d = document.createElement('details');
    d.className = 'facet';
    d.dataset.facet = facet;
    const summary = document.createElement('summary');
    summary.className = 'chip';
    summary.textContent = `+ ${t(`facet.${facet}` as I18nKey)}`;
    const menu = document.createElement('div');
    menu.className = 'menu bevel';
    for (const v of values) {
      const lab = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = v;
      box.dataset.facet = facet;
      lab.append(box, ` ${label(facet, v)} `);
      const n = document.createElement('span');
      n.className = 'label';
      n.textContent = `(${counts.get(v)})`;
      lab.append(n);
      menu.append(lab);
    }
    d.append(summary, menu);
    facets.append(d);
  }

  const close = (except?: Element) =>
    facets.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((d) => d !== except && (d.open = false));
  facets.addEventListener('toggle', (e) => (e.target as HTMLDetailsElement).open && close(e.target as Element), true);
  document.addEventListener('click', (e) => {
    if (!facets.contains(e.target as Node)) close();
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && close());

  // ---- rendering ----
  function render(): void {
    const filtered = sortItems(applyFilters(pageItems, state), state.sort);
    results.className = `grid view-${state.vue}`;
    results.innerHTML = filtered.slice(0, shown).map((i) => renderCard(i, state.vue, base)).join('');
    const n = filtered.length;
    count.textContent = `${n} ${n === 1 ? t('catalog.count.one') : t('catalog.count.many')}`;
    more.hidden = n <= shown;

    if (pageItems.length === 0) {
      status.innerHTML = `<div class="empty-state"><p>${t('empty.catalog')}</p></div>`;
    } else if (n === 0) {
      status.innerHTML = `<div class="empty-state"><p>${t('empty.results')}</p><button type="button" class="btn bevel" data-reset>${t('reset')}</button></div>`;
    } else {
      status.innerHTML = '';
    }

    chips.innerHTML = '';
    for (const facet of LIST_FACETS) {
      for (const v of state[facet]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip on';
        b.dataset.facet = facet;
        b.dataset.value = v;
        b.title = t('chip.remove');
        b.textContent = label(facet, v);
        chips.append(b);
      }
    }
    facets.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((box) => {
      box.checked = state[box.dataset.facet as ListFacet].includes(box.value);
    });
    sortSelect.value = state.sort;
    viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.vue)));
    if (search && document.activeElement !== search) search.value = state.q;

    history.replaceState(null, '', `${location.pathname}${serializeState(state)}${location.hash}`);
  }

  function update(patch: Partial<FilterState>): void {
    state = { ...state, ...patch };
    shown = PAGE_SIZE;
    render();
  }

  // ---- events ----
  facets.addEventListener('change', (e) => {
    const box = e.target as HTMLInputElement;
    const facet = box.dataset.facet as ListFacet | undefined;
    if (!facet) return;
    const current = state[facet];
    update({ [facet]: box.checked ? [...current, box.value] : current.filter((v) => v !== box.value) });
  });
  chips.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-facet]');
    if (!b) return;
    const facet = b.dataset.facet as ListFacet;
    update({ [facet]: state[facet].filter((v) => v !== b.dataset.value) });
  });
  status.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-reset]')) return;
    if (search) search.value = '';
    update({ ...DEFAULT_STATE, cat, vue: state.vue });
  });
  sortSelect.addEventListener('change', () => update({ sort: sortSelect.value as SortKey }));
  viewButtons.forEach((b) => b.addEventListener('click', () => update({ vue: b.dataset.view as ViewKey })));
  more.addEventListener('click', () => {
    shown += PAGE_SIZE;
    render();
  });
  if (search) {
    let timer: number | undefined;
    search.addEventListener('input', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => update({ q: search.value.trim() }), 150);
    });
    search.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      window.clearTimeout(timer);
      update({ q: search.value.trim() });
    });
  }

  render();
}
