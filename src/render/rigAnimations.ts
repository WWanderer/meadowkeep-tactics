import type { BoneTransform, RigAnimName, RigBoneId, RigPose } from './rigTypes.ts';
import type { UnitAnimState } from './sprites.ts';

export const ATTACK_DURATION = 0.68;
export const SUPPORT_DURATION = 0.72;
export const HIT_DURATION = 0.32;

interface Keyframe {
  t: number; // normalized 0..1
  pose: RigPose;
}

export interface EvaluatedRigPose {
  pose: RigPose;
  animName: RigAnimName;
  hitBurstProgress: number; // 0 when inactive, (0..1] during hit burst
  weaponAlpha: number; // 0..1 transient weapon visibility during attack
}

const ALL_BONES: RigBoneId[] = [
  'root',
  'weapon',
  'pelvis',
  'torso',
  'head',
  'hairBack',
  'hairFront',
  'thighFront',
  'shinFront',
  'thighBack',
  'shinBack',
  'upperArmFront',
  'forearmFront',
  'upperArmBack',
  'forearmBack',
];

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function smoothstep(k: number): number {
  return k * k * (3 - 2 * k);
}

function interpField(a: number | undefined, b: number | undefined, fallback: number, k: number): number {
  return lerp(a ?? fallback, b ?? fallback, k);
}

function interpBone(a: BoneTransform | undefined, b: BoneTransform | undefined, k: number): BoneTransform {
  return {
    x: interpField(a?.x, b?.x, 0, k),
    y: interpField(a?.y, b?.y, 0, k),
    rot: interpField(a?.rot, b?.rot, 0, k),
    scaleX: interpField(a?.scaleX, b?.scaleX, 1, k),
    scaleY: interpField(a?.scaleY, b?.scaleY, 1, k),
  };
}

function sampleClip(keys: Keyframe[], rawT: number, loop: boolean): RigPose {
  const t = loop ? ((rawT % 1) + 1) % 1 : Math.max(0, Math.min(1, rawT));
  let prev = keys[0];
  let next = keys[keys.length - 1];

  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) {
      prev = keys[i];
      next = keys[i + 1];
      break;
    }
  }

  const span = next.t - prev.t;
  const k = span > 0.0001 ? smoothstep((t - prev.t) / span) : 0;
  const out: RigPose = {};
  for (const bone of ALL_BONES) {
    const a = prev.pose[bone];
    const b = next.pose[bone];
    if (a || b) out[bone] = interpBone(a, b, k);
  }
  return out;
}

