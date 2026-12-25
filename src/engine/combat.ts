import { SPELLS } from '../data/spells.ts';
import type { CombatEvent, CombatState, CombatUnit, DamageType, GridPos, Spell } from '../types.ts';
import {
  buildOccupiedSet,
  getAoECells,
  getReachableCells,
  hasLineOfSight,
  isInSpellGeometry,
  isWalkableTile,
} from './grid.ts';
import { inBounds, posKey, samePos } from './iso.ts';

export function getActiveUnit(state: CombatState): CombatUnit | undefined {
  if (state.turnOrder.length === 0) return undefined;
  const id = state.turnOrder[state.activeIndex];
  return state.units.find((u) => u.id === id && u.alive);
}

export function getUnitAt(state: CombatState, pos: GridPos): CombatUnit | undefined {
  return state.units.find((u) => u.alive && samePos(u.pos, pos));
}

export function calcArmorMitigationPct(armor: number): number {
  const safe = Math.max(0, armor);
  return Math.round(100 - 10000 / (100 + safe));
}

export function calcMitigatedDamage(
  baseAmount: number,
  casterPower: number,
  targetArmor: number,
  damageBonusPct = 0,
): number {
  const raw = (baseAmount + casterPower) * (1 + damageBonusPct);
  const armorFactor = 100 / (100 + Math.max(0, targetArmor));
  return Math.max(1, Math.round(raw * armorFactor));
}

export function applyDamageToUnit(
  unit: CombatUnit,
  amount: number,
  damageType: DamageType | 'collision',
  events: CombatEvent[],
): { hpLost: number; killed: boolean } {
  if (!unit.alive || amount <= 0) return { hpLost: 0, killed: false };
  const shieldAbsorbed = Math.min(unit.shield, amount);
  unit.shield -= shieldAbsorbed;
  const remaining = amount - shieldAbsorbed;
  const prevHp = unit.hp;
  unit.hp = Math.max(0, unit.hp - remaining);
  const hpLost = prevHp - unit.hp;

  events.push({
    type: 'damage',
    unitId: unit.id,
    amount: remaining,
    shieldAbsorbed,
    damageType,
    pos: { ...unit.pos },
  });

  let killed = false;
  if (unit.hp <= 0) {
    unit.alive = false;
    killed = true;
    events.push({ type: 'death', unitId: unit.id, pos: { ...unit.pos } });
    if (unit.team === 'enemy' && unit.enemyKind) {
      // recorded by caller on state
    }
  }
  return { hpLost, killed };
}

export function placeOrSwapHeroInPrep(state: CombatState, heroUnitId: string, targetPos: GridPos): boolean {
  if (state.phase !== 'prep') return false;
  const isPrep = state.prepTiles.some((p) => samePos(p, targetPos));
  if (!isPrep) return false;
  const unit = state.units.find((u) => u.id === heroUnitId && u.team === 'player' && u.alive);
  if (!unit) return false;

  const occupant = getUnitAt(state, targetPos);
  if (occupant && occupant.team === 'player' && occupant.id !== unit.id) {
    const oldPos = { ...unit.pos };
    unit.pos = { ...targetPos };
    occupant.pos = oldPos;
    return true;
  }
  if (!occupant) {
    unit.pos = { ...targetPos };
    return true;
  }
  return false;
}

