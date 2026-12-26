import { getScaledSpell, SPELLS } from '../data/spells.ts';
import type {
  CombatEvent,
  CombatState,
  CombatUnit,
  DamageType,
  GridPos,
  GroundZone,
  Spell,
  StatusKind,
} from '../types.ts';
import {
  buildOccupiedSet,
  getAoECells,
  getReachableCells,
  getTileMoveCost,
  hasLineOfSight,
  isInSpellGeometry,
  isWalkableTile,
} from './grid.ts';
import { inBounds, manhattan, posKey, samePos } from './iso.ts';

let nextZoneSeq = 1;
let nextSummonSeq = 1;

export interface LockPenalty {
  mpTax: number;
  apTax: number;
  lockedByHeavy: boolean;
}

export function isHeavyLocker(unit: CombatUnit): boolean {
  return unit.classId === 'tank' || Boolean(unit.isBoss) || Boolean(unit.heavyLocker);
}

export function hasStatus(unit: CombatUnit, kind: StatusKind): boolean {
  return unit.statuses.some((s) => s.kind === kind && s.turnsLeft > 0);
}

export function addStatus(
  unit: CombatUnit,
  kind: StatusKind,
  value: number,
  duration: number,
  meta?: { sourceUnitId?: string; linkedUnitId?: string; apHalved?: boolean },
): void {
  const existing = unit.statuses.find((s) => s.kind === kind);
  if (existing) {
    existing.value = Math.max(existing.value, value);
    existing.turnsLeft = Math.max(existing.turnsLeft, duration);
    if (meta?.sourceUnitId !== undefined) existing.sourceUnitId = meta.sourceUnitId;
    if (meta?.linkedUnitId !== undefined) existing.linkedUnitId = meta.linkedUnitId;
    if (meta?.apHalved !== undefined) existing.apHalved = meta.apHalved;
  } else {
    unit.statuses.push({ kind, value, turnsLeft: duration, ...meta });
  }
}

export function clearGrappleLink(state: CombatState, unit: CombatUnit): void {
  unit.statuses = unit.statuses.filter((s) => s.kind !== 'grappled');
  for (const other of state.units) {
    if (other.id === unit.id) continue;
    other.statuses = other.statuses.filter((s) => !(s.kind === 'grappled' && s.linkedUnitId === unit.id));
  }
}

export function cleanupOwnerSummons(state: CombatState, deadOwnerId: string, events: CombatEvent[]): void {
  for (const u of state.units) {
    if (u.alive && u.isSummon && u.ownerUnitId === deadOwnerId) {
      u.hp = 0;
      u.alive = false;
      clearGrappleLink(state, u);
      events.push({ type: 'death', unitId: u.id, pos: { ...u.pos } });
      events.push({ type: 'log', text: `${u.name} fades away.` });
    }
  }
}

export function cleanseNegativeStatus(unit: CombatUnit, count: number, state?: CombatState): number {
  let removed = 0;
  while (removed < count && unit.statuses.length > 0) {
    const first = unit.statuses.shift();
    if (first?.kind === 'grappled' && state) {
      clearGrappleLink(state, unit);
    }
    removed += 1;
  }
  return removed;
}

export function statusLabel(kind: StatusKind, value: number): string {
  if (kind === 'poison') return `Poison ${value}`;
  if (kind === 'vulnerable') return `Vulnerable +${value}%`;
  if (kind === 'ap_drain') return `-${value} AP`;
  if (kind === 'taunt') return 'Taunted';
  if (kind === 'grappled') return 'Grappled';
  if (kind === 'overclock_explode') return `Overclock (${value})`;
  return `-${value} MP`;
}

export function statusColor(kind: StatusKind): string {
  if (kind === 'poison') return '#22c55e';
  if (kind === 'vulnerable') return '#a855f7';
  if (kind === 'ap_drain') return '#f59e0b';
  if (kind === 'taunt') return '#ef4444';
  if (kind === 'grappled') return '#f97316';
  if (kind === 'overclock_explode') return '#eab308';
  return '#06b6d4';
}

export function getLockPenalty(state: CombatState, unit: CombatUnit): LockPenalty {
  let mpTax = 0;
  let apTax = 0;
  let lockedByHeavy = false;
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    if (manhattan(unit.pos, other.pos) === 1) {
      if (isHeavyLocker(other)) {
        mpTax += 2;
        apTax += 2;
        lockedByHeavy = true;
      } else {
        mpTax += 1;
        apTax += 1;
      }
    }
  }
  const reduction = unit.lockTaxReduction ?? 0;
  if (reduction > 0) {
    if (mpTax > 0) mpTax = Math.max(0, mpTax - reduction);
    if (apTax > 0) apTax = Math.max(0, apTax - reduction);
  }
  return { mpTax, apTax, lockedByHeavy };
}

export function getReachableCellsForUnit(
  state: CombatState,
  unit: CombatUnit,
): { cells: Map<string, GridPos[]>; lock: LockPenalty } {
  const lock = getLockPenalty(state, unit);
  if (unit.immobile || hasStatus(unit, 'grappled') || unit.mp <= lock.mpTax || unit.ap < lock.apTax) {
    return { cells: new Map(), lock };
  }
  const blocked = buildOccupiedSet(state.units, unit.id);
  const cells = getReachableCells(unit.pos, unit.mp - lock.mpTax, state.tiles, blocked);
  return { cells, lock };
}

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
  vulnerable = false,
  vulnerableExtraPct = 0,
): number {
  const raw = (baseAmount + casterPower) * (1 + damageBonusPct);
  const armorFactor = 100 / (100 + Math.max(0, targetArmor));
  const dmg = Math.max(1, Math.round(raw * armorFactor));
  return vulnerable ? Math.max(1, Math.round(dmg * (1.25 + vulnerableExtraPct))) : dmg;
}

