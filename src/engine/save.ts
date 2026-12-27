import { createAllHeroes } from '../data/classes.ts';
import { createEmptyMaterials, rollItemInstance } from '../data/items.ts';
import { createStarterQuests } from '../data/quests.ts';
import { emptyCharacteristicAlloc, type SaveState } from '../types.ts';

const SAVE_KEY = 'meadowkeep_tactics_save_v1';
export const SAVE_VERSION = 3;

export function createInitialSave(): SaveState {
  const roster = createAllHeroes();
  const activePartyIds = roster.slice(0, 4).map((h) => h.id);
  return {
    version: SAVE_VERSION,
    gold: 120,
    party: roster.slice(0, 4),
    roster,
    activePartyIds,
    inventory: [
      rollItemInstance('h_wool_cap', 'midpoint'),
      rollItemInstance('t_acorn_charm', 'midpoint'),
    ],
    materials: createEmptyMaterials(),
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
    // Clean reset for pre-elemental saves (no legacy converter)
    if (
      !parsed ||
      parsed.version !== SAVE_VERSION ||
      !Array.isArray(parsed.party) ||
      parsed.party.length === 0
    ) {
      return createInitialSave();
    }

    const roster =
      Array.isArray(parsed.roster) && parsed.roster.length > 0 ? parsed.roster : parsed.party;
    for (const hero of roster) {
      hero.charPointsAlloc ??= emptyCharacteristicAlloc();
      hero.spellRanks ??= {};
      hero.equipment ??= {};
    }
    const rosterById = new Map(roster.map((h) => [h.id, h]));
    const rawActive =
      Array.isArray(parsed.activePartyIds) && parsed.activePartyIds.length > 0
        ? parsed.activePartyIds
        : parsed.party.map((h) => h.id);
    const activePartyIds = Array.from(new Set(rawActive.filter((id) => rosterById.has(id)))).slice(0, 4);
    for (const h of roster) {
      if (activePartyIds.length >= 4) break;
      if (!activePartyIds.includes(h.id)) activePartyIds.push(h.id);
    }
    const party = activePartyIds.map((id) => rosterById.get(id)!).filter(Boolean);

    return {
      ...parsed,
      version: SAVE_VERSION,
      roster,
      activePartyIds,
      party,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      materials: { ...createEmptyMaterials(), ...parsed.materials },
      muted: parsed.muted,
      musicMuted: typeof parsed.musicMuted === 'boolean' ? parsed.musicMuted : false,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.7,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : 0.45,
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