export function startCombat(state: CombatState): CombatEvent[] {
  if (state.phase !== 'prep') return [];
  state.phase = 'active';
  state.round = 1;
  state.turnOrder = [...state.units]
    .filter((u) => u.alive)
    .sort((a, b) => b.initiative - a.initiative || (a.team === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.activeIndex = 0;
  return beginActiveUnitTurn(state);
}

function getEffectiveStat(unit: CombatUnit, stat: 'ap' | 'mp' | 'physical' | 'magical' | 'armor'): number {
  const buffSum = unit.buffs.filter((b) => b.stat === stat).reduce((sum, b) => sum + b.amount, 0);
  if (stat === 'ap') return Math.max(1, unit.maxAp + buffSum);
  if (stat === 'mp') return Math.max(0, unit.maxMp + buffSum);
  if (stat === 'physical') return Math.max(0, unit.physical + buffSum);
  if (stat === 'magical') return Math.max(0, unit.magical + buffSum);
  return Math.max(0, unit.armor + buffSum);
}

export function beginActiveUnitTurn(state: CombatState): CombatEvent[] {
  const events: CombatEvent[] = [];
  const unit = getActiveUnit(state);
  if (!unit) return events;

  // Tick buffs
  unit.buffs = unit.buffs
    .map((b) => ({ ...b, turnsLeft: b.turnsLeft - 1 }))
    .filter((b) => b.turnsLeft > 0);

  // Tick cooldowns & reset per-turn casts
  for (const key of Object.keys(unit.cooldowns)) {
    unit.cooldowns[key] = Math.max(0, unit.cooldowns[key] - 1);
  }
  unit.castsThisTurn = {};

  unit.ap = getEffectiveStat(unit, 'ap');
  unit.mp = getEffectiveStat(unit, 'mp');

  if (unit.roundStartHeal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(unit.maxHp - unit.hp, unit.roundStartHeal);
    unit.hp += healed;
    events.push({ type: 'heal', unitId: unit.id, amount: healed, pos: { ...unit.pos } });
  }

  events.push({ type: 'log', text: `${unit.name}'s turn (${unit.ap} AP, ${unit.mp} MP)` });
  return events;
}

export function checkBattleEnd(state: CombatState): void {
  const playersAlive = state.units.some((u) => u.team === 'player' && u.alive);
  const enemiesAlive = state.units.some((u) => u.team === 'enemy' && u.alive);
  if (!enemiesAlive) {
    state.phase = 'victory';
  } else if (!playersAlive) {
    state.phase = 'defeat';
  }
}

export function endTurn(state: CombatState): CombatEvent[] {
  if (state.phase !== 'active') return [];
  checkBattleEnd(state);
  if (state.phase !== 'active') return [];

  const n = state.turnOrder.length;
  for (let step = 1; step <= n; step++) {
    const nextIdx = (state.activeIndex + step) % n;
    if (nextIdx <= state.activeIndex) {
      state.round += 1;
    }
    const candidate = state.units.find((u) => u.id === state.turnOrder[nextIdx]);
    if (candidate && candidate.alive) {
      state.activeIndex = nextIdx;
      return beginActiveUnitTurn(state);
    }
  }
  checkBattleEnd(state);
  return [];
}

export function moveUnit(state: CombatState, unitId: string, target: GridPos): { ok: boolean; events: CombatEvent[] } {
  const events: CombatEvent[] = [];
  if (state.phase !== 'active') return { ok: false, events };
  const unit = getActiveUnit(state);
  if (!unit || unit.id !== unitId || unit.mp <= 0) return { ok: false, events };

  const blocked = buildOccupiedSet(state.units, unit.id);
  const reachable = getReachableCells(unit.pos, unit.mp, state.tiles, blocked);
  const path = reachable.get(posKey(target));
  if (!path || path.length === 0) return { ok: false, events };

  unit.pos = { ...target };
  unit.mp -= path.length;
  events.push({ type: 'move', unitId: unit.id, path });
  return { ok: true, events };
}

export function canCastSpell(
  state: CombatState,
  caster: CombatUnit,
  spell: Spell,
  targetPos: GridPos,
): { ok: boolean; reason?: string } {
  if (state.phase !== 'active') return { ok: false, reason: 'Combat not active' };
  if (!caster.alive) return { ok: false, reason: 'Caster defeated' };
  if (caster.ap < spell.apCost) return { ok: false, reason: 'Not enough AP' };
  if ((caster.cooldowns[spell.id] ?? 0) > 0) return { ok: false, reason: `Cooldown: ${caster.cooldowns[spell.id]}` };
  if ((caster.castsThisTurn[spell.id] ?? 0) >= spell.maxCastsPerTurn) return { ok: false, reason: 'Max casts reached' };
  if (!inBounds(targetPos, state.width, state.height)) return { ok: false, reason: 'Out of bounds' };

  const tile = state.tiles[targetPos.y][targetPos.x];
  if (tile === 'wall' || tile === 'void') return { ok: false, reason: 'Blocked tile' };
  if (!isInSpellGeometry(caster.pos, targetPos, spell, caster.rangeBonus)) return { ok: false, reason: 'Out of range' };
  if (spell.requiresLoS && !hasLineOfSight(caster.pos, targetPos, state.tiles, state.units)) {
    return { ok: false, reason: 'No Line of Sight' };
  }

  const occupant = getUnitAt(state, targetPos);
  if (spell.targetKind === 'empty') {
    if (!isWalkableTile(tile) || occupant) return { ok: false, reason: 'Tile occupied' };
  } else if (spell.targetKind === 'self') {
    if (!samePos(caster.pos, targetPos)) return { ok: false, reason: 'Target self' };
  } else if (spell.targetKind === 'enemy') {
    if (!occupant || occupant.team === caster.team) return { ok: false, reason: 'Requires enemy target' };
  } else if (spell.targetKind === 'ally') {
    if (!occupant || occupant.team !== caster.team) return { ok: false, reason: 'Requires ally target' };
  } else if (spell.targetKind === 'unit') {
    if (!occupant) return { ok: false, reason: 'Requires unit target' };
  }

  return { ok: true };
}

function getPushDirection(from: GridPos, to: GridPos, pull: boolean): GridPos {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let sx = 0;
  let sy = 0;
  if (Math.abs(dx) >= Math.abs(dy)) {
    sx = Math.sign(dx);
  } else {
    sy = Math.sign(dy);
  }
  return pull ? { x: -sx, y: -sy } : { x: sx, y: sy };
}

export function applyForcedMove(
  state: CombatState,
  caster: CombatUnit,
  target: CombatUnit,
  steps: number,
  pull: boolean,
  events: CombatEvent[],
): void {
  if (!target.alive || steps <= 0) return;
  const dir = getPushDirection(caster.pos, target.pos, pull);
  if (dir.x === 0 && dir.y === 0) return;

  const startPos = { ...target.pos };
  let remaining = steps;
  let collided = false;

  for (let i = 0; i < steps; i++) {
    const next: GridPos = { x: target.pos.x + dir.x, y: target.pos.y + dir.y };
    if (!inBounds(next, state.width, state.height) || !isWalkableTile(state.tiles[next.y][next.x])) {
      collided = true;
      break;
    }
    const blocker = getUnitAt(state, next);
    if (blocker) {
      collided = true;
      const colDmg = Math.round(remaining * 12 * caster.pushDamageMult);
      const blockerDmg = Math.max(1, Math.round(colDmg * 0.5));
      const r1 = applyDamageToUnit(target, colDmg, 'collision', events);
      const r2 = applyDamageToUnit(blocker, blockerDmg, 'collision', events);
      events.push({ type: 'log', text: `Collision! ${target.name} takes ${colDmg}, ${blocker.name} takes ${blockerDmg}.` });
      if (r1.killed && target.team === 'enemy' && target.enemyKind) state.defeatedEnemies.push(target.enemyKind);
      if (r2.killed && blocker.team === 'enemy' && blocker.enemyKind) state.defeatedEnemies.push(blocker.enemyKind);
      break;
    }
    target.pos = next;
    remaining -= 1;
  }

  // Check if stopped by wall/bounds (unit collision already damaged above)
  if (collided) {
    const next: GridPos = { x: target.pos.x + dir.x, y: target.pos.y + dir.y };
    const hitUnit = inBounds(next, state.width, state.height) ? getUnitAt(state, next) : undefined;
    if (!hitUnit) {
      const colDmg = Math.round(remaining * 12 * caster.pushDamageMult);
      const r = applyDamageToUnit(target, colDmg, 'collision', events);
      events.push({ type: 'log', text: `Wall slam! ${target.name} takes ${colDmg} collision damage.` });
      if (r.killed && target.team === 'enemy' && target.enemyKind) state.defeatedEnemies.push(target.enemyKind);
    }
  }

  events.push({ type: 'push', unitId: target.id, from: startPos, to: { ...target.pos }, collided });
}

export interface PushPreview {
  from: GridPos;
  to: GridPos;
  collided: boolean;
  collisionDamage: number;
}

export interface SpellPreviewItem {
  unitId: string;
  pos: GridPos;
  label: string;
  color: string;
  push?: PushPreview;
  isLethal?: boolean;
}

/** Non-mutating push/pull simulation for hover landing arrows & wall-slam previews. */
export function simulateForcedMove(
  state: CombatState,
  caster: CombatUnit,
  target: CombatUnit,
  steps: number,
  pull: boolean,
): PushPreview {
  const from = { ...target.pos };
  if (!target.alive || steps <= 0) {
    return { from, to: from, collided: false, collisionDamage: 0 };
  }
  const dir = getPushDirection(caster.pos, target.pos, pull);
  if (dir.x === 0 && dir.y === 0) {
    return { from, to: from, collided: false, collisionDamage: 0 };
  }

  let cur = { ...target.pos };
  let remaining = steps;
  let collided = false;
  let collisionDamage = 0;

  for (let i = 0; i < steps; i++) {
    const next: GridPos = { x: cur.x + dir.x, y: cur.y + dir.y };
    if (!inBounds(next, state.width, state.height) || !isWalkableTile(state.tiles[next.y][next.x])) {
      collided = true;
      collisionDamage = Math.round(remaining * 12 * caster.pushDamageMult);
      break;
    }
    const blocker = state.units.find((u) => u.alive && u.id !== target.id && samePos(u.pos, next));
    if (blocker) {
      collided = true;
      collisionDamage = Math.round(remaining * 12 * caster.pushDamageMult);
      break;
    }
    cur = next;
    remaining -= 1;
  }

  return { from, to: cur, collided, collisionDamage };
}

/** Pure helper returning estimated damage/heal/shield/push previews for units inside a hovered spell AoE. */
export function previewSpellEffect(
  state: CombatState,
  caster: CombatUnit,
  spell: Spell,
  targetPos: GridPos,
): SpellPreviewItem[] {
  if (!inBounds(targetPos, state.width, state.height)) return [];
  const check = canCastSpell(state, caster, spell, targetPos);
  if (!check.ok && spell.targetKind !== 'any') return [];

  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  const byUnit = new Map<
    string,
    { unit: CombatUnit; parts: string[]; color: string; totalDmg: number; push?: PushPreview }
  >();

  const ensureEntry = (u: CombatUnit, color: string) => {
    let existing = byUnit.get(u.id);
    if (!existing) {
      existing = { unit: u, parts: [], color, totalDmg: 0 };
      byUnit.set(u.id, existing);
    }
    return existing;
  };

  for (const eff of spell.effects) {
    if (eff.kind === 'shield' && eff.target === 'self') {
      ensureEntry(caster, '#5dade2').parts.push(`+${eff.amount}🛡`);
      continue;
    }
    if (eff.kind === 'heal' && eff.target === 'self') {
      const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.5) * (1 + caster.healBonusPct));
      ensureEntry(caster, '#2ecc71').parts.push(`+${healAmt} HP`);
      continue;
    }

    for (const p of area) {
      const target = getUnitAt(state, p);
      if (!target || !target.alive) continue;
      const isAlly = target.team === caster.team;

      if (eff.kind === 'damage') {
        if (eff.target === 'enemy' && isAlly) continue;
        const power = getEffectiveStat(caster, eff.damageType);
        const armor = getEffectiveStat(target, 'armor');
        const dmg = calcMitigatedDamage(eff.amount, power, armor, caster.damageBonusPct);
        const entry = ensureEntry(target, eff.damageType === 'magical' ? '#85c1e9' : '#ff8a80');
        entry.parts.push(`~${dmg}`);
        entry.totalDmg += dmg;
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.55) * (1 + caster.healBonusPct));
        ensureEntry(target, '#2ecc71').parts.push(`+${healAmt}`);
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        ensureEntry(target, '#5dade2').parts.push(`+${eff.amount}🛡`);
      } else if (eff.kind === 'push' || eff.kind === 'pull') {
        if (eff.target === 'enemy' && isAlly) continue;
        const sim = simulateForcedMove(state, caster, target, eff.tiles, eff.kind === 'pull');
        const entry = ensureEntry(target, '#f7c948');
        entry.push = sim;
        entry.totalDmg += sim.collisionDamage;
        entry.parts.push(`${eff.kind === 'pull' ? 'Pull' : 'Push'} ${eff.tiles}`);
      } else if (eff.kind === 'buff') {
        if (eff.target === 'ally' && !isAlly) continue;
        ensureEntry(target, '#f9e79f').parts.push(`+${eff.amount} ${eff.stat.toUpperCase()}`);
      }
    }
  }

  return Array.from(byUnit.entries()).map(([unitId, info]) => {
    const isLethal = info.totalDmg > 0 && info.totalDmg >= info.unit.hp + info.unit.shield;
    return {
      unitId,
      pos: { ...info.unit.pos },
      label: `${isLethal ? '💀 ' : ''}${info.parts.join(' ')}`,
      color: isLethal ? '#ff5252' : info.color,
      push: info.push,
      isLethal,
    };
  });
}

