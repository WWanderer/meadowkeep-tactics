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

function chooseNextAiAction(
  state: CombatState,
  expectedTeam: 'player' | 'enemy',
  requireSummon: boolean,
): PlannedAction | null {
  const unit = getActiveUnit(state);
  if (!unit || unit.team !== expectedTeam || !unit.alive) return null;
  if (requireSummon && !unit.isSummon) return null;

  const opponents = state.units.filter(
    (u) => u.team !== expectedTeam && u.alive && !u.carriedById,
  );
  if (opponents.length === 0) return null;

  const visibleOpponents = opponents.filter((u) => (u.invisibleTurns ?? 0) === 0);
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

  let bestCast: { spellId: string; target: GridPos; score: number } | null = null;
  for (const spellId of unit.spellIds) {
    const spell = getUnitSpell(unit, spellId);
    if (!spell) continue;
    if (unit.ap < spell.apCost) continue;
    if ((unit.cooldowns[spellId] ?? 0) > 0) continue;
    if ((unit.castsThisTurn[spellId] ?? 0) >= spell.maxCastsPerTurn) continue;

    const rangeCells = getSpellRangeCells(unit, spell, state.tiles, state.units);
    for (const rc of rangeCells) {
      if (!rc.inLoS) continue;
      if (!canCastSpell(state, unit, spell, rc.pos).ok) continue;

      const score = scoreSpellCast(state, unit, spellId, rc.pos, taunter?.id, leashEnemyId, leashAllyId);
      if (score > 0 && (!bestCast || score > bestCast.score)) {
        bestCast = { spellId, target: rc.pos, score };
      }
    }
  }

  if (bestCast) {
    return { kind: 'cast', spellId: bestCast.spellId, target: bestCast.target };
  }

  if (!unit.immobile && unit.mp > 0) {
    const { cells: reachable, lock } = getReachableCellsForUnit(state, unit);
    let bestMove: { pos: GridPos; score: number } | null = null;
    const origPos = { ...unit.pos };
    const targetCoords = taunter
      ? [taunter.pos]
      : leashedUnit && (unit.preferredRange !== 'support' ? leashedUnit.team !== unit.team : leashedUnit.team === unit.team)
        ? [leashedUnit.pos]
        : focusPositions;

    for (const [, path] of reachable) {
      const dest = path[path.length - 1];
      if (samePos(dest, origPos)) continue;
      unit.pos = dest;

      let hazardPenalty = lock.apTax * 8;
      const stepsOnTrap = path.some((step) =>
        state.zones.some((z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, step))),
      );
      if (stepsOnTrap) hazardPenalty += 45;
      if (state.tiles[dest.y]?.[dest.x] === 'mud') hazardPenalty += 10;
      if (state.tiles[dest.y]?.[dest.x] === 'hazard') hazardPenalty += 18;
      for (const z of state.zones) {
        if (!z.cells.some((c) => samePos(c, dest))) continue;
        if (z.kind === 'glyph') {
          if (z.effects.some((e) => e.kind === 'damage')) hazardPenalty += 30;
          if (z.effects.some((e) => e.kind === 'heal') && unit.hp < unit.maxHp * 0.8) hazardPenalty -= 15;
        } else if (z.kind === 'puddle') {
          const effs = z.ownerTeam === unit.team ? (z.allyEffects ?? []) : (z.enemyEffects ?? []);
          if (effs.some((e) => e.kind === 'damage')) hazardPenalty += 28;
          if (effs.some((e) => e.kind === 'heal') && unit.hp < unit.maxHp * 0.8) hazardPenalty -= 15;
        }
      }

      let castScore = 0;
      for (const spellId of unit.spellIds) {
        const spell = getUnitSpell(unit, spellId);
        if (!spell || unit.ap - lock.apTax < spell.apCost) continue;
        if ((unit.cooldowns[spellId] ?? 0) > 0) continue;
        if ((unit.castsThisTurn[spellId] ?? 0) >= spell.maxCastsPerTurn) continue;
        const rangeCells = getSpellRangeCells(unit, spell, state.tiles, state.units);
        for (const rc of rangeCells) {
          if (!rc.inLoS) continue;
          if (!canCastSpell(state, unit, spell, rc.pos).ok) continue;
          const s = scoreSpellCast(state, unit, spellId, rc.pos, taunter?.id, leashEnemyId, leashAllyId);
          if (s > castScore) castScore = s;
        }
      }

      const nearestDist = Math.min(...targetCoords.map((p) => manhattan(dest, p)));
      const idealDist = unit.preferredRange === 'ranged' || unit.preferredRange === 'support' ? 3 : 1;
      const posScore = -Math.abs(nearestDist - idealDist) * 3 - path.length * 0.2 - hazardPenalty;
      const total = castScore > 0 ? castScore + 100 + posScore : posScore;

      if (!bestMove || total > bestMove.score) {
        bestMove = { pos: dest, score: total };
      }
    }
    unit.pos = origPos;

    if (bestMove) {
      const currentNearest = Math.min(...targetCoords.map((p) => manhattan(origPos, p)));
      const idealDist = unit.preferredRange === 'ranged' || unit.preferredRange === 'support' ? 3 : 1;
      const currentScore = -Math.abs(currentNearest - idealDist) * 3;
      if (bestMove.score > currentScore + 0.5) {
        return { kind: 'move', target: bestMove.pos };
      }
    }
  }

  return null;
}

