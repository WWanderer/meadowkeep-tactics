import { createAllHeroes } from '../data/classes.ts';
import { HUB_MAPS } from '../data/hubMaps.ts';
import { createEmptyMaterials, MATERIAL_ORDER, rollItemInstance } from '../data/items.ts';
import { createStarterQuests } from '../data/quests.ts';
import { SPELLS } from '../data/spells.ts';
import { emptyCharacteristicAlloc, type Hero, type HubMapId, type SaveState } from '../types.ts';
import { isWalkableTile } from './grid.ts';
import { inBounds, samePos } from './iso.ts';
import {
  getSpentCharacteristicPoints,
  getSpentSpellPoints,
  getTotalCharacteristicPoints,
  getTotalSpellPointsForLevel,
  MAX_HERO_LEVEL,
} from './progression.ts';

const SAVE_KEY = 'meadowkeep_tactics_save_v1';
export const SAVE_VERSION = 5;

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
    const defaultSummonerSpells = createAllHeroes().find((h) => h.classId === 'summoner')?.spellIds;
    for (const hero of roster) {
      hero.charPointsAlloc ??= emptyCharacteristicAlloc();
      hero.charPointsAlloc.tackle ??= 0;
      hero.charPointsAlloc.flee ??= 0;
      hero.spellRanks ??= {};
      hero.equipment ??= {};
      if (hero.classId === 'summoner' && defaultSummonerSpells && hero.spellIds.some((sid) => !SPELLS[sid])) {
        hero.spellIds = [...defaultSummonerSpells];
        for (const sid of Object.keys(hero.spellRanks)) {
          if (!SPELLS[sid]) delete hero.spellRanks[sid];
        }
        if (hero.spellBarOrder) {
          hero.spellBarOrder = hero.spellBarOrder.filter((sid) => Boolean(SPELLS[sid]));
        }
      }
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

    const currentHubMap: HubMapId =
      parsed.currentHubMap && parsed.currentHubMap in HUB_MAPS
        ? parsed.currentHubMap
        : 'town_square';
    const map = HUB_MAPS[currentHubMap];
    const rawPos = parsed.hubPos;
    const validPos =
      rawPos &&
      inBounds(rawPos, map.width, map.height) &&
      isWalkableTile(map.tiles[rawPos.y]?.[rawPos.x] ?? 'wall') &&
      !map.npcs.some((n) => samePos(n.pos, rawPos));
    const hubPos = validPos ? { ...rawPos } : { ...map.spawnPos };

    return {
      ...parsed,
      version: SAVE_VERSION,
      currentHubMap,
      hubPos,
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

export function setAllHeroesLevel(save: SaveState, level: number): void {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(level)));
  const heroes = new Set<Hero>([
    ...(Array.isArray(save.roster) ? save.roster : []),
    ...(Array.isArray(save.party) ? save.party : []),
  ]);
  for (const hero of heroes) {
    hero.level = lv;
    hero.xp = 0;
    if (getSpentCharacteristicPoints(hero) > getTotalCharacteristicPoints(lv)) {
      hero.charPointsAlloc = emptyCharacteristicAlloc();
    }
    const hasLockedRankedSpell = Object.entries(hero.spellRanks ?? {}).some(
      ([sid, rank]) => rank > 1 && (SPELLS[sid]?.unlockLevel ?? 1) > lv,
    );
    if (getSpentSpellPoints(hero) > getTotalSpellPointsForLevel(lv) || hasLockedRankedSpell) {
      hero.spellRanks = {};
    }
  }
}

export function grantAllMaterials(save: SaveState, amount = 99): void {
  const add = Math.max(0, Math.floor(amount));
  save.materials = { ...createEmptyMaterials(), ...save.materials };
  for (const mat of MATERIAL_ORDER) {
    save.materials[mat] = (save.materials[mat] ?? 0) + add;
  }
}

export function resetAllMaterials(save: SaveState): void {
  save.materials = createEmptyMaterials();
}

export function grantGold(save: SaveState, amount = 9999): void {
  save.gold += Math.max(0, Math.floor(amount));
}

export function resetGold(save: SaveState): void {
  save.gold = 0;
}