/** Pure helper returning deduplicated move & damaging-spell threat cells for an enemy unit. */
export function getEnemyThreatCells(
  state: CombatState,
  enemy: CombatUnit,
): { moveCells: GridPos[]; attackCells: GridPos[] } {
  const blocked = buildOccupiedSet(state.units, enemy.id);
  const reachable = getReachableCells(enemy.pos, enemy.maxMp, state.tiles, blocked);

  const moveMap = new Map<string, GridPos>();
  const origins: GridPos[] = [{ ...enemy.pos }];
  for (const [k, path] of reachable) {
    const dest = path[path.length - 1];
    if (dest) {
      moveMap.set(k, dest);
      origins.push(dest);
    }
  }

  const dmgSpells = enemy.spellIds
    .map((id) => SPELLS[id])
    .filter((s): s is Spell => Boolean(s) && s.effects.some((e) => e.kind === 'damage'));

  const attackMap = new Map<string, GridPos>();
  for (const origin of origins) {
    for (const spell of dmgSpells) {
      const maxR = spell.maxRange + (spell.maxRange > 1 ? enemy.rangeBonus : 0);
      for (let y = Math.max(0, origin.y - maxR); y <= Math.min(state.height - 1, origin.y + maxR); y++) {
        for (let x = Math.max(0, origin.x - maxR); x <= Math.min(state.width - 1, origin.x + maxR); x++) {
          const tile = state.tiles[y][x];
          if (tile === 'wall' || tile === 'void') continue;
          const pos = { x, y };
          if (!isInSpellGeometry(origin, pos, spell, enemy.rangeBonus)) continue;
          if (spell.requiresLoS && !hasLineOfSight(origin, pos, state.tiles, state.units)) continue;
          const key = posKey(pos);
          if (!moveMap.has(key) && !samePos(pos, enemy.pos)) {
            attackMap.set(key, pos);
          }
        }
      }
    }
  }

  return {
    moveCells: Array.from(moveMap.values()),
    attackCells: Array.from(attackMap.values()),
  };
}

