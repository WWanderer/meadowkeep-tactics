/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { Container, Graphics, Sprite } from 'pixi.js';
import { facingToView } from '../engine/iso.ts';
import type { IsoView } from '../types.ts';
import { evaluateRigPose } from './rigAnimations.ts';
import type { BoneTransform, RigPartId, RigPose, RigSkin } from './rigTypes.ts';
import type { UnitAnimState } from './sprites.ts';

interface BoneRest {
  x: number;
  y: number;
}

const REST_BACK: Record<RigPartId, BoneRest> = {
  pelvis: { x: 0, y: -36 },
  torso: { x: 0, y: -2 },
  head: { x: 0, y: -28 },
  hairBack: { x: 0, y: -42 },
  hairFront: { x: 1, y: -13 },
  thighFront: { x: 4, y: 2 },
  shinFront: { x: 0, y: 15 },
  thighBack: { x: -4.5, y: 2 },
  shinBack: { x: 0, y: 15 },
  upperArmFront: { x: -9.5, y: -19.5 },
  forearmFront: { x: 0, y: 11 },
  upperArmBack: { x: 9.5, y: -18.5 },
  forearmBack: { x: 0, y: 11 },
};

// Front 3/4 SE: right leg (viewer-left, thighBack) sits lower/closer; left leg (viewer-right, thighFront) sits slightly higher/behind
const REST_FRONT: Record<RigPartId, BoneRest> = {
  ...REST_BACK,
  thighFront: { x: 4.5, y: 0.5 },
  thighBack: { x: -4.5, y: 3.5 },
  upperArmFront: { x: -11, y: -19.5 },
  upperArmBack: { x: 9.5, y: -20.5 },
};

export function solveTwoBoneIK(
  dx: number,
  dy: number,
  l1: number,
  l2: number,
  bendSign: 1 | -1 = -1,
): { upperRot: number; lowerRot: number } {
  const d = Math.max(2, Math.min(l1 + l2 - 0.5, Math.hypot(dx, dy)));
  const base = Math.atan2(-dx, dy);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const cosB = Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)));
  return {
    upperRot: base + bendSign * Math.acos(cosA),
    lowerRot: -bendSign * (Math.PI - Math.acos(cosB)),
  };
}

function applyBone(node: Container, rest: BoneRest, tf?: BoneTransform): void {
  node.position.set(rest.x + (tf?.x ?? 0), rest.y + (tf?.y ?? 0));
  node.rotation = tf?.rot ?? 0;
  node.scale.set(tf?.scaleX ?? 1, tf?.scaleY ?? 1);
}

