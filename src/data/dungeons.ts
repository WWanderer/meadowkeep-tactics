import type { DifficultyDef, DifficultyId, DungeonDef, DungeonId, EnemyKind } from '../types.ts';
import { BIOME_ORDER, BIOMES } from './biomes.ts';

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
    description: '+35% HP, +25% Power, +1 enemy per room. 1.5× rewards & Boss mechanics (Lv. 5+).',
  },
  nightmare: {
    id: 'nightmare',
    name: 'Nightmare',
    hpMult: 1.75,
    powerMult: 1.5,
    extraEnemies: 1,
    eliteBossBonusAp: 1,
    rewardMult: 2.0,
    description: '+75% HP, +50% Power, +1 enemy, +1 AP on Elites & Boss. Boss mechanics & 2× rewards.',
  },
};

export const DUNGEON_ORDER: DungeonId[] = BIOME_ORDER;

const BIOME_BOSS_KIND: Record<DungeonId, EnemyKind> = {
  wooling_hollow: 'gobking',
  bramble_bog: 'bog_matriarch',
  ashen_foundry: 'gobking',
  sunken_ossuary: 'bog_matriarch',
  obsidian_spire: 'bog_matriarch',
  moonlit_thicket: 'bog_matriarch',
  blighted_sanctum: 'gobking',
};

const BIOME_ROOM_NAMES: Record<DungeonId, { skirmish: string[]; elite: string[]; boss: string }> = {
  wooling_hollow: {
    skirmish: ['Mossy Clearing', 'Bramble Brook', 'Goblin Outpost', 'Shaman Hollow', 'Thistle Ford'],
    elite: ['Ironclaw Ambush', 'Hexed Circle', 'Hollow Vanguard'],
    boss: 'Throne of the Gobking',
  },
  bramble_bog: {
    skirmish: ['Sunken Reedbed', 'Acid Pools', 'Spore Crossing', 'Mirefen Basin', 'Rotting Causeway'],
    elite: ['Venomous Nest', 'Mire Brute Guard', 'Toxic Bloom'],
    boss: 'Lair of the Matriarch',
  },
  ashen_foundry: {
    skirmish: ['Slag Channel', 'Cinder Vault', 'Bellows Hall', 'Coal Yard', 'Crucible Run'],
    elite: ['Anvil Guard', 'Molten Chokepoint', 'Forge Masters'],
    boss: 'Heart of the Foundry',
  },
  sunken_ossuary: {
    skirmish: ['Bone Gallery', 'Flooded Crypt', 'Marrow Steps', 'Candle Nave', 'Drowned Cloister'],
    elite: ['Revenant Watch', 'Choir of Frost', 'Ossuary Keepers'],
    boss: 'Sanctum of the Drowned',
  },
  obsidian_spire: {
    skirmish: ['Basalt Bridge', 'Shard Gallery', 'Rift Terrace', 'Rune Spire', 'Glass Crossing'],
    elite: ['Void Conclave', 'Gilded Sentinels', 'Fracture Guard'],
    boss: 'Apex of the Spire',
  },
  moonlit_thicket: {
    skirmish: ['Silver Glade', 'Rooted Trail', 'Mist Hollow', 'Canopy Arch', 'Fern Crossing'],
    elite: ['Night-Prowler Pack', 'Oak Wardens', 'Lunar Coven'],
    boss: 'Heart of the Silver Grove',
  },
  blighted_sanctum: {
    skirmish: ['Cracked Nave', 'Crimson Vestibule', 'Rotten Belfry', 'Ashen Choir', 'Altar Approach'],
    elite: ['Zealot Vanguard', 'Confessor Circle', 'Blighted Templars'],
    boss: 'Sanctum of the Heretic',
  },
};

function buildDungeonDef(id: DungeonId): DungeonDef {
  const biome = BIOMES[id];
  const names = BIOME_ROOM_NAMES[id];
    return {
      id,
      name: biome.name,
      subtitle: biome.subtitle,
      icon: biome.icon,
      archetypes: [...biome.preferredArenas],
      bossKind: BIOME_BOSS_KIND[id],
      bossTitle: names.boss,
      skirmishNames: names.skirmish,
      eliteNames: names.elite,
      roomPools: [
        ['wooling', 'wooling', 'slime'],
        ['wooling', 'slime', 'slime', 'goblin'],
        ['goblin', 'goblin', 'slime', 'shaman'],
        ['goblin', 'goblin', 'shaman', 'slime', 'wooling'],
        [BIOME_BOSS_KIND[id], 'goblin', 'shaman'],
      ],
    };
}

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  wooling_hollow: buildDungeonDef('wooling_hollow'),
  bramble_bog: buildDungeonDef('bramble_bog'),
  ashen_foundry: buildDungeonDef('ashen_foundry'),
  sunken_ossuary: buildDungeonDef('sunken_ossuary'),
  obsidian_spire: buildDungeonDef('obsidian_spire'),
  moonlit_thicket: buildDungeonDef('moonlit_thicket'),
  blighted_sanctum: buildDungeonDef('blighted_sanctum'),
};
