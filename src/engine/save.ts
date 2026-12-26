import { createAllHeroes } from '../data/classes.ts';
import { createEmptyMaterials, getItemById, ITEMS } from '../data/items.ts';
import { createStarterQuests } from '../data/quests.ts';
import type { GearItem, GearSlot, Hero, SaveState } from '../types.ts';

const SAVE_KEY = 'meadowkeep_tactics_save_v1';

const REPLACED_SPELL_MAP: Record<string, string> = {
  brawler_blast_trap: 'brawler_rock_throw',
  archer_focus: 'archer_retreat',
  archer_venom: 'archer_pindown',
  archer_snare_trap: 'archer_magic_arrow',
  healer_mend: 'healer_gust',
  tank_aegis: 'tank_charge',
  tank_slam: 'tank_roar',
};

export function createInitialSave(): SaveState {
  const roster = createAllHeroes();
  const activePartyIds = roster.slice(0, 4).map((h) => h.id);
  return {
    version: 1,
    gold: 90,
    party: roster.slice(0, 4),
    roster,
    activePartyIds,
    inventory: [getItemById('h_wool_cap'), getItemById('t_acorn_charm')],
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
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.party) || parsed.party.length === 0) {
      return createInitialSave();
    }
    const itemById = new Map(ITEMS.map((i) => [i.id, i]));
    const syncSetId = (item: GearItem): GearItem => {
      const def = itemById.get(item.id);
      return def?.setId && !item.setId ? { ...item, setId: def.setId } : item;
    };

    const allDefaults = createAllHeroes();
    const defaultByClass = new Map(allDefaults.map((h) => [h.classId, h]));
    const sourceHeroes = Array.isArray(parsed.roster) && parsed.roster.length > 0 ? parsed.roster : parsed.party;

    const migratedRoster: Hero[] = sourceHeroes.map((hero) => {
      const def = defaultByClass.get(hero.classId);
      const oldRanks = hero.spellRanks ?? {};
      const nextRanks: Record<string, number> = {};
      for (const [sid, rank] of Object.entries(oldRanks)) {
        const mappedId = REPLACED_SPELL_MAP[sid] ?? sid;
        if (typeof rank === 'number' && rank > 1) {
          nextRanks[mappedId] = Math.max(nextRanks[mappedId] ?? 1, rank);
        }
      }
      const equipment: Partial<Record<GearSlot, GearItem>> = {};
      for (const [slot, item] of Object.entries(hero.equipment ?? {})) {
        if (item) equipment[slot as GearSlot] = syncSetId(item);
      }
      const baseStats = def
        ? {
            ...hero.baseStats,
            mp: hero.classId === 'tank' ? Math.max(4, hero.baseStats.mp) : hero.baseStats.mp,
          }
        : hero.baseStats;
      return {
        ...hero,
        baseStats,
        spellIds: def ? [...def.spellIds] : [...hero.spellIds],
        spellRanks: nextRanks,
        equipment,
      };
    });

    // Append any newly added hero classes missing from older saves
    const presentIds = new Set(migratedRoster.map((h) => h.id));
    for (const def of allDefaults) {
      if (!presentIds.has(def.id)) {
        migratedRoster.push(def);
        presentIds.add(def.id);
      }
    }

    const rosterById = new Map(migratedRoster.map((h) => [h.id, h]));
    const rawActive =
      Array.isArray(parsed.activePartyIds) && parsed.activePartyIds.length > 0
        ? parsed.activePartyIds
        : parsed.party.map((h) => h.id);
    const activePartyIds = Array.from(new Set(rawActive.filter((id) => rosterById.has(id)))).slice(0, 4);
    for (const h of migratedRoster) {
      if (activePartyIds.length >= 4) break;
      if (!activePartyIds.includes(h.id)) activePartyIds.push(h.id);
    }
    const activeParty = activePartyIds.map((id) => rosterById.get(id)!).filter(Boolean);

    return {
      ...parsed,
      roster: migratedRoster,
      activePartyIds,
      party: activeParty,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory.map(syncSetId) : [],
      materials: { ...createEmptyMaterials(), ...(parsed.materials ?? {}) },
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
