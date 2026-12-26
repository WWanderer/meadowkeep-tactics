import type { CraftingRecipe, GearItem, ItemSetDef, MaterialId, Rarity, SetId } from '../types.ts';

export const MATERIALS: Record<MaterialId, { id: MaterialId; name: string; icon: string }> = {
  wool_tuft: { id: 'wool_tuft', name: 'Wool Tuft', icon: '🧶' },
  slime_gel: { id: 'slime_gel', name: 'Slime Gel', icon: '🫧' },
  goblin_scrap: { id: 'goblin_scrap', name: 'Goblin Scrap', icon: '🔩' },
  hex_totem: { id: 'hex_totem', name: 'Hex Totem', icon: '🧿' },
  crown_shard: { id: 'crown_shard', name: 'Crown Shard', icon: '👑' },
  forge_dust: { id: 'forge_dust', name: 'Forge Dust', icon: '✨' },
  bog_sludge: { id: 'bog_sludge', name: 'Bog Sludge', icon: '🧪' },
  spore_cap: { id: 'spore_cap', name: 'Spore Cap', icon: '🍄' },
  matriarch_heart: { id: 'matriarch_heart', name: 'Matriarch Heart', icon: '💜' },
};

export const MATERIAL_ORDER: MaterialId[] = [
  'wool_tuft',
  'slime_gel',
  'goblin_scrap',
  'hex_totem',
  'crown_shard',
  'bog_sludge',
  'spore_cap',
  'matriarch_heart',
  'forge_dust',
];

export function createEmptyMaterials(): Record<MaterialId, number> {
  return {
    wool_tuft: 0,
    slime_gel: 0,
    goblin_scrap: 0,
    hex_totem: 0,
    crown_shard: 0,
    forge_dust: 0,
    bog_sludge: 0,
    spore_cap: 0,
    matriarch_heart: 0,
  };
}

