import {
  ALL_CATEGORIES,
  ALL_CONSTRAINTS,
  type ConstraintBadge,
  type SortOption,
  type ToolCategory,
} from '../data/tools';
import type { ActiveView } from '../components/Navbar';

export interface SavingsSelectionEntry {
  freeToolId: string;
  customPrice?: number;
}

export interface UrlState {
  view?: ActiveView;
  q?: string;
  cat?: 'All' | ToolCategory;
  filters?: ConstraintBadge[];
  sort?: SortOption;
  tool?: string | null;
  compareIds?: string[];
  openCompare?: boolean;
  preset?: string;
  picks?: Record<string, string>;
  ditch?: Record<string, SavingsSelectionEntry>;
}

const VALID_CATEGORIES = new Set<string>(ALL_CATEGORIES);
const VALID_CONSTRAINTS = new Set<string>(ALL_CONSTRAINTS);

export function parseUrlState(search: string): UrlState {
  const params = new URLSearchParams(search);
  const state: UrlState = {};

  const rawView = params.get('view');
  if (rawView === 'toolkit') state.view = 'stack';
  else if (rawView === 'savings') state.view = 'savings';
  else if (rawView === 'directory') state.view = 'directory';

  const q = params.get('q');
  if (q) state.q = q;

  const cat = params.get('cat');
  if (cat && VALID_CATEGORIES.has(cat)) {
    state.cat = cat as ToolCategory;
  }

  const rawFilters = params.get('filters');
  if (rawFilters) {
    const parsedFilters = rawFilters
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is ConstraintBadge => VALID_CONSTRAINTS.has(s));
    if (parsedFilters.length > 0) state.filters = parsedFilters;
  }

  const rawSort = params.get('sort');
  if (rawSort === 'verified' || rawSort === 'quota' || rawSort === 'popular') {
    state.sort = rawSort;
  }

  const tool = params.get('tool');
  if (tool) state.tool = tool;

  const rawCompare = params.get('compare');
  if (rawCompare) {
    const ids = Array.from(
      new Set(
        rawCompare
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ).slice(0, 3);
    if (ids.length > 0) {
      state.compareIds = ids;
      if (ids.length >= 2) state.openCompare = true;
    }
  }

  const preset = params.get('preset');
  if (preset) state.preset = preset;

  const rawPicks = params.get('picks');
  if (rawPicks) {
    const picks: Record<string, string> = {};
    for (const pair of rawPicks.split(',')) {
      const [stepId, toolId] = pair.split(':');
      if (stepId && toolId) picks[stepId.trim()] = toolId.trim();
    }
    if (Object.keys(picks).length > 0) state.picks = picks;
  }

  const rawDitch = params.get('ditch');
  if (rawDitch) {
    const ditch: Record<string, SavingsSelectionEntry> = {};
    for (const item of rawDitch.split(',')) {
      const parts = item.split(':');
      const subId = parts[0]?.trim();
      const freeToolId = parts[1]?.trim();
      const rawPrice = parts[2]?.trim();
      if (!subId || !freeToolId) continue;
      const entry: SavingsSelectionEntry = { freeToolId };
      if (rawPrice !== undefined && rawPrice !== '') {
        const parsedPrice = Number(rawPrice);
        if (Number.isFinite(parsedPrice) && parsedPrice >= 0 && parsedPrice <= 9999) {
          entry.customPrice = parsedPrice;
        }
      }
      ditch[subId] = entry;
    }
    if (Object.keys(ditch).length > 0) state.ditch = ditch;
  }

  return state;
}

export interface SerializeUrlInput {
  view: ActiveView;
  q: string;
  cat: 'All' | ToolCategory;
  filters: ConstraintBadge[];
  sort: SortOption;
  toolId: string | null;
  compareIds: string[];
  openCompare: boolean;
  presetId: string;
  defaultPresetId: string;
  picks: Record<string, string>;
  ditch: Record<string, SavingsSelectionEntry>;
  defaultDitchIds: string[];
  defaultSubPrices: Record<string, number>;
  defaultSubTools: Record<string, string>;
}

export function buildUrlSearch(input: SerializeUrlInput): string {
  const params = new URLSearchParams();

  if (input.view === 'stack') params.set('view', 'toolkit');
  else if (input.view === 'savings') params.set('view', 'savings');

  if (input.view === 'directory') {
    if (input.q.trim()) params.set('q', input.q.trim());
    if (input.cat !== 'All') params.set('cat', input.cat);
    if (input.filters.length > 0) params.set('filters', input.filters.join(','));
    if (input.sort !== 'popular') params.set('sort', input.sort);
  }

  if (input.view === 'stack') {
    if (input.presetId !== input.defaultPresetId) {
      params.set('preset', input.presetId);
    }
    const pickEntries = Object.entries(input.picks);
    if (pickEntries.length > 0) {
      params.set(
        'picks',
        pickEntries.map(([stepId, tId]) => `${stepId}:${tId}`).join(',')
      );
    }
  }

  if (input.view === 'savings') {
    const entries = Object.entries(input.ditch);
    const isDefaultSet =
      entries.length === input.defaultDitchIds.length &&
      entries.every(
        ([subId, val]) =>
          input.defaultDitchIds.includes(subId) &&
          val.freeToolId === input.defaultSubTools[subId] &&
          (val.customPrice === undefined ||
            val.customPrice === input.defaultSubPrices[subId])
      );

    if (entries.length > 0 && !isDefaultSet) {
      const encoded = entries.map(([subId, val]) => {
        const defaultPrice = input.defaultSubPrices[subId];
        if (val.customPrice !== undefined && val.customPrice !== defaultPrice) {
          return `${subId}:${val.freeToolId}:${val.customPrice}`;
        }
        return `${subId}:${val.freeToolId}`;
      });
      params.set('ditch', encoded.join(','));
    }
  }

  if (input.toolId) params.set('tool', input.toolId);

  if (input.openCompare && input.compareIds.length >= 2) {
    params.set('compare', input.compareIds.join(','));
  }

  const str = params.toString();
  return str ? `?${str}` : '';
}

export function buildAbsoluteShareUrl(search: string): string {
  if (typeof window === 'undefined') return `https://freewai.cloud.run/${search}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${search}`;
}
