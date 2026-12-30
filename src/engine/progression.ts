import { BIOMES } from '../data/biomes.ts';
import { ITEM_SETS, rollItemInstance } from '../data/items.ts';
import { MAX_SPELL_RANK, SPELLS } from '../data/spells.ts';
import {
  type Blessing,
  type CraftingRecipe,
  type DungeonId,
  ELEMENT_ORDER,
  type ElementId,
  emptyCharacteristicAlloc,
  type EnemyKind,
  type GearItem,
  type GearSlot,
  type Hero,
  type ItemSetDef,
  type ItemStats,
  type MaterialId,
  type Quest,
  type SaveState,
  type SetId,
  type StatBlock,
  zeroElementStats,
} from '../types.ts';

export const MAX_HERO_LEVEL = 20;
export const CHAR_POINTS_PER_LEVEL = 15;
export const AUTO_HP_PER_LEVEL = 10;
export const BONUS_SP_LEVELS = new Set([5, 10, 15, 20]);

export interface ActiveSetSummary {
  activeSets: { set: ItemSetDef; count: number; has2: boolean; has4: boolean }[];
  stats: ItemStats;
  healBonusPct: number;
  damageBonusPct: number;
  startShield: number;
}

export function mergeItemStats(target: ItemStats, add: ItemStats): void {
  if (add.maxHp) target.maxHp = (target.maxHp ?? 0) + add.maxHp;
  if (add.ap) target.ap = (target.ap ?? 0) + add.ap;
  if (add.mp) target.mp = (target.mp ?? 0) + add.mp;
  if (add.initiative) target.initiative = (target.initiative ?? 0) + add.initiative;
  if (add.guile) target.guile = (target.guile ?? 0) + add.guile;
  if (add.tackle) target.tackle = (target.tackle ?? 0) + add.tackle;
  if (add.flee) target.flee = (target.flee ?? 0) + add.flee;
  if (add.rangeBonus) target.rangeBonus = (target.rangeBonus ?? 0) + add.rangeBonus;
  if (add.critChance) target.critChance = (target.critChance ?? 0) + add.critChance;
  if (add.critMult) target.critMult = (target.critMult ?? 0) + add.critMult;
  if (add.allElem) target.allElem = (target.allElem ?? 0) + add.allElem;
  if (add.allRes) target.allRes = (target.allRes ?? 0) + add.allRes;
  if (add.elem) {
    target.elem ??= {};
    for (const el of ELEMENT_ORDER) {
      const v = add.elem[el];
      if (v) target.elem[el] = (target.elem[el] ?? 0) + v;
    }
  }
  if (add.res) {
    target.res ??= {};
    for (const el of ELEMENT_ORDER) {
      const v = add.res[el];
      if (v) target.res[el] = (target.res[el] ?? 0) + v;
    }
  }
}

export function getActiveSetBonuses(hero: Hero): ActiveSetSummary {
  const counts = new Map<SetId, number>();
  for (const item of Object.values(hero.equipment)) {
    if (!item?.setId) continue;
    counts.set(item.setId, (counts.get(item.setId) ?? 0) + 1);
  }

  const activeSets: { set: ItemSetDef; count: number; has2: boolean; has4: boolean }[] = [];
  const stats: ItemStats = {};
  let healBonusPct = 0;
  let damageBonusPct = 0;
  let startShield = 0;

  const applyBonus = (bonus: ItemSetDef['bonus2']) => {
    if (bonus.stats) mergeItemStats(stats, bonus.stats);
    if (bonus.healBonusPct) healBonusPct += bonus.healBonusPct;
    if (bonus.damageBonusPct) damageBonusPct += bonus.damageBonusPct;
    if (bonus.startShield) startShield += bonus.startShield;
  };

  for (const [setId, count] of counts) {
    const set = ITEM_SETS[setId];
    if (!set) continue;
    const has2 = count >= 2;
    const has4 = count >= 4;
    activeSets.push({ set, count, has2, has4 });
    if (has2) applyBonus(set.bonus2);
    if (has4) applyBonus(set.bonus4);
  }

  return { activeSets, stats, healBonusPct, damageBonusPct, startShield };
}

// --- Spell Progression (23 SP by Lv. 20) ---

