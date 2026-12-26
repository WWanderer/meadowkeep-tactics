import { getItemById, ITEM_SETS } from '../data/items.ts';
import { MAX_SPELL_RANK } from '../data/spells.ts';
import type {
  Blessing,
  CraftingRecipe,
  EnemyKind,
  GearItem,
  GearSlot,
  Hero,
  ItemSetDef,
  MaterialId,
  Quest,
  SaveState,
  SetId,
  StatBlock,
} from '../types.ts';

export interface ActiveSetSummary {
  activeSets: { set: ItemSetDef; count: number; has2: boolean; has4: boolean }[];
  stats: Partial<StatBlock>;
  healBonusPct: number;
  damageBonusPct: number;
  startShield: number;
}

export function getActiveSetBonuses(hero: Hero): ActiveSetSummary {
  const counts = new Map<SetId, number>();
  for (const item of Object.values(hero.equipment)) {
    if (!item?.setId) continue;
    counts.set(item.setId, (counts.get(item.setId) ?? 0) + 1);
  }

  const activeSets: { set: ItemSetDef; count: number; has2: boolean; has4: boolean }[] = [];
  const stats: Partial<StatBlock> = {};
  let healBonusPct = 0;
  let damageBonusPct = 0;
  let startShield = 0;

  const applyBonus = (bonus: ItemSetDef['bonus2']) => {
    if (bonus.stats) {
      for (const [k, v] of Object.entries(bonus.stats)) {
        const key = k as keyof StatBlock;
        if (typeof v === 'number') stats[key] = (stats[key] ?? 0) + v;
      }
    }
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

export function getSpentSpellPoints(hero: Hero): number {
  const ranks = hero.spellRanks ?? {};
  let spent = 0;
  for (const sid of hero.spellIds) {
    spent += Math.max(0, (ranks[sid] ?? 1) - 1);
  }
  return spent;
}

export function getAvailableSpellPoints(hero: Hero): number {
  return Math.max(0, hero.level - 1 - getSpentSpellPoints(hero));
}

export function upgradeHeroSpell(hero: Hero, spellId: string): boolean {
  if (!hero.spellIds.includes(spellId)) return false;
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

export function rollMaterialDrops(
  defeated: EnemyKind[],
  isElite = false,
  isBoss = false,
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
  const item = getItemById(recipe.itemId);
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

export function xpForNextLevel(level: number): number {
  return 80 + (level - 1) * 55;
}

export function getEffectiveStats(hero: Hero, blessings: Blessing[] = []): StatBlock {
  const lvlBonus = hero.level - 1;
  const stats: StatBlock = {
    maxHp: hero.baseStats.maxHp + lvlBonus * 14,
    ap: hero.baseStats.ap,
    mp: hero.baseStats.mp,
    physical: hero.baseStats.physical + lvlBonus * 3,
    magical: hero.baseStats.magical + lvlBonus * 3,
    armor: hero.baseStats.armor + lvlBonus * 2,
    initiative: hero.baseStats.initiative + lvlBonus * 2,
  };

  for (const item of Object.values(hero.equipment)) {
    if (!item) continue;
    for (const [k, v] of Object.entries(item.stats)) {
      const key = k as keyof StatBlock;
      if (typeof v === 'number') stats[key] += v;
    }
  }

  const setBonus = getActiveSetBonuses(hero);
  for (const [k, v] of Object.entries(setBonus.stats)) {
    const key = k as keyof StatBlock;
    if (typeof v === 'number') stats[key] += v;
  }

  for (const b of blessings) {
    if (b.modifier.stat && typeof b.modifier.value === 'number') {
      stats[b.modifier.stat] += b.modifier.value;
    }
  }

  return stats;
}

export function grantPartyXp(party: Hero[], xpAmount: number): { heroId: string; name: string; newLevel: number }[] {
  const levelUps: { heroId: string; name: string; newLevel: number }[] = [];
  for (const hero of party) {
    hero.xp += xpAmount;
    while (hero.xp >= xpForNextLevel(hero.level)) {
      hero.xp -= xpForNextLevel(hero.level);
      hero.level += 1;
      levelUps.push({ heroId: hero.id, name: hero.name, newLevel: hero.level });
    }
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
  const hero = save.party.find((h) => h.id === heroId);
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
  const hero = save.party.find((h) => h.id === heroId);
  if (!hero || !hero.equipment[slot]) return false;
  save.inventory.push(hero.equipment[slot]!);
  delete hero.equipment[slot];
  return true;
}

export function buyShopItem(save: SaveState, item: GearItem): boolean {
  if (save.gold < item.price) return false;
  save.gold -= item.price;
  save.inventory.push({ ...item, stats: { ...item.stats } });
  return true;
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
      const bossKills = kinds.filter((k) => k === 'gobking').length;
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
    rewardItem = getItemById(q.itemRewardId);
    save.inventory.push(rewardItem);
  }
  return { quest: q, rewardItem };
}
