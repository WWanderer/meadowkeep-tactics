/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { SpellPreviewItem } from '../engine/combat.ts';
import { gridToScreen, posKey, samePos, type IsoConfig } from '../engine/iso.ts';
import type { CombatLogCastPreview, CombatState, CombatUnit } from '../types.ts';
import type { Particle, RenderContextData, SpellVfx } from './renderTypes.ts';

function cssHex(css: string, fallback = 0xffffff): number {
  const clean = css.trim();
  if (!clean.startsWith('#')) return fallback;
  const parsed = Number.parseInt(clean.slice(1, 7), 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function diamond(cx: number, cy: number, hw: number, hh: number): number[] {
  return [cx, cy - hh, cx + hw, cy, cx, cy + hh, cx - hw, cy];
}

const AURA_COLORS: Record<string, number> = {
  protection: 0x3b82f6,
  dread: 0xa855f7,
  overgrowth: 0x65a30d,
  tidal_renewal: 0x0ea5e9,
  draconic_fervor: 0xc026d3,
};

function drawZoneCell(
  g: Graphics,
  kind: string,
  col: number,
  x: number,
  y: number,
  hw: number,
  hh: number,
  time: number,
): void {
  if (kind === 'glyph') {
    const pulse = 0.24 + Math.sin(time * 3.8 + x + y) * 0.08;
    g.poly(diamond(x, y, hw - 2, hh - 1)).fill({ color: col, alpha: pulse }).stroke({ color: col, alpha: 0.85, width: 2 });
    g.poly(diamond(x, y, hw * 0.56, hh * 0.56)).stroke({ color: 0xffffff, alpha: 0.7, width: 1.4 });
    return;
  }
  if (kind === 'puddle') {
    const pulse = 0.34 + Math.sin(time * 2.8 + x * 0.05 + y * 0.05) * 0.07;
    g.ellipse(x, y, hw * 0.78, hh * 0.78).fill({ color: col, alpha: pulse }).stroke({ color: col, alpha: 0.85, width: 1.8 });
    g.ellipse(x - hw * 0.16, y - hh * 0.12, hw * 0.24, hh * 0.2).fill({ color: 0xffffff, alpha: 0.25 });
    return;
  }
  g.poly(diamond(x, y, hw - 3, hh - 1.5)).fill({ color: col, alpha: 0.24 }).stroke({ color: col, alpha: 0.9, width: 2 });
  g.moveTo(x - 5, y - 3).lineTo(x + 5, y + 3).stroke({ color: 0x1e160d, width: 2.2 });
  g.moveTo(x + 5, y - 3).lineTo(x - 5, y + 3).stroke({ color: 0x1e160d, width: 2.2 });
}

function drawBossMechanicOverlays(
  g: Graphics,
  state: CombatState,
  iso: IsoConfig,
  hw: number,
  hh: number,
  time: number,
): void {
  const boss = state.units.find((u) => u.alive && u.isBoss && u.bossMechanic);
  if (!boss?.bossMechanic) return;
  const m = boss.bossMechanic;
  const bSc = gridToScreen(boss.pos, iso);
  if (m.conduitPos) {
    const cSc = gridToScreen(m.conduitPos, iso);
    g.poly(diamond(cSc.x, cSc.y, hw - 2, hh - 1))
      .fill({ color: 0x38bdf8, alpha: 0.32 + Math.sin(time * 5) * 0.14 })
      .stroke({ color: 0xfacc15, alpha: 0.95, width: 2.2 });
    g.moveTo(bSc.x, bSc.y - 16).lineTo(cSc.x, cSc.y).stroke({ color: 0x38bdf8, alpha: 0.55, width: 2 });
  }
  if (m.unstableRunePos) {
    const rSc = gridToScreen(m.unstableRunePos, iso);
    g.poly(diamond(rSc.x, rSc.y, hw - 2, hh - 1))
      .fill({ color: 0xf59e0b, alpha: 0.3 + Math.sin(time * 6) * 0.14 })
      .stroke({ color: 0xfef08a, alpha: 0.95, width: 2.2 });
  }
  for (const add of state.units) {
    if (!add.alive || !add.bossAddKind) continue;
    const aSc = gridToScreen(add.pos, iso);
    const linkCol = add.bossAddKind === 'soul_totem' ? 0x38bdf8 : add.bossAddKind === 'link_minion' ? 0xf59e0b : 0xef4444;
    g.moveTo(bSc.x, bSc.y - 20).lineTo(aSc.x, aSc.y - 16).stroke({ color: linkCol, alpha: 0.65 + Math.sin(time * 5) * 0.25, width: 2.6 });
  }
}

function drawUnitAuras(g: Graphics, state: CombatState, iso: IsoConfig, hw: number, hh: number, time: number): void {
  const pulse = 0.14 + Math.sin(time * 3.2) * 0.04;
  for (const u of state.units) {
    if (!u.alive || !u.activeAura || u.activeAura.turnsLeft <= 0) continue;
    const aura = u.activeAura;
    const col = AURA_COLORS[aura.kind] ?? 0x10b981;
    for (let dy = -aura.radius; dy <= aura.radius; dy++) {
      for (let dx = -aura.radius; dx <= aura.radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > aura.radius) continue;
        const tile = state.tiles[u.pos.y + dy]?.[u.pos.x + dx];
        if (!tile || tile === 'wall' || tile === 'void') continue;
        const sc = gridToScreen({ x: u.pos.x + dx, y: u.pos.y + dy }, iso);
        g.poly(diamond(sc.x, sc.y, hw - 2, hh - 1)).fill({ color: col, alpha: pulse }).stroke({ color: col, alpha: 0.42, width: 1.2 });
      }
    }
  }
}

export function drawGroundZones(g: Graphics, state: CombatState, iso: IsoConfig, time: number): void {
  const hw = iso.tileW / 2;
  const hh = iso.tileH / 2;
  for (const z of state.zones) {
    const col = cssHex(z.color, 0x38bdf8);
    for (const cell of z.cells) {
      const tile = state.tiles[cell.y]?.[cell.x];
      if (!tile || tile === 'wall' || tile === 'void') continue;
      const sc = gridToScreen(cell, iso);
      drawZoneCell(g, z.kind, col, sc.x, sc.y, hw, hh, time);
    }
  }

  drawUnitAuras(g, state, iso, hw, hh, time);

  const expPulse = 0.28 + Math.sin(time * 9) * 0.16;
  for (const exp of state.pendingExplosions ?? []) {
    for (const cell of exp.cells) {
      const sc = gridToScreen(cell, iso);
      g.poly(diamond(sc.x, sc.y, hw - 2, hh - 1)).fill({ color: 0xf97316, alpha: expPulse }).stroke({ color: 0xfef08a, alpha: 0.9, width: 2 });
    }
  }

  drawBossMechanicOverlays(g, state, iso, hw, hh, time);

  // Leeching Aura rings
  for (const u of state.units) {
    if (!u.alive || !u.eliteModifiers?.includes('leeching_aura')) continue;
    const sc = gridToScreen(u.pos, iso);
    g.ellipse(sc.x, sc.y, iso.tileW * 1.45, iso.tileH * 1.45)
      .stroke({ color: 0x9333ea, alpha: 0.35 + Math.sin(time * 3.5) * 0.12, width: 2 });
  }
}

interface TacticalSets {
  rangeMap: Map<string, boolean>;
  aoeSet: Set<string>;
  pathSet: Set<string>;
  prepSet: Set<string>;
  threatMoveSet: Set<string>;
  threatAtkSet: Set<string>;
}

function drawTacticalCell(
  g: Graphics,
  data: RenderContextData,
  state: CombatState,
  sets: TacticalSets,
  x: number,
  y: number,
  sc: { x: number; y: number },
  hw: number,
  hh: number,
): void {
  const key = `${x},${y}`;
  const pts = diamond(sc.x, sc.y, hw - 1, hh - 0.5);
  if (state.phase === 'prep' && sets.prepSet.has(key)) {
    const fillAlpha = state.isTraining ? 0.14 : 0.36;
    const strokeAlpha = state.isTraining ? 0.35 : 0.9;
    g.poly(pts).fill({ color: 0x3b82f6, alpha: fillAlpha }).stroke({ color: 0x1d4ed8, alpha: strokeAlpha, width: 1.6 });
  }
  if (!data.selectedSpell && sets.threatAtkSet.has(key)) {
    g.poly(pts).fill({ color: 0xdc2626, alpha: 0.24 }).stroke({ color: 0xb91c1c, alpha: 0.65, width: 1.2 });
  } else if (!data.selectedSpell && sets.threatMoveSet.has(key)) {
    g.poly(pts).fill({ color: 0xdc2626, alpha: 0.14 }).stroke({ color: 0xdc2626, alpha: 0.45, width: 1.1 });
  }
  if (data.selectedSpell && sets.rangeMap.has(key)) {
    if (sets.rangeMap.get(key)) {
      g.poly(pts).fill({ color: 0x4f46e5, alpha: 0.34 }).stroke({ color: 0x6366f1, alpha: 0.9, width: 1.5 });
    } else {
      g.poly(pts).fill({ color: 0x991b1b, alpha: 0.22 }).stroke({ color: 0x7f1d1d, alpha: 0.72, width: 1.2 });
      g.moveTo(sc.x - hw * 0.45, sc.y - hh * 0.2).lineTo(sc.x + hw * 0.45, sc.y + hh * 0.2).stroke({ color: 0xef4444, alpha: 0.45, width: 1.2 });
    }
  } else if (data.reachableCells?.has(key)) {
    g.poly(pts).fill({ color: 0x14b8a6, alpha: 0.34 }).stroke({ color: 0x2dd4bf, alpha: 0.85, width: 1.5 });
  }
  if (sets.pathSet.has(key)) {
    g.poly(pts).fill({ color: 0x14b8a6, alpha: 0.56 }).stroke({ color: 0xffffff, alpha: 0.9, width: 1.8 });
  }
  if (sets.aoeSet.has(key)) {
    g.poly(pts).fill({ color: 0xf59e0b, alpha: 0.54 }).stroke({ color: 0xfbbf24, alpha: 0.95, width: 2 });
  }
  if (data.hoverCell && samePos(data.hoverCell, { x, y })) {
    g.poly(pts).fill({ color: 0xffffff, alpha: 0.2 }).stroke({ color: 0xfde68a, alpha: 0.95, width: 2 });
  }
}

function drawLogCastPreview(
  g: Graphics,
  preview: CombatLogCastPreview,
  iso: IsoConfig,
  hw: number,
  hh: number,
  time: number,
): void {
  const col = cssHex(preview.color, 0xf59e0b);
  const pulse = 0.24 + Math.sin(time * 4.5) * 0.08;
  for (const cell of preview.area) {
    const sc = gridToScreen(cell, iso);
    g.poly(diamond(sc.x, sc.y, hw - 2, hh - 1))
      .fill({ color: col, alpha: pulse })
      .stroke({ color: col, alpha: 0.85, width: 2 });
  }
  const tSc = gridToScreen(preview.targetPos, iso);
  g.poly(diamond(tSc.x, tSc.y, hw - 1.5, hh - 0.75))
    .fill({ color: col, alpha: Math.min(0.45, pulse + 0.14) })
    .stroke({ color: 0xffffff, alpha: 0.95, width: 2.6 });
  g.poly(diamond(tSc.x, tSc.y, hw * 0.56, hh * 0.56))
    .stroke({ color: col, alpha: 0.95, width: 1.8 });

  if (preview.casterPos && !samePos(preview.casterPos, preview.targetPos)) {
    const cSc = gridToScreen(preview.casterPos, iso);
    g.moveTo(cSc.x, cSc.y)
      .lineTo(tSc.x, tSc.y)
      .stroke({ color: 0xfef08a, alpha: 0.55, width: 2.4 });
    g.poly(diamond(cSc.x, cSc.y, hw - 3, hh - 1.5))
      .fill({ color: 0xfacc15, alpha: 0.22 })
      .stroke({ color: 0xfacc15, alpha: 0.92, width: 2.2 });
  }
}

function buildTacticalSets(data: RenderContextData, state: CombatState): TacticalSets {
  if (data.logCastPreview) {
    return {
      rangeMap: new Map<string, boolean>(),
      aoeSet: new Set<string>(),
      pathSet: new Set<string>(),
      prepSet: new Set(state.prepTiles.map(posKey)),
      threatMoveSet: new Set<string>(),
      threatAtkSet: new Set<string>(),
    };
  }
  return {
    rangeMap: new Map((data.rangeCells ?? []).map((rc) => [posKey(rc.pos), rc.inLoS])),
    aoeSet: new Set((data.hoverAoE ?? []).map(posKey)),
    pathSet: new Set((data.hoverPath ?? []).map(posKey)),
    prepSet: new Set(state.prepTiles.map(posKey)),
    threatMoveSet: new Set((data.enemyThreat?.moveCells ?? []).map(posKey)),
    threatAtkSet: new Set((data.enemyThreat?.attackCells ?? []).map(posKey)),
  };
}

export function drawTacticalOverlays(g: Graphics, data: RenderContextData, iso: IsoConfig): void {
  const state = data.combat;
  if (!state) return;
  const hw = iso.tileW / 2;
  const hh = iso.tileH / 2;
  const preview = data.logCastPreview;
  const sets = buildTacticalSets(data, state);

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y][x];
      if (tile === 'wall' || tile === 'void') continue;
      drawTacticalCell(g, data, state, sets, x, y, gridToScreen({ x, y }, iso), hw, hh);
    }
  }

  if (preview) {
    drawLogCastPreview(g, preview, iso, hw, hh, data.time);
    return;
  }

  if (data.hoverPath && data.hoverPath.length > 0 && data.activeUnitId) {
    const activeU = state.units.find((u) => u.id === data.activeUnitId && u.alive);
    if (!activeU) return;
    const start = gridToScreen(activeU.pos, iso);
    g.moveTo(start.x, start.y);
    for (const p of data.hoverPath) {
      const ps = gridToScreen(p, iso);
      g.lineTo(ps.x, ps.y);
    }
    g.stroke({ color: 0xffffff, alpha: 0.9, width: 2.5 });
  }
}

