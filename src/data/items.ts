import type { GearItem, Rarity } from '../types.ts';

export const ITEMS: GearItem[] = [
  // Starter & Common Weapons
  { id: 'w_wood_gauntlet', name: 'Ash Gauntlets', slot: 'weapon', rarity: 'common', price: 30, stats: { physical: 5, maxHp: 8 } },
  { id: 'w_ash_bow', name: 'Meadow Bow', slot: 'weapon', rarity: 'common', price: 30, stats: { physical: 6, initiative: 6 } },
  { id: 'w_clover_wand', name: 'Clover Wand', slot: 'weapon', rarity: 'common', price: 30, stats: { magical: 6, maxHp: 6 } },
  { id: 'w_oak_buckler', name: 'Oak Buckler', slot: 'weapon', rarity: 'common', price: 30, stats: { armor: 8, maxHp: 14 } },

  // Rare / Epic Weapons
  { id: 'w_bramble_fists', name: 'Bramble Knuckles', slot: 'weapon', rarity: 'rare', price: 75, stats: { physical: 13, maxHp: 12, initiative: 8 } },
  { id: 'w_gale_longbow', name: 'Gale Longbow', slot: 'weapon', rarity: 'rare', price: 80, stats: { physical: 14, mp: 1 } },
  { id: 'w_sun_staff', name: 'Sunpetal Staff', slot: 'weapon', rarity: 'rare', price: 80, stats: { magical: 15, maxHp: 14 } },
  { id: 'w_gobking_scepter', name: 'Gobking Scepter', slot: 'weapon', rarity: 'epic', price: 150, stats: { physical: 16, magical: 16, ap: 1 } },

  // Hats
  { id: 'h_wool_cap', name: 'Fluffy Wool Cap', slot: 'hat', rarity: 'common', price: 35, stats: { maxHp: 16, armor: 5 } },
  { id: 'h_scout_hood', name: 'Scout Hood', slot: 'hat', rarity: 'rare', price: 65, stats: { physical: 8, initiative: 12 } },
  { id: 'h_moss_crown', name: 'Mossy Circlet', slot: 'hat', rarity: 'rare', price: 65, stats: { magical: 10, maxHp: 18 } },
  { id: 'h_golden_helm', name: 'Royal Helm', slot: 'hat', rarity: 'epic', price: 135, stats: { maxHp: 35, armor: 16, initiative: 10 } },

  // Cloaks
  { id: 'c_linen_cape', name: 'Linen Cape', slot: 'cloak', rarity: 'common', price: 32, stats: { maxHp: 14, armor: 4 } },
  { id: 'c_wind_cloak', name: 'Windrunner Cloak', slot: 'cloak', rarity: 'rare', price: 78, stats: { mp: 1, initiative: 10 } },
  { id: 'c_guardian_mantle', name: 'Stone Mantle', slot: 'cloak', rarity: 'epic', price: 125, stats: { maxHp: 30, armor: 20 } },

  // Trinkets
  { id: 't_acorn_charm', name: 'Acorn Charm', slot: 'trinket', rarity: 'common', price: 40, stats: { maxHp: 15, initiative: 8 } },
  { id: 't_dew_ring', name: 'Morning Dew Ring', slot: 'trinket', rarity: 'rare', price: 75, stats: { magical: 11, armor: 6 } },
  { id: 't_star_brooch', name: 'Astral Brooch', slot: 'trinket', rarity: 'epic', price: 160, stats: { ap: 1, physical: 6, magical: 6 } },
];

export function getItemById(id: string): GearItem {
  const item = ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`Unknown item: ${id}`);
  return { ...item, stats: { ...item.stats } };
}

export function getShopItems(): GearItem[] {
  return ITEMS.filter((i) => i.price >= 32 && i.rarity !== 'epic' || i.id === 'c_guardian_mantle').map((i) => ({
    ...i,
    stats: { ...i.stats },
  }));
}

export function rollLootItem(roomIndex: number, isBoss: boolean): GearItem {
  const pool = ITEMS.filter((i) => {
    if (isBoss) return i.rarity === 'rare' || i.rarity === 'epic';
    if (roomIndex >= 2) return i.rarity === 'common' || i.rarity === 'rare';
    return i.rarity === 'common' || (i.rarity === 'rare' && Math.random() < 0.35);
  });
  const pick = pool[Math.floor(Math.random() * pool.length)] ?? ITEMS[0];
  return { ...pick, stats: { ...pick.stats } };
}

export function rarityColor(rarity: Rarity): string {
  if (rarity === 'epic') return '#8e44ad';
  if (rarity === 'rare') return '#2980b9';
  return '#6c7a89';
}