export function maybeTriggerBossPhase2(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): boolean {
  if (!unit.alive || !unit.isBoss || (unit.bossPhase ?? 1) >= 2) return false;
  if (unit.hp > Math.floor(unit.maxHp * 0.5)) return false;

  const isMatriarch = unit.enemyKind === 'bog_matriarch';
  unit.bossPhase = 2;
  unit.statuses = [];
  unit.shield += isMatriarch ? 50 : 40;
  unit.maxAp += 1;
  if (getActiveUnit(state)?.id === unit.id) {
    unit.ap += 1;
  }
  const phaseSpell = isMatriarch ? 'enemy_bog_deluge' : 'enemy_boss_glyph';
  if (!unit.spellIds.includes(phaseSpell)) {
    unit.spellIds.push(phaseSpell);
  }

  // Find up to 2 nearest empty walkable tiles around the boss to summon minions
  const candidates: GridPos[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const p = { x, y };
      const dist = manhattan(unit.pos, p);
      if (dist < 1 || dist > 4) continue;
      if (!isWalkableTile(state.tiles[y][x])) continue;
      if (getUnitAt(state, p)) continue;
      candidates.push(p);
    }
  }
  candidates.sort((a, b) => manhattan(unit.pos, a) - manhattan(unit.pos, b));

  const bossOrderIdx = state.turnOrder.indexOf(unit.id);
  const summonedIds: string[] = [];
  for (let i = 0; i < Math.min(2, candidates.length); i++) {
    const pos = candidates[i];
    const sid = isMatriarch ? `enemy_bog_slime_${i + 1}` : `enemy_royal_wooling_${i + 1}`;
    const minion: CombatUnit = isMatriarch
      ? {
          id: sid,
          name: 'Bog Slime',
          team: 'enemy',
          enemyKind: 'slime',
          color: '#52be80',
          accentColor: '#1e8449',
          pos: { ...pos },
          hp: 68,
          maxHp: 68,
          shield: 0,
          ap: 6,
          maxAp: 6,
          mp: 3,
          maxMp: 3,
          physical: 8,
          magical: 12,
          armor: 12,
          initiative: 85,
          rangeBonus: 0,
          lifestealPct: 0,
          healBonusPct: 0,
          damageBonusPct: 0,
          pushDamageMult: 1,
          roundStartHeal: 0,
          apOnKill: 0,
          spellIds: ['enemy_slime_spit'],
          cooldowns: {},
          castsThisTurn: {},
          buffs: [],
          statuses: [],
          alive: true,
          xpReward: 18,
          goldReward: 10,
          preferredRange: 'ranged',
        }
      : {
          id: sid,
          name: 'Royal Woolling',
          team: 'enemy',
          enemyKind: 'wooling',
          color: '#fef3c7',
          accentColor: '#b45309',
          pos: { ...pos },
          hp: 55,
          maxHp: 55,
          shield: 0,
          ap: 6,
          maxAp: 6,
          mp: 3,
          maxMp: 3,
          physical: 11,
          magical: 4,
          armor: 8,
          initiative: 95,
          rangeBonus: 0,
          lifestealPct: 0,
          healBonusPct: 0,
          damageBonusPct: 0,
          pushDamageMult: 1,
          roundStartHeal: 0,
          apOnKill: 0,
          spellIds: ['enemy_headbutt'],
          cooldowns: {},
          castsThisTurn: {},
          buffs: [],
          statuses: [],
          alive: true,
          xpReward: 15,
          goldReward: 8,
          preferredRange: 'melee',
        };
    state.units.push(minion);
    summonedIds.push(sid);
  }

  if (summonedIds.length > 0 && bossOrderIdx >= 0) {
    state.turnOrder.splice(bossOrderIdx + 1, 0, ...summonedIds);
    if (bossOrderIdx < state.activeIndex) {
      state.activeIndex += summonedIds.length;
    }
  }

  const minionName = isMatriarch ? 'Bog Slimes' : 'Royal Woollings';
  const shieldGain = isMatriarch ? 50 : 40;
  events.push({
    type: 'boss_phase',
    unitId: unit.id,
    label: '👑 PHASE 2!',
    pos: { ...unit.pos },
  });
  events.push({
    type: 'log',
    text: `👑 ${unit.name} enters Phase 2! (+${shieldGain} Shield, +1 AP, summons ${summonedIds.length} ${minionName}!)`,
  });
  return true;
}