export function drawUnitRings(g: Graphics, state: CombatState, data: RenderContextData, iso: IsoConfig): void {
  for (const u of state.units) {
    if (!u.alive) continue;
    const vp = data.unitVisualPos.get(u.id) ?? u.pos;
    const sc = gridToScreen(vp, iso);
    if (u.isBoss && u.bossPhase === 2) {
      const pulse = 0.55 + Math.sin(data.time * 6) * 0.35;
      const grow = 1 + Math.sin(data.time * 6) * 0.08;
      g.ellipse(sc.x, sc.y + 1, iso.tileW * 0.44 * grow, iso.tileH * 0.44 * grow)
        .stroke({ color: 0xdc2626, alpha: pulse * 0.7, width: 4 });
      g.ellipse(sc.x, sc.y + 1, iso.tileW * 0.37 * grow, iso.tileH * 0.37 * grow)
        .stroke({ color: 0xf59e0b, alpha: pulse, width: 2.4 });
    }
    const teamCol = u.team === 'player' ? 0x06b6d4 : 0xef4444;
    g.ellipse(sc.x, sc.y + 1, iso.tileW * 0.3, iso.tileH * 0.3)
      .stroke({ color: teamCol, alpha: 0.72, width: 2.2 });

    if (state.phase === 'prep' && data.selectedPrepHeroId === u.id) {
      g.ellipse(sc.x, sc.y, iso.tileW * 0.36, iso.tileH * 0.36)
        .stroke({ color: 0xfacc15, alpha: 0.95, width: 3 });
    }
  }

  if (data.highlightedUnitId) {
    const hu = state.units.find((u) => u.id === data.highlightedUnitId && u.alive);
    if (hu) {
      const sc = gridToScreen(data.unitVisualPos.get(hu.id) ?? hu.pos, iso);
      g.ellipse(sc.x, sc.y, iso.tileW * 0.4, iso.tileH * 0.4).stroke({ color: 0xffffff, width: 3.5 });
      g.ellipse(sc.x, sc.y, iso.tileW * 0.44, iso.tileH * 0.44).stroke({ color: 0x06b6d4, width: 2 });
    }
  }

  const active = state.units.find((u) => u.id === data.activeUnitId && u.alive);
  if (active) {
    const sc = gridToScreen(data.unitVisualPos.get(active.id) ?? active.pos, iso);
    const pulse = 0.72 + Math.sin(data.time * 5) * 0.24;
    g.ellipse(sc.x, sc.y, iso.tileW * 0.35, iso.tileH * 0.35)
      .stroke({ color: 0xfacc15, alpha: pulse, width: 3.2 });
  }
}

