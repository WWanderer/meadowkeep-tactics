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

function migrateHeroOnLoad(hero: Hero, defaultSpellsByClass: Map<string, string[]>): void {
  hero.charPointsAlloc ??= emptyCharacteristicAlloc();
  hero.charPointsAlloc.tackle ??= 0;
  hero.charPointsAlloc.flee ??= 0;
  hero.spellRanks ??= {};
  hero.equipment ??= {};
  const defaults = defaultSpellsByClass.get(hero.classId);
  if (!defaults) return;
  if (!hero.spellIds.some((sid) => !SPELLS[sid])) return;
  hero.spellIds = [...defaults];
  for (const sid of Object.keys(hero.spellRanks)) {
    if (!SPELLS[sid]) delete hero.spellRanks[sid];
  }
  if (hero.spellBarOrder) {
    hero.spellBarOrder = hero.spellBarOrder.filter((sid) => Boolean(SPELLS[sid]));
  }
}

function resolveLoadedHubPos(
  parsed: Partial<SaveState>,
): { currentHubMap: HubMapId; hubPos: { x: number; y: number } } {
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
  return { currentHubMap, hubPos: validPos ? { ...rawPos } : { ...map.spawnPos } };
}

function clampUnitInterval(val: unknown, fallback: number): number {
  return typeof val === 'number' ? Math.max(0, Math.min(1, val)) : fallback;
}

function isValidParsedSave(parsedRaw: unknown): parsedRaw is Partial<SaveState> & { party: Hero[] } {
  if (!parsedRaw || typeof parsedRaw !== 'object') return false;
  const parsed = parsedRaw as Partial<SaveState>;
  return parsed.version === SAVE_VERSION && Array.isArray(parsed.party) && parsed.party.length > 0;
}

function hydrateSaveFromParsed(parsed: Partial<SaveState> & { party: Hero[] }): SaveState {
  const roster = Array.isArray(parsed.roster) && parsed.roster.length > 0 ? parsed.roster : parsed.party;
  const defaultSpellsByClass = new Map(createAllHeroes().map((h) => [h.classId, h.spellIds]));
  for (const hero of roster) migrateHeroOnLoad(hero, defaultSpellsByClass);

  const rosterById = new Map(roster.map((h) => [h.id, h]));
  const rawActive =
    Array.isArray(parsed.activePartyIds) && parsed.activePartyIds.length > 0
      ? parsed.activePartyIds
      : parsed.party.map((h) => h.id);
  const activePartyIds = Array.from(new Set(rawActive.filter((id) => rosterById.has(id)))).slice(0, 4);
  if (activePartyIds.length === 0 && roster.length > 0) activePartyIds.push(roster[0].id);
  const party = activePartyIds.flatMap((id) => {
    const hero = rosterById.get(id);
    return hero ? [hero] : [];
  });

  const { currentHubMap, hubPos } = resolveLoadedHubPos(parsed);
  const base = createInitialSave();
  return {
    ...base,
    ...parsed,
    version: SAVE_VERSION,
    gold: typeof parsed.gold === 'number' ? parsed.gold : base.gold,
    quests: Array.isArray(parsed.quests) ? parsed.quests : base.quests,
    dungeonsCleared: typeof parsed.dungeonsCleared === 'number' ? parsed.dungeonsCleared : base.dungeonsCleared,
    totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : base.totalKills,
    currentHubMap,
    hubPos,
    roster,
    activePartyIds,
    party,
    inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
    materials: { ...createEmptyMaterials(), ...parsed.materials },
    muted: typeof parsed.muted === 'boolean' ? parsed.muted : base.muted,
    musicMuted: typeof parsed.musicMuted === 'boolean' ? parsed.musicMuted : false,
    sfxVolume: clampUnitInterval(parsed.sfxVolume, 0.7),
    musicVolume: clampUnitInterval(parsed.musicVolume, 0.45),
  };
}

export function loadSave(storage?: Pick<Storage, 'getItem'>): SaveState {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return createInitialSave();
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return createInitialSave();
    const parsedRaw: unknown = JSON.parse(raw);
    if (!isValidParsedSave(parsedRaw)) return createInitialSave();
    return hydrateSaveFromParsed(parsedRaw);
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