export function applyDamageToUnit(
  unit: CombatUnit,
  amount: number,
  damageType: DamageType | 'collision' | 'poison',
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

function applyZoneEffectsToUnit(
  state: CombatState,
  zone: GroundZone,
  target: CombatUnit,
  centerPos: GridPos,
  events: CombatEvent[],
): void {
  const owner = state.units.find((u) => u.id === zone.ownerId);
  for (const eff of zone.effects) {
    if (!target.alive) break;
    if (eff.kind === 'damage') {
      const armor = getEffectiveStat(target, 'armor');
      const vuln = hasStatus(target, 'vulnerable');
      const dmg = calcMitigatedDamage(
        eff.amount,
        0,
        armor,
        0,
        vuln,
        owner?.vulnerableExtraPct ?? 0,
      );
      const res = applyDamageToUnit(target, dmg, eff.damageType, events);
      if (res.killed && target.team === 'enemy' && target.enemyKind) {
        state.defeatedEnemies.push(target.enemyKind);
      } else {
        maybeTriggerBossPhase2(state, target, events);
      }
    } else if (eff.kind === 'heal') {
      const actual = Math.min(target.maxHp - target.hp, eff.amount);
      if (actual > 0) {
        target.hp += actual;
        events.push({ type: 'heal', unitId: target.id, amount: actual, pos: { ...target.pos } });
      }
    } else if (eff.kind === 'cleanse') {
      const removed = cleanseNegativeStatus(target, eff.count, state);
      if (removed > 0) {
        events.push({
          type: 'buff',
          unitId: target.id,
          label: `Cleansed`,
          pos: { ...target.pos },
        });
      }
    } else if (eff.kind === 'status') {
      addStatus(target, eff.status, eff.value, eff.duration);
      events.push({
        type: 'status',
        unitId: target.id,
        label: statusLabel(eff.status, eff.value),
        color: statusColor(eff.status),
        pos: { ...target.pos },
      });
    } else if (eff.kind === 'push' && !samePos(target.pos, centerPos)) {
      const pseudoCaster = owner
        ? { ...owner, pos: { ...centerPos } }
        : { ...target, pos: { ...centerPos } };
      applyForcedMove(state, pseudoCaster, target, eff.tiles, false, events);
    }
  }
}

export function triggerTrapAt(
  state: CombatState,
  triggerUnit: CombatUnit,
  pos: GridPos,
  events: CombatEvent[],
  depth = 0,
): boolean {
  if (depth > 4) return false;
  const idx = state.zones.findIndex(
    (z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, pos)),
  );
  if (idx < 0) return false;
  // Remove before executing effects to avoid infinite recursion on blast pushes
  const [zone] = state.zones.splice(idx, 1);
  events.push({ type: 'zone_trigger', zoneKind: 'trap', name: zone.name, pos: { ...pos } });
  events.push({ type: 'log', text: `${triggerUnit.name} triggered ${zone.name}!` });

  if (zone.triggerAoe === 'cross1') {
    const area = getAoECells(pos, pos, 'cross1', state.width, state.height);
    const affected = area
      .map((p) => getUnitAt(state, p))
      .filter((u): u is CombatUnit => Boolean(u))
      .sort((a, b) => manhattan(b.pos, pos) - manhattan(a.pos, pos));
    for (const u of affected) {
      if (u.alive) applyZoneEffectsToUnit(state, zone, u, pos, events);
    }
  } else {
    applyZoneEffectsToUnit(state, zone, triggerUnit, pos, events);
  }
  return true;
}

function triggerGlyphsAtTurnStart(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  const matching = state.zones.filter(
    (z) => z.kind === 'glyph' && z.cells.some((c) => samePos(c, unit.pos)),
  );
  for (const zone of matching) {
    if (!unit.alive) break;
    events.push({ type: 'zone_trigger', zoneKind: 'glyph', name: zone.name, pos: { ...unit.pos } });
    events.push({ type: 'log', text: `${unit.name} is affected by ${zone.name}!` });
    applyZoneEffectsToUnit(state, zone, unit, unit.pos, events);
  }
}