export function drawUnitHudAndStatuses(
  g: Graphics,
  u: CombatUnit,
  x: number,
  y: number,
  iso: IsoConfig,
  creatureMode = false,
): void {
  const s = iso.tileW / 56;
  if (u.statuses.length > 0) {
    const pipBaseX = x + iso.tileW * 0.34;
    const pipBaseY = y - 2;
    u.statuses.slice(0, 4).forEach((st, idx) => {
      const px = pipBaseX + idx * 8.5;
      const colorMap: Record<string, number> = {
        poison: 0x22c55e,
        vulnerable: 0xa855f7,
        ap_drain: 0xf59e0b,
        taunt: 0xef4444,
        grappled: 0xf97316,
        overclock_explode: 0xeab308,
        marked: 0xe11d48,
        push_immune: 0x78716c,
        spell_parry: 0x818cf8,
      };
      const col = colorMap[st.kind] ?? 0x06b6d4;
      g.circle(px, pipBaseY, 3.6).fill({ color: col }).stroke({ color: 0x1e160d, width: 1.2 });
    });
  }

  const barW = (u.isBoss ? 56 : 38) * Math.max(0.8, s);
  const barH = 5;
  const barOffset = creatureMode ? (u.isBoss ? 46 : 36) : u.isBoss ? 74 : u.isSummon ? 46 : 55;
  const topY = y - barOffset * s;
  g.rect(x - barW / 2 - 1, topY - 1, barW + 2, barH + 2).fill({ color: 0x0f141e, alpha: 0.88 });
  const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
  g.rect(x - barW / 2, topY, barW * ratio, barH).fill({ color: u.team === 'player' ? 0x22c55e : 0xef4444 });
  if (u.shield > 0) {
    const shRatio = Math.max(0, Math.min(1, u.shield / Math.max(1, u.maxHp)));
    g.rect(x - barW / 2, topY - 4, barW * shRatio, 3).fill({ color: 0x38bdf8 });
  }
  if ((u.arcaneCharge ?? 0) > 0) {
    const charges = Math.min(5, u.arcaneCharge ?? 0);
    for (let i = 0; i < charges; i++) {
      g.circle(x - 12 + i * 6, topY - 8, 2.3).fill({ color: 0xfef08a }).stroke({ color: 0x92400e, width: 1 });
    }
  }
  if (u.bossMechanic?.invulnerable) {
    g.roundRect(x - barW / 2 - 1, topY - 1, barW + 2, barH + 2, 2)
      .stroke({ color: 0xfacc15, width: 2 });
  }
}

