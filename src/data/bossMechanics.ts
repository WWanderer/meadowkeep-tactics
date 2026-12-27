import type { BossMechanicId, BossMechanicState, CombatUnit, DifficultyId, DungeonId } from '../types.ts';

export interface BossMechanicDef {
  id: BossMechanicId;
  name: string;
  kind: 'puzzle' | 'threshold';
  description: string;
  vulnerableTurns: number;
}

export const BOSS_MECHANIC_ORDER: BossMechanicId[] = [
  'glyph_conduit',
  'sacrificial_link',
  'elemental_resonance',
  'range_ward',
  'collision_crack',
  'soul_totems',
  'crystalline_shell',
  'blood_tether',
];

export const BOSS_MECHANICS: Record<BossMechanicId, BossMechanicDef> = {
  glyph_conduit: {
    id: 'glyph_conduit',
    name: 'Glyph Conduit',
    kind: 'puzzle',
    description: 'Lure or move boss onto the glowing Conduit tile.',
    vulnerableTurns: 2,
  },
  sacrificial_link: {
    id: 'sacrificial_link',
    name: 'Sacrificial Link',
    kind: 'puzzle',
    description: 'Defeat the Link Minion within 2 tiles of the boss.',
    vulnerableTurns: 2,
  },
  elemental_resonance: {
    id: 'elemental_resonance',
    name: 'Elemental Resonance',
    kind: 'puzzle',
    description: 'Hit the boss with 2 distinct elements in one round.',
    vulnerableTurns: 1,
  },
  range_ward: {
    id: 'range_ward',
    name: 'Shifting Ward',
    kind: 'puzzle',
    description: 'Rotates each turn: Close Ward (hit range ≥4) ↔ Far Ward (hit range ≤2).',
    vulnerableTurns: 1,
  },
  collision_crack: {
    id: 'collision_crack',
    name: 'Unstable Shell',
    kind: 'puzzle',
    description: 'Trigger collision damage, 2× displacement/traps, or lure across the unstable rune.',
    vulnerableTurns: 2,
  },
  soul_totems: {
    id: 'soul_totems',
    name: 'Soul Totems',
    kind: 'threshold',
    description: 'At 66% & 33% HP, spawns destructible Soul Totems that shield the boss.',
    vulnerableTurns: 0,
  },
  crystalline_shell: {
    id: 'crystalline_shell',
    name: 'Crystalline Shell',
    kind: 'threshold',
    description: 'At 66% & 33% HP, gains a hit-count shell broken by separate damage instances.',
    vulnerableTurns: 0,
  },
  blood_tether: {
    id: 'blood_tether',
    name: 'Blood Tether',
    kind: 'threshold',
    description: 'At 66% & 33% HP, spawns 2 tethered adds. Defeat both to break invulnerability.',
    vulnerableTurns: 0,
  },
};

export function shouldActivateBossMechanic(difficulty: DifficultyId, partyLevel: number): boolean {
  if (difficulty === 'nightmare') return true;
  if (difficulty === 'heroic' && partyLevel >= 5) return true;
  return false;
}

const BIOME_MECHANIC_BIAS: Partial<Record<DungeonId, BossMechanicId[]>> = {
  obsidian_spire: ['glyph_conduit', 'elemental_resonance', 'crystalline_shell'],
  sunken_ossuary: ['soul_totems', 'sacrificial_link', 'blood_tether'],
  blighted_sanctum: ['blood_tether', 'sacrificial_link', 'elemental_resonance'],
  ashen_foundry: ['collision_crack', 'crystalline_shell', 'range_ward'],
};

export function rollBossMechanic(biomeId: DungeonId, rng: () => number = Math.random): BossMechanicId {
  const preferred = BIOME_MECHANIC_BIAS[biomeId];
  if (preferred && rng() < 0.6) {
    return preferred[Math.floor(rng() * preferred.length)];
  }
  return BOSS_MECHANIC_ORDER[Math.floor(rng() * BOSS_MECHANIC_ORDER.length)];
}

export function createBossMechanicState(
  mechanicId: BossMechanicId,
  difficulty: DifficultyId,
): BossMechanicState {
  const def = BOSS_MECHANICS[mechanicId];
  const shellHits = difficulty === 'nightmare' ? 8 : 6;
  return {
    id: mechanicId,
    kind: def.kind,
    invulnerable: def.kind === 'puzzle',
    vulnerableTurnsLeft: 0,
    triggeredThresholds: [],
    elementsHitThisRound: [],
    rangeWardPhase: 'close',
    crackCount: 0,
    shellHitsLeft: def.id === 'crystalline_shell' ? 0 : undefined,
    shellHitsMax: def.id === 'crystalline_shell' ? shellHits : undefined,
  };
}

export function getBossMechanicObjective(unit: CombatUnit): string | null {
  const m = unit.bossMechanic;
  if (!m) return null;
  const def = BOSS_MECHANICS[m.id];
  if (!m.invulnerable) {
    return m.kind === 'puzzle' && m.vulnerableTurnsLeft > 0
      ? `${def.name}: Vulnerable (${m.vulnerableTurnsLeft}t left)`
      : `${def.name}: Active`;
  }
  switch (m.id) {
    case 'glyph_conduit':
      return 'Invulnerable — Lure boss onto the Conduit tile';
    case 'sacrificial_link':
      return 'Invulnerable — Slay Link Minion within 2 tiles of boss';
    case 'elemental_resonance': {
      const count = m.elementsHitThisRound?.length ?? 0;
      return `Invulnerable — Hit with 2 elements this round (${count}/2)`;
    }
    case 'range_ward': {
      const req = m.rangeWardPhase === 'close' ? 'range ≥ 4' : 'range ≤ 2';
      return `Invulnerable — ${m.rangeWardPhase === 'close' ? 'Close' : 'Far'} Ward (hit from ${req})`;
    }
    case 'collision_crack':
      return `Invulnerable — Collision, unstable rune, or displace (${m.crackCount ?? 0}/2)`;
    case 'soul_totems':
      return 'Invulnerable — Destroy all Soul Totems';
    case 'crystalline_shell':
      return `Invulnerable — Break Crystalline Shell (${m.shellHitsLeft ?? 0}/${m.shellHitsMax ?? 6} hits)`;
    case 'blood_tether':
      return 'Invulnerable — Defeat both tethered adds';
    default:
      return null;
  }
}