export function beginActiveUnitTurn(state: CombatState): CombatEvent[] {
  const events: CombatEvent[] = [];
  const unit = getActiveUnit(state);
  if (!unit) return events;

  // 1-2. Tick down zones owned by this unit
  state.zones = state.zones
    .map((z) => (z.ownerId === unit.id ? { ...z, turnsLeft: z.turnsLeft - 1 } : z))
    .filter((z) => z.turnsLeft > 0);

  // 3. Trigger glyphs on unit's tile (friendly fire ON)
  triggerGlyphsAtTurnStart(state, unit, events);

  // 4. Tick poison statuses (armor-ignoring)
  if (unit.alive) {
    for (const s of unit.statuses) {
      if (s.kind === 'poison' && unit.alive) {
        const res = applyDamageToUnit(unit, s.value, 'poison', events);
        events.push({ type: 'log', text: `${unit.name} takes ${s.value} poison damage.` });
        if (res.killed && unit.team === 'enemy' && unit.enemyKind) {
          state.defeatedEnemies.push(unit.enemyKind);
        } else {
          maybeTriggerBossPhase2(state, unit, events);
        }
      }
    }
  }

  // If unit died at turn start from glyph/poison, check end or skip turn
  if (!unit.alive) {
    clearGrappleLink(state, unit);
    cleanupOwnerSummons(state, unit.id, events);
    checkBattleEnd(state);
    if (state.phase === 'active') {
      return [...events, ...endTurn(state)];
    }
    return events;
  }

  // Validate active grapple link (if linked unit died, break grapple)
  const grapple = unit.statuses.find((s) => s.kind === 'grappled');
  if (grapple) {
    const partner = grapple.linkedUnitId ? state.units.find((u) => u.id === grapple.linkedUnitId && u.alive) : undefined;
    if (!partner) {
      unit.statuses = unit.statuses.filter((s) => s.kind !== 'grappled');
    }
  }
  const activeGrapple = unit.statuses.find((s) => s.kind === 'grappled');

  // 5. Compute AP/MP applying active drains BEFORE expiring 1-turn statuses
  const apDrain = unit.statuses
    .filter((s) => s.kind === 'ap_drain')
    .reduce((sum, s) => sum + s.value, 0);
  const mpDrain = unit.statuses
    .filter((s) => s.kind === 'mp_drain')
    .reduce((sum, s) => sum + s.value, 0);

  // 6. Tick statuses
  unit.statuses = unit.statuses
    .map((s) => ({ ...s, turnsLeft: s.turnsLeft - 1 }))
    .filter((s) => s.turnsLeft > 0);

  // 7. Tick buffs, cooldowns & reset per-turn casts
  unit.buffs = unit.buffs
    .map((b) => ({ ...b, turnsLeft: b.turnsLeft - 1 }))
    .filter((b) => b.turnsLeft > 0);

  for (const key of Object.keys(unit.cooldowns)) {
    unit.cooldowns[key] = Math.max(0, unit.cooldowns[key] - 1);
  }
  unit.castsThisTurn = {};
  unit.castsPerTargetThisTurn = {};

  unit.ap = Math.max(1, getEffectiveStat(unit, 'ap') - apDrain);
  if (activeGrapple?.apHalved) {
    unit.ap = Math.max(1, Math.ceil(unit.ap / 2));
  }
  unit.mp = activeGrapple ? 0 : Math.max(0, getEffectiveStat(unit, 'mp') - mpDrain);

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
  const preEvents: CombatEvent[] = [];
  if (state.phase !== 'active') return preEvents;

  // Trigger Overclock detonation at the end of an overclocked turret/summon's turn (hits everybody in circle2)
  const ending = getActiveUnit(state);
  if (ending && ending.alive && ending.isSummon) {
    const boom = ending.statuses.find((s) => s.kind === 'overclock_explode');
    if (boom) {
      ending.statuses = ending.statuses.filter((s) => s.kind !== 'overclock_explode');
      const blastCells = getAoECells(ending.pos, ending.pos, 'circle2', state.width, state.height);
      preEvents.push({ type: 'log', text: `💥 ${ending.name} overloads and explodes!` });
      for (const p of blastCells) {
        const victim = getUnitAt(state, p);
        if (!victim || !victim.alive || victim.id === ending.id) continue;
        const armor = getEffectiveStat(victim, 'armor');
        const vuln = hasStatus(victim, 'vulnerable');
        const dmg = calcMitigatedDamage(boom.value, 0, armor, 0, vuln);
        const res = applyDamageToUnit(victim, dmg, 'magical', preEvents);
        if (res.killed) {
          clearGrappleLink(state, victim);
          cleanupOwnerSummons(state, victim.id, preEvents);
          if (victim.team === 'enemy' && victim.enemyKind) {
            state.defeatedEnemies.push(victim.enemyKind);
          }
        } else {
          maybeTriggerBossPhase2(state, victim, preEvents);
        }
      }
      ending.hp = 0;
      ending.alive = false;
      clearGrappleLink(state, ending);
      preEvents.push({ type: 'death', unitId: ending.id, pos: { ...ending.pos } });
    }
  }

  checkBattleEnd(state);
  if (state.phase !== 'active') return preEvents;

  const n = state.turnOrder.length;
  for (let step = 1; step <= n; step++) {
    const nextIdx = (state.activeIndex + step) % n;
    if (nextIdx <= state.activeIndex) {
      state.round += 1;
    }
    const candidate = state.units.find((u) => u.id === state.turnOrder[nextIdx]);
    if (candidate && candidate.alive) {
      state.activeIndex = nextIdx;
      return [...preEvents, ...beginActiveUnitTurn(state)];
    }
  }
  checkBattleEnd(state);
  return preEvents;
}

export function moveUnit(state: CombatState, unitId: string, target: GridPos): { ok: boolean; events: CombatEvent[] } {
  const events: CombatEvent[] = [];
  if (state.phase !== 'active') return { ok: false, events };
  const unit = getActiveUnit(state);
  if (!unit || unit.id !== unitId || unit.mp <= 0) return { ok: false, events };

  const { cells: reachable, lock } = getReachableCellsForUnit(state, unit);
  const path = reachable.get(posKey(target));
  if (!path || path.length === 0) return { ok: false, events };

  if (lock.apTax > 0 || lock.mpTax > 0) {
    unit.ap = Math.max(0, unit.ap - lock.apTax);
    unit.mp = Math.max(0, unit.mp - lock.mpTax);
    events.push({
      type: 'tackle',
      unitId: unit.id,
      mpTax: lock.mpTax,
      apTax: lock.apTax,
      pos: { ...unit.pos },
    });
    events.push({
      type: 'log',
      text: `${unit.name} broke Lock (-${lock.mpTax} MP, -${lock.apTax} AP).`,
    });
  }

  const traversed: GridPos[] = [];
  for (const step of path) {
    if (!unit.alive) break;
    const stepCost = getTileMoveCost(state.tiles[step.y][step.x]);
    unit.pos = { ...step };
    unit.mp = Math.max(0, unit.mp - stepCost);
    traversed.push(step);
    if (triggerTrapAt(state, unit, step, events)) {
      break;
    }
  }

  events.push({ type: 'move', unitId: unit.id, path: traversed });
  checkBattleEnd(state);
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
  } else if (spell.targetKind === 'summon') {
    if (!occupant || occupant.team !== caster.team || !occupant.isSummon) {
      return { ok: false, reason: 'Requires allied summon' };
    }
  } else if (spell.targetKind === 'unit') {
    if (!occupant) return { ok: false, reason: 'Requires unit target' };
  }

  if (spell.maxCastsPerTarget && occupant) {
    const count = caster.castsPerTargetThisTurn?.[spell.id]?.[occupant.id] ?? 0;
    if (count >= spell.maxCastsPerTarget) {
      return { ok: false, reason: 'Max casts on target' };
    }
  }

  const chargeEff = spell.effects.find((e) => e.kind === 'charge');
  if (chargeEff) {
    const landing = getChargeLandingPos(caster.pos, targetPos);
    if (!landing || !inBounds(landing, state.width, state.height) || !isWalkableTile(state.tiles[landing.y][landing.x])) {
      return { ok: false, reason: 'No landing tile' };
    }
    const landingOcc = getUnitAt(state, landing);
    if (landingOcc && landingOcc.id !== caster.id) {
      return { ok: false, reason: 'Landing tile blocked' };
    }
  }

  const jumpEff = spell.effects.find((e) => e.kind === 'jump_behind');
  if (jumpEff) {
    const behind = getBehindPos(caster.pos, targetPos);
    if (!behind || !inBounds(behind, state.width, state.height) || !isWalkableTile(state.tiles[behind.y][behind.x])) {
      return { ok: false, reason: 'No tile behind target' };
    }
    const behindOcc = getUnitAt(state, behind);
    if (behindOcc) {
      return { ok: false, reason: 'Tile behind blocked' };
    }
  }

  const placesTrap = spell.effects.some((e) => e.kind === 'place_zone' && e.zoneKind === 'trap');
  if (placesTrap && state.zones.some((z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, targetPos)))) {
    return { ok: false, reason: 'Trap already there' };
  }

  if (
    hasStatus(caster, 'grappled') &&
    spell.effects.some((e) => e.kind === 'teleport' || e.kind === 'charge' || e.kind === 'jump_behind' || e.kind === 'swap')
  ) {
    return { ok: false, reason: 'Locked in Grapple' };
  }

  return { ok: true };
}

