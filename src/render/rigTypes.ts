import type { Texture } from 'pixi.js';

export type RigPartId =
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'hairBack'
  | 'hairFront'
  | 'thighFront'
  | 'shinFront'
  | 'thighBack'
  | 'shinBack'
  | 'upperArmFront'
  | 'forearmFront'
  | 'upperArmBack'
  | 'forearmBack';

export type RigBoneId = 'root' | 'weapon' | RigPartId;

export type RigAnimName = 'idle' | 'walk' | 'attack' | 'support' | 'hit' | 'death';

export interface BoneTransform {
  x?: number;
  y?: number;
  rot?: number;
  scaleX?: number;
  scaleY?: number;
}

export type RigPose = Partial<Record<RigBoneId, BoneTransform>>;

export interface RigPartAsset {
  texture: Texture;
  anchorX: number;
  anchorY: number;
  scale?: number;
}

export interface RigSkin {
  id: string;
  front: Record<RigPartId, RigPartAsset>;
  back: Record<RigPartId, RigPartAsset>;
  hitBurstTex?: Texture;
  attackWeaponTex?: Texture;
  destroy(): void;
}
