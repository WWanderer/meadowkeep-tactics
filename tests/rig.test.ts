import { describe, expect, it } from 'vitest';
import { facingFromDelta, facingToView } from '../src/engine/iso.ts';
import { solveTwoBoneIK } from '../src/render/humanoidRig.ts';
import { ATTACK_DURATION, evaluateRigPose, HIT_DURATION } from '../src/render/rigAnimations.ts';
import { createDefaultAnim } from '../src/render/sprites.ts';

describe('4-direction isometric facing', () => {
  it('maps grid deltas to the 4 isometric diagonals', () => {
    expect(facingFromDelta(1, 0)).toBe('se');
    expect(facingFromDelta(0, 1)).toBe('sw');
    expect(facingFromDelta(0, -1)).toBe('ne');
    expect(facingFromDelta(-1, 0)).toBe('nw');
    expect(facingFromDelta(0, 0, 'ne')).toBe('ne');
  });

  it('maps each facing to front/back view and horizontal mirror', () => {
    expect(facingToView('se')).toEqual({ view: 'front', mirrorX: 1 });
    expect(facingToView('sw')).toEqual({ view: 'front', mirrorX: -1 });
    expect(facingToView('ne')).toEqual({ view: 'back', mirrorX: 1 });
    expect(facingToView('nw')).toEqual({ view: 'back', mirrorX: -1 });
  });
});

describe('evaluateRigPose', () => {
  it('returns idle pose with finite values when stationary', () => {
    const anim = createDefaultAnim('se');
    const res = evaluateRigPose(anim, 0.9, 0, 'berserker');
    expect(res.animName).toBe('idle');
    expect(res.hitBurstProgress).toBe(0);
    expect(res.weaponAlpha).toBe(1);
    expect(Number.isFinite(res.pose.torso?.y ?? 0)).toBe(true);

    const other = evaluateRigPose(anim, 0.9, 0, 'archer');
    expect(other.weaponAlpha).toBe(0);
  });

  it('alternates front/back thigh rotation across walk cycle', () => {
    const anim = createDefaultAnim('se');
    anim.moving = true;
    anim.walkPhase = 0;
    const p0 = evaluateRigPose(anim, 0);
    expect(p0.animName).toBe('walk');

    // Half cycle later: walkPhase * 0.35 = 0.5
    anim.walkPhase = 0.5 / 0.35;
    const p1 = evaluateRigPose(anim, 0);
    expect((p0.pose.thighFront?.rot ?? 0) * (p1.pose.thighFront?.rot ?? 0)).toBeLessThan(0);
  });

  it('prioritizes attack, support, hit, and death clips in order', () => {
    const anim = createDefaultAnim('se');
    anim.moving = true;
    anim.attackKind = 'attack';
    anim.attackTimer = ATTACK_DURATION * 0.5;
    const atk = evaluateRigPose(anim, 0, 0, 'berserker');
    expect(atk.animName).toBe('attack');
    expect(atk.hitBurstProgress).toBe(0);
    expect(atk.weaponAlpha).toBeGreaterThan(0);

    anim.attackKind = 'support';
    const sup = evaluateRigPose(anim, 0, 0, 'berserker');
    expect(sup.animName).toBe('support');
    expect(sup.weaponAlpha).toBe(0);

    anim.hitTimer = HIT_DURATION * 0.5;
    const hit = evaluateRigPose(anim, 0, 0, 'berserker');
    expect(hit.animName).toBe('hit');
    expect(hit.hitBurstProgress).toBeGreaterThan(0);
    expect(hit.hitBurstProgress).toBeLessThan(1);
    expect(hit.weaponAlpha).toBe(0);

    anim.deathProgress = 0.6;
    const die = evaluateRigPose(anim, 0, 0, 'berserker');
    expect(die.animName).toBe('death');
  });
});

describe('solveTwoBoneIK', () => {
  it('places the end effector on reachable targets within < 0.01px', () => {
    const l1 = 11;
    const l2 = 15;
    const tx = -8;
    const ty = 14;
    const { upperRot, lowerRot } = solveTwoBoneIK(tx, ty, l1, l2, -1);
    const ex = -Math.sin(upperRot) * l1 - Math.sin(upperRot + lowerRot) * l2;
    const ey = Math.cos(upperRot) * l1 + Math.cos(upperRot + lowerRot) * l2;
    expect(Math.hypot(ex - tx, ey - ty)).toBeLessThan(0.01);
  });
});
