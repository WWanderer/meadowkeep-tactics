import { getUnitSpell } from '../data/spells.ts';
import type { CombatState, CombatUnit, GridPos } from '../types.ts';
import {
  calcElementalDamage,
  calcElementalHeal,
  canCastSpell,
  getActiveUnit,
  getAuraElemBonus,
  getBestElement,
  getEffectiveElemPct,
  getEffectiveRes,
  getReachableCellsForUnit,
  hasStatus,
} from './combat.ts';
import { getAoECells, getSpellRangeCells } from './grid.ts';
import { manhattan, samePos } from './iso.ts';

export type PlannedAction =
  | { kind: 'move'; target: GridPos }
  | { kind: 'cast'; spellId: string; target: GridPos };

/** Evaluates one best action step for the active enemy unit. Repeat until it returns null. */
export function chooseNextEnemyAction(state: CombatState): PlannedAction | null {
  return chooseNextAiAction(state, 'enemy', false);
}

/** Evaluates one best action step for an active player-owned summon or turret. */
export function chooseNextAlliedSummonAction(state: CombatState): PlannedAction | null {
  return chooseNextAiAction(state, 'player', true);
}

interface AiContext {
  taunterId?: string;
  leashEnemyId?: string;
  leashAllyId?: string;
  targetCoords: GridPos[];
}

function resolveAiTargets(
  state: CombatState,
  unit: CombatUnit,
  opponents: CombatUnit[],
): AiContext {
  const visibleOpponents = opponents.filter((o) => (o.invisibleTurns ?? 0) === 0);
  const focusPositions: GridPos[] =
    visibleOpponents.length > 0
      ? visibleOpponents.map((o) => o.pos)
      : opponents.map((o) => o.lastSeenPos ?? o.pos);

  const tauntStatus = unit.statuses.find((s) => s.kind === 'taunt' && s.turnsLeft > 0);
  const taunter = tauntStatus?.sourceUnitId
    ? visibleOpponents.find((o) => o.id === tauntStatus.sourceUnitId)
    : undefined;
  const leashedUnit = unit.ownerUnitId
    ? state.units.find(
        (u) => u.alive && u.statuses.some((s) => s.kind === 'leashed' && s.turnsLeft > 0 && s.sourceUnitId === unit.ownerUnitId),
      )
    : undefined;
  const leashEnemyId = leashedUnit && leashedUnit.team !== unit.team ? leashedUnit.id : undefined;
  const leashAllyId = leashedUnit && leashedUnit.team === unit.team ? leashedUnit.id : undefined;
  const followsLeash =
    leashedUnit &&
    (unit.preferredRange !== 'support' ? leashedUnit.team !== unit.team : leashedUnit.team === unit.team);
  const targetCoords = taunter ? [taunter.pos] : followsLeash && leashedUnit ? [leashedUnit.pos] : focusPositions;

  return { taunterId: taunter?.id, leashEnemyId, leashAllyId, targetCoords };
}

function findBestCastAtPos(
  state: CombatState,
  unit: CombatUnit,
  availableAp: number,
  ctx: AiContext,
): { spellId: string; target: GridPos; score: number } | null {
  let bestCast: { spellId: string; target: GridPos; score: number } | null = null;
  for (const spellId of unit.spellIds) {
    const spell = getUnitSpell(unit, spellId);
    if (!spell || availableAp < spell.apCost) continue;
    if ((unit.cooldowns[spellId] ?? 0) > 0) continue;
    if ((unit.castsThisTurn[spellId] ?? 0) >= spell.maxCastsPerTurn) continue;

    for (const rc of getSpellRangeCells(unit, spell, state.tiles, state.units)) {
      if (!rc.inLoS || !canCastSpell(state, unit, spell, rc.pos).ok) continue;
      const score = scoreSpellCast(state, unit, spellId, rc.pos, ctx);
      if (score > 0 && (!bestCast || score > bestCast.score)) {
        bestCast = { spellId, target: rc.pos, score };
      }
    }
  }
  return bestCast;
}

function calcMoveHazardPenalty(
  state: CombatState,
  unit: CombatUnit,
  path: GridPos[],
  dest: GridPos,
  apTax: number,
): number {
  let penalty = apTax * 8;
  const stepsOnTrap = path.some((step) =>
    state.zones.some((z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, step))),
  );
  if (stepsOnTrap) penalty += 45;
  const tile = state.tiles[dest.y]?.[dest.x];
  if (tile === 'mud') penalty += 10;
  if (tile === 'hazard') penalty += 18;
  for (const z of state.zones) {
    if (!z.cells.some((c) => samePos(c, dest))) continue;
    const effs =
      z.kind === 'glyph'
        ? z.effects
        : z.kind === 'puddle'
          ? z.ownerTeam === unit.team ? (z.allyEffects ?? []) : (z.enemyEffects ?? [])
          : [];
    if (effs.some((e) => e.kind === 'damage')) penalty += z.kind === 'glyph' ? 30 : 28;
    if (effs.some((e) => e.kind === 'heal') && unit.hp < unit.maxHp * 0.8) penalty -= 15;
  }
  return penalty;
}

