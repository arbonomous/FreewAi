import type { FreeTool } from '../data/tools';
import type { SavingsSelectionEntry } from './urlState';

export type VoteState = 'still_free' | 'flagged';

export interface SavedToolkitState {
  activePresetId: string;
  overridesByPreset: Record<string, Record<string, string>>;
}

export type SavedSavingsState = Record<string, SavingsSelectionEntry>;

const KEYS = {
  customTools: 'freewai_custom_tools_v2',
  votes: 'freewai_votes_v2',
  toolkit: 'freewai_toolkit_v2',
  savings: 'freewai_savings_v2',
} as const;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function loadCustomTools(): FreeTool[] {
  const data = safeRead<unknown>(KEYS.customTools, []);
  return Array.isArray(data) ? (data as FreeTool[]) : [];
}

export function saveCustomTools(tools: FreeTool[]): void {
  safeWrite(KEYS.customTools, tools);
}

export function loadVotes(): Record<string, VoteState> {
  const data = safeRead<unknown>(KEYS.votes, {});
  return data && typeof data === 'object' ? (data as Record<string, VoteState>) : {};
}

export function saveVotes(votes: Record<string, VoteState>): void {
  safeWrite(KEYS.votes, votes);
}

export function loadSavedToolkit(): SavedToolkitState | null {
  const data = safeRead<unknown>(KEYS.toolkit, null);
  if (
    data &&
    typeof data === 'object' &&
    'activePresetId' in data &&
    'overridesByPreset' in data &&
    typeof (data as SavedToolkitState).overridesByPreset === 'object'
  ) {
    return data as SavedToolkitState;
  }
  return null;
}

export function saveToolkit(state: SavedToolkitState): void {
  safeWrite(KEYS.toolkit, state);
}

export function loadSavedSavings(): SavedSavingsState | null {
  const data = safeRead<unknown>(KEYS.savings, null);
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as SavedSavingsState;
  }
  return null;
}

export function saveSavings(state: SavedSavingsState): void {
  safeWrite(KEYS.savings, state);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted clipboard permissions
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