export function drawSpellVfx(g: Graphics, vfxList: SpellVfx[], iso: IsoConfig): void {
  for (const vfx of vfxList) {
    const progress = Math.max(0, Math.min(1, 1 - vfx.life / vfx.maxLife));
    const from = gridToScreen(vfx.from, iso);
    const to = gridToScreen(vfx.to, iso);
    const col = cssHex(vfx.color, 0xffa64d);
    const alpha = Math.max(0, 1 - progress * 0.9);

    if (vfx.kind === 'arrow') {
      const px = from.x + (to.x - from.x) * progress;
      const py = from.y - 24 + (to.y - from.y) * progress - Math.sin(progress * Math.PI) * 26;
      const tx = from.x + (to.x - from.x) * Math.max(0, progress - 0.35);
      const ty = from.y - 24 + (to.y - from.y) * Math.max(0, progress - 0.35);
      g.moveTo(tx, ty).lineTo(px, py).stroke({ color: 0xffffff, alpha: alpha * 0.55, width: 2 });
      g.circle(px, py, 4.5).fill({ color: col, alpha });
    } else if (vfx.kind === 'beam') {
      const px = from.x + (to.x - from.x) * Math.min(1, progress * 1.4);
      const py = from.y - 24 + (to.y - from.y) * Math.min(1, progress * 1.4);
      g.moveTo(from.x, from.y - 24).lineTo(px, py).stroke({ color: col, alpha, width: 7 });
      g.moveTo(from.x, from.y - 24).lineTo(px, py).stroke({ color: 0xffffff, alpha, width: 2.5 });
      g.circle(px, py, 6).fill({ color: 0xffffff, alpha });
    } else if (vfx.kind === 'shockwave' || vfx.kind === 'heal' || vfx.kind === 'shield') {
      for (const cell of vfx.area) {
        const p = gridToScreen(cell, iso);
        g.ellipse(p.x, p.y - 2, 10 + progress * 26, 5 + progress * 13).stroke({ color: col, alpha, width: 3.2 });
        g.ellipse(p.x, p.y - 2, 4 + progress * 16, 2 + progress * 8).stroke({ color: 0xffffff, alpha: alpha * 0.65, width: 1.6 });
      }
    } else {
      const r = 12 + progress * 20;
      g.circle(to.x, to.y - 20, r).stroke({ color: col, alpha, width: 5 * (1 - progress * 0.5) });
      g.circle(to.x, to.y - 20, r * 0.72).stroke({ color: 0xffffff, alpha, width: 2 });
    }
  }
}

