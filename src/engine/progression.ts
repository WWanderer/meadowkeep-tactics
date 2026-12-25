import { getItemById } from '../data/items.ts';
import type { Blessing, EnemyKind, GearItem, GearSlot, Hero, Quest, SaveState, StatBlock } from '../types.ts';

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
  grantPartyXp(save.party, q.xpReward);
  let rewardItem: GearItem | undefined;
  if (q.itemRewardId) {
    rewardItem = getItemById(q.itemRewardId);
    save.inventory.push(rewardItem);
  }
  return { quest: q, rewardItem };
}
