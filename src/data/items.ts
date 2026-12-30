import {
  type CraftingRecipe,
  ELEMENT_ORDER,
  type ElementId,
  ELEMENTS,
  type GearItem,
  type GearItemTemplate,
  type ItemSetDef,
  type ItemStatRanges,
  type ItemStats,
  type MaterialId,
  type Rarity,
  type SetId,
  type StatRange,
} from '../types.ts';

let nextItemInstanceSeq = 1;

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
    bonus2: { stats: { maxHp: 25, res: { earth: 8, light: 8 } }, label: '+25 HP, +8% Earth/Light Res' },
    bonus4: { stats: { ap: 1, elem: { earth: 20, light: 20 }, guile: 8 }, label: '+1 AP, +20% Earth/Light, +8 Guile' },
  },
  slime: {
    id: 'slime',
    name: 'Slime Set',
    color: '#15803d',
    bonus2: { stats: { maxHp: 20, elem: { water: 20, wind: 20 } }, label: '+20 HP, +20% Water/Wind' },
    bonus4: { stats: { ap: 1, res: { water: 8, wind: 8 } }, healBonusPct: 0.15, label: '+1 AP, +15% Heal, +8% Water/Wind Res' },
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin Set',
    color: '#b91c1c',
    bonus2: { stats: { elem: { fire: 18, dark: 18 }, initiative: 12 }, label: '+18% Fire/Dark, +12 Init' },
    bonus4: { stats: { mp: 1, res: { fire: 8, dark: 8 } }, damageBonusPct: 0.15, label: '+1 MP, +15% Dmg, +8% Fire/Dark Res' },
  },
  gobking: {
    id: 'gobking',
    name: 'Royal Gobking',
    color: '#7e22ce',
    bonus2: { stats: { maxHp: 30, elem: { earth: 24, fire: 24, light: 24 } }, label: '+30 HP, +24% Earth/Fire/Light' },
    bonus4: { stats: { ap: 1, mp: 1, allRes: 8 }, startShield: 20, label: '+1 AP, +1 MP, +20 Shield, +8% All Res' },
  },
  bog: {
    id: 'bog',
    name: 'Bog Matriarch',
    color: '#4d7c0f',
    bonus2: { stats: { maxHp: 30, elem: { water: 24, wind: 24, dark: 24 }, guile: 10 }, label: '+30 HP, +24% W/Wi/D, +10 Guile' },
    bonus4: { stats: { ap: 1, allRes: 8 }, damageBonusPct: 0.15, label: '+1 AP, +15% Dmg, +8% All Res' },
  },
};

