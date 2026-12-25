import { createStarterParty } from '../data/classes.ts';
import { getItemById } from '../data/items.ts';
import { createStarterQuests } from '../data/quests.ts';
import type { SaveState } from '../types.ts';

const SAVE_KEY = 'meadowkeep_tactics_save_v1';

export function createInitialSave(): SaveState {
  return {
    version: 1,
    gold: 90,
    party: createStarterParty(),
    inventory: [getItemById('h_wool_cap'), getItemById('t_acorn_charm')],
    quests: createStarterQuests(),
    dungeonsCleared: 0,
    totalKills: 0,
    currentHubMap: 'town_square',
    hubPos: { x: 4, y: 6 },
    muted: false,
    musicMuted: false,
    sfxVolume: 0.7,
    musicVolume: 0.45,
  };
}

export function loadSave(storage?: Pick<Storage, 'getItem'>): SaveState {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return createInitialSave();
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as SaveState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.party) || parsed.party.length === 0) {
      return createInitialSave();
    }
    return {
      ...parsed,
      muted: Boolean(parsed.muted),
      musicMuted: typeof parsed.musicMuted === 'boolean' ? parsed.musicMuted : false,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.7,
      musicVolume: typeof parsed.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.musicVolume)) : 0.45,
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(save: SaveState, storage?: Pick<Storage, 'setItem'>): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota errors
  }
}

export function clearSave(storage?: Pick<Storage, 'removeItem'>): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  store.removeItem(SAVE_KEY);
}