function getChargeLandingPos(from: GridPos, to: GridPos): GridPos | null {
  if (from.x !== to.x && from.y !== to.y) return null;
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  if (dx === 0 && dy === 0) return null;
  return { x: to.x - dx, y: to.y - dy };
}

function getBehindPos(from: GridPos, to: GridPos): GridPos | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: to.x + Math.sign(dx), y: to.y };
  }
  return { x: to.x, y: to.y + Math.sign(dy) };
}

function getPushDirection(from: GridPos, to: GridPos, pull: boolean, allowDiagonal = false): GridPos {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let sx = 0;
  let sy = 0;
  if (allowDiagonal && Math.abs(dx) === Math.abs(dy) && dx !== 0) {
    sx = Math.sign(dx);
    sy = Math.sign(dy);
  } else if (Math.abs(dx) >= Math.abs(dy)) {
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
  options?: { allowDiagonal?: boolean; originPos?: GridPos },
): void {
  if (!target.alive || steps <= 0) return;
  if (target.immobile || hasStatus(target, 'grappled')) return;
  const origin = options?.originPos ?? caster.pos;
  const dir = getPushDirection(origin, target.pos, pull, options?.allowDiagonal);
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
      else maybeTriggerBossPhase2(state, target, events);
      if (r2.killed && blocker.team === 'enemy' && blocker.enemyKind) state.defeatedEnemies.push(blocker.enemyKind);
      else maybeTriggerBossPhase2(state, blocker, events);
      if (caster.collisionVulnerable && target.alive) {
        addStatus(target, 'vulnerable', 25, 1);
        events.push({
          type: 'status',
          unitId: target.id,
          label: statusLabel('vulnerable', 25),
          color: statusColor('vulnerable'),
          pos: { ...target.pos },
        });
      }
      break;
    }
    target.pos = next;
    remaining -= 1;
    if (triggerTrapAt(state, target, next, events, 1)) {
      break;
    }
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
      else maybeTriggerBossPhase2(state, target, events);
      if (caster.collisionVulnerable && target.alive) {
        addStatus(target, 'vulnerable', 25, 1);
        events.push({
          type: 'status',
          unitId: target.id,
          label: statusLabel('vulnerable', 25),
          color: statusColor('vulnerable'),
          pos: { ...target.pos },
        });
      }
    }
  }

  events.push({ type: 'push', unitId: target.id, from: startPos, to: { ...target.pos }, collided });
}