export function drawPushArrows(g: Graphics, previews: SpellPreviewItem[] | undefined, iso: IsoConfig): void {
  if (!previews || previews.length === 0) return;
  for (const prev of previews) {
    if (!prev.push || samePos(prev.push.from, prev.push.to)) continue;
    const fromSc = gridToScreen(prev.push.from, iso);
    const toSc = gridToScreen(prev.push.to, iso);
    g.moveTo(fromSc.x, fromSc.y - 6).lineTo(toSc.x, toSc.y - 6).stroke({ color: 0xfacc15, width: 3.5 });
    const ang = Math.atan2(toSc.y - fromSc.y, toSc.x - fromSc.x);
    g.poly([
      toSc.x,
      toSc.y - 6,
      toSc.x - Math.cos(ang - 0.5) * 11,
      toSc.y - 6 - Math.sin(ang - 0.5) * 11,
      toSc.x - Math.cos(ang + 0.5) * 11,
      toSc.y - 6 - Math.sin(ang + 0.5) * 11,
    ]).fill({ color: 0xfacc15 });
    g.ellipse(toSc.x, toSc.y, iso.tileW * 0.28, iso.tileH * 0.28).stroke({ color: 0xf59e0b, width: 2 });
  }
}

export function drawScreenParticles(g: Graphics, particles: Particle[]): void {
  for (const p of particles) {
    const a = Math.max(0, p.life / Math.max(0.01, p.maxLife));
    g.circle(p.x, p.y, p.size).fill({ color: cssHex(p.color, 0xffffff), alpha: a });
  }
}