const RIG_PART_IDS: readonly RigPartId[] = [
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

function makeBoneContainer(): Container {
  const c = new Container();
  c.sortableChildren = true;
  return c;
}

function createBoneRecord(): Record<RigPartId, Container> {
  return {
    pelvis: makeBoneContainer(),
    torso: makeBoneContainer(),
    head: makeBoneContainer(),
    hairBack: makeBoneContainer(),
    hairFront: makeBoneContainer(),
    thighFront: makeBoneContainer(),
    shinFront: makeBoneContainer(),
    thighBack: makeBoneContainer(),
    shinBack: makeBoneContainer(),
    upperArmFront: makeBoneContainer(),
    forearmFront: makeBoneContainer(),
    upperArmBack: makeBoneContainer(),
    forearmBack: makeBoneContainer(),
  };
}

function createSpriteRecord(): Record<RigPartId, Sprite> {
  return {
    pelvis: new Sprite(),
    torso: new Sprite(),
    head: new Sprite(),
    hairBack: new Sprite(),
    hairFront: new Sprite(),
    thighFront: new Sprite(),
    shinFront: new Sprite(),
    thighBack: new Sprite(),
    shinBack: new Sprite(),
    upperArmFront: new Sprite(),
    forearmFront: new Sprite(),
    upperArmBack: new Sprite(),
    forearmBack: new Sprite(),
  };
}

function getPart<T>(record: Record<RigPartId, T>, key: RigPartId): T {
  return record[key];
}

export class HumanoidRig extends Container {
  private skin: RigSkin;
  private phaseOffset: number;
  private currentView: IsoView | null = null;

  private shadow = new Graphics();
  private root = new Container();
  private hitBurst: Sprite;
  private attackWeapon: Sprite;

  private bones: Record<RigPartId, Container>;
  private sprites: Record<RigPartId, Sprite>;

  // Future equipment sockets
  public readonly hatSocket = new Container();
  public readonly cloakSocket = new Container();
  public readonly weaponSocket = new Container();

  constructor(skin: RigSkin, phaseOffset = 0) {
    super();
    this.skin = skin;
    this.phaseOffset = phaseOffset;

    // Ground contact shadow
    this.shadow.ellipse(0, 2, 16, 7).fill({ color: 0x141c10, alpha: 0.28 });
    this.addChild(this.shadow);
    this.addChild(this.root);

    // Create bone containers and part sprites
    this.bones = createBoneRecord();
    this.sprites = createSpriteRecord();

    for (const id of RIG_PART_IDS) {
      this.bones[id].addChild(this.sprites[id]);
    }

    // Build hierarchy
    this.root.addChild(this.bones.pelvis);

    this.bones.pelvis.addChild(
      this.bones.thighBack,
      this.bones.thighFront,
      this.bones.torso,
    );
    this.bones.thighBack.addChild(this.bones.shinBack);
    this.bones.thighFront.addChild(this.bones.shinFront);

    this.bones.torso.addChild(
      this.cloakSocket,
      this.bones.hairBack,
      this.bones.upperArmBack,
      this.bones.head,
      this.bones.upperArmFront,
    );
    this.bones.upperArmBack.addChild(this.bones.forearmBack);
    this.bones.upperArmFront.addChild(this.bones.forearmFront);
    this.bones.forearmFront.addChild(this.weaponSocket);
    this.sprites.forearmFront.zIndex = 1;
    this.weaponSocket.zIndex = -1;
    this.weaponSocket.position.set(0, 15);

    this.attackWeapon = new Sprite(skin.attackWeaponTex);
    this.attackWeapon.anchor.set(0.5, 0.7);
    this.attackWeapon.scale.set(0.5);
    this.attackWeapon.visible = false;
    this.weaponSocket.addChild(this.attackWeapon);

    this.bones.head.addChild(
      this.bones.hairFront,
      this.hatSocket,
    );

    // Comic hit burst overlay (outside mirrored root so "!" stays crisp)
    this.hitBurst = new Sprite(skin.hitBurstTex);
    this.hitBurst.anchor.set(0.5);
    this.hitBurst.position.set(16, -78);
    this.hitBurst.visible = false;
    this.addChild(this.hitBurst);

    this.applyView('front');
  }

  private applyView(view: IsoView): void {
    if (this.currentView === view) return;
    this.currentView = view;
    const assets = this.skin[view];

    for (const key of RIG_PART_IDS) {
      const asset = assets[key];
      const sp = getPart(this.sprites, key);
      sp.texture = asset.texture;
      sp.anchor.set(asset.anchorX, asset.anchorY);
      sp.scale.set(asset.scale ?? 1);
    }

    // View-aware Z-ordering
    if (view === 'front') {
      // Right leg (viewer-left, thighBack) in front of left leg (viewer-right, thighFront)
      this.bones.thighFront.zIndex = 1;
      this.bones.thighBack.zIndex = 2;
      this.bones.torso.zIndex = 3;

      this.cloakSocket.zIndex = 0;
      this.bones.hairBack.zIndex = 1;
      this.bones.upperArmBack.zIndex = 2;
      this.sprites.torso.zIndex = 3;
      this.bones.head.zIndex = 4;
      this.bones.upperArmFront.zIndex = 5;

      this.sprites.head.zIndex = 1;
      this.bones.hairFront.zIndex = 2;
      this.hatSocket.zIndex = 3;
    } else {
      // Back view: far left arm (upperArmFront) behind torso; closer right arm (upperArmBack) in front; hairBack covers head & upper back
      this.bones.thighBack.zIndex = 1;
      this.bones.thighFront.zIndex = 2;
      this.bones.torso.zIndex = 3;

      this.bones.upperArmFront.zIndex = 1;
      this.sprites.torso.zIndex = 2;
      this.cloakSocket.zIndex = 3;
      this.bones.head.zIndex = 4;
      this.bones.upperArmBack.zIndex = 5;
      this.bones.hairBack.zIndex = 6;

      this.sprites.head.zIndex = 0;
      this.bones.hairFront.zIndex = 1;
      this.hatSocket.zIndex = 3;
    }
  }

  private updateWeapon(pose: ReturnType<typeof evaluateRigPose>['pose'], animName: string, weaponAlpha: number): void {
    if (weaponAlpha <= 0.01 || !this.skin.attackWeaponTex) {
      this.attackWeapon.visible = false;
      return;
    }
    this.attackWeapon.visible = true;
    this.attackWeapon.alpha = weaponAlpha;
    this.attackWeapon.anchor.set(0.5, animName === 'idle' ? 0.62 : 0.7);
    this.attackWeapon.position.set(pose.weapon?.x ?? 0, pose.weapon?.y ?? 0);
    this.attackWeapon.rotation = pose.weapon?.rot ?? 0;
  }

  private updateTwoHandedGrip(
    rest: typeof REST_FRONT,
    view: IsoView,
    active: boolean,
  ): void {
    if (!active) {
      if (view === 'front') this.bones.upperArmBack.zIndex = 2;
      return;
    }
    const l1 = 11;
    const l2 = 15;
    const a1 = this.bones.upperArmFront.rotation;
    const a2 = a1 + this.bones.forearmFront.rotation;
    const fistX = rest.upperArmFront.x - Math.sin(a1) * l1 - Math.sin(a2) * l2;
    const fistY = rest.upperArmFront.y + Math.cos(a1) * l1 + Math.cos(a2) * l2;
    const axeAngle = a2 + this.attackWeapon.rotation;
    const gripX = fistX + Math.sin(axeAngle) * 15;
    const gripY = fistY - Math.cos(axeAngle) * 15;
    const ik = solveTwoBoneIK(gripX - rest.upperArmBack.x, gripY - rest.upperArmBack.y, l1, l2, -1);
    this.bones.upperArmBack.rotation = ik.upperRot;
    this.bones.forearmBack.rotation = ik.lowerRot;
    if (view === 'front') this.bones.upperArmBack.zIndex = 4;
  }

  private updateHitBurst(hitBurstProgress: number, mirrorX: number): void {
    if (hitBurstProgress <= 0 || !this.skin.hitBurstTex) {
      this.hitBurst.visible = false;
      return;
    }
    this.hitBurst.visible = true;
    const pop = hitBurstProgress < 0.25
      ? 0.5 + (hitBurstProgress / 0.25) * 0.6
      : 1.1 - Math.min(0.15, (hitBurstProgress - 0.25) * 0.2);
    const fade = hitBurstProgress > 0.65 ? 1 - (hitBurstProgress - 0.65) / 0.35 : 1;
    this.hitBurst.position.set(mirrorX * 14, -76);
    this.hitBurst.scale.set(pop * 0.42);
    this.hitBurst.alpha = Math.max(0, fade);
  }

  private applyPoseBones(pose: RigPose, rest: Record<RigPartId, BoneRest>): void {
    for (const id of RIG_PART_IDS) {
      if (id === 'hairBack') {
        const tf = pose.hairBack;
        const headTf = pose.head;
        applyBone(this.bones.hairBack, rest.hairBack, {
          x: (headTf?.x ?? 0) + (tf?.x ?? 0),
          y: (headTf?.y ?? 0) + (tf?.y ?? 0),
          rot: (headTf?.rot ?? 0) + (tf?.rot ?? 0),
          scaleX: tf?.scaleX ?? 1,
          scaleY: tf?.scaleY ?? 1,
        });
      } else {
        applyBone(this.bones[id], rest[id], pose[id]);
      }
    }
  }

  public update(anim: UnitAnimState, time: number, flashing: boolean): void {
    const { view, mirrorX } = facingToView(anim.facing);
    this.applyView(view);
    const { pose, animName, hitBurstProgress, weaponAlpha } = evaluateRigPose(
      anim, time, this.phaseOffset, this.skin.id,
    );
    this.updateWeapon(pose, animName, weaponAlpha);
    this.root.scale.x = mirrorX;
    this.root.position.set((pose.root?.x ?? 0) * mirrorX, pose.root?.y ?? 0);

    const rest = view === 'front' ? REST_FRONT : REST_BACK;
    this.applyPoseBones(pose, rest);

    const twoHanded = animName === 'attack' && weaponAlpha > 0.01 && Boolean(this.skin.attackWeaponTex);
    this.updateTwoHandedGrip(rest, view, twoHanded);

    const hitFlash = flashing || (hitBurstProgress > 0 && hitBurstProgress < 0.28);
    this.sprites.torso.tint = 0xffffff;
    this.sprites.torso.alpha = hitFlash ? 0.65 : 1;
    this.updateHitBurst(hitBurstProgress, mirrorX);
  }
}