export function getTotalSpellPointsForLevel(level: number): number {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, level));
  let total = lv - 1;
  for (const milestone of BONUS_SP_LEVELS) {
    if (lv >= milestone) total += 1;
  }
  return total;
}

export function getUnlockedSpellIds(hero: Hero): string[] {
  return hero.spellIds.filter((sid) => {
    const sp = SPELLS[sid];
    return sp ? hero.level >= sp.unlockLevel : false;
  });
}

export function getSpentSpellPoints(hero: Hero): number {
  const ranks = hero.spellRanks ?? {};
  let spent = 0;
  for (const sid of hero.spellIds) {
    spent += Math.max(0, (ranks[sid] ?? 1) - 1);
  }
  return spent;
}

export function getAvailableSpellPoints(hero: Hero): number {
  return Math.max(0, getTotalSpellPointsForLevel(hero.level) - getSpentSpellPoints(hero));
}

export function upgradeHeroSpell(hero: Hero, spellId: string): boolean {
  if (!hero.spellIds.includes(spellId)) return false;
  const sp = SPELLS[spellId];
  if (!sp || hero.level < sp.unlockLevel) return false;
  if (getAvailableSpellPoints(hero) <= 0) return false;
  const ranks = hero.spellRanks ?? (hero.spellRanks = {});
  const cur = ranks[spellId] ?? 1;
  if (cur >= MAX_SPELL_RANK) return false;
  ranks[spellId] = cur + 1;
  return true;
}

export function resetHeroSpellRanks(hero: Hero): void {
  hero.spellRanks = {};
}

// --- Characteristic Points (15/lvl, decreasing ROI brackets) ---

export function elemNextPointCost(investedPct: number): number {
  return Math.floor(Math.max(0, investedPct) / 100) + 1;
}

export function getElemPointsSpent(investedPct: number): number {
  let rem = Math.max(0, Math.floor(investedPct));
  let cost = 0;
  let tier = 1;
  while (rem > 0) {
    const take = Math.min(100, rem);
    cost += take * tier;
    rem -= take;
    tier += 1;
  }
  return cost;
}

export function getSpentCharacteristicPoints(hero: Hero): number {
  const a = hero.charPointsAlloc;
  if (!a) return 0;
  const elemCost = ELEMENT_ORDER.reduce((sum, el) => sum + getElemPointsSpent(a.elem[el] ?? 0), 0);
  return a.vit + a.guile * 2 + (a.tackle ?? 0) * 2 + (a.flee ?? 0) * 2 + elemCost;
}

export function getTotalCharacteristicPoints(level: number): number {
  return Math.max(0, (Math.min(MAX_HERO_LEVEL, Math.max(1, level)) - 1) * CHAR_POINTS_PER_LEVEL);
}

export function getAvailableCharacteristicPoints(hero: Hero): number {
  return Math.max(0, getTotalCharacteristicPoints(hero.level) - getSpentCharacteristicPoints(hero));
}

export function investCharacteristic(
  hero: Hero,
  stat: 'vit' | 'guile' | 'tackle' | 'flee' | ElementId,
  amount = 1,
): number {
  const alloc = (hero.charPointsAlloc ??= emptyCharacteristicAlloc());
  alloc.tackle ??= 0;
  alloc.flee ??= 0;
  let gained = 0;
  for (let i = 0; i < amount; i++) {
    const avail = getAvailableCharacteristicPoints(hero);
    if (stat === 'vit') {
      if (avail < 1) break;
      alloc.vit += 1;
      gained += 1;
    } else if (stat === 'guile' || stat === 'tackle' || stat === 'flee') {
      if (avail < 2) break;
      alloc[stat] += 1;
      gained += 1;
    } else {
      const cur = alloc.elem[stat] ?? 0;
      if (cur >= 300) break;
      const cost = elemNextPointCost(cur);
      if (avail < cost) break;
      alloc.elem[stat] = cur + 1;
      gained += 1;
    }
  }
  return gained;
}

export function respecCharacteristics(hero: Hero): void {
  hero.charPointsAlloc = emptyCharacteristicAlloc();
}

// --- Material Drops & Crafting ---

