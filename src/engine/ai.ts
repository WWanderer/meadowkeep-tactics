import { SPELLS } from '../data/spells.ts';
import type { CombatState, CombatUnit, GridPos } from '../types.ts';
import { canCastSpell, getActiveUnit } from './combat.ts';
import { buildOccupiedSet, getAoECells, getReachableCells, getSpellRangeCells } from './grid.ts';
import { manhattan, posKey, samePos } from './iso.ts';

export type PlannedAction =
  | { kind: 'move'; target: GridPos }
  | { kind: 'cast'; spellId: string; target: GridPos };

/** Evaluates one best action step for the active enemy unit. Repeat until it returns null. */
export function chooseNextEnemyAction(state: CombatState): PlannedAction | null {
  const unit = getActiveUnit(state);
  if (!unit || unit.team !== 'enemy' || !unit.alive) return null;

  const enemies = state.units.filter((u) => u.team === 'player' && u.alive);
  if (enemies.length === 0) return null;

  // Check if any spell can be cast from current position with good value
  let bestCast: { spellId: string; target: GridPos; score: number } | null = null;
  for (const spellId of unit.spellIds) {
    const spell = SPELLS[spellId];
    if (!spell) continue;
    if (unit.ap < spell.apCost) continue;
    if ((unit.cooldowns[spellId] ?? 0) > 0) continue;
    if ((unit.castsThisTurn[spellId] ?? 0) >= spell.maxCastsPerTurn) continue;

    const rangeCells = getSpellRangeCells(unit, spell, state.tiles, state.units);
    for (const rc of rangeCells) {
      if (!rc.inLoS) continue;
      if (!canCastSpell(state, unit, spell, rc.pos).ok) continue;

      const score = scoreSpellCast(state, unit, spellId, rc.pos);
      if (score > 0 && (!bestCast || score > bestCast.score)) {
        bestCast = { spellId, target: rc.pos, score };
      }
    }
  }

  if (bestCast) {
    return { kind: 'cast', spellId: bestCast.spellId, target: bestCast.target };
  }

  // Otherwise try moving to a tile that lets us cast a spell, or get closer to nearest hero
  if (unit.mp > 0) {
    const blocked = buildOccupiedSet(state.units, unit.id);
    const reachable = getReachableCells(unit.pos, unit.mp, state.tiles, blocked);
    let bestMove: { pos: GridPos; score: number } | null = null;
    const origPos = { ...unit.pos };

    for (const [, path] of reachable) {
      const dest = path[path.length - 1];
      if (samePos(dest, origPos)) continue;
      unit.pos = dest;

      let castScore = 0;
      for (const spellId of unit.spellIds) {
        const spell = SPELLS[spellId];
        if (!spell || unit.ap < spell.apCost) continue;
        if ((unit.cooldowns[spellId] ?? 0) > 0) continue;
        if ((unit.castsThisTurn[spellId] ?? 0) >= spell.maxCastsPerTurn) continue;
        const rangeCells = getSpellRangeCells(unit, spell, state.tiles, state.units);
        for (const rc of rangeCells) {
          if (!rc.inLoS) continue;
          if (!canCastSpell(state, unit, spell, rc.pos).ok) continue;
          const s = scoreSpellCast(state, unit, spellId, rc.pos);
          if (s > castScore) castScore = s;
        }
      }

      const nearestDist = Math.min(...enemies.map((e) => manhattan(dest, e.pos)));
      const idealDist = unit.preferredRange === 'ranged' || unit.preferredRange === 'support' ? 3 : 1;
      const posScore = -Math.abs(nearestDist - idealDist) * 3 - path.length * 0.2;
      const total = castScore > 0 ? castScore + 100 + posScore : posScore;

      if (!bestMove || total > bestMove.score) {
        bestMove = { pos: dest, score: total };
      }
    }
    unit.pos = origPos;

    if (bestMove) {
      const currentNearest = Math.min(...enemies.map((e) => manhattan(origPos, e.pos)));
      const idealDist = unit.preferredRange === 'ranged' || unit.preferredRange === 'support' ? 3 : 1;
      const currentScore = -Math.abs(currentNearest - idealDist) * 3;
      if (bestMove.score > currentScore + 0.5) {
        return { kind: 'move', target: bestMove.pos };
      }
    }
  }

  // Fallback unused-variable safety: keep posKey imported cleanly
  void posKey;
  return null;
}

function scoreSpellCast(state: CombatState, caster: CombatUnit, spellId: string, targetPos: GridPos): number {
  const spell = SPELLS[spellId];
  if (!spell) return 0;
  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  let score = 0;

  for (const eff of spell.effects) {
    for (const p of area) {
      const u = state.units.find((x) => x.alive && samePos(x.pos, p));
      if (!u) continue;
      const isAlly = u.team === caster.team;

      if (eff.kind === 'damage' && !isAlly) {
        score += eff.amount;
        if (u.hp <= eff.amount + 12) score += 35; // prioritize finishing kills
      } else if (eff.kind === 'heal' && isAlly) {
        const missing = u.maxHp - u.hp;
        if (missing >= 15) score += Math.min(missing, eff.amount) * 1.15;
      } else if (eff.kind === 'shield' && eff.target === 'self') {
        score += 10;
      }
    }
  }
  return score;
}