// 1. Idle breathing loop (~1.8s cycle)
const IDLE_KEYS: Keyframe[] = [
  {
    t: 0,
    pose: {
      root: { y: 0 },
      torso: { y: 0, rot: 0.02, scaleY: 1.0 },
      head: { rot: -0.02 },
      hairBack: { rot: 0.04 },
      hairFront: { rot: 0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
  {
    t: 0.5,
    pose: {
      root: { y: -0.8 },
      torso: { y: -1.4, rot: 0.04, scaleY: 1.025 },
      head: { rot: 0.02 },
      hairBack: { rot: 0.1 },
      hairFront: { rot: 0.05 },
      upperArmFront: { rot: 0.14 },
      forearmFront: { rot: -0.26 },
      upperArmBack: { rot: -0.14 },
      forearmBack: { rot: -0.18 },
    },
  },
  {
    t: 1,
    pose: {
      root: { y: 0 },
      torso: { y: 0, rot: 0.02, scaleY: 1.0 },
      head: { rot: -0.02 },
      hairBack: { rot: 0.04 },
      hairFront: { rot: 0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
];

// 1b. Berserker shoulder-rested battleaxe idle loop (balanced mid-shaft grip near shoulder)
const BERSERKER_IDLE_KEYS: Keyframe[] = [
  {
    t: 0,
    pose: {
      root: { y: 0 },
      torso: { y: 0, rot: 0.02, scaleY: 1.0 },
      head: { rot: -0.02 },
      hairBack: { rot: 0.04 },
      hairFront: { rot: 0.02 },
      upperArmFront: { rot: -0.35 },
      forearmFront: { rot: -2.25 },
      weapon: { rot: 1.08 },
      upperArmBack: { rot: -0.1 },
      forearmBack: { rot: -0.14 },
    },
  },
  {
    t: 0.5,
    pose: {
      root: { y: -0.8 },
      torso: { y: -1.3, rot: 0.04, scaleY: 1.025 },
      head: { rot: 0.02 },
      hairBack: { rot: 0.09 },
      hairFront: { rot: 0.05 },
      upperArmFront: { rot: -0.38 },
      forearmFront: { rot: -2.22 },
      weapon: { rot: 1.11 },
      upperArmBack: { rot: -0.15 },
      forearmBack: { rot: -0.18 },
    },
  },
  {
    t: 1,
    pose: {
      root: { y: 0 },
      torso: { y: 0, rot: 0.02, scaleY: 1.0 },
      head: { rot: -0.02 },
      hairBack: { rot: 0.04 },
      hairFront: { rot: 0.02 },
      upperArmFront: { rot: -0.35 },
      forearmFront: { rot: -2.25 },
      weapon: { rot: 1.08 },
      upperArmBack: { rot: -0.1 },
      forearmBack: { rot: -0.14 },
    },
  },
];

const CLASS_IDLE_CLIPS: Record<string, Keyframe[]> = {
  berserker: BERSERKER_IDLE_KEYS,
};

// 2. Fluid 8-key walk stride cycle (Contact -> Down -> Passing -> Up, L & R)
const WALK_KEYS: Keyframe[] = [
  // 0.00: Right contact forward
  {
    t: 0.0,
    pose: {
      root: { y: -0.4 },
      torso: { rot: 0.1 },
      head: { rot: -0.06 },
      hairBack: { rot: 0.22 },
      hairFront: { rot: 0.1 },
      thighFront: { rot: -0.48 },
      shinFront: { rot: 0.08 },
      thighBack: { rot: 0.44 },
      shinBack: { rot: 0.28 },
      upperArmFront: { rot: 0.42 },
      forearmFront: { rot: -0.32 },
      upperArmBack: { rot: -0.38 },
      forearmBack: { rot: -0.22 },
    },
  },
  // 0.125: Down (weight settles)
  {
    t: 0.125,
    pose: {
      root: { y: 1.5 },
      torso: { rot: 0.13 },
      head: { rot: -0.08 },
      hairBack: { rot: 0.34 },
      hairFront: { rot: 0.15 },
      thighFront: { rot: -0.3 },
      shinFront: { rot: 0.26 },
      thighBack: { rot: 0.32 },
      shinBack: { rot: 0.48 },
      upperArmFront: { rot: 0.28 },
      forearmFront: { rot: -0.38 },
      upperArmBack: { rot: -0.24 },
      forearmBack: { rot: -0.26 },
    },
  },
  // 0.25: Passing (hips high, back leg lifts through)
  {
    t: 0.25,
    pose: {
      root: { y: -3.4 },
      torso: { rot: 0.08 },
      head: { rot: -0.04 },
      hairBack: { rot: 0.18 },
      hairFront: { rot: 0.06 },
      thighFront: { rot: 0.04 },
      shinFront: { rot: 0.12 },
      thighBack: { rot: -0.22 },
      shinBack: { rot: 0.65 },
      upperArmFront: { rot: -0.04 },
      forearmFront: { rot: -0.28 },
      upperArmBack: { rot: 0.06 },
      forearmBack: { rot: -0.24 },
    },
  },
  // 0.375: Up (push off)
  {
    t: 0.375,
    pose: {
      root: { y: -2.0 },
      torso: { rot: 0.09 },
      head: { rot: -0.05 },
      hairBack: { rot: 0.14 },
      hairFront: { rot: 0.04 },
      thighFront: { rot: 0.32 },
      shinFront: { rot: 0.16 },
      thighBack: { rot: -0.4 },
      shinBack: { rot: 0.36 },
      upperArmFront: { rot: -0.28 },
      forearmFront: { rot: -0.24 },
      upperArmBack: { rot: 0.28 },
      forearmBack: { rot: -0.28 },
    },
  },
  // 0.50: Opposite contact forward
  {
    t: 0.5,
    pose: {
      root: { y: -0.4 },
      torso: { rot: 0.1 },
      head: { rot: -0.06 },
      hairBack: { rot: 0.24 },
      hairFront: { rot: 0.1 },
      thighFront: { rot: 0.44 },
      shinFront: { rot: 0.28 },
      thighBack: { rot: -0.48 },
      shinBack: { rot: 0.08 },
      upperArmFront: { rot: -0.4 },
      forearmFront: { rot: -0.22 },
      upperArmBack: { rot: 0.42 },
      forearmBack: { rot: -0.32 },
    },
  },
  // 0.625: Opposite down
  {
    t: 0.625,
    pose: {
      root: { y: 1.5 },
      torso: { rot: 0.13 },
      head: { rot: -0.08 },
      hairBack: { rot: 0.35 },
      hairFront: { rot: 0.15 },
      thighFront: { rot: 0.32 },
      shinFront: { rot: 0.48 },
      thighBack: { rot: -0.3 },
      shinBack: { rot: 0.26 },
      upperArmFront: { rot: -0.24 },
      forearmFront: { rot: -0.26 },
      upperArmBack: { rot: 0.28 },
      forearmBack: { rot: -0.38 },
    },
  },
  // 0.75: Opposite passing
  {
    t: 0.75,
    pose: {
      root: { y: -3.4 },
      torso: { rot: 0.08 },
      head: { rot: -0.04 },
      hairBack: { rot: 0.18 },
      hairFront: { rot: 0.06 },
      thighFront: { rot: -0.22 },
      shinFront: { rot: 0.65 },
      thighBack: { rot: 0.04 },
      shinBack: { rot: 0.12 },
      upperArmFront: { rot: 0.06 },
      forearmFront: { rot: -0.24 },
      upperArmBack: { rot: -0.04 },
      forearmBack: { rot: -0.28 },
    },
  },
  // 0.875: Opposite up
  {
    t: 0.875,
    pose: {
      root: { y: -2.0 },
      torso: { rot: 0.09 },
      head: { rot: -0.05 },
      hairBack: { rot: 0.14 },
      hairFront: { rot: 0.04 },
      thighFront: { rot: -0.4 },
      shinFront: { rot: 0.36 },
      thighBack: { rot: 0.32 },
      shinBack: { rot: 0.16 },
      upperArmFront: { rot: 0.28 },
      forearmFront: { rot: -0.28 },
      upperArmBack: { rot: -0.28 },
      forearmBack: { rot: -0.24 },
    },
  },
  // 1.00: Wrap back to 0.0
  {
    t: 1.0,
    pose: {
      root: { y: -0.4 },
      torso: { rot: 0.1 },
      head: { rot: -0.06 },
      hairBack: { rot: 0.22 },
      hairFront: { rot: 0.1 },
      thighFront: { rot: -0.48 },
      shinFront: { rot: 0.08 },
      thighBack: { rot: 0.44 },
      shinBack: { rot: 0.28 },
      upperArmFront: { rot: 0.42 },
      forearmFront: { rot: -0.32 },
      upperArmBack: { rot: -0.38 },
      forearmBack: { rot: -0.22 },
    },
  },
];

// 3a. Default fallback attack (wind-up -> strike lunge -> settle)
const DEFAULT_ATTACK_KEYS: Keyframe[] = [
  {
    t: 0.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
  {
    t: 0.24,
    pose: {
      root: { x: -4, y: 1.5 },
      torso: { rot: -0.18 },
      head: { rot: 0.1 },
      hairBack: { rot: -0.18 },
      thighFront: { rot: -0.22 },
      thighBack: { rot: 0.34 },
      shinBack: { rot: 0.25 },
      upperArmFront: { rot: -1.12 },
      forearmFront: { rot: -0.78 },
      upperArmBack: { rot: 0.45 },
      forearmBack: { rot: -0.32 },
    },
  },
  {
    t: 0.48,
    pose: {
      root: { x: 9, y: -2.2 },
      torso: { rot: 0.28 },
      head: { rot: -0.12 },
      hairBack: { rot: 0.46 },
      hairFront: { rot: 0.2 },
      thighFront: { rot: -0.45 },
      shinFront: { rot: 0.22 },
      thighBack: { rot: 0.52 },
      shinBack: { rot: 0.15 },
      upperArmFront: { rot: 0.96 },
      forearmFront: { rot: -0.05 },
      upperArmBack: { rot: -0.72 },
      forearmBack: { rot: -0.35 },
    },
  },
  {
    t: 0.72,
    pose: {
      root: { x: 4, y: -0.6 },
      torso: { rot: 0.14 },
      head: { rot: -0.06 },
      hairBack: { rot: 0.24 },
      upperArmFront: { rot: 0.42 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.3 },
      forearmBack: { rot: -0.2 },
    },
  },
  {
    t: 1.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
];

// 3b. Berserker heavy single-arc 2-handed axe cleave: above shoulder (1) -> side of leg (2), bent elbows
const BERSERKER_ATTACK_KEYS: Keyframe[] = [
  // Start poised high above shoulder (1)
  {
    t: 0.0,
    pose: {
      root: { x: -3, y: 0.5 },
      torso: { rot: -0.18 },
      head: { rot: 0.08 },
      hairBack: { rot: -0.22 },
      upperArmFront: { rot: -1.6 },
      forearmFront: { rot: -0.7 },
      upperArmBack: { rot: -1.5 },
      forearmBack: { rot: -0.6 },
      weapon: { rot: 3.15 },
    },
  },
  // Heavy anticipation coil (load the weight)
  {
    t: 0.28,
    pose: {
      root: { x: -5, y: 2.5 },
      torso: { rot: -0.26 },
      head: { rot: 0.1 },
      hairBack: { rot: -0.3 },
      thighFront: { rot: -0.26 },
      shinFront: { rot: 0.28 },
      thighBack: { rot: 0.34 },
      shinBack: { rot: 0.2 },
      upperArmFront: { rot: -1.78 },
      forearmFront: { rot: -0.75 },
      upperArmBack: { rot: -1.65 },
      forearmBack: { rot: -0.65 },
      weapon: { rot: 3.4 },
    },
  },
  // Crushing mid-slash across enemy
  {
    t: 0.44,
    pose: {
      root: { x: 11, y: -1.5 },
      torso: { rot: 0.3 },
      head: { rot: -0.1 },
      hairBack: { rot: 0.5 },
      hairFront: { rot: 0.22 },
      thighFront: { rot: -0.45 },
      shinFront: { rot: 0.34 },
      thighBack: { rot: 0.5 },
      shinBack: { rot: 0.22 },
      upperArmFront: { rot: -0.55 },
      forearmFront: { rot: -0.55 },
      upperArmBack: { rot: -0.48 },
      forearmBack: { rot: -0.48 },
      weapon: { rot: 3.3 },
    },
  },
  // Heavy slam finish at side of leg (2)
  {
    t: 0.56,
    pose: {
      root: { x: 8, y: 3.5 },
      torso: { rot: 0.38 },
      head: { rot: -0.14 },
      hairBack: { rot: 0.62 },
      thighFront: { rot: -0.45 },
      shinFront: { rot: 0.42 },
      thighBack: { rot: 0.5 },
      shinBack: { rot: 0.26 },
      upperArmFront: { rot: 1.15 },
      forearmFront: { rot: -0.35 },
      upperArmBack: { rot: 0.98 },
      forearmBack: { rot: -0.3 },
      weapon: { rot: 3.1 },
    },
  },
  // Heavy settle/hold at side of leg (2)
  {
    t: 0.82,
    pose: {
      root: { x: 6, y: 2.5 },
      torso: { rot: 0.34 },
      head: { rot: -0.1 },
      hairBack: { rot: 0.46 },
      thighFront: { rot: -0.35 },
      shinFront: { rot: 0.32 },
      thighBack: { rot: 0.4 },
      shinBack: { rot: 0.22 },
      upperArmFront: { rot: 1.08 },
      forearmFront: { rot: -0.35 },
      upperArmBack: { rot: 0.92 },
      forearmBack: { rot: -0.3 },
      weapon: { rot: 3.06 },
    },
  },
  // Stay low while axe fades out (no upward return swing)
  {
    t: 1.0,
    pose: {
      root: { x: 2, y: 1.0 },
      torso: { rot: 0.18 },
      head: { rot: -0.04 },
      hairBack: { rot: 0.2 },
      upperArmFront: { rot: 0.85 },
      forearmFront: { rot: -0.3 },
      upperArmBack: { rot: 0.72 },
      forearmBack: { rot: -0.25 },
      weapon: { rot: 3.05 },
    },
  },
];

// 3c. Berserker big double chest-beat war-cry (support spells)
const BERSERKER_SUPPORT_KEYS: Keyframe[] = [
  {
    t: 0.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0.02, scaleX: 1.0, scaleY: 1.0 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
  {
    t: 0.16,
    pose: {
      root: { x: 0, y: -1.5 },
      torso: { rot: -0.16, scaleX: 1.08, scaleY: 1.08 },
      head: { rot: -0.14 },
      hairBack: { rot: -0.22 },
      upperArmFront: { rot: 1.15 },
      forearmFront: { rot: 0.45 },
      upperArmBack: { rot: -1.15 },
      forearmBack: { rot: -0.45 },
    },
  },
  {
    t: 0.3,
    pose: {
      root: { x: 0, y: 2.5 },
      torso: { rot: -0.24, scaleX: 1.02, scaleY: 0.96 },
      head: { rot: -0.22 },
      hairBack: { rot: -0.35 },
      upperArmFront: { rot: -0.85 },
      forearmFront: { rot: -1.65 },
      upperArmBack: { rot: 0.85 },
      forearmBack: { rot: 1.65 },
    },
  },
  {
    t: 0.46,
    pose: {
      root: { x: 0, y: -2.0 },
      torso: { rot: -0.12, scaleX: 1.08, scaleY: 1.08 },
      head: { rot: -0.16 },
      hairBack: { rot: -0.2 },
      upperArmFront: { rot: 1.05 },
      forearmFront: { rot: 0.35 },
      upperArmBack: { rot: -1.05 },
      forearmBack: { rot: -0.35 },
    },
  },
  {
    t: 0.62,
    pose: {
      root: { x: 0, y: 3.0 },
      torso: { rot: -0.26, scaleX: 1.03, scaleY: 0.96 },
      head: { rot: -0.34 },
      hairBack: { rot: -0.52 },
      upperArmFront: { rot: -0.92 },
      forearmFront: { rot: -1.7 },
      upperArmBack: { rot: 0.92 },
      forearmBack: { rot: 1.7 },
    },
  },
  {
    t: 1.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0.02, scaleX: 1.0, scaleY: 1.0 },
      head: { rot: -0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
];

const CLASS_ATTACK_CLIPS: Record<string, Keyframe[]> = {
  berserker: BERSERKER_ATTACK_KEYS,
};

const CLASS_SUPPORT_CLIPS: Record<string, Keyframe[]> = {
  berserker: BERSERKER_SUPPORT_KEYS,
};

// 4. Sacrieur-inspired hit recoil (sharp backward arch, flung arms, whip hair)
const HIT_KEYS: Keyframe[] = [
  {
    t: 0.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0 },
      head: { rot: 0 },
    },
  },
  {
    t: 0.2,
    pose: {
      root: { x: -6, y: -4.5 },
      torso: { rot: -0.36 },
      head: { rot: -0.26 },
      hairBack: { rot: -0.45 },
      hairFront: { rot: -0.25 },
      thighFront: { rot: -0.22 },
      shinFront: { rot: 0.35 },
      thighBack: { rot: 0.26 },
      shinBack: { rot: 0.32 },
      upperArmFront: { rot: -0.82 },
      forearmFront: { rot: -0.3 },
      upperArmBack: { rot: 0.72 },
      forearmBack: { rot: -0.25 },
    },
  },
  {
    t: 0.58,
    pose: {
      root: { x: -4, y: -1.5 },
      torso: { rot: -0.22 },
      head: { rot: -0.14 },
      hairBack: { rot: -0.18 },
      upperArmFront: { rot: -0.46 },
      forearmFront: { rot: -0.26 },
      upperArmBack: { rot: 0.38 },
      forearmBack: { rot: -0.2 },
    },
  },
  {
    t: 1.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: 0.02 },
      head: { rot: -0.02 },
      upperArmFront: { rot: 0.08 },
      forearmFront: { rot: -0.18 },
      upperArmBack: { rot: -0.08 },
      forearmBack: { rot: -0.12 },
    },
  },
];

// 5. Death collapse
const DEATH_KEYS: Keyframe[] = [
  {
    t: 0.0,
    pose: {
      root: { x: 0, y: 0 },
      torso: { rot: -0.12 },
      head: { rot: -0.1 },
    },
  },
  {
    t: 1.0,
    pose: {
      root: { x: -8, y: 12 },
      torso: { rot: -0.68 },
      head: { rot: -0.38 },
      hairBack: { rot: -0.35 },
      thighFront: { rot: -0.38 },
      shinFront: { rot: 0.72 },
      thighBack: { rot: 0.28 },
      shinBack: { rot: 0.65 },
      upperArmFront: { rot: -0.9 },
      upperArmBack: { rot: 0.8 },
    },
  },
];

export function evaluateRigPose(
  anim: UnitAnimState,
  time: number,
  phaseOffset = 0,
  classId = 'berserker',
): EvaluatedRigPose {
  const death = anim.deathProgress ?? 0;
  if (death > 0) {
    return {
      pose: sampleClip(DEATH_KEYS, death, false),
      animName: 'death',
      hitBurstProgress: 0,
      weaponAlpha: 0,
    };
  }
  if (anim.hitTimer > 0) {
    const t = Math.max(0, Math.min(1, 1 - anim.hitTimer / HIT_DURATION));
    return {
      pose: sampleClip(HIT_KEYS, t, false),
      animName: 'hit',
      hitBurstProgress: t,
      weaponAlpha: 0,
    };
  }
  if (anim.attackTimer > 0) {
    if (anim.attackKind === 'support') {
      const t = Math.max(0, Math.min(1, 1 - anim.attackTimer / SUPPORT_DURATION));
      const clip = CLASS_SUPPORT_CLIPS[classId] ?? BERSERKER_SUPPORT_KEYS;
      return {
        pose: sampleClip(clip, t, false),
        animName: 'support',
        hitBurstProgress: 0,
        weaponAlpha: 0,
      };
    }
    const t = Math.max(0, Math.min(1, 1 - anim.attackTimer / ATTACK_DURATION));
    const clip = CLASS_ATTACK_CLIPS[classId] ?? DEFAULT_ATTACK_KEYS;
    const weaponAlpha = t < 0.08 ? 0.4 + (t / 0.08) * 0.6 : t > 0.82 ? (1 - t) / 0.18 : 1;
    return {
      pose: sampleClip(clip, t, false),
      animName: 'attack',
      hitBurstProgress: 0,
      weaponAlpha: Math.max(0, Math.min(1, weaponAlpha)),
    };
  }
  if (anim.moving) {
    const t = (anim.walkPhase * 0.35) % 1;
    return {
      pose: sampleClip(WALK_KEYS, t, true),
      animName: 'walk',
      hitBurstProgress: 0,
      weaponAlpha: 0,
    };
  }
  const idleT = (time / 1.8 + phaseOffset) % 1;
  const idleClip = CLASS_IDLE_CLIPS[classId] ?? IDLE_KEYS;
  return {
    pose: sampleClip(idleClip, idleT, true),
    animName: 'idle',
    hitBurstProgress: 0,
    weaponAlpha: classId === 'berserker' ? 1 : 0,
  };
}