export function rollMaterialDrops(
  defeated: EnemyKind[],
  isElite = false,
  isBoss = false,
  dungeonId?: DungeonId,
): Partial<Record<MaterialId, number>> {
  const drops: Partial<Record<MaterialId, number>> = {};
  const add = (id: MaterialId, n: number) => {
    if (n <= 0) return;
    drops[id] = (drops[id] ?? 0) + n;
  };

  for (const kind of defeated) {
    if (kind === 'wooling') add('wool_tuft', isElite ? 2 : 1);
    else if (kind === 'slime') add('slime_gel', isElite ? 2 : 1);
    else if (kind === 'goblin') add('goblin_scrap', isElite ? 2 : 1);
    else if (kind === 'shaman') add('hex_totem', isElite ? 2 : 1);
    else if (kind === 'gobking') add('crown_shard', 2);
    else if (kind === 'acid_spitter' || kind === 'mire_brute') add('bog_sludge', isElite ? 2 : 1);
    else if (kind === 'spore_weaver') add('spore_cap', isElite ? 2 : 1);
    else if (kind === 'bog_matriarch') add('matriarch_heart', 2);
  }
  if (dungeonId && BIOMES[dungeonId]) {
    const mats = BIOMES[dungeonId].dropMaterials;
    if (mats.length > 0 && isBoss) add(mats[mats.length - 1], 1);
    else if (mats.length > 0 && isElite) add(mats[0], 1);
  }
  if (isBoss) add('forge_dust', 4);
  else if (isElite) add('forge_dust', 2);
  return drops;
}

export function addMaterials(save: SaveState, drops: Partial<Record<MaterialId, number>>): void {
  for (const [k, v] of Object.entries(drops)) {
    const id = k as MaterialId;
    if (typeof v === 'number' && v > 0) {
      save.materials[id] = (save.materials[id] ?? 0) + v;
    }
  }
}

export function salvageInventoryItem(
  save: SaveState,
  itemIndex: number,
): { dust: number; itemName: string } | null {
  const item = save.inventory[itemIndex];
  if (!item) return null;
  const dust = item.rarity === 'epic' ? 12 : item.rarity === 'rare' ? 5 : 2;
  save.inventory.splice(itemIndex, 1);
  save.materials.forge_dust = (save.materials.forge_dust ?? 0) + dust;
  return { dust, itemName: item.name };
}

export function canCraftRecipe(save: SaveState, recipe: CraftingRecipe): boolean {
  if (save.gold < recipe.goldCost) return false;
  for (const [k, req] of Object.entries(recipe.materials)) {
    const id = k as MaterialId;
    if (typeof req === 'number' && (save.materials[id] ?? 0) < req) return false;
  }
  return true;
}

export function getMaxCraftableQty(save: SaveState, recipe: CraftingRecipe): number {
  let max = recipe.goldCost > 0 ? Math.floor(save.gold / recipe.goldCost) : 99;
  for (const [k, req] of Object.entries(recipe.materials)) {
    const id = k as MaterialId;
    if (typeof req === 'number' && req > 0) {
      max = Math.min(max, Math.floor((save.materials[id] ?? 0) / req));
    }
  }
  return Math.max(0, max);
}

export function craftRecipe(save: SaveState, recipe: CraftingRecipe): GearItem | null {
  if (!canCraftRecipe(save, recipe)) return null;
  save.gold -= recipe.goldCost;
  for (const [k, req] of Object.entries(recipe.materials)) {
    const id = k as MaterialId;
    if (typeof req === 'number') save.materials[id] = (save.materials[id] ?? 0) - req;
  }
  const item = rollItemInstance(recipe.itemId, 'random');
  save.inventory.push(item);
  return item;
}

export function craftRecipeBatch(save: SaveState, recipe: CraftingRecipe, qty: number): GearItem[] {
  const count = Math.min(Math.max(0, Math.floor(qty)), getMaxCraftableQty(save, recipe));
  const crafted: GearItem[] = [];
  for (let i = 0; i < count; i++) {
    const item = craftRecipe(save, recipe);
    if (!item) break;
    crafted.push(item);
  }
  return crafted;
}

// --- XP & Effective Stats ---

export function xpForNextLevel(level: number): number {
  return 80 + (level - 1) * 55;
}