function chooseBestMove(
  state: CombatState,
  unit: CombatUnit,
  ctx: AiContext,
): PlannedAction | null {
  const { cells: reachable, lock } = getReachableCellsForUnit(state, unit);
  const origPos = { ...unit.pos };
  const idealDist = unit.preferredRange === 'ranged' || unit.preferredRange === 'support' ? 3 : 1;
  let bestMove: { pos: GridPos; score: number } | null = null;

  for (const [, path] of reachable) {
    const dest = path[path.length - 1];
    if (samePos(dest, origPos)) continue;
    unit.pos = dest;

    const hazardPenalty = calcMoveHazardPenalty(state, unit, path, dest, lock.apTax);
    const castScore = findBestCastAtPos(state, unit, unit.ap - lock.apTax, ctx)?.score ?? 0;
    const nearestDist = Math.min(...ctx.targetCoords.map((p) => manhattan(dest, p)));
    const posScore = -Math.abs(nearestDist - idealDist) * 3 - path.length * 0.2 - hazardPenalty;
    const total = castScore > 0 ? castScore + 100 + posScore : posScore;

    if (!bestMove || total > bestMove.score) bestMove = { pos: dest, score: total };
  }
  unit.pos = origPos;

  if (!bestMove) return null;
  const currentNearest = Math.min(...ctx.targetCoords.map((p) => manhattan(origPos, p)));
  const currentScore = -Math.abs(currentNearest - idealDist) * 3;
  return bestMove.score > currentScore + 0.5 ? { kind: 'move', target: bestMove.pos } : null;
}

function chooseNextAiAction(
  state: CombatState,
  expectedTeam: 'player' | 'enemy',
  requireSummon: boolean,
): PlannedAction | null {
  const unit = getActiveUnit(state);
  if (!unit || unit.team !== expectedTeam || !unit.alive) return null;
  if (requireSummon && !unit.isSummon) return null;

  const opponents = state.units.filter((u) => u.team !== expectedTeam && u.alive && !u.carriedById);
  if (opponents.length === 0) return null;

  const ctx = resolveAiTargets(state, unit, opponents);
  const bestCast = findBestCastAtPos(state, unit, unit.ap, ctx);
  if (bestCast) return { kind: 'cast', spellId: bestCast.spellId, target: bestCast.target };
  if (unit.immobile || unit.mp <= 0) return null;
  return chooseBestMove(state, unit, ctx);
}

function scoreDamageEffect(
  state: CombatState,
  caster: CombatUnit,
  target: CombatUnit,
  amount: number,
  element: Parameters<typeof getEffectiveElemPct>[1],
  ctx: AiContext,
): number {
  if ((target.invisibleTurns ?? 0) > 0) return 0;
  const effRes = getEffectiveRes(target, element);
  if (effRes >= 100) return -30;
  const est = calcElementalDamage(
    amount,
    getEffectiveElemPct(caster, element) + getAuraElemBonus(state, caster),
    effRes,
    caster.damageBonusPct,
    hasStatus(target, 'vulnerable'),
    caster.vulnerableExtraPct ?? 0,
    hasStatus(target, 'fortify'),
  );
  let score = est + (1 - target.hp / Math.max(1, target.maxHp)) * 25;
  if (est >= target.hp + target.shield) score += 45;
  else if (target.hp <= est + 12) score += 20;
  if (target.classId === 'healer' || target.classId === 'archer') score += 10;
  if (ctx.taunterId) score += target.id === ctx.taunterId ? 80 : -40;
  else if (ctx.leashEnemyId && target.id === ctx.leashEnemyId) score += 75;
  return score;
}

function scoreAllySupportEffect(
  caster: CombatUnit,
  spell: NonNullable<ReturnType<typeof getUnitSpell>>,
  eff: NonNullable<ReturnType<typeof getUnitSpell>>['effects'][number],
  u: CombatUnit,
  ctx: AiContext,
): number {
  if (eff.kind === 'heal') {
    const missing = u.maxHp - u.hp;
    const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
    const estHeal = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
    const base = missing >= 12 ? Math.min(missing, estHeal) * 1.15 : 0;
    return base + (ctx.leashAllyId && u.id === ctx.leashAllyId && missing > 0 ? 60 : 0);
  }
  if (eff.kind === 'shield') return eff.target === 'self' ? 10 : u.shield < 12 ? 14 : 0;
  if (eff.kind === 'buff' && eff.amount > 0) return 12 + (ctx.leashAllyId && u.id === ctx.leashAllyId ? 45 : 0);
  if (eff.kind === 'cleanse' && u.statuses.length > 0) return 14;
  return 0;
}

function scoreSingleEffectOnUnit(
  state: CombatState,
  caster: CombatUnit,
  spell: NonNullable<ReturnType<typeof getUnitSpell>>,
  eff: NonNullable<ReturnType<typeof getUnitSpell>>['effects'][number],
  u: CombatUnit,
  ctx: AiContext,
): number {
  const isAlly = u.team === caster.team;
  if (eff.kind === 'place_zone') {
    return eff.effects.some((e) => e.kind === 'damage') ? (isAlly ? -22 : 18) : isAlly ? 14 : -12;
  }
  if (isAlly) return scoreAllySupportEffect(caster, spell, eff, u, ctx);
  if (eff.kind === 'damage') return scoreDamageEffect(state, caster, u, eff.amount, eff.element, ctx);
  if (eff.kind === 'status') {
    let s = eff.status === 'ap_drain' || eff.status === 'mp_drain' ? 16 : 12;
    if (ctx.taunterId) s += u.id === ctx.taunterId ? 25 : -15;
    else if (ctx.leashEnemyId && u.id === ctx.leashEnemyId) s += 35;
    return s;
  }
  return 0;
}

function scoreSpellCast(
  state: CombatState,
  caster: CombatUnit,
  spellId: string,
  targetPos: GridPos,
  ctx: AiContext,
): number {
  const spell = getUnitSpell(caster, spellId);
  if (!spell) return 0;
  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  let score = 0;
  for (const eff of spell.effects) {
    for (const p of area) {
      const u = state.units.find((x) => x.alive && samePos(x.pos, p));
      if (u) score += scoreSingleEffectOnUnit(state, caster, spell, eff, u, ctx);
    }
  }
  return score;
}
