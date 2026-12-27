import { getUnitSpell, SPELLS } from '../data/spells.ts';
import {
  type BuffStat,
  type CombatEvent,
  type CombatLogEntry,
  type CombatLogGroup,
  type CombatState,
  type CombatUnit,
  ELEMENT_ORDER,
  type ElementId,
  ELEMENTS,
  type GridPos,
  type GroundZone,
  type Spell,
  type StatusKind,
  zeroElementStats,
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
import {
  breakBossInvulnerability,
  checkBossAddDeathMechanic,
  checkBossMechanicTileTrigger,
  checkBossThresholdTriggers,
  hasEliteMod,
  initBossMechanicAtCombatStart,
  isImmuneToDisplacement,
  onBossHitUnlockCheck,
  onBossTurnStartMechanic,
  queueVolatileExplosion,
  spawnBroodmotherFodder,
  tryPhaseStep,
} from './proceduralCombat.ts';

let nextZoneSeq = 1;
let nextSummonSeq = 1;
let nextLogGroupSeq = 1;

export const PLAYER_RES_CAP = 50;
export const MAX_LOG_GROUPS = 120;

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
  meta?: { sourceUnitId?: string; linkedUnitId?: string; apHalved?: boolean; element?: ElementId },
): void {
  const existing = unit.statuses.find((s) => s.kind === kind);
  if (existing) {
    existing.value = Math.max(existing.value, value);
    existing.turnsLeft = Math.max(existing.turnsLeft, duration);
    if (meta?.sourceUnitId !== undefined) existing.sourceUnitId = meta.sourceUnitId;
    if (meta?.linkedUnitId !== undefined) existing.linkedUnitId = meta.linkedUnitId;
    if (meta?.apHalved !== undefined) existing.apHalved = meta.apHalved;
    if (meta?.element !== undefined) existing.element = meta.element;
  } else {
    unit.statuses.push({ kind, value, turnsLeft: duration, ...meta });
  }
}

export function clearGrappleLink(state: CombatState, unit: CombatUnit): void {
  unit.statuses = unit.statuses.filter((s) => s.kind !== 'grappled');
  for (const other of state.units) {
    if (other.id === unit.id) continue;
    other.statuses = other.statuses.filter(
      (s) => !(s.kind === 'grappled' && s.linkedUnitId === unit.id),
    );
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

export function statusLabel(kind: StatusKind, value: number, element?: ElementId): string {
  if (kind === 'poison') return `${element ? ELEMENTS[element].icon + ' ' : ''}Poison ${value}`;
  if (kind === 'vulnerable') return `Vulnerable +${value}%`;
  if (kind === 'ap_drain') return `-${value} AP`;
  if (kind === 'taunt') return 'Taunted';
  if (kind === 'grappled') return 'Grappled';
  if (kind === 'overclock_explode') return `Overclock (${value})`;
  return `-${value} MP`;
}

export function statusColor(kind: StatusKind, element?: ElementId): string {
  if (kind === 'poison') return element ? ELEMENTS[element].color : '#22c55e';
  if (kind === 'vulnerable') return '#a855f7';
  if (kind === 'ap_drain') return '#f59e0b';
  if (kind === 'taunt') return '#ef4444';
  if (kind === 'grappled') return '#f97316';
  if (kind === 'overclock_explode') return '#eab308';
  return '#06b6d4';
}

export function buffLabel(stat: BuffStat, amount: number): string {
  const sign = amount >= 0 ? '+' : '';
  if (stat === 'all_elem') return `${sign}${amount}% All Elem`;
  if (stat === 'all_res') return `${sign}${amount}% All Res`;
  if (stat === 'range') return `${sign}${amount} Rng`;
  if (stat === 'guile') return `${sign}${amount} Guile`;
  if (stat === 'ap') return `${sign}${amount} AP`;
  if (stat === 'mp') return `${sign}${amount} MP`;
  if (stat.startsWith('res_')) {
    const el = stat.slice(4) as ElementId;
    return `${sign}${amount}% ${ELEMENTS[el]?.name ?? el} Res`;
  }
  const el = stat as ElementId;
  return `${sign}${amount}% ${ELEMENTS[el]?.name ?? el}`;
}

// --- Elemental & Guile Core Math ---

export function getEffectiveRes(unit: CombatUnit, element: ElementId): number {
  const resKey = `res_${element}` as const;
  const buffSum = unit.buffs
    .filter((b) => b.stat === resKey || b.stat === 'all_res')
    .reduce((sum, b) => sum + b.amount, 0);
  const raw = (unit.res?.[element] ?? 0) + buffSum;
  return unit.team === 'player' ? Math.min(PLAYER_RES_CAP, raw) : raw;
}

export function getEffectiveElemPct(unit: CombatUnit, element: ElementId): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === element || b.stat === 'all_elem')
    .reduce((sum, b) => sum + b.amount, 0);
  let bonus = 0;
  if (unit.biomeTraitId === 'arcane_echo') bonus += 10;
  if (unit.biomeTraitId === 'zealot' && unit.hp < unit.maxHp * 0.5) bonus += 15;
  if (hasEliteMod(unit, 'enraging')) {
    const missingPct = Math.max(0, 1 - unit.hp / Math.max(1, unit.maxHp));
    bonus += Math.floor(missingPct / 0.2) * 10;
  }
  return Math.max(0, (unit.elem?.[element] ?? 0) + buffSum + bonus);
}

export function getEffectiveRangeBonus(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'range')
    .reduce((sum, b) => sum + b.amount, 0);
  return (unit.rangeBonus ?? 0) + buffSum;
}

export function getEffectiveGuile(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'guile')
    .reduce((sum, b) => sum + b.amount, 0);
  return Math.max(0, (unit.guile ?? 0) + buffSum);
}

export function getBestElement(unit: CombatUnit, fallback: ElementId = 'earth'): ElementId {
  let best: ElementId = fallback;
  let bestVal = -Infinity;
  for (const el of ELEMENT_ORDER) {
    const val = getEffectiveElemPct(unit, el);
    if (val > bestVal) {
      bestVal = val;
      best = el;
    }
  }
  return best;
}

export function getEffectiveStat(unit: CombatUnit, stat: 'ap' | 'mp'): number {
  const buffSum = unit.buffs.filter((b) => b.stat === stat).reduce((sum, b) => sum + b.amount, 0);
  if (stat === 'ap') return Math.max(1, unit.maxAp + buffSum);
  return Math.max(0, unit.maxMp + buffSum);
}