function applyItemStatsToBlock(stats: StatBlock, src: ItemStats): void {
  if (src.maxHp) stats.maxHp += src.maxHp;
  if (src.ap) stats.ap += src.ap;
  if (src.mp) stats.mp += src.mp;
  if (src.rangeBonus) stats.range += src.rangeBonus;
  if (src.initiative) stats.initiative += src.initiative;
  if (src.guile) stats.guile += src.guile;
  if (src.tackle) stats.tackle = (stats.tackle ?? 0) + src.tackle;
  if (src.flee) stats.flee = (stats.flee ?? 0) + src.flee;
  if (src.critChance) stats.critChance = (stats.critChance ?? 5) + src.critChance;
  if (src.critMult) stats.critMult = (stats.critMult ?? 1.5) + src.critMult;
  if (src.allElem) {
    for (const el of ELEMENT_ORDER) stats.elem[el] += src.allElem;
  }
  if (src.allRes) {
    for (const el of ELEMENT_ORDER) stats.res[el] += src.allRes;
  }
  if (src.elem) {
    for (const el of ELEMENT_ORDER) {
      if (src.elem[el]) stats.elem[el] += src.elem[el];
    }
  }
  if (src.res) {
    for (const el of ELEMENT_ORDER) {
      if (src.res[el]) stats.res[el] += src.res[el];
    }
  }
}

export function getEffectiveStats(hero: Hero, blessings: Blessing[] = []): StatBlock {
  const lvlBonus = Math.max(0, hero.level - 1);
  const alloc = hero.charPointsAlloc;
  const elem = zeroElementStats();
  const res = zeroElementStats();
  for (const el of ELEMENT_ORDER) {
    elem[el] = (hero.baseStats.elem?.[el] ?? 0) + (alloc?.elem?.[el] ?? 0);
    res[el] = hero.baseStats.res?.[el] ?? 0;
  }

  const stats: StatBlock = {
    maxHp: hero.baseStats.maxHp + lvlBonus * AUTO_HP_PER_LEVEL + (alloc?.vit ?? 0) * 2,
    ap: hero.baseStats.ap,
    mp: hero.baseStats.mp,
    range: hero.baseStats.range ?? 0,
    initiative: hero.baseStats.initiative + lvlBonus * 2,
    guile: (hero.baseStats.guile ?? 0) + (alloc?.guile ?? 0),
    tackle: (hero.baseStats.tackle ?? 0) + (alloc?.tackle ?? 0),
    flee: (hero.baseStats.flee ?? 0) + (alloc?.flee ?? 0),
    critChance: hero.baseStats.critChance ?? 5,
    critMult: hero.baseStats.critMult ?? 1.5,
    elem,
    res,
  };

  for (const item of Object.values(hero.equipment)) {
    if (!item) continue;
    applyItemStatsToBlock(stats, item.stats);
  }

  const setBonus = getActiveSetBonuses(hero);
  applyItemStatsToBlock(stats, setBonus.stats);

  for (const b of blessings) {
    if (b.modifier.stat && typeof b.modifier.value === 'number') {
      stats[b.modifier.stat] += b.modifier.value;
    }
    if (b.modifier.allElem) {
      for (const el of ELEMENT_ORDER) stats.elem[el] += b.modifier.allElem;
    }
    if (b.modifier.allRes) {
      for (const el of ELEMENT_ORDER) stats.res[el] += b.modifier.allRes;
    }
  }

  return stats;
}

export function grantPartyXp(
  party: Hero[],
  xpAmount: number,
): { heroId: string; name: string; newLevel: number }[] {
  const levelUps: { heroId: string; name: string; newLevel: number }[] = [];
  for (const hero of party) {
    if (hero.level >= MAX_HERO_LEVEL) {
      hero.xp = 0;
      continue;
    }
    hero.xp += xpAmount;
    while (hero.level < MAX_HERO_LEVEL && hero.xp >= xpForNextLevel(hero.level)) {
      hero.xp -= xpForNextLevel(hero.level);
      hero.level += 1;
      levelUps.push({ heroId: hero.id, name: hero.name, newLevel: hero.level });
    }
    if (hero.level >= MAX_HERO_LEVEL) hero.xp = 0;
  }
  return levelUps;
}

export function syncSaveParty(save: SaveState): void {
  if (!save.roster || save.roster.length === 0) return;
  const byId = new Map(save.roster.map((h) => [h.id, h]));
  const ids = (save.activePartyIds ?? save.party.map((h) => h.id)).filter((id) => byId.has(id));
  save.activePartyIds = ids;
  save.party = ids.map((id) => byId.get(id)!).filter(Boolean);
}