export function castSpell(
  state: CombatState,
  casterId: string,
  spellId: string,
  targetPos: GridPos,
): { ok: boolean; events: CombatEvent[]; reason?: string } {
  const events: CombatEvent[] = [];
  const caster = getActiveUnit(state);
  const spell = SPELLS[spellId];
  if (!caster || caster.id !== casterId || !spell) {
    return { ok: false, events, reason: 'Invalid cast' };
  }
  const check = canCastSpell(state, caster, spell, targetPos);
  if (!check.ok) return { ok: false, events, reason: check.reason };

  caster.ap -= spell.apCost;
  caster.cooldowns[spell.id] = spell.cooldown;
  caster.castsThisTurn[spell.id] = (caster.castsThisTurn[spell.id] ?? 0) + 1;

  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  events.push({ type: 'spell', casterId: caster.id, spellId: spell.id, from: { ...caster.pos }, to: { ...targetPos }, area });
  events.push({ type: 'log', text: `${caster.name} casts ${spell.name}.` });

  // Snapshot units inside area (order farthest first for pushes so they don't needlessly block each other)
  const areaUnits = area
    .map((p) => getUnitAt(state, p))
    .filter((u): u is CombatUnit => Boolean(u))
    .sort((a, b) => {
      const da = Math.abs(a.pos.x - caster.pos.x) + Math.abs(a.pos.y - caster.pos.y);
      const db = Math.abs(b.pos.x - caster.pos.x) + Math.abs(b.pos.y - caster.pos.y);
      return db - da;
    });

  for (const eff of spell.effects) {
    if (eff.kind === 'teleport') {
      const from = { ...caster.pos };
      caster.pos = { ...targetPos };
      events.push({ type: 'teleport', unitId: caster.id, from, to: { ...targetPos } });
      continue;
    }

    if (eff.kind === 'shield' && eff.target === 'self') {
      caster.shield += eff.amount;
      events.push({ type: 'shield', unitId: caster.id, amount: eff.amount, pos: { ...caster.pos } });
      continue;
    }

    if (eff.kind === 'heal' && eff.target === 'self') {
      const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.5) * (1 + caster.healBonusPct));
      const actual = Math.min(caster.maxHp - caster.hp, healAmt);
      caster.hp += actual;
      events.push({ type: 'heal', unitId: caster.id, amount: actual, pos: { ...caster.pos } });
      continue;
    }

    for (const target of areaUnits) {
      if (!target.alive) continue;
      const isAlly = target.team === caster.team;

      if (eff.kind === 'damage') {
        if (eff.target === 'enemy' && isAlly) continue;
        const power = getEffectiveStat(caster, eff.damageType);
        const armor = getEffectiveStat(target, 'armor');
        const dmg = calcMitigatedDamage(eff.amount, power, armor, caster.damageBonusPct);
        const res = applyDamageToUnit(target, dmg, eff.damageType, events);
        if (caster.lifestealPct > 0 && res.hpLost > 0 && caster.hp < caster.maxHp) {
          const heal = Math.min(caster.maxHp - caster.hp, Math.max(1, Math.round(res.hpLost * caster.lifestealPct)));
          caster.hp += heal;
          events.push({ type: 'heal', unitId: caster.id, amount: heal, pos: { ...caster.pos } });
        }
        if (res.killed) {
          if (target.team === 'enemy' && target.enemyKind) {
            state.defeatedEnemies.push(target.enemyKind);
          }
          if (caster.apOnKill > 0) {
            caster.ap += caster.apOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${caster.apOnKill} AP`, pos: { ...caster.pos } });
          }
        }
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.55) * (1 + caster.healBonusPct));
        const actual = Math.min(target.maxHp - target.hp, healAmt);
        target.hp += actual;
        events.push({ type: 'heal', unitId: target.id, amount: actual, pos: { ...target.pos } });
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        target.shield += eff.amount;
        events.push({ type: 'shield', unitId: target.id, amount: eff.amount, pos: { ...target.pos } });
      } else if (eff.kind === 'buff') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        target.buffs.push({ stat: eff.stat, amount: eff.amount, turnsLeft: eff.duration });
        if (eff.stat === 'ap') target.ap += eff.amount;
        if (eff.stat === 'mp') target.mp += eff.amount;
        events.push({
          type: 'buff',
          unitId: target.id,
          label: `+${eff.amount} ${eff.stat.toUpperCase()}`,
          pos: { ...target.pos },
        });
      } else if (eff.kind === 'push' || eff.kind === 'pull') {
        if (eff.target === 'enemy' && isAlly) continue;
        applyForcedMove(state, caster, target, eff.tiles, eff.kind === 'pull', events);
      }
    }
  }

  checkBattleEnd(state);
  return { ok: true, events };
}