export function calcElementalDamage(
  baseAmount: number,
  elemPct: number,
  targetEffRes: number,
  damageBonusPct = 0,
  vulnerable = false,
  vulnerableExtraPct = 0,
): number {
  if (targetEffRes >= 100) return 0;
  const raw = baseAmount * (1 + Math.max(0, elemPct) / 100) * (1 + damageBonusPct);
  const afterRes = raw * Math.max(0, 1 - targetEffRes / 100);
  const mult = vulnerable ? 1.25 + vulnerableExtraPct : 1;
  return Math.max(1, Math.round(afterRes * mult));
}

export function calcElementalHeal(baseAmount: number, elemPct: number, healBonusPct = 0): number {
  return Math.max(1, Math.round(baseAmount * (1 + Math.max(0, elemPct) / 100) * (1 + healBonusPct)));
}

export function calcScaledShield(baseShield: number, casterLevel: number): number {
  return Math.max(1, Math.round(baseShield * (1 + Math.max(0, casterLevel - 1) * 0.08)));
}

export function calcCollisionDamage(
  remainingTiles: number,
  casterLevel: number,
  pushDamageMult = 1,
  vulnerable = false,
  vulnerableExtraPct = 0,
): number {
  if (remainingTiles <= 0) return 0;
  const base = remainingTiles * (10 + casterLevel * 1.5) * pushDamageMult;
  const mult = vulnerable ? 1.25 + vulnerableExtraPct : 1;
  return Math.max(1, Math.round(base * mult));
}

export function rollResourceDrain(
  attempted: number,
  casterGuile: number,
  targetGuile: number,
  currentResource: number,
  maxResource: number,
  rng: () => number = Math.random,
): number {
  if (attempted <= 0 || currentResource <= 0 || maxResource <= 0) return 0;
  let removed = 0;
  const guileRatio = (Math.max(0, casterGuile) + 20) / (Math.max(0, targetGuile) + 20);
  for (let i = 0; i < attempted; i++) {
    const rem = Math.max(0, currentResource - removed);
    if (rem <= 0) break;
    const prob = Math.min(0.9, Math.max(0.1, 0.5 * guileRatio * (rem / maxResource)));
    if (rng() < prob) removed += 1;
  }
  return removed;
}

// --- Combat Log Grouping (Task 4 Engine Support) ---

export function pushLogGroup(
  state: CombatState,
  header: string,
  headerKind: CombatLogGroup['headerKind'],
  headerColor?: string,
): CombatLogGroup {
  const groups = (state.logGroups ??= []);
  const group: CombatLogGroup = {
    id: nextLogGroupSeq++,
    header,
    headerKind,
    headerColor,
    lines: [],
    collapsed: false,
  };
  groups.push(group);
  if (groups.length > MAX_LOG_GROUPS) {
    groups.splice(0, groups.length - MAX_LOG_GROUPS);
  }
  return group;
}

export function appendEventsToLogGroups(state: CombatState, events: CombatEvent[]): void {
  const groups = (state.logGroups ??= []);
  const unitName = (id: string) => state.units.find((u) => u.id === id)?.name ?? 'Unit';
  const ensureGroup = (): CombatLogGroup => {
    if (groups.length === 0) {
      return pushLogGroup(state, 'Combat started', 'system', '#64748b');
    }
    return groups[groups.length - 1];
  };

  for (const ev of events) {
    if (ev.type === 'spell') {
      const sp = SPELLS[ev.spellId];
      const caster = state.units.find((u) => u.id === ev.casterId);
      const color = sp?.element && sp.element !== 'neutral' ? ELEMENTS[sp.element].color : '#475569';
      pushLogGroup(state, `${caster?.name ?? 'Unit'} casts ${sp?.name ?? ev.spellId}`, 'cast', color);
    } else if (ev.type === 'zone_trigger') {
      pushLogGroup(state, `${ev.name} triggers!`, 'trigger', ev.zoneKind === 'trap' ? '#ea580c' : '#0284c7');
    } else if (ev.type === 'boss_phase') {
      pushLogGroup(state, `${unitName(ev.unitId)}: ${ev.label}`, 'phase', '#b45309');
    } else if (ev.type === 'log') {
      if (ev.text.includes("'s turn (")) {
        pushLogGroup(state, ev.text, 'turn', '#334155');
      } else {
        const g = ensureGroup();
        const entry: CombatLogEntry = { text: ev.text, kind: 'info', color: '#475569' };
        g.lines.push(entry);
      }
    } else if (ev.type === 'damage') {
      const g = ensureGroup();
      const target = unitName(ev.unitId);
      const el =
        ev.element ?? (ev.damageType !== 'collision' && ev.damageType !== 'poison' ? ev.damageType : undefined);
      const meta = el ? ELEMENTS[el] : null;
      const color =
        ev.damageType === 'collision' ? '#f59e0b' : meta ? meta.color : '#22c55e';
      const icon =
        ev.damageType === 'collision' ? '💥' : meta ? meta.icon : '☠️';
      const shieldTxt = ev.shieldAbsorbed > 0 ? ` (${ev.shieldAbsorbed} shielded)` : '';
      const totalDmg = ev.amount + ev.shieldAbsorbed;
      g.lines.push({
        text: `${target}: -${totalDmg} HP${shieldTxt}`,
        color,
        icon,
        kind: 'damage',
      });
    } else if (ev.type === 'heal') {
      const g = ensureGroup();
      const color = ev.element ? ELEMENTS[ev.element].color : '#16a34a';
      g.lines.push({
        text: `${unitName(ev.unitId)}: +${ev.amount} HP`,
        color,
        icon: ev.element ? ELEMENTS[ev.element].icon : '💚',
        kind: 'heal',
      });
    } else if (ev.type === 'shield') {
      const g = ensureGroup();
      g.lines.push({
        text: `${unitName(ev.unitId)}: +${ev.amount} Shield`,
        color: '#2563eb',
        icon: '🛡️',
        kind: 'shield',
      });
    } else if (ev.type === 'buff') {
      const g = ensureGroup();
      g.lines.push({
        text: `${unitName(ev.unitId)}: ${ev.label}`,
        color: '#ca8a04',
        icon: '▲',
        kind: 'buff',
      });
    } else if (ev.type === 'status') {
      const g = ensureGroup();
      if (ev.drainResult) {
        g.lines.push({
          text: `${unitName(ev.unitId)}: -${ev.drainResult.removed} ${ev.drainResult.stat.toUpperCase()}`,
          color: ev.drainResult.stat === 'ap' ? '#d97706' : '#0891b2',
          icon: ev.drainResult.stat === 'ap' ? '★' : '◆',
          kind: 'drain',
        });
      } else {
        g.lines.push({
          text: `${unitName(ev.unitId)}: ${ev.label}`,
          color: ev.color,
          icon: '●',
          kind: 'status',
        });
      }
    } else if (ev.type === 'death') {
      const g = ensureGroup();
      g.lines.push({
        text: `${unitName(ev.unitId)} defeated`,
        color: '#dc2626',
        icon: '💀',
        kind: 'death',
      });
    } else if (ev.type === 'tackle') {
      const g = ensureGroup();
      g.lines.push({
        text: `${unitName(ev.unitId)}: Lock tax (-${ev.mpTax} MP, -${ev.apTax} AP)`,
        color: '#b45309',
        icon: '🔒',
        kind: 'drain',
      });
    }
  }
}