interface PillEntry {
  container: Container;
  bg: Graphics;
  label: Text;
}

export interface FloatingTextDrawOpts {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  fontSize?: number;
  scale?: number;
  badgeBg?: string;
  badgeBorder?: string;
}

/** Pools pill badges and floating combat texts to prevent per-frame GPU Text churn. */
export class LabelPool {
  private layer: Container;
  private pills: PillEntry[] = [];
  private pillIdx = 0;
  private floats: Text[] = [];
  private floatIdx = 0;
  private floatBadges: PillEntry[] = [];
  private floatBadgeIdx = 0;
  private pillStyle = new TextStyle({ fontSize: 11, fontWeight: 'bold', fontFamily: 'sans-serif', fill: 0xffffff });
  private floatStyle = new TextStyle({
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    fill: 0xffffff,
    stroke: { color: 0x120d08, width: 4.5 },
    dropShadow: { color: 0x000000, alpha: 0.55, blur: 3, distance: 2 },
  });

  constructor(layer: Container) {
    this.layer = layer;
  }

  public beginFrame(): void {
    this.pillIdx = 0;
    this.floatIdx = 0;
    this.floatBadgeIdx = 0;
  }

  public addPill(x: number, y: number, text: string, fg: string, bg: string): void {
    let entry = this.pills[this.pillIdx];
    if (!entry) {
      const container = new Container();
      const bgGfx = new Graphics();
      const label = new Text({ text: '', style: this.pillStyle.clone() });
      label.anchor.set(0.5);
      container.addChild(bgGfx, label);
      this.layer.addChild(container);
      entry = { container, bg: bgGfx, label };
      this.pills.push(entry);
    }
    this.pillIdx++;
    entry.container.visible = true;
    entry.container.position.set(x, y);
    entry.label.text = text;
    entry.label.style.fill = cssHex(fg, 0x1e160d);
    const w = Math.max(24, entry.label.width + 14);
    entry.bg.clear();
    entry.bg.roundRect(-w / 2, -9, w, 18, 9).fill({ color: cssHex(bg, 0xfffdf6), alpha: 0.94 }).stroke({ color: 0x6e5534, width: 1.4 });
  }