export function toggleRosterHero(save: SaveState, heroId: string): boolean {
  if (!save.roster || !save.roster.some((h) => h.id === heroId)) return false;
  const ids = [...(save.activePartyIds ?? save.party.map((h) => h.id))];
  const idx = ids.indexOf(heroId);
  if (idx >= 0) {
    if (ids.length <= 1) return false;
    ids.splice(idx, 1);
  } else {
    if (ids.length >= 4) return false;
    ids.push(heroId);
  }
  save.activePartyIds = ids;
  syncSaveParty(save);
  return true;
}

export function grantRosterXp(
  save: SaveState,
  xpAmount: number,
): { heroId: string; name: string; newLevel: number }[] {
  const activeUps = grantPartyXp(save.party, xpAmount);
  if (save.roster && save.roster.length > 0) {
    const activeIds = new Set(save.party.map((h) => h.id));
    const bench = save.roster.filter((h) => !activeIds.has(h.id));
    const benchXp = Math.round(xpAmount * 0.5);
    if (bench.length > 0 && benchXp > 0) {
      grantPartyXp(bench, benchXp);
    }
  }
  return activeUps;
}

export function equipItem(save: SaveState, heroId: string, itemIndex: number): boolean {
  const hero = save.party.find((h) => h.id === heroId) ?? save.roster?.find((h) => h.id === heroId);
  const item = save.inventory[itemIndex];
  if (!hero || !item) return false;

  const slot: GearSlot = item.slot;
  const prev = hero.equipment[slot];
  hero.equipment[slot] = item;
  save.inventory.splice(itemIndex, 1);
  if (prev) save.inventory.push(prev);
  return true;
}

export function unequipItem(save: SaveState, heroId: string, slot: GearSlot): boolean {
  const hero = save.party.find((h) => h.id === heroId) ?? save.roster?.find((h) => h.id === heroId);
  if (!hero || !hero.equipment[slot]) return false;
  save.inventory.push(hero.equipment[slot]);
  delete hero.equipment[slot];
  return true;
}

export function buyShopItem(save: SaveState, templateId: string, price: number): GearItem | null {
  if (save.gold < price) return null;
  save.gold -= price;
  const rolled = rollItemInstance(templateId, 'random');
  save.inventory.push(rolled);
  return rolled;
}

export function sellInventoryItem(save: SaveState, itemIndex: number): number {
  const item = save.inventory[itemIndex];
  if (!item) return 0;
  const value = Math.max(5, Math.floor(item.price * 0.5));
  save.inventory.splice(itemIndex, 1);
  save.gold += value;
  return value;
}

export function recordKillsForQuests(save: SaveState, kinds: EnemyKind[]): void {
  save.totalKills += kinds.length;
  for (const q of save.quests) {
    if (!q.accepted || q.turnedIn) continue;
    if (q.targetType === 'kill_any') {
      q.progress = Math.min(q.targetCount, q.progress + kinds.length);
    } else if (q.targetType === 'kill_boss') {
      const bossKills = kinds.filter((k) => k === 'gobking' || k === 'bog_matriarch').length;
      q.progress = Math.min(q.targetCount, q.progress + bossKills);
    }
    if (q.progress >= q.targetCount) q.completed = true;
  }
}

export function recordDungeonClearForQuests(save: SaveState): void {
  save.dungeonsCleared += 1;
  for (const q of save.quests) {
    if (!q.accepted || q.turnedIn) continue;
    if (q.targetType === 'clear_dungeon') {
      q.progress = Math.min(q.targetCount, q.progress + 1);
      if (q.progress >= q.targetCount) q.completed = true;
    }
  }
}

export function turnInQuest(save: SaveState, questId: string): { quest: Quest; rewardItem?: GearItem } | null {
  const q = save.quests.find((x) => x.id === questId);
  if (!q || !q.completed || q.turnedIn) return null;
  q.turnedIn = true;
  save.gold += q.goldReward;
  grantRosterXp(save, q.xpReward);
  let rewardItem: GearItem | undefined;
  if (q.itemRewardId) {
    rewardItem = rollItemInstance(q.itemRewardId, 'random');
    save.inventory.push(rewardItem);
  }
  return { quest: q, rewardItem };
}