// --- Lock & Movement ---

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
  if (
    state.biomeHazardKind === 'roots' &&
    state.tiles[unit.pos.y]?.[unit.pos.x] === 'hazard' &&
    (mpTax > 0 || apTax > 0)
  ) {
    mpTax += 1;
    apTax += 1;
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
  const cells = getReachableCells(unit.pos, unit.mp - lock.mpTax, state.tiles, blocked, state.biomeHazardKind);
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

// --- Boss Phase 2 ---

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
  const shieldGain = calcScaledShield(isMatriarch ? 50 : 40, unit.level);
  unit.shield += shieldGain;
  unit.maxAp += 1;
  if (getActiveUnit(state)?.id === unit.id) {
    unit.ap += 1;
  }
  const phaseSpell = isMatriarch ? 'enemy_bog_deluge' : 'enemy_boss_glyph';
  if (!unit.spellIds.includes(phaseSpell)) {
    unit.spellIds.push(phaseSpell);
  }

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
  const lv = Math.max(1, unit.level - 1);
  for (let i = 0; i < Math.min(2, candidates.length); i++) {
    const pos = candidates[i];
    const sid = isMatriarch ? `enemy_bog_slime_${i + 1}` : `enemy_royal_wooling_${i + 1}`;
    const minion: CombatUnit = isMatriarch
      ? {
          id: sid,
          name: 'Bog Slime',
          team: 'enemy',
          level: lv,
          enemyKind: 'slime',
          color: '#52be80',
          accentColor: '#1e8449',
          pos: { ...pos },
          hp: 68 + (lv - 1) * 14,
          maxHp: 68 + (lv - 1) * 14,
          shield: 0,
          ap: 6,
          maxAp: 6,
          mp: 3,
          maxMp: 3,
          elem: { earth: 0, wind: 0, fire: 0, water: 15 + lv * 8, light: 0, dark: 0 },
          res: { earth: 5, wind: -20, fire: -15, water: 35 + lv * 2, light: 5, dark: 10 },
          guile: 3 + Math.floor(lv * 0.5),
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
          level: lv,
          enemyKind: 'wooling',
          color: '#fef3c7',
          accentColor: '#b45309',
          pos: { ...pos },
          hp: 58 + (lv - 1) * 12,
          maxHp: 58 + (lv - 1) * 12,
          shield: 0,
          ap: 6,
          maxAp: 6,
          mp: 3,
          maxMp: 3,
          elem: { earth: 15 + lv * 8, wind: 0, fire: 0, water: 0, light: 0, dark: 0 },
          res: { earth: 25 + lv * 2, wind: 5, fire: -20, water: 5, light: 5, dark: 5 },
          guile: 2 + Math.floor(lv * 0.5),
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
  damageType: ElementId | 'collision' | 'poison',
  events: CombatEvent[],
  element?: ElementId,
  attacker?: CombatUnit,
): { hpLost: number; killed: boolean } {
  if (!unit.alive) return { hpLost: 0, killed: false };
  if (unit.bossMechanic?.invulnerable) {
    onBossHitUnlockCheck(unit, attacker, damageType, events);
    if (unit.bossMechanic.invulnerable) {
      events.push({
        type: 'damage',
        unitId: unit.id,
        amount: 0,
        shieldAbsorbed: 0,
        damageType,
        element,
        pos: { ...unit.pos },
      });
      events.push({
        type: 'status',
        unitId: unit.id,
        label: 'INVULNERABLE',
        color: '#facc15',
        pos: { ...unit.pos },
      });
      return { hpLost: 0, killed: false };
    }
  }
  if (amount <= 0) {
    events.push({
      type: 'damage',
      unitId: unit.id,
      amount: 0,
      shieldAbsorbed: 0,
      damageType,
      element,
      pos: { ...unit.pos },
    });
    return { hpLost: 0, killed: false };
  }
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
    element,
    pos: { ...unit.pos },
  });

  let killed = false;
  if (unit.hp <= 0) {
    unit.alive = false;
    killed = true;
    events.push({ type: 'death', unitId: unit.id, pos: { ...unit.pos } });
  }
  return { hpLost, killed };
}

function handleUnitDeathEffects(
  state: CombatState,
  victim: CombatUnit,
  events: CombatEvent[],
  killedByPush = false,
): void {
  clearGrappleLink(state, victim);
  cleanupOwnerSummons(state, victim.id, events);
  if (victim.team === 'enemy' && victim.enemyKind) {
    state.defeatedEnemies.push(victim.enemyKind);
  }
  checkBossAddDeathMechanic(state, victim, events);
  if (hasEliteMod(victim, 'broodmother')) {
    spawnBroodmotherFodder(state, victim, events);
  }
  if (hasEliteMod(victim, 'volatile')) {
    queueVolatileExplosion(state, victim, killedByPush, (cells, dmg, el, label) => {
      events.push({ type: 'log', text: `💥 ${label}` });
      for (const p of cells) {
        const hit = getUnitAt(state, p);
        if (!hit || !hit.alive) continue;
        const r = applyDamageToUnit(hit, dmg, el, events, el);
        if (r.killed) handleUnitDeathEffects(state, hit, events, false);
        else maybeTriggerBossPhase2(state, hit, events);
      }
    });
  }
}

function applyTileHazardEnter(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  if (!unit.alive) return;
  const tile = state.tiles[unit.pos.y]?.[unit.pos.x];
  if (tile !== 'hazard') return;
  if (state.biomeHazardKind === 'acid') {
    const dmg = Math.max(4, Math.round(unit.maxHp * 0.06));
    const r = applyDamageToUnit(unit, dmg, 'poison', events, 'water');
    if (r.killed) handleUnitDeathEffects(state, unit, events, false);
    else addStatus(unit, 'poison', Math.max(4, Math.round(dmg * 0.8)), 1, { element: 'water' });
  } else if (state.biomeHazardKind === 'chill') {
    addStatus(unit, 'mp_drain', 1, 1);
    events.push({
      type: 'status',
      unitId: unit.id,
      label: '-1 MP',
      color: statusColor('mp_drain'),
      pos: { ...unit.pos },
    });
  }
}