export const ITEM_SETS: Record<SetId, ItemSetDef> = {
  wooling: {
    id: 'wooling',
    name: 'Woolling Set',
    color: '#b45309',
    bonus2: { stats: { maxHp: 25, armor: 8 }, label: '+25 HP, +8 Armor' },
    bonus4: { stats: { ap: 1, physical: 10 }, label: '+1 AP, +10 Phys' },
  },
  slime: {
    id: 'slime',
    name: 'Slime Set',
    color: '#15803d',
    bonus2: { stats: { magical: 12, maxHp: 15 }, label: '+12 Mag, +15 HP' },
    bonus4: { stats: { ap: 1 }, healBonusPct: 0.15, label: '+1 AP, +15% Heal' },
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin Set',
    color: '#b91c1c',
    bonus2: { stats: { physical: 10, initiative: 12 }, label: '+10 Phys, +12 Init' },
    bonus4: { stats: { mp: 1 }, damageBonusPct: 0.15, label: '+1 MP, +15% Dmg' },
  },
  gobking: {
    id: 'gobking',
    name: 'Royal Gobking',
    color: '#7e22ce',
    bonus2: { stats: { physical: 20, magical: 20, maxHp: 30 }, label: '+20 Phys, +20 Mag, +30 HP' },
    bonus4: { stats: { ap: 1, mp: 1 }, startShield: 15, label: '+1 AP, +1 MP, +15 Start Shield' },
  },
  bog: {
    id: 'bog',
    name: 'Bog Matriarch',
    color: '#4d7c0f',
    bonus2: { stats: { magical: 25, maxHp: 25 }, label: '+25 Mag, +25 HP' },
    bonus4: { stats: { ap: 1 }, damageBonusPct: 0.15, label: '+1 AP, +15% Dmg' },
  },
};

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
  { id: 'w_gobking_scepter', name: 'Gobking Scepter', slot: 'weapon', rarity: 'epic', price: 150, setId: 'gobking', stats: { physical: 16, magical: 16, ap: 1 } },

  // Hats
  { id: 'h_wool_cap', name: 'Fluffy Wool Cap', slot: 'hat', rarity: 'common', price: 35, setId: 'wooling', stats: { maxHp: 16, armor: 5 } },
  { id: 'h_scout_hood', name: 'Scout Hood', slot: 'hat', rarity: 'rare', price: 65, stats: { physical: 8, initiative: 12 } },
  { id: 'h_moss_crown', name: 'Mossy Circlet', slot: 'hat', rarity: 'rare', price: 65, stats: { magical: 10, maxHp: 18 } },
  { id: 'h_golden_helm', name: 'Royal Helm', slot: 'hat', rarity: 'epic', price: 135, setId: 'gobking', stats: { maxHp: 35, armor: 16, initiative: 10 } },

  // Cloaks
  { id: 'c_linen_cape', name: 'Linen Cape', slot: 'cloak', rarity: 'common', price: 32, stats: { maxHp: 14, armor: 4 } },
  { id: 'c_wind_cloak', name: 'Windrunner Cloak', slot: 'cloak', rarity: 'rare', price: 78, stats: { mp: 1, initiative: 10 } },
  { id: 'c_guardian_mantle', name: 'Stone Mantle', slot: 'cloak', rarity: 'epic', price: 125, stats: { maxHp: 30, armor: 20 } },

  // Trinkets
  { id: 't_acorn_charm', name: 'Acorn Charm', slot: 'trinket', rarity: 'common', price: 40, stats: { maxHp: 15, initiative: 8 } },
  { id: 't_dew_ring', name: 'Morning Dew Ring', slot: 'trinket', rarity: 'rare', price: 75, stats: { magical: 11, armor: 6 } },
  { id: 't_star_brooch', name: 'Astral Brooch', slot: 'trinket', rarity: 'epic', price: 160, stats: { ap: 1, physical: 6, magical: 6 } },

  // Woolling Set pieces (4pc: h_wool_cap + below)
  { id: 'w_wool_maul', name: 'Woolling Club', slot: 'weapon', rarity: 'rare', price: 70, setId: 'wooling', stats: { physical: 10, maxHp: 14 } },
  { id: 'c_wool_fleece', name: 'Woolling Fleece', slot: 'cloak', rarity: 'rare', price: 70, setId: 'wooling', stats: { maxHp: 22, armor: 8 } },
  { id: 't_wool_bell', name: 'Pasture Bell', slot: 'trinket', rarity: 'rare', price: 68, setId: 'wooling', stats: { maxHp: 18, armor: 6, physical: 4 } },

  // Slime Set pieces (4pc)
  { id: 'w_slime_orb', name: 'Gelatinous Orb', slot: 'weapon', rarity: 'rare', price: 74, setId: 'slime', stats: { magical: 12, maxHp: 10 } },
  { id: 'h_slime_beret', name: 'Ooze Beret', slot: 'hat', rarity: 'rare', price: 72, setId: 'slime', stats: { magical: 9, maxHp: 16 } },
  { id: 'c_slime_shroud', name: 'Dewy Shroud', slot: 'cloak', rarity: 'rare', price: 74, setId: 'slime', stats: { magical: 8, armor: 7 } },
  { id: 't_slime_core', name: 'Bramble Core', slot: 'trinket', rarity: 'rare', price: 72, setId: 'slime', stats: { magical: 10, initiative: 8 } },

  // Goblin Set pieces (4pc)
  { id: 'w_gob_shiv', name: 'Jagged Shiv', slot: 'weapon', rarity: 'rare', price: 82, setId: 'goblin', stats: { physical: 12, initiative: 10 } },
  { id: 'h_gob_bandana', name: 'Bandit Bandana', slot: 'hat', rarity: 'rare', price: 78, setId: 'goblin', stats: { physical: 8, initiative: 12 } },
  { id: 'c_gob_cloak', name: 'Patchwork Cloak', slot: 'cloak', rarity: 'rare', price: 84, setId: 'goblin', stats: { physical: 7, mp: 1 } },
  { id: 't_gob_tooth', name: 'Lucky Fang', slot: 'trinket', rarity: 'rare', price: 78, setId: 'goblin', stats: { physical: 9, initiative: 10 } },

  // Royal Gobking Set pieces (4pc: w_gobking_scepter + h_golden_helm + below)
  { id: 'c_gobking_cape', name: 'Royal Gobking Mantle', slot: 'cloak', rarity: 'epic', price: 145, setId: 'gobking', stats: { maxHp: 32, armor: 14, physical: 8, magical: 8 } },
  { id: 't_gobking_signet', name: 'Gobking Signet', slot: 'trinket', rarity: 'epic', price: 140, setId: 'gobking', stats: { physical: 10, magical: 10, initiative: 12 } },

  // Bog Matriarch Set pieces (4pc)
  { id: 'w_bog_staff', name: 'Matriarch Reedstaff', slot: 'weapon', rarity: 'epic', price: 155, setId: 'bog', stats: { magical: 22, maxHp: 20 } },
  { id: 'h_bog_hood', name: 'Sporecap Hood', slot: 'hat', rarity: 'rare', price: 95, setId: 'bog', stats: { magical: 14, armor: 10, maxHp: 20 } },
  { id: 'c_bog_cloak', name: 'Mirefen Cloak', slot: 'cloak', rarity: 'epic', price: 150, setId: 'bog', stats: { maxHp: 34, magical: 14, armor: 12 } },
  { id: 't_bog_heart', name: 'Venom Heart', slot: 'trinket', rarity: 'epic', price: 150, setId: 'bog', stats: { magical: 16, initiative: 14 } },
];

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Woolling
  { itemId: 'h_wool_cap', goldCost: 20, materials: { wool_tuft: 3, forge_dust: 2 } },
  { itemId: 'w_wool_maul', goldCost: 35, materials: { wool_tuft: 5, forge_dust: 4 } },
  { itemId: 'c_wool_fleece', goldCost: 35, materials: { wool_tuft: 5, forge_dust: 4 } },
  { itemId: 't_wool_bell', goldCost: 30, materials: { wool_tuft: 4, forge_dust: 3 } },
  // Slime
  { itemId: 'w_slime_orb', goldCost: 40, materials: { slime_gel: 5, forge_dust: 4 } },
  { itemId: 'h_slime_beret', goldCost: 35, materials: { slime_gel: 4, forge_dust: 4 } },
  { itemId: 'c_slime_shroud', goldCost: 40, materials: { slime_gel: 5, forge_dust: 4 } },
  { itemId: 't_slime_core', goldCost: 35, materials: { slime_gel: 4, forge_dust: 3 } },
  // Goblin
  { itemId: 'w_gob_shiv', goldCost: 50, materials: { goblin_scrap: 5, hex_totem: 2, forge_dust: 6 } },
  { itemId: 'h_gob_bandana', goldCost: 45, materials: { goblin_scrap: 4, hex_totem: 1, forge_dust: 5 } },
  { itemId: 'c_gob_cloak', goldCost: 55, materials: { goblin_scrap: 5, hex_totem: 2, forge_dust: 6 } },
  { itemId: 't_gob_tooth', goldCost: 45, materials: { goblin_scrap: 4, hex_totem: 2, forge_dust: 5 } },
  // Royal Gobking
  { itemId: 'w_gobking_scepter', goldCost: 90, materials: { crown_shard: 2, hex_totem: 3, forge_dust: 12 } },
  { itemId: 'h_golden_helm', goldCost: 85, materials: { crown_shard: 2, hex_totem: 2, forge_dust: 10 } },
  { itemId: 'c_gobking_cape', goldCost: 90, materials: { crown_shard: 2, hex_totem: 3, forge_dust: 12 } },
  { itemId: 't_gobking_signet', goldCost: 80, materials: { crown_shard: 1, hex_totem: 3, forge_dust: 10 } },
  // Bog Matriarch
  { itemId: 'w_bog_staff', goldCost: 95, materials: { matriarch_heart: 2, spore_cap: 3, forge_dust: 12 } },
  { itemId: 'h_bog_hood', goldCost: 65, materials: { bog_sludge: 5, spore_cap: 2, forge_dust: 6 } },
  { itemId: 'c_bog_cloak', goldCost: 95, materials: { matriarch_heart: 2, bog_sludge: 4, forge_dust: 12 } },
  { itemId: 't_bog_heart', goldCost: 90, materials: { matriarch_heart: 1, spore_cap: 3, forge_dust: 10 } },
];

export function getItemById(id: string): GearItem {
  const item = ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`Unknown item: ${id}`);
  return { ...item, stats: { ...item.stats } };
}

export function getShopItems(): GearItem[] {
  return ITEMS.filter((i) => !i.setId && (i.price >= 32 && i.rarity !== 'epic' || i.id === 'c_guardian_mantle')).map((i) => ({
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
