import type { DifficultyId, EliteModifierId } from '../types.ts';

export interface EliteModifierDef {
  id: EliteModifierId;
  name: string;
  category: 'offensive' | 'defensive' | 'positional' | 'on_death' | 'hazard';
  color: string;
  description: string;
  conflicts?: EliteModifierId[];
}

export const ELITE_MODIFIER_ORDER: EliteModifierId[] = [
  'hasted',
  'vampiric',
  'enraging',
  'plaguebearer',
  'thorns',
  'bulwark',
  'juggernaut',
  'elemental_ward',
  'phase_step',
  'tethering',
  'volatile',
  'broodmother',
  'leeching_aura',
  'arcane_orbit',
];

export const ELITE_MODIFIERS: Record<EliteModifierId, EliteModifierDef> = {
  hasted: {
    id: 'hasted',
    name: 'Hasted',
    category: 'offensive',
    color: '#f59e0b',
    description: '+1 AP, +1 MP, +20 Initiative.',
  },
  vampiric: {
    id: 'vampiric',
    name: 'Vampiric',
    category: 'offensive',
    color: '#dc2626',
    description: 'Heals 30% of direct damage dealt.',
  },
  enraging: {
    id: 'enraging',
    name: 'Enraging',
    category: 'offensive',
    color: '#ea580c',
    description: '+10% elemental power per 20% missing HP.',
  },
  plaguebearer: {
    id: 'plaguebearer',
    name: 'Plaguebearer',
    category: 'offensive',
    color: '#65a30d',
    description: 'Direct hits apply 1-turn escalating poison.',
  },
  thorns: {
    id: 'thorns',
    name: 'Reflective',
    category: 'defensive',
    color: '#9333ea',
    description: 'Reflects 15% direct damage (max 1×/round/caster).',
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    category: 'defensive',
    color: '#2563eb',
    description: 'Gains 18% max HP shield at turn start.',
  },
  juggernaut: {
    id: 'juggernaut',
    name: 'Juggernaut',
    category: 'defensive',
    color: '#475569',
    description: 'Immune to push, pull & swap. +15% all resist.',
    conflicts: ['phase_step'],
  },
  elemental_ward: {
    id: 'elemental_ward',
    name: 'Prismatic',
    category: 'defensive',
    color: '#0ea5e9',
    description: '+35% resist to dominant element, -20% to weak.',
  },
  phase_step: {
    id: 'phase_step',
    name: 'Phase-Stepped',
    category: 'positional',
    color: '#a855f7',
    description: 'First hit each round teleports 2 tiles away.',
    conflicts: ['juggernaut'],
  },
  tethering: {
    id: 'tethering',
    name: 'Gravity-Bound',
    category: 'positional',
    color: '#4f46e5',
    description: 'Start of turn pulls nearest hero within 4 tiles by 1.',
  },
  volatile: {
    id: 'volatile',
    name: 'Volatile',
    category: 'on_death',
    color: '#f97316',
    description: 'Explodes in cross1 after death (1t delay, instant if pushed).',
  },
  broodmother: {
    id: 'broodmother',
    name: 'Splitting',
    category: 'on_death',
    color: '#16a34a',
    description: 'On death, spawns 2 weak fodder (30% HP).',
  },
  leeching_aura: {
    id: 'leeching_aura',
    name: 'Siphoning Aura',
    category: 'hazard',
    color: '#7e22ce',
    description: 'Heroes ending turn within 2 tiles lose 1 AP (1t).',
  },
  arcane_orbit: {
    id: 'arcane_orbit',
    name: 'Arcane Orbit',
    category: 'hazard',
    color: '#eab308',
    description: 'Drops a telegraphed glyph under a hero at end of turn.',
  },
};

export function rollEliteModifiers(
  difficulty: DifficultyId,
  partyLevel: number,
  rng: () => number = Math.random,
): EliteModifierId[] {
  let count = 1;
  if (difficulty === 'normal') {
    count = partyLevel >= 4 ? 2 : 1;
  } else if (difficulty === 'heroic') {
    count = 2;
  } else {
    count = rng() < 0.5 ? 2 : 3;
  }

  const pool = [...ELITE_MODIFIER_ORDER];
  const picked: EliteModifierId[] = [];
  let guard = 0;

  while (picked.length < count && pool.length > 0 && guard < 40) {
    guard++;
    const idx = Math.floor(rng() * pool.length);
    const candidate = pool.splice(idx, 1)[0];
    const def = ELITE_MODIFIERS[candidate];
    const conflicts = picked.some(
      (p) => def.conflicts?.includes(p) || ELITE_MODIFIERS[p].conflicts?.includes(candidate),
    );
    if (!conflicts) {
      picked.push(candidate);
    }
  }
  return picked;
}