function scoreSpellCast(
  state: CombatState,
  caster: CombatUnit,
  spellId: string,
  targetPos: GridPos,
  taunterId?: string,
  leashEnemyId?: string,
  leashAllyId?: string,
): number {
  const spell = getUnitSpell(caster, spellId);
  if (!spell) return 0;
  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  let score = 0;

  for (const eff of spell.effects) {
    for (const p of area) {
      const u = state.units.find((x) => x.alive && samePos(x.pos, p));
      if (!u) continue;
      const isAlly = u.team === caster.team;

      if (eff.kind === 'damage' && !isAlly) {
        if ((u.invisibleTurns ?? 0) > 0) continue;
        const effRes = getEffectiveRes(u, eff.element);
        if (effRes >= 100) {
          // Heavily avoid immune targets unless no better option exists
          score -= 30;
          continue;
        }
        const est = calcElementalDamage(
          eff.amount,
          getEffectiveElemPct(caster, eff.element) + getAuraElemBonus(state, caster),
          effRes,
          caster.damageBonusPct,
          hasStatus(u, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
          hasStatus(u, 'fortify'),
        );
        const missingRatio = 1 - u.hp / Math.max(1, u.maxHp);
        score += est + missingRatio * 25;
        if (est >= u.hp + u.shield) score += 45;
        else if (u.hp <= est + 12) score += 20;
        if (u.classId === 'healer' || u.classId === 'archer') score += 10;
        if (taunterId) {
          score += u.id === taunterId ? 80 : -40;
        } else if (leashEnemyId && u.id === leashEnemyId) {
          score += 75;
        }
      } else if (eff.kind === 'heal' && isAlly) {
        const missing = u.maxHp - u.hp;
        const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
        const estHeal = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
        if (missing >= 12) score += Math.min(missing, estHeal) * 1.15;
        if (leashAllyId && u.id === leashAllyId && missing > 0) score += 60;
      } else if (eff.kind === 'shield' && isAlly) {
        if (eff.target === 'self') score += 10;
        else if (u.shield < 12) score += 14;
      } else if (eff.kind === 'buff' && isAlly) {
        score += eff.amount > 0 ? 12 : 0;
        if (leashAllyId && u.id === leashAllyId && eff.amount > 0) score += 45;
      } else if (eff.kind === 'cleanse' && isAlly && u.statuses.length > 0) {
        score += 14;
      } else if (eff.kind === 'status' && !isAlly) {
        score += eff.status === 'ap_drain' || eff.status === 'mp_drain' ? 16 : 12;
        if (taunterId) {
          score += u.id === taunterId ? 25 : -15;
        } else if (leashEnemyId && u.id === leashEnemyId) {
          score += 35;
        }
      } else if (eff.kind === 'place_zone') {
        const isDamageZone = eff.effects.some((e) => e.kind === 'damage');
        if (isDamageZone) {
          score += isAlly ? -22 : 18;
        } else {
          score += isAlly ? 14 : -12;
        }
      }
    }
  }
  return score;
}