function applyTileHazardEndTurn(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  if (!unit.alive) return;
  const tile = state.tiles[unit.pos.y]?.[unit.pos.x];
  if (tile !== 'hazard') return;
  if (state.biomeHazardKind === 'slag') {
    const dmg = Math.max(6, Math.round(unit.maxHp * 0.08));
    const r = applyDamageToUnit(unit, dmg, 'fire', events, 'fire');
    if (r.killed) handleUnitDeathEffects(state, unit, events, false);
  } else if (state.biomeHazardKind === 'blight') {
    addStatus(unit, 'vulnerable', 20, 1);
    events.push({
      type: 'status',
      unitId: unit.id,
      label: statusLabel('vulnerable', 20),
      color: statusColor('vulnerable'),
      pos: { ...unit.pos },
    });
  }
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
  state.logGroups = [];
  state.turnOrder = [...state.units]
    .filter((u) => u.alive)
    .sort((a, b) => b.initiative - a.initiative || (a.team === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.activeIndex = 0;
  const initEvents: CombatEvent[] = [];
  initBossMechanicAtCombatStart(state, initEvents);
  const turnEvents = beginActiveUnitTurn(state);
  return [...initEvents, ...turnEvents];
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
      const elemPct = owner ? getEffectiveElemPct(owner, eff.element) : 0;
      const effRes = getEffectiveRes(target, eff.element);
      const vuln = hasStatus(target, 'vulnerable');
      const dmg = calcElementalDamage(
        eff.amount,
        elemPct,
        effRes,
        owner?.damageBonusPct ?? 0,
        vuln,
        owner?.vulnerableExtraPct ?? 0,
      );
      const res = applyDamageToUnit(target, dmg, eff.element, events, eff.element);
      if (res.killed && target.team === 'enemy' && target.enemyKind) {
        state.defeatedEnemies.push(target.enemyKind);
      } else {
        maybeTriggerBossPhase2(state, target, events);
      }
    } else if (eff.kind === 'heal') {
      const healEl = eff.element ?? owner?.bestElement ?? 'light';
      const elemPct = owner ? getEffectiveElemPct(owner, healEl) : 0;
      const healAmt = calcElementalHeal(eff.amount, elemPct, owner?.healBonusPct ?? 0);
      const actual = Math.min(target.maxHp - target.hp, healAmt);
      if (actual > 0) {
        target.hp += actual;
        events.push({ type: 'heal', unitId: target.id, amount: actual, element: healEl, pos: { ...target.pos } });
      }
    } else if (eff.kind === 'cleanse') {
      const removed = cleanseNegativeStatus(target, eff.count, state);
      if (removed > 0) {
        events.push({ type: 'buff', unitId: target.id, label: 'Cleansed', pos: { ...target.pos } });
      }
    } else if (eff.kind === 'status') {
      if (eff.status === 'ap_drain' || eff.status === 'mp_drain') {
        const stat = eff.status === 'ap_drain' ? 'ap' : 'mp';
        const removed = rollResourceDrain(
          eff.value,
          owner ? getEffectiveGuile(owner) : 0,
          getEffectiveGuile(target),
          stat === 'ap' ? target.maxAp : target.maxMp,
          stat === 'ap' ? target.maxAp : target.maxMp,
        );
        if (removed > 0) {
          addStatus(target, eff.status, removed, eff.duration);
        }
        events.push({
          type: 'status',
          unitId: target.id,
          label: `-${removed} ${stat.toUpperCase()}`,
          color: statusColor(eff.status),
          pos: { ...target.pos },
          drainResult: { stat, removed },
        });
      } else {
        const el = eff.element;
        let val = eff.value;
        if (eff.status === 'poison' && owner && el) {
          val = Math.round(
            eff.value * (1 + getEffectiveElemPct(owner, el) / 100) * (1 + (owner.poisonMult ?? 0)),
          );
        }
        addStatus(target, eff.status, val, eff.duration, { element: el });
        events.push({
          type: 'status',
          unitId: target.id,
          label: statusLabel(eff.status, val, el),
          color: statusColor(eff.status, el),
          pos: { ...target.pos },
        });
      }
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
  const [zone] = state.zones.splice(idx, 1);
  events.push({ type: 'zone_trigger', zoneKind: 'trap', name: zone.name, pos: { ...pos } });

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

  // 3. Trigger glyphs on unit's tile
  triggerGlyphsAtTurnStart(state, unit, events);

  // 4. Tick poison statuses (mitigated by target's elemental resistance if element set)
  if (unit.alive) {
    for (const s of unit.statuses) {
      if (s.kind === 'poison' && unit.alive) {
        const effRes = s.element ? getEffectiveRes(unit, s.element) : 0;
        const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(s.value * Math.max(0, 1 - effRes / 100)));
        const res = applyDamageToUnit(unit, dmg, 'poison', events, s.element);
        if (res.killed && unit.team === 'enemy' && unit.enemyKind) {
          state.defeatedEnemies.push(unit.enemyKind);
        } else {
          maybeTriggerBossPhase2(state, unit, events);
        }
      }
    }
  }

  if (!unit.alive) {
    clearGrappleLink(state, unit);
    cleanupOwnerSummons(state, unit.id, events);
    checkBattleEnd(state);
    appendEventsToLogGroups(state, events);
    if (state.phase === 'active') {
      return [...events, ...endTurn(state)];
    }
    return events;
  }

  const grapple = unit.statuses.find((s) => s.kind === 'grappled');
  if (grapple) {
    const partner = grapple.linkedUnitId
      ? state.units.find((u) => u.id === grapple.linkedUnitId && u.alive)
      : undefined;
    if (!partner) {
      unit.statuses = unit.statuses.filter((s) => s.kind !== 'grappled');
    }
  }
  const activeGrapple = unit.statuses.find((s) => s.kind === 'grappled');

  const apDrain = unit.statuses
    .filter((s) => s.kind === 'ap_drain')
    .reduce((sum, s) => sum + s.value, 0);
  const mpDrain = unit.statuses
    .filter((s) => s.kind === 'mp_drain')
    .reduce((sum, s) => sum + s.value, 0);

  unit.statuses = unit.statuses
    .map((s) => ({ ...s, turnsLeft: s.turnsLeft - 1 }))
    .filter((s) => s.turnsLeft > 0);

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

  // Biome trait: Stampede (+1 MP on round 1)
  if (unit.biomeTraitId === 'stampede' && state.round === 1) {
    unit.mp += 1;
  }

  // Elite modifier: Bulwark (+18% maxHp shield on turn start)
  if (hasEliteMod(unit, 'bulwark')) {
    const sh = Math.max(1, Math.round(unit.maxHp * 0.18));
    unit.shield += sh;
    events.push({ type: 'shield', unitId: unit.id, amount: sh, pos: { ...unit.pos } });
  }

  // Elite modifier: Tethering (pull nearest hero within 4 tiles by 1)
  if (hasEliteMod(unit, 'tethering')) {
    const heroes = state.units
      .filter((u) => u.alive && u.team !== unit.team && manhattan(u.pos, unit.pos) <= 4 && manhattan(u.pos, unit.pos) >= 2)
      .sort((a, b) => manhattan(a.pos, unit.pos) - manhattan(b.pos, unit.pos));
    if (heroes[0]) {
      applyForcedMove(state, unit, heroes[0], 1, true, events);
    }
  }

  // Boss mechanic turn-start update
  if (unit.isBoss && unit.bossMechanic) {
    onBossTurnStartMechanic(state, unit, events);
  }

  events.unshift({ type: 'log', text: `${unit.name}'s turn (${unit.ap} AP, ${unit.mp} MP)` });
  appendEventsToLogGroups(state, events);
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

  const ending = getActiveUnit(state);
  if (ending && ending.alive) {
    // Pending volatile explosions tick at end of each turn
    if (state.pendingExplosions && state.pendingExplosions.length > 0) {
      const remaining = [];
      for (const exp of state.pendingExplosions) {
        exp.turnsLeft -= 1;
        if (exp.turnsLeft <= 0) {
          preEvents.push({ type: 'log', text: `💥 ${exp.sourceName}'s Volatile core erupts!` });
          for (const p of exp.cells) {
            const victim = getUnitAt(state, p);
            if (!victim || !victim.alive) continue;
            const res = applyDamageToUnit(victim, exp.damage, exp.element, preEvents, exp.element);
            if (res.killed) handleUnitDeathEffects(state, victim, preEvents, false);
            else maybeTriggerBossPhase2(state, victim, preEvents);
          }
        } else {
          remaining.push(exp);
        }
      }
      state.pendingExplosions = remaining;
    }

    // Biome hazard end-turn effect (slag / blight)
    applyTileHazardEndTurn(state, ending, preEvents);

    // Elite modifier: Leeching Aura (heroes ending turn within 2 tiles lose 1 AP)
    if (ending.team === 'player') {
      const leecher = state.units.find(
        (u) => u.alive && u.team === 'enemy' && hasEliteMod(u, 'leeching_aura') && manhattan(u.pos, ending.pos) <= 2,
      );
      if (leecher) {
        addStatus(ending, 'ap_drain', 1, 1);
        preEvents.push({
          type: 'status',
          unitId: ending.id,
          label: '-1 AP (Aura)',
          color: statusColor('ap_drain'),
          pos: { ...ending.pos },
        });
      }
    }

    // Elite modifier: Arcane Orbit (drops 1t telegraphed glyph under a random hero)
    if (ending.team === 'enemy' && hasEliteMod(ending, 'arcane_orbit')) {
      const heroes = state.units.filter((u) => u.alive && u.team === 'player');
      if (heroes.length > 0) {
        const pick = heroes[Math.floor(Math.random() * heroes.length)];
        const el: ElementId = ending.element ?? 'dark';
        state.zones.push({
          id: `zone_${nextZoneSeq++}`,
          kind: 'glyph',
          name: 'Arcane Orbit',
          ownerId: ending.id,
          ownerTeam: 'enemy',
          color: '#eab308',
          cells: [{ ...pick.pos }],
          turnsLeft: 1,
          effects: [{ kind: 'damage', amount: 14, element: el }],
        });
        preEvents.push({ type: 'zone_place', zoneKind: 'glyph', name: 'Arcane Orbit', pos: { ...pick.pos } });
      }
    }
  }

  if (ending && ending.alive && ending.isSummon) {
    const boom = ending.statuses.find((s) => s.kind === 'overclock_explode');
    if (boom) {
      ending.statuses = ending.statuses.filter((s) => s.kind !== 'overclock_explode');
      const blastCells = getAoECells(ending.pos, ending.pos, 'circle2', state.width, state.height);
      const owner = ending.ownerUnitId ? state.units.find((u) => u.id === ending.ownerUnitId) : undefined;
      const blastEl: ElementId = ending.bestElement ?? owner?.bestElement ?? 'fire';
      preEvents.push({ type: 'log', text: `💥 ${ending.name} overloads and explodes!` });
      for (const p of blastCells) {
        const victim = getUnitAt(state, p);
        if (!victim || !victim.alive || victim.id === ending.id) continue;
        const effRes = getEffectiveRes(victim, blastEl);
        const vuln = hasStatus(victim, 'vulnerable');
        const dmg = calcElementalDamage(
          boom.value,
          getEffectiveElemPct(ending, blastEl),
          effRes,
          ending.damageBonusPct,
          vuln,
          owner?.vulnerableExtraPct ?? 0,
        );
        const res = applyDamageToUnit(victim, dmg, blastEl, preEvents, blastEl);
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

  if (preEvents.length > 0) appendEventsToLogGroups(state, preEvents);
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
  }

  const traversed: GridPos[] = [];
  for (const step of path) {
    if (!unit.alive) break;
    const stepCost = getTileMoveCost(state.tiles[step.y][step.x], state.biomeHazardKind);
    unit.pos = { ...step };
    unit.mp = Math.max(0, unit.mp - stepCost);
    traversed.push(step);
    if (unit.isBoss) checkBossMechanicTileTrigger(state, unit, events);
    applyTileHazardEnter(state, unit, events);
    if (triggerTrapAt(state, unit, step, events)) {
      break;
    }
  }

  events.push({ type: 'move', unitId: unit.id, path: traversed });
  appendEventsToLogGroups(state, events);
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
  if (!isInSpellGeometry(caster.pos, targetPos, spell, getEffectiveRangeBonus(caster))) {
    return { ok: false, reason: 'Out of range' };
  }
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
    spell.effects.some(
      (e) => e.kind === 'teleport' || e.kind === 'charge' || e.kind === 'jump_behind' || e.kind === 'swap',
    )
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

type StepBlockResult =
  | { blocked: false }
  | { blocked: true; pos: GridPos; unit?: CombatUnit };

function findStepBlocker(
  state: CombatState,
  cur: GridPos,
  dir: GridPos,
  ignoreUnitId: string,
): StepBlockResult {
  const checks: GridPos[] = [];
  if (dir.x !== 0 && dir.y !== 0) {
    checks.push({ x: cur.x + dir.x, y: cur.y });
    checks.push({ x: cur.x, y: cur.y + dir.y });
  }
  checks.push({ x: cur.x + dir.x, y: cur.y + dir.y });

  for (const p of checks) {
    if (!inBounds(p, state.width, state.height) || !isWalkableTile(state.tiles[p.y][p.x])) {
      return { blocked: true, pos: p };
    }
    const unit = state.units.find((u) => u.alive && u.id !== ignoreUnitId && samePos(u.pos, p));
    if (unit) {
      return { blocked: true, pos: p, unit };
    }
  }
  return { blocked: false };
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
  if (isImmuneToDisplacement(target) || hasStatus(target, 'grappled')) return;

  let actualSteps = steps;
  if (target.biomeTraitId === 'shadowstep' && target.shadowstepUsedRound !== state.round) {
    actualSteps = Math.max(0, actualSteps - 1);
    target.shadowstepUsedRound = state.round;
  }
  if (actualSteps <= 0) return;

  const origin = options?.originPos ?? caster.pos;
  const dir = getPushDirection(origin, target.pos, pull, options?.allowDiagonal);
  if (dir.x === 0 && dir.y === 0) return;

  const startPos = { ...target.pos };
  let remaining = actualSteps;
  let collided = false;
  let collidedUnit = false;
  let wallCollisionPos: GridPos | null = null;

  for (let i = 0; i < actualSteps; i++) {
    const stepBlock = findStepBlocker(state, target.pos, dir, target.id);
    if (stepBlock.blocked) {
      collided = true;
      if (stepBlock.unit) {
        collidedUnit = true;
        const blocker = stepBlock.unit;
        const colDmg = calcCollisionDamage(
          remaining,
          caster.level,
          caster.pushDamageMult,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const blockerDmg = Math.max(
          1,
          Math.round(
            calcCollisionDamage(
              remaining,
              caster.level,
              caster.pushDamageMult,
              hasStatus(blocker, 'vulnerable'),
              caster.vulnerableExtraPct ?? 0,
            ) * 0.5,
          ),
        );
        const r1 = applyDamageToUnit(target, colDmg, 'collision', events, undefined, caster);
        const r2 = applyDamageToUnit(blocker, blockerDmg, 'collision', events, undefined, caster);
        if (r1.killed) handleUnitDeathEffects(state, target, events, true);
        else {
          checkBossThresholdTriggers(state, target, events);
          maybeTriggerBossPhase2(state, target, events);
        }
        if (r2.killed) handleUnitDeathEffects(state, blocker, events, true);
        else {
          checkBossThresholdTriggers(state, blocker, events);
          maybeTriggerBossPhase2(state, blocker, events);
        }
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
      } else {
        wallCollisionPos = stepBlock.pos;
      }
      break;
    }
    const next: GridPos = { x: target.pos.x + dir.x, y: target.pos.y + dir.y };
    target.pos = next;
    remaining -= 1;
    if (target.isBoss) checkBossMechanicTileTrigger(state, target, events);
    applyTileHazardEnter(state, target, events);
    if (triggerTrapAt(state, target, next, events, 1)) {
      if (target.isBoss && target.bossMechanic?.id === 'collision_crack' && target.bossMechanic.invulnerable) {
        target.bossMechanic.crackCount = (target.bossMechanic.crackCount ?? 0) + 1;
        if (target.bossMechanic.crackCount >= 2) {
          breakBossInvulnerability(target, 'Trap impact', events);
        }
      }
      break;
    }
  }

  if (collided && !collidedUnit && wallCollisionPos) {
    const fissureBonus =
      state.biomeHazardKind === 'fissure' &&
      inBounds(wallCollisionPos, state.width, state.height) &&
      state.tiles[wallCollisionPos.y][wallCollisionPos.x] === 'void'
        ? 1.5
        : 1;
    const colDmg = Math.round(
      calcCollisionDamage(
        remaining,
        caster.level,
        caster.pushDamageMult,
        hasStatus(target, 'vulnerable'),
        caster.vulnerableExtraPct ?? 0,
      ) * fissureBonus,
    );
    const r = applyDamageToUnit(target, colDmg, 'collision', events, undefined, caster);
    if (r.killed) handleUnitDeathEffects(state, target, events, true);
    else {
      checkBossThresholdTriggers(state, target, events);
      maybeTriggerBossPhase2(state, target, events);
    }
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

export function simulateForcedMove(
  state: CombatState,
  caster: CombatUnit,
  target: CombatUnit,
  steps: number,
  pull: boolean,
  options?: { allowDiagonal?: boolean; originPos?: GridPos },
): PushPreview {
  const from = { ...target.pos };
  if (!target.alive || steps <= 0 || isImmuneToDisplacement(target) || hasStatus(target, 'grappled')) {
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
    const stepBlock = findStepBlocker(state, cur, dir, target.id);
    if (stepBlock.blocked) {
      collided = true;
      collisionDamage = calcCollisionDamage(
        remaining,
        caster.level,
        caster.pushDamageMult,
        hasStatus(target, 'vulnerable'),
        caster.vulnerableExtraPct ?? 0,
      );
      break;
    }
    const next: GridPos = { x: cur.x + dir.x, y: cur.y + dir.y };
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
      ensureEntry(caster, '#5dade2').parts.push(`+${calcScaledShield(eff.amount, caster.level)}🛡`);
      continue;
    }
    if (eff.kind === 'heal' && eff.target === 'self') {
      const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
      const healAmt = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
      ensureEntry(caster, ELEMENTS[healEl].color).parts.push(`+${healAmt} HP`);
      continue;
    }

    for (const p of area) {
      const target = getUnitAt(state, p);
      if (!target || !target.alive) continue;
      const isAlly = target.team === caster.team;

      if (eff.kind === 'damage') {
        if (eff.target === 'enemy' && isAlly) continue;
        const elemPct = getEffectiveElemPct(caster, eff.element);
        const effRes = getEffectiveRes(target, eff.element);
        const dmg = calcElementalDamage(
          eff.amount,
          elemPct,
          effRes,
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const entry = ensureEntry(target, ELEMENTS[eff.element].color);
        const resNote = effRes !== 0 ? ` (${effRes > 0 ? '+' : ''}${effRes}%)` : '';
        entry.parts.push(effRes >= 100 ? `IMMUNE` : `~${dmg}${resNote}`);
        entry.totalDmg += dmg;
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
        const healAmt = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
        ensureEntry(target, '#2ecc71').parts.push(`+${healAmt}`);
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        ensureEntry(target, '#5dade2').parts.push(`+${calcScaledShield(eff.amount, caster.level)}🛡`);
      } else if (eff.kind === 'cleanse') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        ensureEntry(target, '#38bdf8').parts.push(`Cleanse ${eff.count}`);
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
        const effRes = getEffectiveRes(target, eff.element);
        const dmg = calcElementalDamage(
          eff.damageAmount,
          getEffectiveElemPct(caster, eff.element),
          effRes,
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const entry = ensureEntry(target, ELEMENTS[eff.element].color);
        entry.parts.push(`Charge ~${dmg}`);
        entry.totalDmg += dmg;
        if (eff.shieldAmount) {
          ensureEntry(caster, '#5dade2').parts.push(`+${calcScaledShield(eff.shieldAmount, caster.level)}🛡`);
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
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        ensureEntry(target, eff.amount < 0 ? '#f87171' : '#f9e79f').parts.push(buffLabel(eff.stat, eff.amount));
      } else if (eff.kind === 'status') {
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        ensureEntry(target, statusColor(eff.status, eff.element)).parts.push(
          statusLabel(eff.status, eff.value, eff.element),
        );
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
    .map((id) => getUnitSpell(enemy, id))
    .filter((s): s is Spell => Boolean(s?.effects.some((e) => e.kind === 'damage')));

  const effRange = getEffectiveRangeBonus(enemy);
  const attackMap = new Map<string, GridPos>();
  for (const origin of origins) {
    for (const spell of dmgSpells) {
      const maxR = spell.maxRange + (spell.maxRange > 1 && spell.rangeModifiable !== false ? effRange : 0);
      for (let y = Math.max(0, origin.y - maxR); y <= Math.min(state.height - 1, origin.y + maxR); y++) {
        for (let x = Math.max(0, origin.x - maxR); x <= Math.min(state.width - 1, origin.x + maxR); x++) {
          const tile = state.tiles[y][x];
          if (tile === 'wall' || tile === 'void') continue;
          const pos = { x, y };
          if (!isInSpellGeometry(origin, pos, spell, effRange)) continue;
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
  const spell = getUnitSpell(caster, spellId);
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

  const hasCenterPush = spell.effects.some((e) => e.kind === 'push' && e.pushFromCenter);
  const sortOrigin = hasCenterPush ? targetPos : caster.pos;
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
      applyForcedMove(state, caster, caster, steps, false, events, {
        allowDiagonal: true,
        originPos: { ...targetPos },
      });
      continue;
    }

    if (eff.kind === 'summon') {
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
      const bestEl = getBestElement(caster, spell.element !== 'neutral' ? spell.element : 'water');
      const scaledMaxHp = eff.maxHp + Math.round(caster.maxHp * 0.45);
      const summonElem = zeroElementStats();
      summonElem[bestEl] = eff.baseElemPct + getEffectiveElemPct(caster, bestEl);
      const summonRes = zeroElementStats();
      for (const el of ELEMENT_ORDER) {
        const baseR = eff.baseRes?.[el] ?? 0;
        const playerBonus = caster.team === 'player' ? 15 : 0;
        summonRes[el] = Math.min(PLAYER_RES_CAP, Math.max(baseR, getEffectiveRes(caster, el)) + playerBonus);
      }
      // Adapt player summon spell elements to caster's bestElement so stats actually scale
      const customSpells: Record<string, Spell> = {};
      if (caster.team === 'player') {
        const elCol = ELEMENTS[bestEl].color;
        for (const spId of eff.spellIds) {
          const base = SPELLS[spId];
          if (!base) continue;
          customSpells[spId] = {
            ...base,
            element: bestEl,
            color: elCol,
            effects: base.effects.map((se) => {
              if (se.kind === 'damage' || se.kind === 'heal') {
                return Object.assign({}, se, { element: bestEl });
              }
              return se;
            }),
          };
        }
      }
      const summonUnit: CombatUnit = {
        id: sid,
        name: eff.name,
        team: caster.team,
        level: caster.level,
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
        elem: summonElem,
        res: summonRes,
        guile: Math.round(getEffectiveGuile(caster) * 0.7),
        bestElement: bestEl,
        initiative: Math.max(1, caster.initiative - 1),
        rangeBonus: getEffectiveRangeBonus(caster),
        lifestealPct: 0,
        healBonusPct: caster.healBonusPct,
        damageBonusPct: caster.damageBonusPct,
        pushDamageMult: 1,
        roundStartHeal: 0,
        apOnKill: 0,
        spellIds: [...eff.spellIds],
        customSpells: Object.keys(customSpells).length > 0 ? customSpells : undefined,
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
      events.push({
        type: 'buff',
        unitId: sid,
        label: `Summoned (${ELEMENTS[bestEl].icon})`,
        pos: { ...targetPos },
      });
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
          } else if (ze.kind === 'damage' || ze.kind === 'heal') {
            return { ...ze, amount: Math.round(ze.amount * (1 + (caster.glyphEffectMult ?? 0))) };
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
      }
      continue;
    }

    if (eff.kind === 'shield' && eff.target === 'self') {
      const amt = calcScaledShield(eff.amount, caster.level);
      caster.shield += amt;
      events.push({ type: 'shield', unitId: caster.id, amount: amt, pos: { ...caster.pos } });
      continue;
    }

    if (eff.kind === 'heal' && eff.target === 'self') {
      const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
      const healAmt = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
      const actual = Math.min(caster.maxHp - caster.hp, healAmt);
      caster.hp += actual;
      events.push({ type: 'heal', unitId: caster.id, amount: actual, element: healEl, pos: { ...caster.pos } });
      continue;
    }

    if (eff.kind === 'cleanse' && eff.target === 'self') {
      const removed = cleanseNegativeStatus(caster, eff.count, state);
      if (removed > 0) {
        events.push({ type: 'buff', unitId: caster.id, label: `Cleansed ${removed}`, pos: { ...caster.pos } });
      }
      continue;
    }

    if (eff.kind === 'buff' && eff.target === 'self') {
      caster.buffs.push({ stat: eff.stat, amount: eff.amount, turnsLeft: eff.duration });
      if (eff.stat === 'ap') caster.ap += eff.amount;
      if (eff.stat === 'mp') caster.mp += eff.amount;
      events.push({
        type: 'buff',
        unitId: caster.id,
        label: buffLabel(eff.stat, eff.amount),
        pos: { ...caster.pos },
      });
      continue;
    }

    for (const target of areaUnits) {
      if (!target.alive) continue;
      const isAlly = target.team === caster.team;

      if (eff.kind === 'damage') {
        if (eff.target === 'enemy' && isAlly) continue;
        const elemPct = getEffectiveElemPct(caster, eff.element);
        const effRes = getEffectiveRes(target, eff.element);
        const dmg = calcElementalDamage(
          eff.amount,
          elemPct,
          effRes,
          caster.damageBonusPct,
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const res = applyDamageToUnit(target, dmg, eff.element, events, eff.element, caster);
        // Vampiric elite modifier (30%) or hero lifesteal
        const leachPct = caster.lifestealPct + (hasEliteMod(caster, 'vampiric') ? 0.3 : 0);
        if (leachPct > 0 && res.hpLost > 0 && caster.hp < caster.maxHp) {
          const heal = Math.min(caster.maxHp - caster.hp, Math.max(1, Math.round(res.hpLost * leachPct)));
          caster.hp += heal;
          events.push({ type: 'heal', unitId: caster.id, amount: heal, element: eff.element, pos: { ...caster.pos } });
        }
        // Biome trait: Marrow Chill (-1 MP on direct hit)
        if (caster.biomeTraitId === 'marrow_chill' && target.alive) {
          addStatus(target, 'mp_drain', 1, 1);
        }
        // Elite modifier: Plaguebearer (1t poison on direct hit)
        if (hasEliteMod(caster, 'plaguebearer') && target.alive) {
          addStatus(target, 'poison', Math.max(6, Math.round(caster.level * 3 + 5)), 1, { element: eff.element });
        }
        // Elite modifier: Thorns / Reflective (15% direct damage, max 1x/round/caster)
        if (hasEliteMod(target, 'thorns') && res.hpLost > 0 && caster.alive && caster.id !== target.id) {
          target.thornsTriggeredBy ??= {};
          if (target.thornsTriggeredBy[caster.id] !== state.round) {
            target.thornsTriggeredBy[caster.id] = state.round;
            const refl = Math.max(1, Math.round(res.hpLost * 0.15));
            const rr = applyDamageToUnit(caster, refl, eff.element, events, eff.element, target);
            if (rr.killed) handleUnitDeathEffects(state, caster, events, false);
          }
        }
        if (res.killed) {
          handleUnitDeathEffects(state, target, events, false);
          if (caster.apOnKill > 0) {
            caster.ap += caster.apOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${caster.apOnKill} AP`, pos: { ...caster.pos } });
          }
        } else {
          tryPhaseStep(state, target, events);
          checkBossThresholdTriggers(state, target, events);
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
          const effRes = getEffectiveRes(target, eff.element);
          const dmg = calcElementalDamage(
            eff.damageAmount,
            getEffectiveElemPct(caster, eff.element),
            effRes,
            caster.damageBonusPct,
            hasStatus(target, 'vulnerable'),
            caster.vulnerableExtraPct ?? 0,
          );
          const res = applyDamageToUnit(target, dmg, eff.element, events, eff.element);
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
          const amt = calcScaledShield(eff.shieldAmount, caster.level);
          caster.shield += amt;
          events.push({ type: 'shield', unitId: caster.id, amount: amt, pos: { ...caster.pos } });
        }
      } else if (eff.kind === 'swap') {
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'enemy' && isAlly) continue;
        if (hasStatus(caster, 'grappled') || hasStatus(target, 'grappled')) continue;
        if (isImmuneToDisplacement(caster) || isImmuneToDisplacement(target)) continue;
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
      } else if (eff.kind === 'heal') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        const healEl = eff.element ?? (spell.element !== 'neutral' ? spell.element : getBestElement(caster, 'light'));
        const healAmt = calcElementalHeal(eff.amount, getEffectiveElemPct(caster, healEl), caster.healBonusPct);
        const actual = Math.min(target.maxHp - target.hp, healAmt);
        target.hp += actual;
        events.push({ type: 'heal', unitId: target.id, amount: actual, element: healEl, pos: { ...target.pos } });
      } else if (eff.kind === 'shield') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        const amt = calcScaledShield(eff.amount, caster.level);
        target.shield += amt;
        events.push({ type: 'shield', unitId: target.id, amount: amt, pos: { ...target.pos } });
      } else if (eff.kind === 'cleanse') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        const removed = cleanseNegativeStatus(target, eff.count, state);
        if (removed > 0) {
          events.push({ type: 'buff', unitId: target.id, label: `Cleansed ${removed}`, pos: { ...target.pos } });
        }
      } else if (eff.kind === 'buff') {
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'non_summon_ally' && (!isAlly || target.isSummon)) continue;
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        target.buffs.push({ stat: eff.stat, amount: eff.amount, turnsLeft: eff.duration });
        if (eff.stat === 'ap') target.ap += eff.amount;
        if (eff.stat === 'mp') target.mp += eff.amount;
        events.push({
          type: 'buff',
          unitId: target.id,
          label: buffLabel(eff.stat, eff.amount),
          pos: { ...target.pos },
        });
      } else if (eff.kind === 'status') {
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;

        if (eff.status === 'ap_drain' || eff.status === 'mp_drain') {
          const stat = eff.status === 'ap_drain' ? 'ap' : 'mp';
          const removed = rollResourceDrain(
            eff.value,
            getEffectiveGuile(caster),
            getEffectiveGuile(target),
            stat === 'ap' ? target.maxAp : target.maxMp,
            stat === 'ap' ? target.maxAp : target.maxMp,
          );
          // Locked rule: if removed === 0, omit status chip AND still log -0 MP / -0 AP
          if (removed > 0) {
            addStatus(target, eff.status, removed, eff.duration);
          }
          events.push({
            type: 'status',
            unitId: target.id,
            label: `-${removed} ${stat.toUpperCase()}`,
            color: statusColor(eff.status),
            pos: { ...target.pos },
            drainResult: { stat, removed },
          });
          continue;
        }

        const el = eff.element ?? (spell.element !== 'neutral' ? spell.element : undefined);
        const val =
          eff.status === 'poison'
            ? Math.round(
                eff.value *
                  (el ? 1 + getEffectiveElemPct(caster, el) / 100 : 1) *
                  (1 + (caster.poisonMult ?? 0)),
              )
            : eff.value;
        const dur =
          eff.status === 'poison'
            ? eff.duration + (caster.poisonDurationBonus ?? 0) + (caster.biomeTraitId === 'venomblood' ? 1 : 0)
            : eff.duration;
        addStatus(target, eff.status, val, dur, {
          ...(eff.status === 'taunt' ? { sourceUnitId: caster.id } : {}),
          ...(eff.status === 'poison' && el ? { element: el } : {}),
        });
        events.push({
          type: 'status',
          unitId: target.id,
          label: statusLabel(eff.status, val, eff.status === 'poison' ? el : undefined),
          color: statusColor(eff.status, eff.status === 'poison' ? el : undefined),
          pos: { ...target.pos },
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

  appendEventsToLogGroups(state, events);
  checkBattleEnd(state);
  return { ok: true, events };
}