export interface PushPreview {
  from: GridPos;
  to: GridPos;
  collided: boolean;
  collisionDamage: number;
  trapName?: string;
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
  options?: { allowDiagonal?: boolean; originPos?: GridPos },
): PushPreview {
  const from = { ...target.pos };
  if (!target.alive || steps <= 0 || target.immobile || hasStatus(target, 'grappled')) {
    return { from, to: from, collided: false, collisionDamage: 0 };
  }
  const origin = options?.originPos ?? caster.pos;
  const dir = getPushDirection(origin, target.pos, pull, options?.allowDiagonal);
  if (dir.x === 0 && dir.y === 0) {
    return { from, to: from, collided: false, collisionDamage: 0 };
  }

  let cur = { ...target.pos };
  let remaining = steps;
  let collided = false;
  let collisionDamage = 0;
  let trapName: string | undefined;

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
    const trap = state.zones.find((z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, next)));
    if (trap) {
      trapName = trap.name;
      break;
    }
  }

  return { from, to: cur, collided, collisionDamage, trapName };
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
        const armorBonus = eff.armorRatio ? Math.round(getEffectiveStat(caster, 'armor') * eff.armorRatio) : 0;
        const armor = getEffectiveStat(target, 'armor');
        const dmg = calcMitigatedDamage(
          eff.amount + armorBonus,
          power,
          armor,
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const entry = ensureEntry(target, eff.damageType === 'magical' ? '#85c1e9' : '#ff8a80');
        entry.parts.push(`~${dmg}`);
        entry.totalDmg += dmg;
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.55) * (1 + caster.healBonusPct));
        ensureEntry(target, '#2ecc71').parts.push(`+${healAmt}`);
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        ensureEntry(target, '#5dade2').parts.push(`+${eff.amount}🛡`);
      } else if (eff.kind === 'push' || eff.kind === 'pull') {
        if (eff.target === 'enemy' && isAlly) continue;
        const isDiag =
          eff.kind === 'push' &&
          !eff.pushFromCenter &&
          Math.abs(target.pos.x - caster.pos.x) === Math.abs(target.pos.y - caster.pos.y) &&
          target.pos.x !== caster.pos.x;
        const steps = eff.kind === 'push' && isDiag && eff.diagonalTiles ? eff.diagonalTiles : eff.tiles;
        const sim = simulateForcedMove(state, caster, target, steps, eff.kind === 'pull', {
          allowDiagonal: eff.kind === 'push' && Boolean(eff.diagonalTiles),
          originPos: eff.kind === 'push' && eff.pushFromCenter ? targetPos : undefined,
        });
        const entry = ensureEntry(target, '#f7c948');
        entry.push = sim;
        entry.totalDmg += sim.collisionDamage;
        entry.parts.push(`${eff.kind === 'pull' ? 'Pull' : 'Push'} ${steps}`);
      } else if (eff.kind === 'charge') {
        if (isAlly) continue;
        const dmg = calcMitigatedDamage(
          eff.damageAmount,
          getEffectiveStat(caster, 'physical'),
          getEffectiveStat(target, 'armor'),
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const entry = ensureEntry(target, '#ff8a80');
        entry.parts.push(`Charge ~${dmg}`);
        entry.totalDmg += dmg;
        if (eff.shieldAmount) {
          ensureEntry(caster, '#5dade2').parts.push(`+${eff.shieldAmount}🛡`);
        }
      } else if (eff.kind === 'swap') {
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'enemy' && isAlly) continue;
        ensureEntry(target, '#c084fc').parts.push('Swap');
      } else if (eff.kind === 'jump_behind') {
        if (isAlly) continue;
        ensureEntry(target, '#fb923c').parts.push(`Grapple ${eff.grappleDuration}t`);
      } else if (eff.kind === 'buff') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'non_summon_ally' && (!isAlly || target.isSummon)) continue;
        ensureEntry(target, '#f9e79f').parts.push(`+${eff.amount} ${eff.stat.toUpperCase()}`);
      } else if (eff.kind === 'status') {
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        ensureEntry(target, statusColor(eff.status)).parts.push(statusLabel(eff.status, eff.value));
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
  const spell = getScaledSpell(spellId, caster?.spellRanks?.[spellId] ?? 1);
  if (!caster || caster.id !== casterId || !spell) {
    return { ok: false, events, reason: 'Invalid cast' };
  }
  const check = canCastSpell(state, caster, spell, targetPos);
  if (!check.ok) return { ok: false, events, reason: check.reason };

  caster.ap -= spell.apCost;
  caster.cooldowns[spell.id] = spell.cooldown;
  caster.castsThisTurn[spell.id] = (caster.castsThisTurn[spell.id] ?? 0) + 1;
  const directTarget = getUnitAt(state, targetPos);
  if (directTarget) {
    const bySpell = (caster.castsPerTargetThisTurn ??= {});
    const byTarget = (bySpell[spell.id] ??= {});
    byTarget[directTarget.id] = (byTarget[directTarget.id] ?? 0) + 1;
  }

  const area = getAoECells(caster.pos, targetPos, spell.aoe, state.width, state.height);
  events.push({ type: 'spell', casterId: caster.id, spellId: spell.id, from: { ...caster.pos }, to: { ...targetPos }, area });
  events.push({ type: 'log', text: `${caster.name} casts ${spell.name}.` });

  const hasCenterPush = spell.effects.some((e) => e.kind === 'push' && e.pushFromCenter);
  const sortOrigin = hasCenterPush ? targetPos : caster.pos;
  // Snapshot units inside area (order farthest first for pushes so they don't needlessly block each other)
  const areaUnits = area
    .map((p) => getUnitAt(state, p))
    .filter((u): u is CombatUnit => Boolean(u))
    .sort((a, b) => {
      const da = Math.abs(a.pos.x - sortOrigin.x) + Math.abs(a.pos.y - sortOrigin.y);
      const db = Math.abs(b.pos.x - sortOrigin.x) + Math.abs(b.pos.y - sortOrigin.y);
      return db - da;
    });

  for (const eff of spell.effects) {
    if (eff.kind === 'teleport') {
      const from = { ...caster.pos };
      caster.pos = { ...targetPos };
      events.push({ type: 'teleport', unitId: caster.id, from, to: { ...targetPos } });
      triggerTrapAt(state, caster, targetPos, events, 1);
      continue;
    }

    if (eff.kind === 'self_push') {
      const isDiag =
        Math.abs(targetPos.x - caster.pos.x) === Math.abs(targetPos.y - caster.pos.y) &&
        targetPos.x !== caster.pos.x;
      const steps = isDiag && eff.diagonalTiles ? eff.diagonalTiles : eff.tiles;
      const pseudoOrigin = { ...targetPos };
      applyForcedMove(state, caster, caster, steps, false, events, {
        allowDiagonal: true,
        originPos: pseudoOrigin,
      });
      continue;
    }

    if (eff.kind === 'summon') {
      // Enforce maxActive per owner by removing the oldest living summon
      const owned = state.units.filter((u) => u.alive && u.isSummon && u.ownerUnitId === caster.id);
      while (owned.length >= eff.maxActive) {
        const oldest = owned.shift()!;
        oldest.hp = 0;
        oldest.alive = false;
        clearGrappleLink(state, oldest);
        events.push({ type: 'death', unitId: oldest.id, pos: { ...oldest.pos } });
        events.push({ type: 'log', text: `${oldest.name} is replaced.` });
      }
      const sid = `summon_${eff.summonKind}_${nextSummonSeq++}`;
      const casterPower = Math.max(getEffectiveStat(caster, 'physical'), getEffectiveStat(caster, 'magical'));
      const scaledMaxHp = eff.maxHp + Math.round(caster.maxHp * 0.45);
      const scaledArmor = eff.armor + Math.round(getEffectiveStat(caster, 'armor') * 0.5);
      const scaledPhysical = eff.physical > 0 ? eff.physical + Math.round(casterPower * 0.65) : 0;
      const scaledMagical = eff.magical > 0 ? eff.magical + Math.round(getEffectiveStat(caster, 'magical') * 0.65) : 0;
      const summonUnit: CombatUnit = {
        id: sid,
        name: eff.name,
        team: caster.team,
        ownerUnitId: caster.id,
        isSummon: true,
        summonKind: eff.summonKind,
        immobile: eff.immobile,
        heavyLocker: eff.heavyLocker,
        color: eff.color,
        accentColor: eff.accentColor,
        pos: { ...targetPos },
        hp: scaledMaxHp,
        maxHp: scaledMaxHp,
        shield: 0,
        ap: eff.ap,
        maxAp: eff.ap,
        mp: eff.mp,
        maxMp: eff.mp,
        physical: scaledPhysical,
        magical: scaledMagical,
        armor: scaledArmor,
        initiative: Math.max(1, caster.initiative - 1),
        rangeBonus: caster.rangeBonus,
        lifestealPct: 0,
        healBonusPct: caster.healBonusPct,
        damageBonusPct: caster.damageBonusPct,
        pushDamageMult: 1,
        roundStartHeal: 0,
        apOnKill: 0,
        spellIds: [...eff.spellIds],
        cooldowns: {},
        castsThisTurn: {},
        castsPerTargetThisTurn: {},
        buffs: [],
        statuses: [],
        alive: true,
        preferredRange: eff.preferredRange,
      };
      state.units.push(summonUnit);
      const ownerIdx = state.turnOrder.indexOf(caster.id);
      if (ownerIdx >= 0) {
        state.turnOrder.splice(ownerIdx + 1, 0, sid);
        if (ownerIdx < state.activeIndex) state.activeIndex += 1;
      } else {
        state.turnOrder.push(sid);
      }
      events.push({ type: 'buff', unitId: sid, label: 'Summoned!', pos: { ...targetPos } });
      events.push({ type: 'log', text: `${caster.name} summons ${eff.name}!` });
      continue;
    }

    if (eff.kind === 'place_zone') {
      const zoneCells = area.filter((p) => {
        const t = state.tiles[p.y][p.x];
        return t !== 'wall' && t !== 'void';
      });
      if (zoneCells.length > 0) {
        const isTrap = eff.zoneKind === 'trap';
        const zoneDuration = isTrap ? eff.duration : eff.duration + (caster.glyphDurationBonus ?? 0);
        const zoneEffects = eff.effects.map((ze) => {
          if (isTrap) {
            if (ze.kind === 'damage') {
              return { ...ze, amount: Math.round(ze.amount * (1 + (caster.trapDamageMult ?? 0))) };
            }
            if (ze.kind === 'push') {
              return { ...ze, tiles: ze.tiles + (caster.trapPushBonus ?? 0) };
            }
          } else {
            if (ze.kind === 'damage' || ze.kind === 'heal') {
              return { ...ze, amount: Math.round(ze.amount * (1 + (caster.glyphEffectMult ?? 0))) };
            }
          }
          return ze;
        });
        const zone: GroundZone = {
          id: `zone_${nextZoneSeq++}`,
          kind: eff.zoneKind,
          name: eff.name,
          ownerId: caster.id,
          ownerTeam: caster.team,
          color: eff.color,
          cells: zoneCells,
          triggerAoe: eff.triggerAoe,
          turnsLeft: zoneDuration,
          effects: zoneEffects,
        };
        state.zones.push(zone);
        events.push({ type: 'zone_place', zoneKind: eff.zoneKind, name: eff.name, pos: { ...targetPos } });
        events.push({ type: 'log', text: `${caster.name} placed ${eff.name} (${zoneDuration}t).` });
      }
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

    if (eff.kind === 'buff' && eff.target === 'self') {
      caster.buffs.push({ stat: eff.stat, amount: eff.amount, turnsLeft: eff.duration });
      if (eff.stat === 'ap') caster.ap += eff.amount;
      if (eff.stat === 'mp') caster.mp += eff.amount;
      events.push({
        type: 'buff',
        unitId: caster.id,
        label: `+${eff.amount} ${eff.stat.toUpperCase()}`,
        pos: { ...caster.pos },
      });
      continue;
    }

    for (const target of areaUnits) {
      if (!target.alive) continue;
      const isAlly = target.team === caster.team;

      if (eff.kind === 'damage') {
        if (eff.target === 'enemy' && isAlly) continue;
        const power = getEffectiveStat(caster, eff.damageType);
        const armorBonus = eff.armorRatio ? Math.round(getEffectiveStat(caster, 'armor') * eff.armorRatio) : 0;
        const armor = getEffectiveStat(target, 'armor');
        const dmg = calcMitigatedDamage(
          eff.amount + armorBonus,
          power,
          armor,
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const res = applyDamageToUnit(target, dmg, eff.damageType, events);
        if (caster.lifestealPct > 0 && res.hpLost > 0 && caster.hp < caster.maxHp) {
          const heal = Math.min(caster.maxHp - caster.hp, Math.max(1, Math.round(res.hpLost * caster.lifestealPct)));
          caster.hp += heal;
          events.push({ type: 'heal', unitId: caster.id, amount: heal, pos: { ...caster.pos } });
        }
        if (res.killed) {
          clearGrappleLink(state, target);
          cleanupOwnerSummons(state, target.id, events);
          if (target.team === 'enemy' && target.enemyKind) {
            state.defeatedEnemies.push(target.enemyKind);
          }
          if (caster.apOnKill > 0) {
            caster.ap += caster.apOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${caster.apOnKill} AP`, pos: { ...caster.pos } });
          }
        } else {
          maybeTriggerBossPhase2(state, target, events);
        }
      } else if (eff.kind === 'charge') {
        if (isAlly) continue;
        const landing = getChargeLandingPos(caster.pos, target.pos);
        if (landing && inBounds(landing, state.width, state.height) && isWalkableTile(state.tiles[landing.y][landing.x])) {
          const from = { ...caster.pos };
          caster.pos = { ...landing };
          events.push({ type: 'teleport', unitId: caster.id, from, to: { ...landing } });
          triggerTrapAt(state, caster, landing, events, 1);
        }
        if (target.alive && caster.alive) {
          const dmg = calcMitigatedDamage(
            eff.damageAmount,
            getEffectiveStat(caster, 'physical'),
            getEffectiveStat(target, 'armor'),
            caster.damageBonusPct,
            hasStatus(target, 'vulnerable'),
            caster.vulnerableExtraPct ?? 0,
          );
          const res = applyDamageToUnit(target, dmg, 'physical', events);
          if (res.killed) {
            clearGrappleLink(state, target);
            cleanupOwnerSummons(state, target.id, events);
            if (target.team === 'enemy' && target.enemyKind) {
              state.defeatedEnemies.push(target.enemyKind);
            }
          } else {
            maybeTriggerBossPhase2(state, target, events);
          }
        }
        if (eff.shieldAmount && caster.alive) {
          caster.shield += eff.shieldAmount;
          events.push({ type: 'shield', unitId: caster.id, amount: eff.shieldAmount, pos: { ...caster.pos } });
        }
      } else if (eff.kind === 'swap') {
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'enemy' && isAlly) continue;
        if (hasStatus(caster, 'grappled') || hasStatus(target, 'grappled')) continue;
        const casterOld = { ...caster.pos };
        const targetOld = { ...target.pos };
        caster.pos = targetOld;
        target.pos = casterOld;
        events.push({ type: 'teleport', unitId: caster.id, from: casterOld, to: targetOld });
        events.push({ type: 'teleport', unitId: target.id, from: targetOld, to: casterOld });
        triggerTrapAt(state, caster, caster.pos, events, 1);
        triggerTrapAt(state, target, target.pos, events, 1);
      } else if (eff.kind === 'jump_behind') {
        if (isAlly) continue;
        const behind = getBehindPos(caster.pos, target.pos);
        if (!behind) continue;
        const from = { ...caster.pos };
        caster.pos = { ...behind };
        events.push({ type: 'teleport', unitId: caster.id, from, to: { ...behind } });
        addStatus(caster, 'grappled', 1, eff.grappleDuration, { linkedUnitId: target.id, apHalved: true });
        addStatus(target, 'grappled', 1, eff.grappleDuration, { linkedUnitId: caster.id, apHalved: false });
        caster.mp = 0;
        target.mp = 0;
        events.push({ type: 'status', unitId: caster.id, label: 'Grappled', color: statusColor('grappled'), pos: { ...caster.pos } });
        events.push({ type: 'status', unitId: target.id, label: 'Grappled', color: statusColor('grappled'), pos: { ...target.pos } });
        events.push({ type: 'log', text: `${caster.name} grapples ${target.name} in a Submission hold!` });
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        const healAmt = Math.round((eff.amount + getEffectiveStat(caster, 'magical') * 0.55) * (1 + caster.healBonusPct));
        const actual = Math.min(target.maxHp - target.hp, healAmt);
        target.hp += actual;
        events.push({ type: 'heal', unitId: target.id, amount: actual, pos: { ...target.pos } });
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        target.shield += eff.amount;
        events.push({ type: 'shield', unitId: target.id, amount: eff.amount, pos: { ...target.pos } });
      } else if (eff.kind === 'buff') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'non_summon_ally' && (!isAlly || target.isSummon)) continue;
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
      } else if (eff.kind === 'status') {
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        const val =
          eff.status === 'poison'
            ? Math.round(eff.value * (1 + (caster.poisonMult ?? 0)))
            : eff.value;
        const dur =
          eff.status === 'poison'
            ? eff.duration + (caster.poisonDurationBonus ?? 0)
            : eff.duration;
        addStatus(target, eff.status, val, dur, eff.status === 'taunt' ? { sourceUnitId: caster.id } : undefined);
        events.push({
          type: 'status',
          unitId: target.id,
          label: statusLabel(eff.status, val),
          color: statusColor(eff.status),
          pos: { ...target.pos },
        });
        events.push({
          type: 'log',
          text: `${target.name} afflicted with ${statusLabel(eff.status, val)} (${dur}t).`,
        });
      } else if (eff.kind === 'push' || eff.kind === 'pull') {
        if (eff.target === 'enemy' && isAlly) continue;
        const isDiag =
          eff.kind === 'push' &&
          !eff.pushFromCenter &&
          Math.abs(target.pos.x - caster.pos.x) === Math.abs(target.pos.y - caster.pos.y) &&
          target.pos.x !== caster.pos.x;
        const steps = eff.kind === 'push' && isDiag && eff.diagonalTiles ? eff.diagonalTiles : eff.tiles;
        applyForcedMove(state, caster, target, steps, eff.kind === 'pull', events, {
          allowDiagonal: eff.kind === 'push' && Boolean(eff.diagonalTiles),
          originPos: eff.kind === 'push' && eff.pushFromCenter ? targetPos : undefined,
        });
      }
    }
  }

  checkBattleEnd(state);
  return { ok: true, events };
}