  public addFloatingText(opts: FloatingTextDrawOpts): void {
    const scale = opts.scale ?? 1;
    const fontSize = opts.fontSize ?? 22;
    if (opts.badgeBg) {
      let entry = this.floatBadges[this.floatBadgeIdx];
      if (!entry) {
        const container = new Container();
        const bgGfx = new Graphics();
        const label = new Text({
          text: '',
          style: new TextStyle({
            fontSize: 20,
            fontWeight: 'bold',
            fontFamily: 'sans-serif',
            fill: 0xffffff,
            stroke: { color: 0x120d08, width: 3 },
          }),
        });
        label.anchor.set(0.5);
        container.addChild(bgGfx, label);
        this.layer.addChild(container);
        entry = { container, bg: bgGfx, label };
        this.floatBadges.push(entry);
      }
      this.floatBadgeIdx++;
      entry.container.visible = true;
      entry.container.position.set(opts.x, opts.y);
      entry.container.scale.set(scale);
      entry.container.alpha = Math.max(0, Math.min(1, opts.alpha));
      entry.label.text = opts.text;
      entry.label.style.fontSize = fontSize;
      entry.label.style.fill = cssHex(opts.color, 0xffffff);
      const w = Math.max(36, entry.label.width + 20);
      const h = Math.max(26, entry.label.height + 10);
      entry.bg.clear();
      entry.bg
        .roundRect(-w / 2, -h / 2, w, h, h / 2)
        .fill({ color: cssHex(opts.badgeBg, 0x1e293b), alpha: 0.94 })
        .stroke({ color: cssHex(opts.badgeBorder ?? opts.color, 0xfbbf24), width: 2.2 });
      return;
    }

    let t = this.floats[this.floatIdx];
    if (!t) {
      t = new Text({ text: '', style: this.floatStyle.clone() });
      t.anchor.set(0.5);
      this.layer.addChild(t);
      this.floats.push(t);
    }
    this.floatIdx++;
    t.visible = true;
    t.position.set(opts.x, opts.y);
    t.scale.set(scale);
    t.text = opts.text;
    t.style.fontSize = fontSize;
    t.style.fill = cssHex(opts.color, 0xffffff);
    t.alpha = Math.max(0, Math.min(1, opts.alpha));
  }

  public endFrame(): void {
    for (let i = this.pillIdx; i < this.pills.length; i++) {
      this.pills[i].container.visible = false;
    }
    for (let i = this.floatIdx; i < this.floats.length; i++) {
      this.floats[i].visible = false;
    }
    for (let i = this.floatBadgeIdx; i < this.floatBadges.length; i++) {
      this.floatBadges[i].container.visible = false;
    }
  }

  public destroy(): void {
    for (const p of this.pills) p.container.destroy({ children: true });
    for (const f of this.floats) f.destroy();
    for (const b of this.floatBadges) b.container.destroy({ children: true });
    this.pills = [];
    this.floats = [];
    this.floatBadges = [];
  }
}
