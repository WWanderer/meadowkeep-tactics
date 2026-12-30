import { facingToView } from '../engine/iso.ts';
import type { CombatUnit, HeroClassId, HubNpc, IsoFacing } from '../types.ts';

export interface UnitAnimState {
  facing: IsoFacing;
  walkPhase: number;
  moving: boolean;
  lungeX: number;
  lungeY: number;
  recoilX: number;
  recoilY: number;
  attackTimer: number;
  attackKind?: 'attack' | 'support';
  hitTimer: number;
  deathProgress?: number; // 0..1 when dissolving
}

export interface UnitVisualState {
  hpRatio?: number;
  shield?: number;
  hasBuff?: boolean;
}

export function createDefaultAnim(facing: IsoFacing = 'se'): UnitAnimState {
  return {
    facing,
    walkPhase: 0,
    moving: false,
    lungeX: 0,
    lungeY: 0,
    recoilX: 0,
    recoilY: 0,
    attackTimer: 0,
    attackKind: 'attack',
    hitTimer: 0,
  };
}

function drawAuraOverlays(
  ctx: CanvasRenderingContext2D,
  time: number,
  shield: number,
  hasBuff: boolean,
  isBoss: boolean,
): void {
  const rx = isBoss ? 24 : 18;
  const ry = isBoss ? 30 : 25;
  const cy = isBoss ? -24 : -22;

  if (shield > 0) {
    ctx.save();
    const pulse = 0.22 + Math.sin(time * 4.5) * 0.06;
    const g = ctx.createRadialGradient(0, cy - 6, 4, 0, cy, ry + 4);
    g.addColorStop(0, 'rgba(186, 230, 253, 0.05)');
    g.addColorStop(0.75, `rgba(56, 189, 248, ${pulse})`);
    g.addColorStop(1, 'rgba(14, 165, 233, 0.45)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Gloss arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-3, cy - 6, rx * 0.65, Math.PI * 1.1, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
  }

  if (hasBuff) {
    ctx.save();
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 4; i++) {
      const phase = (time * 1.4 + i * 0.27) % 1;
      const sx = Math.sin(i * 2.1 + time * 2.2) * (rx * 0.75);
      const sy = -4 - phase * (ry * 1.7);
      const r = (1 - phase) * 2.8 + 0.8;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.4);
      ctx.lineTo(sx + r * 0.45, sy - r * 0.45);
      ctx.lineTo(sx + r * 1.4, sy);
      ctx.lineTo(sx + r * 0.45, sy + r * 0.45);
      ctx.lineTo(sx, sy + r * 1.4);
      ctx.lineTo(sx - r * 0.45, sy + r * 0.45);
      ctx.lineTo(sx - r * 1.4, sy);
      ctx.lineTo(sx - r * 0.45, sy - r * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawArticulatedHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  classId: string,
  color: string,
  accent: string,
  time: number,
  flashing: boolean,
  anim: UnitAnimState,
  vis: UnitVisualState = {},
): void {
  const death = anim.deathProgress ?? 0;
  const hpRatio = vis.hpRatio ?? 1;
  const lowHp = hpRatio > 0 && hpRatio < 0.3;
  const isLunging = Math.hypot(anim.lungeX, anim.lungeY) > 2.2;
  const isBlinking = !flashing && !isLunging && (time * 0.9 + x * 0.017) % 3.7 > 3.55;
  const hunch = lowHp ? 2.5 : 0;

  const bob = anim.moving
    ? Math.abs(Math.sin(anim.walkPhase * 2)) * -3.5
    : Math.sin(time * (lowHp ? 5.2 : 3.2) + x * 0.04) * 1.7;
  const stride = anim.moving ? Math.sin(anim.walkPhase * 2) * 5.8 : 0;
  const capeSway = Math.sin(time * 4 + x * 0.05) * (anim.moving ? 5 : 2.4);
  const swing = Math.hypot(anim.lungeX, anim.lungeY) * 0.68;
  const fill = flashing ? '#ffffff' : color;

  ctx.save();
  ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
  ctx.globalAlpha = Math.max(0, 1 - death);
  ctx.scale(scale * (1 - death * 0.25), scale * (1 - death * 0.25));

  // Contact shadow
  ctx.fillStyle = 'rgba(20, 28, 16, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 15.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facingToView(anim.facing).mirrorX, 1);

  // Healer translucent fluttering fairy wings behind cape
  if (classId === 'healer' && !flashing) {
    const flap = Math.sin(time * 9) * 0.18;
    ctx.save();
    ctx.translate(-5, -22 + bob + hunch);
    ctx.rotate(-0.35 + flap);
    ctx.fillStyle = 'rgba(255, 224, 240, 0.78)';
    ctx.strokeStyle = '#d98cb3';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-9, -6, 11, 5.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-7, 2, 7.5, 3.8, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Layered flowing cape behind body
  if (!flashing) {
    const capeBase =
      classId === 'healer'
        ? '#f3a6c8'
        : classId === 'archer'
          ? '#1e8449'
          : classId === 'paladin'
            ? '#1a5276'
            : '#a93226';
    const capeShade =
      classId === 'healer'
        ? '#d982a9'
        : classId === 'archer'
          ? '#145a32'
          : classId === 'paladin'
            ? '#154360'
            : '#7b241c';
    ctx.fillStyle = capeBase;
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-7, -25 + bob + hunch);
    ctx.quadraticCurveTo(-19 - capeSway * 0.5, -13 + bob * 0.6, -16 - capeSway, -1);
    ctx.quadraticCurveTo(-4, 1, 6, -4);
    ctx.lineTo(7, -24 + bob + hunch);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cel-shade fold
    ctx.fillStyle = capeShade;
    ctx.beginPath();
    ctx.moveTo(-7, -23 + bob + hunch);
    ctx.lineTo(-12 - capeSway * 0.7, -3);
    ctx.lineTo(-6 - capeSway * 0.4, -2);
    ctx.closePath();
    ctx.fill();
  }

  // Articulated legs + cuffed boots
  ctx.strokeStyle = '#241b12';
  ctx.lineWidth = 1.3;
  for (const dir of [-1, 1] as const) {
    const lx = dir * 4.5 + dir * stride * 0.6;
    ctx.fillStyle = '#3b2b1a';
    ctx.beginPath();
    ctx.roundRect(lx - 3.6, -8 + bob * 0.25, 7.2, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6e4c2a';
    ctx.beginPath();
    ctx.ellipse(lx + 1, -0.5, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Boot cuff
    if (!flashing) {
      ctx.fillStyle = '#8b6339';
      ctx.fillRect(lx - 3.6, -7, 7.2, 2.4);
    }
  }

  // Back arm
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-12.5, -24 + bob + hunch + stride * 0.25, 5.5, 11.5, 3);
  ctx.fill();
  ctx.stroke();

  // Tunic / armor torso (2-tone cel shading)
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-9.5, -28 + bob + hunch, 19, 22, 6.5);
  ctx.fill();
  ctx.stroke();

  if (!flashing) {
    // Shadow side (left-lower)
    ctx.fillStyle = 'rgba(20, 14, 10, 0.16)';
    ctx.beginPath();
    ctx.roundRect(-9, -26 + bob + hunch, 7.5, 19, 5);
    ctx.fill();
    // Rim highlight (right-upper)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.beginPath();
    ctx.roundRect(1, -26.5 + bob + hunch, 6.5, 14, 4);
    ctx.fill();

    // Class torso trim
    if (classId === 'paladin') {
      // Cobalt/gold tabard cross
      ctx.fillStyle = '#d4ac0d';
      ctx.fillRect(-1.8, -26 + bob + hunch, 3.6, 17);
      ctx.fillRect(-7, -21 + bob + hunch, 14, 3);
    } else if (classId === 'berserker') {
      // Crossed chest strap
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-7, -26 + bob + hunch);
      ctx.lineTo(7, -12 + bob + hunch);
      ctx.stroke();
    } else if (classId === 'healer') {
      // Cream shawl collar
      ctx.fillStyle = '#fff5f8';
      ctx.beginPath();
      ctx.ellipse(0, -26 + bob + hunch, 8.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (classId === 'archer') {
      // Leather shoulder strap + buckle
      ctx.strokeStyle = '#6e4720';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, -26 + bob + hunch);
      ctx.lineTo(6, -12 + bob + hunch);
      ctx.stroke();
    } else if (classId === 'artificer') {
      // Brass apron & tool sash
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-6, -18 + bob + hunch, 12, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-2, -25 + bob + hunch, 4, 8);
    } else if (classId === 'summoner') {
      // Glowing spirit diamond on chest
      ctx.fillStyle = '#a7f3d0';
      ctx.beginPath();
      ctx.moveTo(0, -23 + bob + hunch);
      ctx.lineTo(4, -18 + bob + hunch);
      ctx.lineTo(0, -13 + bob + hunch);
      ctx.lineTo(-4, -18 + bob + hunch);
      ctx.closePath();
      ctx.fill();
    } else if (classId === 'mage') {
      // Arcane gold trim robe stripe
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-2, -26 + bob + hunch, 4, 18);
    } else if (classId === 'martial') {
      // Crossed gi lapels
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6, -26 + bob + hunch);
      ctx.lineTo(4, -12 + bob + hunch);
      ctx.moveTo(6, -26 + bob + hunch);
      ctx.lineTo(-2, -14 + bob + hunch);
      ctx.stroke();
    } else if (classId === 'assassin') {
      // Dark leather harness + violet scarf
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, -26 + bob + hunch);
      ctx.lineTo(7, -13 + bob + hunch);
      ctx.stroke();
    } else if (classId === 'placer') {
      // Heavy cyan shoulder sash
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(-8, -25 + bob + hunch, 16, 4);
    } else if (classId === 'spellsword') {
      // Golden arcane tabard stripe
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-2, -26 + bob + hunch, 4, 18);
    } else if (classId === 'alchemist') {
      // Potion bandolier across chest
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, -25 + bob + hunch);
      ctx.lineTo(7, -12 + bob + hunch);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-2, -20 + bob + hunch, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(3, -16 + bob + hunch, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Belt + gold buckle
    ctx.fillStyle = '#4e341f';
    ctx.fillRect(-9.8, -11.5 + bob + hunch, 19.6, 4);
    ctx.fillStyle = '#f4d03f';
    ctx.fillRect(-2.4, -12.2 + bob + hunch, 5.2, 5.2);
  }

  // Head (2.5-head Dofus proportions: expressive rounded head)
  const headY = -36.5 + bob + hunch;
  ctx.fillStyle = flashing ? '#ffffff' : '#ffe0bd';
  ctx.strokeStyle = '#241b12';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.arc(0, headY, 10.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm chin shadow + brow highlight
  if (!flashing) {
    ctx.fillStyle = 'rgba(195, 130, 88, 0.22)';
    ctx.beginPath();
    ctx.arc(-1, headY + 1.5, 9.4, Math.PI * 0.2, Math.PI * 0.9);
    ctx.fill();
  }

  // Subtle side ear
  ctx.fillStyle = flashing ? '#ffffff' : '#f5cba7';
  ctx.beginPath();
  ctx.ellipse(-10.2, headY + 1, 2.2, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive eyes (blink / wince / fierce / normal)
  if (flashing) {
    // Hit wince: > <
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, headY - 2.5);
    ctx.lineTo(1, headY - 0.5);
    ctx.lineTo(-2, headY + 1.5);
    ctx.moveTo(7, headY - 2.5);
    ctx.lineTo(4, headY - 0.5);
    ctx.lineTo(7, headY + 1.5);
    ctx.stroke();
  } else if (isBlinking) {
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, headY - 0.5);
    ctx.lineTo(1.5, headY - 0.5);
    ctx.moveTo(4, headY - 0.5);
    ctx.lineTo(7.5, headY - 0.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#241b12';
    ctx.beginPath();
    ctx.roundRect(-1.5, headY - 2.5, 2.8, 3.8, 1.2);
    ctx.roundRect(4.3, headY - 2.5, 2.8, 3.8, 1.2);
    ctx.fill();
    // Crisp eye catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-0.4, headY - 1.3, 1.0, 0, Math.PI * 2);
    ctx.arc(5.4, headY - 1.3, 1.0, 0, Math.PI * 2);
    ctx.fill();
    // Cheek blush
    ctx.fillStyle = 'rgba(231, 76, 60, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-2.8, headY + 2.5, 2.3, 1.2, 0, 0, Math.PI * 2);
    ctx.ellipse(7.2, headY + 2.5, 1.8, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fierce brows when lunging
    if (isLunging) {
      ctx.strokeStyle = '#241b12';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-2.5, headY - 4.8);
      ctx.lineTo(2, headY - 3.2);
      ctx.moveTo(8, headY - 4.8);
      ctx.lineTo(3.5, headY - 3.2);
      ctx.stroke();
    }
  }

  // Low-HP sweat drop
  if (lowHp && !flashing) {
    const dropY = headY - 2 + ((time * 10) % 6);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-6, dropY - 3);
    ctx.quadraticCurveTo(-4, dropY, -6, dropY + 1.5);
    ctx.quadraticCurveTo(-8, dropY, -6, dropY - 3);
    ctx.fill();
  }

  // Class sculpted hair, headwear & detailed weapons
  if (classId === 'berserker') {
    // Spiky auburn hair
    if (!flashing) {
      ctx.fillStyle = '#7e3b1b';
      ctx.beginPath();
      ctx.moveTo(-11, headY - 3);
      ctx.lineTo(-13, headY - 11);
      ctx.lineTo(-6, headY - 12);
      ctx.lineTo(-3, headY - 17);
      ctx.lineTo(2, headY - 12);
      ctx.lineTo(6, headY - 16);
      ctx.lineTo(10, headY - 9);
      ctx.lineTo(11, headY - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Crimson headband + trailing ribbons
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-10.8, headY - 6.5, 21.6, 4.4);
    ctx.strokeRect(-10.8, headY - 6.5, 21.6, 4.4);
    ctx.beginPath();
    ctx.moveTo(-10.5, headY - 4.5);
    ctx.lineTo(-21 - capeSway * 0.45, headY + 0.5);
    ctx.lineTo(-18 - capeSway * 0.45, headY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Oversized riveted brass gauntlet
    ctx.save();
    ctx.translate(12 + swing * 0.52, -16 + bob + hunch - stride * 0.2);
    ctx.fillStyle = flashing ? '#ffffff' : '#d35400';
    ctx.beginPath();
    ctx.roundRect(-6.5, -7, 13.5, 13, 5);
    ctx.fill();
    ctx.stroke();
    if (!flashing) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(1.5, -1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f9e79f';
      ctx.beginPath();
      ctx.arc(5, -4, 1.4, 0, Math.PI * 2);
      ctx.arc(5, 0, 1.4, 0, Math.PI * 2);
      ctx.arc(5, 4, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (classId === 'archer') {
    // Ponytail trailing out of hood
    if (!flashing) {
      ctx.fillStyle = '#8b5e34';
      ctx.beginPath();
      ctx.moveTo(-9, headY - 2);
      ctx.quadraticCurveTo(-18, headY + 2, -15 - capeSway * 0.35, headY + 10);
      ctx.quadraticCurveTo(-9, headY + 8, -7, headY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Sculpted emerald hood + rim
    ctx.fillStyle = '#1e8449';
    ctx.beginPath();
    ctx.arc(-0.5, headY - 3, 11.2, Math.PI * 0.96, Math.PI * 2.02);
    ctx.quadraticCurveTo(0, headY - 17, -11.5, headY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Golden feather
    ctx.fillStyle = '#f4d03f';
    ctx.beginPath();
    ctx.moveTo(-2, headY - 10);
    ctx.lineTo(-14, headY - 20 + capeSway * 0.2);
    ctx.lineTo(2, headY - 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Quiver + arrow fletching
    if (!flashing) {
      ctx.fillStyle = '#7e5109';
      ctx.fillRect(-13.5, -31 + bob + hunch, 5, 14);
      ctx.fillStyle = '#f4f4f4';
      ctx.fillRect(-13, -34 + bob + hunch, 2, 3);
      ctx.fillRect(-10, -33.5 + bob + hunch, 2, 3);
    }

    // Recurve bow + nocked arrow
    ctx.save();
    ctx.translate(10 + swing * 0.35, -18 + bob + hunch);
    ctx.strokeStyle = '#6e4f28';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = '#f8f9f9';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4.2, -13);
    ctx.lineTo(4.2 - swing * 0.25, 0);
    ctx.lineTo(4.2, 13);
    ctx.stroke();
    // Nocked arrow
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();
    ctx.fillStyle = '#d5dbdb';
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(14, -2.8);
    ctx.lineTo(14, 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (classId === 'healer') {
    // Braided auburn hair + bangs
    if (!flashing) {
      ctx.fillStyle = '#a0522d';
      ctx.beginPath();
      ctx.arc(-1, headY - 3, 11, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-9, headY + 6, 3.2, 6.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Floating golden halo
    const haloBob = Math.sin(time * 5) * 1.4;
    ctx.strokeStyle = '#f4d03f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, headY - 15 + haloBob, 9.5, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ornate glowing petal staff
    ctx.save();
    ctx.translate(12, -14 + bob + hunch);
    ctx.rotate(swing * 0.03);
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(4, -22);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 111, 165, 0.32)';
    ctx.beginPath();
    ctx.arc(4, -24, 9 + Math.sin(time * 6) * 1.3, 0, Math.PI * 2);
    ctx.fill();
    // 4-petal blossom tip
    ctx.fillStyle = '#ff6fa5';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + time * 0.8;
      ctx.beginPath();
      ctx.arc(4 + Math.cos(a) * 3.5, -24 + Math.sin(a) * 3.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff9c4';
    ctx.beginPath();
    ctx.arc(4, -24, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (classId === 'paladin') {
    // Visored steel helm + crimson plume
    ctx.fillStyle = '#6c7a89';
    ctx.beginPath();
    ctx.arc(0, headY - 2, 11.2, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.stroke();
    // Helm visor rim
    ctx.fillStyle = '#95a5a6';
    ctx.fillRect(-10.5, headY - 5, 21, 3.2);
    ctx.strokeRect(-10.5, headY - 5, 21, 3.2);
    // Flowing plume
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.moveTo(-2, headY - 12);
    ctx.quadraticCurveTo(-11, headY - 20, -14 - capeSway * 0.3, headY - 10);
    ctx.quadraticCurveTo(-7, headY - 10, -2, headY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered pauldron
    ctx.fillStyle = '#95a5a6';
    ctx.beginPath();
    ctx.arc(-9.5, -24 + bob + hunch, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Beveled kite shield with riveted rim & emblem
    ctx.save();
    ctx.translate(10 + swing * 0.4, -18 + bob + hunch);
    ctx.fillStyle = '#5dade2';
    ctx.strokeStyle = '#1b4f72';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6.5, -12);
    ctx.lineTo(7.5, -12);
    ctx.lineTo(7.5, 5);
    ctx.lineTo(0.5, 14);
    ctx.lineTo(-6.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-0.5, -8, 2.2, 16);
    ctx.fillRect(-4.5, -2.5, 10, 2.2);
    ctx.fillStyle = '#f4d03f';
    ctx.beginPath();
    ctx.arc(0.5, -1.4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (classId === 'artificer') {
    // Brass goggles on leather strap
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-10.5, headY - 7.5, 21, 3.8);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-2.5, headY - 6, 4.2, 0, Math.PI * 2);
    ctx.arc(4.8, headY - 6, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.arc(-2.5, headY - 6, 2.3, 0, Math.PI * 2);
    ctx.arc(4.8, headY - 6, 2.3, 0, Math.PI * 2);
    ctx.fill();
    // Big brass wrench
    ctx.save();
    ctx.translate(12 + swing * 0.4, -17 + bob + hunch);
    ctx.rotate(-0.3 + swing * 0.04);
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-2.5, -14, 5, 22);
    ctx.strokeRect(-2.5, -14, 5, 22);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(0, -15, 6.2, Math.PI * 0.2, Math.PI * 0.8, true);
    ctx.lineTo(-2.5, -10);
    ctx.lineTo(2.5, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (classId === 'summoner') {
    // Horned violet hood
    ctx.fillStyle = '#5b21b6';
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, headY - 2, 11.4, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.stroke();
    // Spirit horns
    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.moveTo(-8, headY - 8);
    ctx.lineTo(-14, headY - 20);
    ctx.lineTo(-3, headY - 12);
    ctx.closePath();
    ctx.moveTo(6, headY - 10);
    ctx.lineTo(12, headY - 21);
    ctx.lineTo(1, headY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Spirit staff
    ctx.save();
    ctx.translate(12, -14 + bob + hunch);
    ctx.strokeStyle = '#4c1d95';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(3, -22);
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.arc(3, -24, 5.2 + Math.sin(time * 5) * 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (classId === 'mage') {
    // Pointed sapphire wizard hat
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, headY - 8, 15, 4.2, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, headY - 9);
    ctx.quadraticCurveTo(-2, headY - 29, 10, headY - 26);
    ctx.lineTo(9, headY - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-8.5, headY - 11.5, 17, 3);
    // Floating ember orb
    const orbY = -22 + Math.sin(time * 6) * 3 + bob;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.beginPath();
    ctx.arc(15, orbY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(15, orbY, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(14, orbY - 1.5, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (classId === 'martial') {
    // Spiky dark hair + golden headband
    if (!flashing) {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, headY - 4, 10.6, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-10.8, headY - 6.8, 21.6, 3.8);
    ctx.strokeRect(-10.8, headY - 6.8, 21.6, 3.8);
    ctx.beginPath();
    ctx.moveTo(-10.5, headY - 5);
    ctx.lineTo(-22 - capeSway * 0.5, headY + 1);
    ctx.lineTo(-19 - capeSway * 0.5, headY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing chi fist wrap
    ctx.save();
    ctx.translate(12 + swing * 0.55, -17 + bob + hunch);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (classId === 'assassin') {
    // Deep shadow hood + mask
    ctx.fillStyle = '#2e1065';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, headY - 2, 11.4, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(-8, headY + 1, 17, 6);
    // Curved dagger
    ctx.save();
    ctx.translate(12 + swing * 0.5, -16 + bob + hunch);
    ctx.rotate(-0.4 + swing * 0.05);
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, 2);
    ctx.lineTo(-2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (classId === 'placer') {
    // High ponytail + cyan headband
    if (!flashing) {
      ctx.fillStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.arc(0, headY - 4, 10.6, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(-10.8, headY - 6.5, 21.6, 3.6);
    ctx.strokeRect(-10.8, headY - 6.5, 21.6, 3.6);
    // Glowing grip bracers
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(12 + swing * 0.4, -17 + bob + hunch, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (classId === 'spellsword') {
    // Swept bronze hair + glowing rune blade
    if (!flashing) {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(0, headY - 4, 10.8, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(12 + swing * 0.5, -18 + bob + hunch);
    ctx.rotate(-0.35 + swing * 0.04);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(3.6, 2);
    ctx.lineTo(-3.6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (classId === 'alchemist') {
    // Wide-brim herbarium hat + bubbling flask
    ctx.fillStyle = '#065f46';
    ctx.strokeStyle = '#022c22';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, headY - 7.5, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, headY - 9, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(12, -16 + bob + hunch);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(-2, -9, 4, 4);
    ctx.restore();
  }

  ctx.restore();

  // Shield bubble & buff sparkles drawn in un-mirrored space
  if (!death) {
    ctx.save();
    ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
    ctx.scale(scale, scale);
    drawAuraOverlays(ctx, time, vis.shield ?? 0, Boolean(vis.hasBuff), false);
    ctx.restore();
  }
}

export function drawArticulatedEnemy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  kind: string,
  color: string,
  accent: string,
  time: number,
  flashing: boolean,
  isBoss: boolean,
  anim: UnitAnimState,
  vis: UnitVisualState = {},
): void {
  const death = anim.deathProgress ?? 0;
  const s = (isBoss ? 1.42 : 1.0) * scale;
  const bob = anim.moving ? Math.abs(Math.sin(anim.walkPhase * 2)) * -4 : Math.sin(time * 4 + x * 0.04) * 2.1;
  const stride = anim.moving ? Math.sin(anim.walkPhase * 2) * 5 : 0;
  const fill = flashing ? '#ffffff' : color;

  ctx.save();
  ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
  ctx.globalAlpha = Math.max(0, 1 - death);
  ctx.scale(s * (1 - death * 0.2), s * (1 - death * 0.2));

  // Contact shadow
  ctx.fillStyle = 'rgba(20, 28, 16, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 15.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facingToView(anim.facing).mirrorX, 1);
  ctx.strokeStyle = '#241b12';
  ctx.lineWidth = 1.5;

  if (kind === 'wooling') {
    // Cloven hooves
    ctx.fillStyle = '#4e342e';
    ctx.fillRect(-7.5 - stride * 0.4, -4, 4.2, 6.5);
    ctx.fillRect(3.2 + stride * 0.4, -4, 4.2, 6.5);
    // Shaded multi-layer cream wool puffs
    ctx.fillStyle = flashing ? '#fff' : '#dfd6c2';
    ctx.beginPath();
    ctx.arc(-8.5, -13 + bob, 9.2, 0, Math.PI * 2);
    ctx.arc(8.5, -13 + bob, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill;
    for (const [ox, oy, r] of [
      [-8, -14.5, 8.8],
      [8, -14.5, 8.8],
      [0, -23, 10],
      [0, -14, 9.5],
    ]) {
      ctx.beginPath();
      ctx.arc(ox, oy + bob, r, 0, Math.PI * 2);
      ctx.fill();
      if (ox !== 0 || oy !== -14) ctx.stroke();
    }
    // Snout + face
    ctx.fillStyle = flashing ? '#fff' : accent;
    ctx.beginPath();
    ctx.ellipse(2.5, -14 + bob, 6.8, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Expressive eyes + grumpy brows
    if (!flashing) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0.5, -15 + bob, 1.9, 0, Math.PI * 2);
      ctx.arc(5.5, -15 + bob, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1b1b';
      ctx.beginPath();
      ctx.arc(1, -15 + bob, 0.9, 0, Math.PI * 2);
      ctx.arc(6, -15 + bob, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241b12';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-1.5, -18 + bob);
      ctx.lineTo(2.5, -17 + bob);
      ctx.moveTo(7.5, -18 + bob);
      ctx.lineTo(4, -17 + bob);
      ctx.stroke();
    }
    // Ribbed curved golden ram horns
    ctx.strokeStyle = '#d4ac0d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-6, -24 + bob, 4.6, Math.PI * 0.5, Math.PI * 1.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8.5, -24 + bob, 4.6, -Math.PI * 0.95, Math.PI * 0.5);
    ctx.stroke();
  } else if (kind === 'slime') {
    const squish = anim.moving ? Math.sin(anim.walkPhase * 2) * 2.5 : Math.sin(time * 4.5 + x) * 1.2;
    ctx.fillStyle = flashing ? '#fff' : 'rgba(82, 190, 128, 0.88)';
    ctx.beginPath();
    ctx.moveTo(-16.5 - squish * 0.6, 0);
    ctx.quadraticCurveTo(-18, -26 + bob + squish, 0, -30 + bob + squish);
    ctx.quadraticCurveTo(18, -26 + bob + squish, 16.5 + squish * 0.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flashing) {
      // Glowing inner nucleus core
      ctx.fillStyle = 'rgba(20, 90, 50, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, -13 + bob + squish * 0.6, 6.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy specular arc
      ctx.fillStyle = 'rgba(255,255,255,0.56)';
      ctx.beginPath();
      ctx.ellipse(-5.5, -19 + bob + squish * 0.5, 4.4, 7.2, 0.35, 0, Math.PI * 2);
      ctx.fill();
      // Thorny bramble crown
      ctx.strokeStyle = '#145a32';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -29 + bob + squish);
      ctx.lineTo(5, -37 + bob + squish);
      ctx.moveTo(0, -29 + bob + squish);
      ctx.lineTo(-5, -36 + bob + squish);
      ctx.stroke();
      ctx.fillStyle = '#27ae60';
      ctx.beginPath();
      ctx.ellipse(5, -37 + bob + squish, 3.2, 1.8, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1b2631';
    ctx.beginPath();
    ctx.arc(-1.5, -11.5 + bob + squish * 0.4, 2.4, 0, Math.PI * 2);
    ctx.arc(6.5, -11.5 + bob + squish * 0.4, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'acid_spitter' || kind === 'mire_brute' || kind === 'spore_weaver' || kind === 'bog_matriarch') {
    const isMatriarch = kind === 'bog_matriarch';
    const scaleM = isMatriarch ? 1.24 : kind === 'mire_brute' ? 1.12 : 1.0;
    ctx.scale(scaleM, scaleM);
    if (kind === 'acid_spitter') {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, -15 + bob, 14.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flashing ? '#fff' : accent;
      ctx.beginPath();
      ctx.arc(8, -12 + bob, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!flashing) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-3, -20 + bob, 2.8, 0, Math.PI * 2);
        ctx.arc(4, -20 + bob, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b1b1b';
        ctx.fillRect(-3.5, -21 + bob, 1.8, 2.5);
        ctx.fillRect(3.5, -21 + bob, 1.8, 2.5);
      }
    } else if (kind === 'mire_brute') {
      ctx.fillStyle = '#2f3d16';
      ctx.fillRect(-9 - stride * 0.4, -7, 7, 8);
      ctx.fillRect(2 + stride * 0.4, -7, 7, 8);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-15, -34 + bob, 30, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flashing ? '#fff' : accent;
      ctx.beginPath();
      ctx.arc(-13, -30 + bob, 6, 0, Math.PI * 2);
      ctx.arc(13, -30 + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!flashing) {
        ctx.fillStyle = '#bef264';
        ctx.fillRect(-6, -26 + bob, 4, 3);
        ctx.fillRect(2, -26 + bob, 4, 3);
      }
    } else {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-11, -26 + bob);
      ctx.lineTo(-15, 0);
      ctx.lineTo(15, 0);
      ctx.lineTo(11, -26 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flashing ? '#fff' : (isMatriarch ? '#6d28d9' : '#7e22ce');
      ctx.beginPath();
      ctx.ellipse(0, -34 + bob, isMatriarch ? 17 : 13.5, isMatriarch ? 10 : 8, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!flashing) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(-6, -38 + bob, 2.4, 0, Math.PI * 2);
        ctx.arc(5, -39 + bob, 2.8, 0, Math.PI * 2);
        ctx.arc(0, -42 + bob, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9f99d';
        ctx.fillRect(-5, -24 + bob, 3.5, 2.8);
        ctx.fillRect(2, -24 + bob, 3.5, 2.8);
      }
      ctx.strokeStyle = '#3f6212';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(12, -2 + bob);
      ctx.lineTo(15, -30 + bob);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(15, -32 + bob, isMatriarch ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Royal Gobking aura + ermine-trimmed velvet mantle
    if (isBoss && !flashing) {
      ctx.fillStyle = `rgba(241, 196, 15, ${0.18 + Math.sin(time * 4) * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(0, -20, 25, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-14, -26 + bob);
      ctx.lineTo(-21, 0);
      ctx.lineTo(19, 0);
      ctx.lineTo(13, -26 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White ermine hem
      ctx.fillStyle = '#f8f9f9';
      ctx.fillRect(-20, -4, 38, 4.5);
    }

    // Boots
    ctx.fillStyle = '#4e3620';
    ctx.beginPath();
    ctx.ellipse(-4.5 - stride * 0.5, 0, 4.6, 2.9, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5 + stride * 0.5, 0, 4.6, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-11, -27 + bob, 22, 24, 6);
    ctx.fill();
    ctx.stroke();

    if (!flashing) {
      ctx.fillStyle = kind === 'shaman' ? '#512e5f' : '#5d4037';
      ctx.fillRect(-10.5, -20 + bob, 21, 10);
      ctx.strokeRect(-10.5, -20 + bob, 21, 10);
      // Boss spiked gold pauldrons
      if (isBoss) {
        ctx.fillStyle = '#f1c40f';
        ctx.beginPath();
        ctx.arc(-11, -24 + bob, 5.5, 0, Math.PI * 2);
        ctx.arc(11, -24 + bob, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Notched pointed goblin ears
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-19.5, -37 + bob);
    ctx.lineTo(-6, -32 + bob);
    ctx.lineTo(-8, -40 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(19.5, -37 + bob);
    ctx.lineTo(6, -32 + bob);
    ctx.lineTo(8, -40 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(0, -35 + bob, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sneering yellow eyes
    if (!flashing) {
      ctx.fillStyle = '#f9e79f';
      ctx.fillRect(-1, -37 + bob, 4.2, 3);
      ctx.fillRect(4.5, -37 + bob, 4.2, 3);
      ctx.fillStyle = '#1b1b1b';
      ctx.fillRect(1, -37 + bob, 2, 3);
      ctx.fillRect(6.2, -37 + bob, 2, 3);
    }

    if (isBoss) {
      // Ruby scepter
      ctx.strokeStyle = '#d4ac0d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(12, -2 + bob);
      ctx.lineTo(18, -36 + bob);
      ctx.stroke();
      ctx.fillStyle = 'rgba(231, 76, 60, 0.35)';
      ctx.beginPath();
      ctx.arc(18, -38 + bob, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.arc(18, -38 + bob, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Jeweled 5-point crown
      ctx.fillStyle = '#f1c40f';
      ctx.beginPath();
      ctx.moveTo(-9.5, -43 + bob);
      ctx.lineTo(-7, -55 + bob);
      ctx.lineTo(-2, -48 + bob);
      ctx.lineTo(0, -56 + bob);
      ctx.lineTo(2, -48 + bob);
      ctx.lineTo(7, -55 + bob);
      ctx.lineTo(9.5, -43 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.arc(0, -46 + bob, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'shaman') {
      // Feathered tribal mask hat
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-10.5, -42 + bob);
      ctx.lineTo(0, -56 + bob);
      ctx.lineTo(10.5, -42 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Runic purple staff
      ctx.strokeStyle = '#6c3483';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(12, -2 + bob);
      ctx.lineTo(15.5, -31 + bob);
      ctx.stroke();
      ctx.fillStyle = '#d2b4de';
      ctx.beginPath();
      ctx.arc(15.5, -33 + bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Red bandana + notched blade
      if (!flashing) {
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(-10, -41 + bob, 20, 4);
      }
      ctx.fillStyle = '#d5dbdb';
      ctx.beginPath();
      ctx.moveTo(11, -16 + bob);
      ctx.lineTo(23, -23 + bob);
      ctx.lineTo(18, -15 + bob);
      ctx.lineTo(13, -11 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();

  if (!death) {
    ctx.save();
    ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
    ctx.scale(scale, scale);
    drawAuraOverlays(ctx, time, vis.shield ?? 0, Boolean(vis.hasBuff), isBoss);
    ctx.restore();
  }
}

export function drawDetailedNpc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  npc: HubNpc,
  time: number,
  hovered = false,
): void {
  const bob = Math.sin(time * 2.5 + npc.pos.x) * 1.8;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (npc.role !== 'anvil') {
    ctx.fillStyle = 'rgba(20, 28, 16, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#241b12';
  ctx.lineWidth = 1.6;

  if (npc.role === 'anvil') {
    const outline = hovered ? '#fde047' : '#1a120d';
    const outlineW = hovered ? 2.2 : 1.5;
    if (hovered) {
      // Golden doorway-style hover halo behind the anvil & stump
      ctx.fillStyle = 'rgba(253, 224, 71, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, -14, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grounded cylindrical wooden chopping stump
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.fillStyle = hovered ? '#8a5d36' : '#754c29';
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.lineTo(-14, -1);
    ctx.ellipse(0, -1, 14, 6.5, 0, Math.PI, 0, true);
    ctx.lineTo(14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hovered ? '#6b4524' : '#57361b';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 5.5);
    ctx.ellipse(0, -1, 14, 6.5, 0, Math.PI * 0.5, 0, true);
    ctx.lineTo(14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.lineTo(-14, -1);
    ctx.ellipse(0, -1, 14, 6.5, 0, Math.PI, 0, true);
    ctx.lineTo(14, -12);
    ctx.stroke();
    // Cut-wood top ellipse
    ctx.fillStyle = hovered ? '#b88855' : '#a67746';
    ctx.beginPath();
    ctx.ellipse(0, -12, 14, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Isometric dark-iron anvil body seated on stump
    ctx.fillStyle = hovered ? '#5d6675' : '#4a515e';
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.moveTo(-20, -24); // pointed horn tip (left)
    ctx.lineTo(-10, -26);
    ctx.lineTo(16, -26); // flared heel (right)
    ctx.lineTo(13, -21);
    ctx.lineTo(8, -19);
    ctx.lineTo(11, -12); // right foot
    ctx.lineTo(-9, -12); // left foot
    ctx.lineTo(-7, -19);
    ctx.lineTo(-13, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Flat angled steel top face
    ctx.fillStyle = hovered ? '#99a3b3' : '#7c8696';
    ctx.beginPath();
    ctx.moveTo(-10, -26);
    ctx.lineTo(16, -26);
    ctx.lineTo(11, -30);
    ctx.lineTo(-11, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small flat blacksmith hammer resting across top face
    ctx.strokeStyle = '#6e4726';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.lineTo(8, -28);
    ctx.stroke();
    ctx.fillStyle = '#3f4754';
    ctx.strokeStyle = outline;
    ctx.lineWidth = hovered ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.roundRect(-8, -32, 6, 7.5, 1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Market stall canopy behind Barnaby (skipped when replaced by physical landmark stall)
  if (npc.role === 'merchant' && !npc.hideBuiltInStall) {
    ctx.fillStyle = '#6e4f28';
    ctx.fillRect(-22, -52, 3.5, 50);
    ctx.fillRect(18.5, -52, 3.5, 50);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.roundRect(-26, -61, 52, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f9e79f';
    for (let i = -21; i <= 11; i += 16) ctx.fillRect(i, -60, 8, 9);
  }

  // Boots
  ctx.fillStyle = '#4e3620';
  ctx.beginPath();
  ctx.ellipse(-4.5, 0, 4.6, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(4.5, 0, 4.6, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Layered cloak / tunic
  ctx.fillStyle = npc.color;
  ctx.beginPath();
  ctx.roundRect(-10.5, -29 + bob, 21, 27, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(0, -27 + bob, 7.5, 19, 4);
  ctx.fill();

  // Belt
  ctx.fillStyle = '#4e3620';
  ctx.fillRect(-10.5, -12.5 + bob, 21, 3.8);

  // Head
  ctx.fillStyle = '#ffe0bd';
  ctx.beginPath();
  ctx.arc(0, -37.5 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#241b12';
  ctx.fillRect(-3.8, -38.5 + bob, 2.4, 3);
  ctx.fillRect(2, -38.5 + bob, 2.4, 3);

  if (npc.role === 'quest') {
    // Elder Mirelle: sage hood, spectacles, glowing tome
    ctx.strokeStyle = '#d4ac0d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-2.6, -37 + bob, 3.1, 0, Math.PI * 2);
    ctx.arc(3.2, -37 + bob, 3.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#6c3483';
    ctx.strokeStyle = '#241b12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -40 + bob, 10.8, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.stroke();
    // Glowing tome
    ctx.fillStyle = '#f9e79f';
    ctx.fillRect(9, -22 + bob, 9, 11);
    ctx.strokeRect(9, -22 + bob, 9, 11);
  } else if (npc.role === 'merchant') {
    // Barnaby: beret + gold coin pouch
    ctx.fillStyle = '#922b21';
    ctx.beginPath();
    ctx.ellipse(-1, -45 + bob, 12, 5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f1c40f';
    ctx.beginPath();
    ctx.arc(8, -10 + bob, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Warden Korin: crested helm + halberd
    ctx.fillStyle = '#5d6d7e';
    ctx.beginPath();
    ctx.arc(0, -40.5 + bob, 10.6, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2e86de';
    ctx.beginPath();
    ctx.ellipse(0, -50 + bob, 4.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Halberd
    ctx.strokeStyle = '#6e4f28';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(13, -46);
    ctx.stroke();
    ctx.fillStyle = '#d5dbdb';
    ctx.beginPath();
    ctx.moveTo(13, -46);
    ctx.lineTo(18, -36);
    ctx.lineTo(13, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws allied summons & turrets (`turret`, `sprite`, `golem`). */
export function drawArticulatedSummon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  summonKind: string,
  color: string,
  accent: string,
  time: number,
  flashing: boolean,
  anim: UnitAnimState,
  vis: UnitVisualState = {},
): void {
  const death = anim.deathProgress ?? 0;
  const fill = flashing ? '#ffffff' : color;
  const bob = Math.sin(time * 4.5 + x * 0.05) * 2.5;

  ctx.save();
  ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
  ctx.globalAlpha = Math.max(0, 1 - death);
  ctx.scale(scale * (1 - death * 0.25), scale * (1 - death * 0.25));

  // Contact shadow
  ctx.fillStyle = 'rgba(20, 28, 16, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facingToView(anim.facing).mirrorX, 1);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;

  if (summonKind === 'turret') {
    // Tripod legs
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-10, 2);
    ctx.moveTo(0, -10);
    ctx.lineTo(10, 2);
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 4);
    ctx.stroke();
    // Brass turret body
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-10, -24, 20, 16, 5);
    ctx.fill();
    ctx.stroke();
    // Barrel
    ctx.fillStyle = '#475569';
    ctx.fillRect(6, -19, 13, 6);
    ctx.strokeRect(6, -19, 13, 6);
    // Glowing lens
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -16, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (summonKind === 'sprite') {
    // Fluttering spirit wings
    const flap = Math.sin(time * 10) * 0.25;
    ctx.save();
    ctx.translate(0, -22 + bob);
    ctx.fillStyle = 'rgba(167, 243, 208, 0.7)';
    ctx.rotate(-0.3 + flap);
    ctx.beginPath();
    ctx.ellipse(-9, -4, 9, 4.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(0.6 - flap * 2);
    ctx.beginPath();
    ctx.ellipse(9, -4, 9, 4.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Glowing spirit orb body
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, -22 + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-3.5, -24 + bob, 2.2, 3);
    ctx.fillRect(2, -24 + bob, 2.2, 3);
  } else if (summonKind === 'naiad') {
    // Water Naiad (floating water-spirit silhouette with wave crown)
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, -34 + bob * 0.5);
    ctx.lineTo(10, -4 + bob * 0.2);
    ctx.lineTo(-10, -4 + bob * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -28 + bob * 0.5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-7, -33 + bob * 0.5);
    ctx.lineTo(0, -42 + bob * 0.5);
    ctx.lineTo(7, -33 + bob * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (summonKind === 'living_tree') {
    // Ent-like Living Tree
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-12, -32 + bob * 0.25, 24, 32, 6);
    ctx.fill();
    ctx.stroke();
    // Leafy canopy
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -36 + bob * 0.25, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-5, -24 + bob * 0.25, 3, 3);
    ctx.fillRect(3, -24 + bob * 0.25, 3, 3);
  } else if (summonKind === 'imp') {
    // Cutthroat Imp (agile horned skirmisher)
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, -18 + bob * 0.6, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Horns
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-6, -24 + bob * 0.6);
    ctx.lineTo(-10, -33 + bob * 0.6);
    ctx.lineTo(-2, -26 + bob * 0.6);
    ctx.closePath();
    ctx.moveTo(6, -24 + bob * 0.6);
    ctx.lineTo(10, -33 + bob * 0.6);
    ctx.lineTo(2, -26 + bob * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dagger glint
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(7, -18 + bob * 0.6, 10, 2.5);
  } else if (summonKind === 'baby_dragon') {
    // Baby Dragon (winged body + snout)
    const flap = Math.sin(time * 9) * 0.2;
    ctx.save();
    ctx.translate(0, -22 + bob * 0.7);
    ctx.fillStyle = accent;
    ctx.rotate(-0.4 + flap);
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-18, -10);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, -18 + bob * 0.7, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(10, -24 + bob * 0.7, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Rock Golem
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-14, -34 + bob * 0.3, 28, 30, 8);
    ctx.fill();
    ctx.stroke();
    // Thorny vine crest
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-10, -32 + bob * 0.3);
    ctx.lineTo(-4, -41 + bob * 0.3);
    ctx.lineTo(2, -33 + bob * 0.3);
    ctx.lineTo(8, -40 + bob * 0.3);
    ctx.lineTo(12, -31 + bob * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing eyes
    ctx.fillStyle = '#86efac';
    ctx.fillRect(-6, -24 + bob * 0.3, 4, 3);
    ctx.fillRect(3, -24 + bob * 0.3, 4, 3);
  }

  ctx.restore();
  if (!death) {
    ctx.save();
    ctx.translate(x + anim.lungeX + anim.recoilX, y + anim.lungeY + anim.recoilY);
    ctx.scale(scale, scale);
    drawAuraOverlays(ctx, time, vis.shield ?? 0, Boolean(vis.hasBuff), false);
    ctx.restore();
  }
}

/** Renders a razor-sharp HiDPI bust portrait of a hero for Roster/Sheet menus. */
export function drawHeroPortrait(
  canvas: HTMLCanvasElement,
  hero: { classId: HeroClassId; color: string; accentColor: string },
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 48;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const bg = ctx.createRadialGradient(24, 18, 4, 24, 24, 28);
  bg.addColorStop(0, '#2c303a');
  bg.addColorStop(1, '#16171a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const anim = createDefaultAnim('se');
  drawArticulatedHero(ctx, 24, 70, 1.32, hero.classId, hero.color, hero.accentColor, 0, false, anim);
}

/** Renders a razor-sharp HiDPI bust portrait of the active unit in the bottom-left HUD card. */
export function drawUnitPortrait(canvas: HTMLCanvasElement, unit: CombatUnit): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 48;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  // Soft tinted radial portrait background
  const bg = ctx.createRadialGradient(24, 18, 4, 24, 24, 28);
  bg.addColorStop(0, '#fffdf6');
  bg.addColorStop(1, unit.accentColor || '#e5e7e9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const anim = createDefaultAnim('se');
  if (unit.isSummon) {
    drawArticulatedSummon(ctx, 24, 62, 1.2, unit.summonKind ?? 'turret', unit.color, unit.accentColor, 0, false, anim);
  } else if (unit.team === 'player' && unit.classId) {
    drawArticulatedHero(ctx, 24, 70, 1.32, unit.classId, unit.color, unit.accentColor, 0, false, anim);
  } else {
    drawArticulatedEnemy(
      ctx,
      24,
      unit.isBoss ? 72 : 66,
      unit.isBoss ? 0.96 : 1.25,
      unit.enemyKind ?? 'wooling',
      unit.color,
      unit.accentColor,
      0,
      false,
      Boolean(unit.isBoss),
      anim,
    );
  }
}

export function drawCreaturePuppet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  team: 'player' | 'enemy',
  color: string,
  accent: string,
  isBoss: boolean,
  isSummon: boolean,
  flashing: boolean,
  anim: UnitAnimState,
): void {
  const s = scale * (isBoss ? 1.15 : isSummon ? 0.72 : 0.88);
  const body = flashing ? '#ffffff' : color;
  const trim = flashing ? '#ffffff' : accent;

  ctx.save();
  ctx.translate(x + anim.lungeX * 0.4 + anim.recoilX * 0.4, y + anim.lungeY * 0.4 + anim.recoilY * 0.4);
  ctx.scale(s, s);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Compact Dofus-style puppet body
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = team === 'player' ? '#0f172a' : '#2a0f12';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-12, -22, 0, -24);
  ctx.quadraticCurveTo(12, -22, 10, -2);
  ctx.quadraticCurveTo(0, 4, -10, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent collar / headband stripe
  if (!flashing) {
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.ellipse(0, -10, 9.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Expressive puppet eyes
  if (!flashing) {
    const dir = facingToView(anim.facing).mirrorX;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-3 + dir * 2, -16, 1.9, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(3.5 + dir * 2, -16, 1.9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-3.5 + dir * 2, -17, 0.8, 0, Math.PI * 2);
    ctx.arc(3 + dir * 2, -17, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny boss crown
  if (isBoss && !flashing) {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, -24);
    ctx.lineTo(-7, -31);
    ctx.lineTo(-2.5, -27.5);
    ctx.lineTo(0, -33);
    ctx.lineTo(2.5, -27.5);
    ctx.lineTo(7, -31);
    ctx.lineTo(6, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Tiny floating summon diamond pip
  if (isSummon && !flashing) {
    ctx.fillStyle = '#a7f3d0';
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -31);
    ctx.lineTo(4, -27);
    ctx.lineTo(0, -23);
    ctx.lineTo(-4, -27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
