import type { DifficultyDef, DifficultyId, DungeonDef, DungeonId } from '../types.ts';

export const DIFFICULTY_ORDER: DifficultyId[] = ['normal', 'heroic', 'nightmare'];

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  normal: {
    id: 'normal',
    name: 'Normal',
    hpMult: 1.0,
    powerMult: 1.0,
    extraEnemies: 0,
    eliteBossBonusAp: 0,
    rewardMult: 1.0,
    description: 'Balanced expedition scaled to your party level.',
  },
  heroic: {
    id: 'heroic',
    name: 'Heroic',
    hpMult: 1.35,
    powerMult: 1.25,
    extraEnemies: 1,
    eliteBossBonusAp: 0,
    rewardMult: 1.5,
    description: '+35% HP, +25% Power, +1 enemy per room. 1.5× rewards.',
  },
  nightmare: {
    id: 'nightmare',
    name: 'Nightmare',
    hpMult: 1.75,
    powerMult: 1.5,
    extraEnemies: 1,
    eliteBossBonusAp: 1,
    rewardMult: 2.0,
    description: '+75% HP, +50% Power, +1 enemy, +1 AP on Elites & Boss. 2× rewards & guaranteed Epic.',
  },
};

export const DUNGEON_ORDER: DungeonId[] = ['wooling_hollow', 'bramble_bog'];

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  wooling_hollow: {
    id: 'wooling_hollow',
    name: 'Woolling Hollow',
    subtitle: 'Sunlit meadows, woollings, goblins & the Royal Gobking.',
    icon: '🌾',
    archetypes: ['open_glade', 'pillar_hall', 'twin_bridges', 'central_bastion'],
    bossKind: 'gobking',
    bossTitle: 'Throne of the Gobking',
    skirmishNames: [
      'Mossy Clearing',
      'Bramble Brook',
      'Goblin Outpost',
      'Shaman Hollow',
      'Thistle Ford',
    ],
    eliteNames: [
      'Ironclaw Ambush',
      'Hexed Circle',
      'Hollow Vanguard',
    ],
    roomPools: [
      ['wooling', 'wooling', 'slime'],
      ['wooling', 'slime', 'slime', 'goblin'],
      ['goblin', 'goblin', 'slime', 'shaman'],
      ['goblin', 'goblin', 'shaman', 'slime', 'wooling'],
      ['gobking', 'goblin', 'shaman'],
    ],
  },
  bramble_bog: {
    id: 'bramble_bog',
    name: 'Bramble Bog',
    subtitle: 'Muddy mire, acid spitters, spore weavers & the Bog Matriarch.',
    icon: '🍄',
    archetypes: ['bog_islands', 'twin_bridges', 'open_glade', 'central_bastion'],
    bossKind: 'bog_matriarch',
    bossTitle: 'Lair of the Matriarch',
    skirmishNames: [
      'Sunken Reedbed',
      'Acid Pools',
      'Spore Crossing',
      'Mirefen Basin',
      'Rotting Causeway',
    ],
    eliteNames: [
      'Venomous Nest',
      'Mire Brute Guard',
      'Toxic Bloom',
    ],
    roomPools: [
      ['slime', 'slime', 'acid_spitter'],
      ['slime', 'acid_spitter', 'mire_brute'],
      ['acid_spitter', 'mire_brute', 'spore_weaver'],
      ['mire_brute', 'mire_brute', 'spore_weaver', 'acid_spitter'],
      ['bog_matriarch', 'acid_spitter', 'spore_weaver'],
    ],
  },
};