export const ITEM_TEMPLATES: GearItemTemplate[] = [
  // =========================================================================
  // 5 Four-Piece Craftable Sets (20 Items)
  // =========================================================================
  // Woolling (Earth / Light)
  { id: 'w_wool_maul', name: 'Woolling Club', slot: 'weapon', rarity: 'rare', price: 70, setId: 'wooling',
    statRanges: { elem: { earth: [16, 24] }, maxHp: [12, 20], res: { earth: [4, 8] } } },
  { id: 'h_wool_cap', name: 'Fluffy Wool Cap', slot: 'hat', rarity: 'common', price: 35, setId: 'wooling',
    statRanges: { elem: { light: [14, 22] }, maxHp: [14, 24], res: { light: [4, 8] } } },
  { id: 'c_wool_fleece', name: 'Woolling Fleece', slot: 'cloak', rarity: 'rare', price: 70, setId: 'wooling',
    statRanges: { elem: { earth: [11, 18], light: [11, 18] }, maxHp: [18, 28] } },
  { id: 't_wool_bell', name: 'Pasture Bell', slot: 'trinket', rarity: 'rare', price: 68, setId: 'wooling',
    statRanges: { elem: { light: [13, 20] }, guile: [4, 8], res: { earth: [4, 8] } } },

  // Slime (Water / Wind)
  { id: 'w_slime_orb', name: 'Gelatinous Orb', slot: 'weapon', rarity: 'rare', price: 74, setId: 'slime',
    statRanges: { elem: { water: [18, 26] }, maxHp: [9, 16] } },
  { id: 'h_slime_beret', name: 'Ooze Beret', slot: 'hat', rarity: 'rare', price: 72, setId: 'slime',
    statRanges: { elem: { wind: [16, 24] }, maxHp: [12, 22], res: { wind: [4, 8] } } },
  { id: 'c_slime_shroud', name: 'Dewy Shroud', slot: 'cloak', rarity: 'rare', price: 74, setId: 'slime',
    statRanges: { elem: { water: [11, 18], wind: [11, 18] }, res: { water: [4, 8] } } },
  { id: 't_slime_core', name: 'Bramble Core', slot: 'trinket', rarity: 'rare', price: 72, setId: 'slime',
    statRanges: { elem: { water: [13, 20], wind: [13, 20] }, initiative: [6, 10] } },

  // Goblin (Fire / Dark)
  { id: 'w_gob_shiv', name: 'Jagged Shiv', slot: 'weapon', rarity: 'rare', price: 82, setId: 'goblin',
    statRanges: { elem: { fire: [18, 26] }, initiative: [7, 13] } },
  { id: 'h_gob_bandana', name: 'Bandit Bandana', slot: 'hat', rarity: 'rare', price: 78, setId: 'goblin',
    statRanges: { elem: { dark: [16, 24] }, initiative: [9, 15], res: { dark: [4, 8] } } },
  { id: 'c_gob_cloak', name: 'Patchwork Cloak', slot: 'cloak', rarity: 'rare', price: 84, setId: 'goblin',
    statRanges: { elem: { fire: [11, 18], dark: [11, 18] }, mp: 1 } },
  { id: 't_gob_tooth', name: 'Lucky Fang', slot: 'trinket', rarity: 'rare', price: 78, setId: 'goblin',
    statRanges: { elem: { fire: [13, 20], dark: [13, 20] }, guile: [4, 8] } },

  // Royal Gobking (Earth / Fire / Light)
  { id: 'w_gobking_scepter', name: 'Gobking Scepter', slot: 'weapon', rarity: 'epic', price: 150, setId: 'gobking',
    statRanges: { elem: { earth: [19, 29], fire: [19, 29], light: [19, 29] }, ap: 1 } },
  { id: 'h_golden_helm', name: 'Royal Helm', slot: 'hat', rarity: 'epic', price: 135, setId: 'gobking',
    statRanges: { maxHp: [30, 46], initiative: [9, 15], tackle: [6, 12], res: { earth: [7, 12], fire: [7, 12], light: [7, 12] } } },
  { id: 'c_gobking_cape', name: 'Royal Gobking Mantle', slot: 'cloak', rarity: 'epic', price: 145, setId: 'gobking',
    statRanges: { maxHp: [26, 42], elem: { earth: [14, 23], fire: [14, 23], light: [14, 23] }, res: { earth: [6, 10], fire: [6, 10], light: [6, 10] } } },
  { id: 't_gobking_signet', name: 'Gobking Signet', slot: 'trinket', rarity: 'epic', price: 140, setId: 'gobking',
    statRanges: { elem: { earth: [17, 26], fire: [17, 26], light: [17, 26] }, initiative: [9, 15], guile: [7, 13] } },

  // Bog Matriarch (Water / Wind / Dark)
  { id: 'w_bog_staff', name: 'Matriarch Reedstaff', slot: 'weapon', rarity: 'epic', price: 155, setId: 'bog',
    statRanges: { elem: { water: [19, 29], wind: [19, 29], dark: [19, 29] }, maxHp: [16, 28] } },
  { id: 'h_bog_hood', name: 'Sporecap Hood', slot: 'hat', rarity: 'rare', price: 95, setId: 'bog',
    statRanges: { elem: { water: [16, 25], dark: [16, 25] }, maxHp: [15, 25], res: { water: [6, 10], dark: [6, 10] } } },
  { id: 'c_bog_cloak', name: 'Mirefen Cloak', slot: 'cloak', rarity: 'epic', price: 150, setId: 'bog',
    statRanges: { maxHp: [28, 44], elem: { wind: [16, 25], dark: [16, 25] }, res: { water: [7, 12] } } },
  { id: 't_bog_heart', name: 'Venom Heart', slot: 'trinket', rarity: 'epic', price: 150, setId: 'bog',
    statRanges: { elem: { water: [16, 24], wind: [16, 24], dark: [16, 24] }, initiative: [10, 18], guile: [9, 15] } },

  // =========================================================================
  // Non-Set Shop & Loot Pool (32 Items: 8 per Slot)
  // =========================================================================
  // Weapons (8)
  { id: 'w_wood_gauntlet', name: 'Ash Gauntlets', slot: 'weapon', rarity: 'common', price: 30,
    statRanges: { elem: { earth: [14, 22] }, maxHp: [6, 12], tackle: [2, 5] } },
  { id: 'w_ash_bow', name: 'Meadow Bow', slot: 'weapon', rarity: 'common', price: 30,
    statRanges: { elem: { wind: [14, 22] }, initiative: [4, 8], flee: [2, 5] } },
  { id: 'w_clover_wand', name: 'Clover Wand', slot: 'weapon', rarity: 'common', price: 30,
    statRanges: { elem: { light: [14, 22] }, maxHp: [5, 10] } },
  { id: 'w_ember_rod', name: 'Ember Rod', slot: 'weapon', rarity: 'common', price: 32,
    statRanges: { elem: { fire: [14, 22] }, initiative: [3, 7] } },
  { id: 'w_brook_blade', name: 'Brook Blade', slot: 'weapon', rarity: 'common', price: 32,
    statRanges: { elem: { water: [14, 22] }, guile: [2, 5] } },
  { id: 'w_dusk_dagger', name: 'Dusk Dagger', slot: 'weapon', rarity: 'common', price: 32,
    statRanges: { elem: { dark: [14, 22] }, initiative: [4, 8] } },
  { id: 'w_bramble_fists', name: 'Bramble Knuckles', slot: 'weapon', rarity: 'rare', price: 78,
    statRanges: { elem: { earth: [19, 29], fire: [19, 29] }, maxHp: [10, 18] } },
  { id: 'w_prism_staff', name: 'Prismatic Staff', slot: 'weapon', rarity: 'epic', price: 155,
    statRanges: { allElem: [20, 31], ap: 1, rangeBonus: 1 } },

  // Hats (8)
  { id: 'h_pebble_cap', name: 'Pebble Cap', slot: 'hat', rarity: 'common', price: 34,
    statRanges: { elem: { earth: [10, 18] }, res: { earth: [4, 7] }, maxHp: [9, 16] } },
  { id: 'h_breeze_hat', name: 'Breeze Tricorn', slot: 'hat', rarity: 'common', price: 34,
    statRanges: { elem: { wind: [10, 18] }, initiative: [5, 10] } },
  { id: 'h_cinder_visor', name: 'Cinder Visor', slot: 'hat', rarity: 'common', price: 34,
    statRanges: { elem: { fire: [10, 18] }, res: { fire: [4, 7] } } },
  { id: 'h_tide_hood', name: 'Tide Hood', slot: 'hat', rarity: 'common', price: 34,
    statRanges: { elem: { water: [10, 18] }, res: { water: [4, 7] } } },
  { id: 'h_sun_circlet', name: 'Sun Circlet', slot: 'hat', rarity: 'rare', price: 68,
    statRanges: { elem: { light: [26, 38] }, maxHp: [12, 22] } },
  { id: 'h_night_cowl', name: 'Night Cowl', slot: 'hat', rarity: 'rare', price: 68,
    statRanges: { elem: { dark: [26, 38] }, guile: [6, 11] } },
  { id: 'h_scout_hood', name: 'Scout Hood', slot: 'hat', rarity: 'rare', price: 72,
    statRanges: { elem: { wind: [17, 26], water: [17, 26] }, initiative: [9, 15] } },
  { id: 'h_sage_crown', name: 'Sage Crown', slot: 'hat', rarity: 'epic', price: 140,
    statRanges: { elem: { light: [28, 39], water: [28, 39] }, rangeBonus: 1, allRes: [4, 8] } },

  // Cloaks (8)
  { id: 'c_linen_cape', name: 'Linen Cape', slot: 'cloak', rarity: 'common', price: 32,
    statRanges: { maxHp: [10, 18], res: { earth: [3, 7], wind: [3, 7] } } },
  { id: 'c_hearth_shawl', name: 'Hearth Shawl', slot: 'cloak', rarity: 'common', price: 34,
    statRanges: { elem: { fire: [10, 18] }, res: { fire: [4, 7] }, maxHp: [8, 14] } },
  { id: 'c_dew_mantle', name: 'Dew Mantle', slot: 'cloak', rarity: 'common', price: 34,
    statRanges: { elem: { water: [10, 18] }, res: { water: [4, 7] }, maxHp: [8, 14] } },
  { id: 'c_wind_cloak', name: 'Windrunner Cloak', slot: 'cloak', rarity: 'rare', price: 82,
    statRanges: { elem: { wind: [22, 34] }, mp: 1, initiative: [7, 13], flee: [5, 10] } },
  { id: 'c_dusk_drape', name: 'Dusk Drape', slot: 'cloak', rarity: 'rare', price: 78,
    statRanges: { elem: { dark: [17, 26], fire: [17, 26] }, res: { dark: [5, 10] } } },
  { id: 'c_halo_cape', name: 'Halo Cape', slot: 'cloak', rarity: 'rare', price: 78,
    statRanges: { elem: { light: [17, 26], earth: [17, 26] }, res: { light: [5, 10] } } },
  { id: 'c_guardian_mantle', name: 'Stone Mantle', slot: 'cloak', rarity: 'epic', price: 135,
    statRanges: { maxHp: [28, 44], tackle: [8, 14], res: { earth: [10, 16], fire: [8, 14], dark: [7, 12] } } },
  { id: 'c_tempest_shroud', name: 'Tempest Shroud', slot: 'cloak', rarity: 'epic', price: 145,
    statRanges: { elem: { wind: [28, 39], light: [28, 39] }, mp: 1, res: { wind: [7, 12] } } },

  // Trinkets (8)
  { id: 't_acorn_charm', name: 'Acorn Charm', slot: 'trinket', rarity: 'common', price: 38,
    statRanges: { maxHp: [10, 18], initiative: [5, 10], guile: [2, 5] } },
  { id: 't_flint_ring', name: 'Flint Ring', slot: 'trinket', rarity: 'common', price: 38,
    statRanges: { elem: { fire: [9, 15], earth: [9, 15] } } },
  { id: 't_dew_ring', name: 'Morning Dew Ring', slot: 'trinket', rarity: 'rare', price: 75,
    statRanges: { elem: { water: [24, 36] }, guile: [6, 11] } },
  { id: 't_zephyr_pin', name: 'Zephyr Pin', slot: 'trinket', rarity: 'rare', price: 75,
    statRanges: { elem: { wind: [24, 36] }, initiative: [7, 13] } },
  { id: 't_dawn_medal', name: 'Dawn Medal', slot: 'trinket', rarity: 'rare', price: 75,
    statRanges: { elem: { light: [24, 36] }, maxHp: [14, 24] } },
  { id: 't_hex_signet', name: 'Hex Signet', slot: 'trinket', rarity: 'rare', price: 78,
    statRanges: { elem: { dark: [17, 26], water: [17, 26] }, guile: [7, 13] } },
  { id: 't_guile_monocle', name: 'Trickster Lens', slot: 'trinket', rarity: 'epic', price: 130,
    statRanges: { guile: [14, 22], allElem: [14, 22], initiative: [10, 18] } },
  { id: 't_star_brooch', name: 'Astral Brooch', slot: 'trinket', rarity: 'epic', price: 160,
    statRanges: { ap: 1, allElem: [17, 26], allRes: [4, 8] } },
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

function rollStat(range: StatRange, mode: 'random' | 'midpoint', rng: () => number): number {
  const [min, max] = range;
  if (mode === 'midpoint') return Math.round((min + max) / 2);
  return min + Math.floor(rng() * (max - min + 1));
}

export function getTemplateById(templateId: string): GearItemTemplate {
  const tpl = ITEM_TEMPLATES.find((i) => i.id === templateId);
  if (!tpl) throw new Error(`Unknown item template: ${templateId}`);
  return tpl;
}

export function rollItemInstance(
  templateId: string,
  mode: 'random' | 'midpoint' = 'random',
  rng: () => number = Math.random,
): GearItem {
  const tpl = getTemplateById(templateId);
  const sr = tpl.statRanges;
  const stats: ItemStats = {};
  if (sr.maxHp) stats.maxHp = rollStat(sr.maxHp, mode, rng);
  if (sr.ap) stats.ap = sr.ap;
  if (sr.mp) stats.mp = sr.mp;
  if (sr.rangeBonus) stats.rangeBonus = sr.rangeBonus;
  if (sr.initiative) stats.initiative = rollStat(sr.initiative, mode, rng);
  if (sr.guile) stats.guile = rollStat(sr.guile, mode, rng);
  if (sr.tackle) stats.tackle = rollStat(sr.tackle, mode, rng);
  if (sr.flee) stats.flee = rollStat(sr.flee, mode, rng);
  if (sr.allElem) stats.allElem = rollStat(sr.allElem, mode, rng);
  if (sr.allRes) stats.allRes = rollStat(sr.allRes, mode, rng);
  if (sr.elem) {
    stats.elem = {};
    for (const el of ELEMENT_ORDER) {
      const r = sr.elem[el];
      if (r) stats.elem[el] = rollStat(r, mode, rng);
    }
  }
  if (sr.res) {
    stats.res = {};
    for (const el of ELEMENT_ORDER) {
      const r = sr.res[el];
      if (r) stats.res[el] = rollStat(r, mode, rng);
    }
  }
  return {
    instanceId: `${tpl.id}_${Date.now().toString(36)}_${nextItemInstanceSeq++}`,
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity: tpl.rarity,
    price: tpl.price,
    stats,
    setId: tpl.setId,
  };
}

export function getShopTemplates(): GearItemTemplate[] {
  return ITEM_TEMPLATES.filter((i) => !i.setId);
}

export function rollLootItem(
  roomIndex: number,
  isBoss: boolean,
  difficulty: 'normal' | 'heroic' | 'nightmare' = 'normal',
): GearItem {
  const guaranteedEpic = isBoss && difficulty === 'nightmare';
  const pool = ITEM_TEMPLATES.filter((i) => {
    if (guaranteedEpic) return i.rarity === 'epic';
    if (isBoss) return i.rarity === 'rare' || i.rarity === 'epic';
    if (difficulty === 'nightmare' && roomIndex >= 2) return i.rarity === 'rare' || i.rarity === 'epic';
    if (roomIndex >= 2 || difficulty === 'heroic') return i.rarity === 'common' || i.rarity === 'rare';
    return i.rarity === 'common' || (i.rarity === 'rare' && Math.random() < 0.35);
  });
  const pick = pool[Math.floor(Math.random() * pool.length)] ?? ITEM_TEMPLATES[0];
  return rollItemInstance(pick.id, 'random');
}

export function formatItemStats(stats: ItemStats): string {
  const parts: string[] = [];
  if (stats.ap) parts.push(`+${stats.ap} AP`);
  if (stats.mp) parts.push(`+${stats.mp} MP`);
  if (stats.rangeBonus) parts.push(`+${stats.rangeBonus} Rng`);
  if (stats.maxHp) parts.push(`+${stats.maxHp} HP`);
  if (stats.allElem) parts.push(`+${stats.allElem}% All Elem`);
  if (stats.elem) {
    for (const el of ELEMENT_ORDER) {
      const v = stats.elem[el];
      if (v) parts.push(`+${v}% ${ELEMENTS[el].icon}${ELEMENTS[el].name}`);
    }
  }
  if (stats.allRes) parts.push(`+${stats.allRes}% All Res`);
  if (stats.res) {
    for (const el of ELEMENT_ORDER) {
      const v = stats.res[el];
      if (v) parts.push(`+${v}% ${ELEMENTS[el].icon}Res`);
    }
  }
  if (stats.guile) parts.push(`+${stats.guile} Guile`);
  if (stats.tackle) parts.push(`+${stats.tackle} Tackle`);
  if (stats.flee) parts.push(`+${stats.flee} Flee`);
  if (stats.initiative) parts.push(`+${stats.initiative} Init`);
  return parts.join(' · ') || 'No stats';
}

function formatStatRange(r: StatRange): string {
  return r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`;
}

export function formatItemStatRanges(sr: ItemStatRanges): string {
  const parts: string[] = [];
  if (sr.ap) parts.push(`+${sr.ap} AP`);
  if (sr.mp) parts.push(`+${sr.mp} MP`);
  if (sr.rangeBonus) parts.push(`+${sr.rangeBonus} Rng`);
  if (sr.maxHp) parts.push(`+${formatStatRange(sr.maxHp)} HP`);
  if (sr.allElem) parts.push(`+${formatStatRange(sr.allElem)}% All Elem`);
  if (sr.elem) {
    for (const el of ELEMENT_ORDER) {
      const r = sr.elem[el];
      if (r) parts.push(`+${formatStatRange(r)}% ${ELEMENTS[el].icon}${ELEMENTS[el].name}`);
    }
  }
  if (sr.allRes) parts.push(`+${formatStatRange(sr.allRes)}% All Res`);
  if (sr.res) {
    for (const el of ELEMENT_ORDER) {
      const r = sr.res[el];
      if (r) parts.push(`+${formatStatRange(r)}% ${ELEMENTS[el].icon}Res`);
    }
  }
  if (sr.guile) parts.push(`+${formatStatRange(sr.guile)} Guile`);
  if (sr.tackle) parts.push(`+${formatStatRange(sr.tackle)} Tackle`);
  if (sr.flee) parts.push(`+${formatStatRange(sr.flee)} Flee`);
  if (sr.initiative) parts.push(`+${formatStatRange(sr.initiative)} Init`);
  return parts.join(' · ') || 'No stats';
}

export function itemMatchesElementFilter(
  srOrStats: ItemStatRanges | ItemStats,
  filter: 'all' | ElementId | 'guile',
): boolean {
  if (filter === 'all') return true;
  if (filter === 'guile') return Boolean(srOrStats.guile);
  if (srOrStats.allElem || srOrStats.allRes) return true;
  if (srOrStats.elem && srOrStats.elem[filter]) return true;
  if (srOrStats.res && srOrStats.res[filter]) return true;
  return false;
}

export function rarityColor(rarity: Rarity): string {
  if (rarity === 'epic') return '#8e44ad';
  if (rarity === 'rare') return '#2980b9';
  return '#6c7a89';
}
