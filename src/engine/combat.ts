import { getScaledSpell, getUnitSpell, SPELLS } from '../data/spells.ts';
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
export const MAX_TRAP_CHAIN_DEPTH = 12;
export const MAX_ARCANE_CHARGE = 5;

export interface LockPenalty {
  mpTax: number;
  apTax: number;
  lockedByHeavy: boolean;
}

export function isHeavyLocker(unit: CombatUnit): boolean {
  return unit.classId === 'paladin' || Boolean(unit.isBoss) || Boolean(unit.heavyLocker);
}

export function getBerserkerPassive(unit: CombatUnit): { dmgBonusPct: number; dmgReductionPct: number } {
  if (unit.classId !== 'berserker' || !unit.alive) {
    return { dmgBonusPct: 0, dmgReductionPct: 0 };
  }
  const missingRatio = Math.max(0, Math.min(1, (1 - unit.hp / Math.max(1, unit.maxHp)) / 0.75));
  return {
    dmgBonusPct: Math.round(missingRatio * 45) / 100,
    dmgReductionPct: Math.round(missingRatio * 30) / 100,
  };
}

export function getEffectiveDamageBonusPct(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'dmg_pct')
    .reduce((sum, b) => sum + b.amount / 100, 0);
  return unit.damageBonusPct + getBerserkerPassive(unit).dmgBonusPct + buffSum;
}

export function getAuraDamageDealtMult(state: CombatState, attacker: CombatUnit): number {
  let maxDread = 0;
  for (const u of state.units) {
    if (!u.alive || u.team === attacker.team) continue;
    if (u.activeAura?.kind === 'dread' && u.activeAura.turnsLeft > 0) {
      if (manhattan(attacker.pos, u.pos) <= u.activeAura.radius) {
        maxDread = Math.max(maxDread, u.activeAura.value);
      }
    }
  }
  return Math.max(0.5, 1 - maxDread / 100);
}

export function getAuraDamageTakenMult(state: CombatState, target: CombatUnit): number {
  let maxProt = 0;
  for (const u of state.units) {
    if (!u.alive || u.team !== target.team) continue;
    if (u.activeAura?.kind === 'protection' && u.activeAura.turnsLeft > 0) {
      if (manhattan(target.pos, u.pos) <= u.activeAura.radius) {
        maxProt = Math.max(maxProt, u.activeAura.value);
      }
    }
  }
  return 1 - maxProt / 100;
}

export function getAuraGuilePenalty(state: CombatState, unit: CombatUnit): number {
  let maxPenalty = 0;
  for (const u of state.units) {
    if (!u.alive || u.team === unit.team) continue;
    if (u.activeAura?.kind === 'overgrowth' && u.activeAura.turnsLeft > 0) {
      if (manhattan(unit.pos, u.pos) <= u.activeAura.radius) {
        maxPenalty = Math.max(maxPenalty, u.activeAura.value);
      }
    }
  }
  return maxPenalty;
}

export function getAuraElemBonus(state: CombatState, unit: CombatUnit): number {
  let maxBonus = 0;
  for (const u of state.units) {
    if (!u.alive || u.team !== unit.team) continue;
    if (u.activeAura?.kind === 'draconic_fervor' && u.activeAura.turnsLeft > 0) {
      if (manhattan(unit.pos, u.pos) <= u.activeAura.radius) {
        maxBonus = Math.max(maxBonus, u.activeAura.value);
      }
    }
  }
  return maxBonus;
}

export function addShieldToUnit(unit: CombatUnit, amount: number, duration?: number): void {
  if (amount <= 0) return;
  unit.shield += amount;
  if (duration && duration > 0) {
    (unit.shieldTimers ??= []).push({ amount, turnsLeft: duration });
  }
}

export function hasStatus(unit: CombatUnit, kind: StatusKind): boolean {
  return unit.statuses.some((s) => s.kind === kind && s.turnsLeft > 0);
}

export function addStatus(
  unit: CombatUnit,
  kind: StatusKind,
  value: number,
  duration: number,
  meta?: {
    sourceUnitId?: string;
    linkedUnitId?: string;
    apHalved?: boolean;
    element?: ElementId;
    escalating?: boolean;
    turnsActive?: number;
  },
): void {
  const existing = unit.statuses.find((s) => s.kind === kind);
  if (existing) {
    if (kind === 'poison') {
      existing.value += value;
    } else {
      existing.value = Math.max(existing.value, value);
    }
    existing.turnsLeft = Math.max(existing.turnsLeft, duration);
    if (meta?.sourceUnitId !== undefined) existing.sourceUnitId = meta.sourceUnitId;
    if (meta?.linkedUnitId !== undefined) existing.linkedUnitId = meta.linkedUnitId;
    if (meta?.apHalved !== undefined) existing.apHalved = meta.apHalved;
    if (meta?.element !== undefined) existing.element = meta.element;
    if (meta?.escalating) existing.escalating = true;
    if (meta?.turnsActive !== undefined) {
      existing.turnsActive = Math.max(existing.turnsActive ?? 0, meta.turnsActive);
    }
  } else {
    unit.statuses.push({ kind, value, turnsLeft: duration, ...meta });
  }
}

export function triggerPoisonContagionOnDeath(
  state: CombatState,
  deadUnit: CombatUnit,
  events: CombatEvent[],
  depth = 0,
): void {
  if (depth >= 4) return;
  const poisons = deadUnit.statuses.filter((s) => s.kind === 'poison' && s.turnsLeft > 0 && s.value > 0);
  if (poisons.length === 0) return;
  deadUnit.statuses = deadUnit.statuses.filter((s) => s.kind !== 'poison');

  const nearby = state.units.filter(
    (u) => u.alive && u.team === deadUnit.team && u.id !== deadUnit.id && manhattan(deadUnit.pos, u.pos) <= 2,
  );
  for (const other of nearby) {
    for (const p of poisons) {
      if (!other.alive) break;
      addStatus(other, 'poison', p.value, p.turnsLeft, {
        element: p.element,
        escalating: p.escalating,
        turnsActive: p.turnsActive,
      });
      events.push({
        type: 'status',
        unitId: other.id,
        label: '☣️ Contagion!',
        color: statusColor('poison', p.element),
        pos: { ...other.pos },
      });
      const effRes = p.element ? getEffectiveRes(other, p.element) : 0;
      const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(p.value * Math.max(0, 1 - effRes / 100)));
      const res = applyDamageToUnit(other, dmg, 'poison', events, p.element);
      if (res.killed) {
        releaseCarriedOnDeath(state, other);
        handleUnitDeathEffects(state, other, events, false);
        triggerPoisonContagionOnDeath(state, other, events, depth + 1);
      } else {
        maybeTriggerBossPhase2(state, other, events);
      }
    }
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
  if (kind === 'fortify') return `Fortify -${value}%`;
  if (kind === 'leashed') return 'Leashed';
  if (kind === 'linked') return 'Linked';
  if (kind === 'ap_drain') return `-${value} AP`;
  if (kind === 'taunt') return 'Taunted';
  if (kind === 'grappled') return 'Grappled';
  if (kind === 'overclock_explode') return `Overclock (${value})`;
  if (kind === 'marked') return `Marked (+${value}% crit)`;
  if (kind === 'push_immune') return 'Unmovable';
  if (kind === 'spell_parry') return 'Spell Parry';
  return `-${value} MP`;
}

export function statusColor(kind: StatusKind, element?: ElementId): string {
  if (kind === 'poison') return element ? ELEMENTS[element].color : '#22c55e';
  if (kind === 'vulnerable') return '#a855f7';
  if (kind === 'fortify') return '#0ea5e9';
  if (kind === 'leashed') return '#f59e0b';
  if (kind === 'linked') return '#a855f7';
  if (kind === 'ap_drain') return '#f59e0b';
  if (kind === 'taunt') return '#ef4444';
  if (kind === 'grappled') return '#f97316';
  if (kind === 'overclock_explode') return '#eab308';
  if (kind === 'marked') return '#e11d48';
  if (kind === 'push_immune') return '#78716c';
  if (kind === 'spell_parry') return '#818cf8';
  return '#06b6d4';
}

export function buffLabel(stat: BuffStat, amount: number): string {
  const sign = amount >= 0 ? '+' : '';
  if (stat === 'all_elem') return `${sign}${amount}% All Elem`;
  if (stat === 'all_res') return `${sign}${amount}% All Res`;
  if (stat === 'range') return `${sign}${amount} Rng`;
  if (stat === 'guile') return `${sign}${amount} Guile`;
  if (stat === 'tackle') return `${sign}${amount} Tackle`;
  if (stat === 'flee') return `${sign}${amount} Flee`;
  if (stat === 'ap') return `${sign}${amount} AP`;
  if (stat === 'mp') return `${sign}${amount} MP`;
  if (stat === 'crit_chance') return `${sign}${amount}% Crit`;
  if (stat === 'crit_mult') return `${sign}${amount}% Crit Dmg`;
  if (stat === 'dmg_pct') return `${sign}${amount}% DMG`;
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
  const berserkerRes = Math.round(getBerserkerPassive(unit).dmgReductionPct * 100);
  const raw = (unit.res?.[element] ?? 0) + buffSum + berserkerRes;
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

export function getEffectiveTackle(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'tackle')
    .reduce((sum, b) => sum + b.amount, 0);
  return Math.max(0, (unit.tackle ?? 0) + buffSum);
}

export function getEffectiveFlee(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'flee')
    .reduce((sum, b) => sum + b.amount, 0);
  return Math.max(0, (unit.flee ?? 0) + buffSum);
}

export function getEffectiveCritChance(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'crit_chance')
    .reduce((sum, b) => sum + b.amount, 0);
  return Math.min(100, Math.max(0, (unit.critChance ?? 5) + buffSum));
}

export function getEffectiveCritMult(unit: CombatUnit): number {
  const buffSum = unit.buffs
    .filter((b) => b.stat === 'crit_mult')
    .reduce((sum, b) => sum + b.amount, 0);
  return Math.max(1, (unit.critMult ?? 1.5) + buffSum / 100);
}

export function updateFacing(unit: CombatUnit, toward: GridPos): void {
  const dx = toward.x - unit.pos.x;
  const dy = toward.y - unit.pos.y;
  if (dx === 0 && dy === 0) return;
  unit.facing = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
}

export function isBackstab(attacker: CombatUnit, target: CombatUnit): boolean {
  const f = target.facing;
  if (!f || (f.x === 0 && f.y === 0)) return false;
  const vx = attacker.pos.x - target.pos.x;
  const vy = attacker.pos.y - target.pos.y;
  // Attacker stands behind target relative to target's facing direction
  return vx * f.x + vy * f.y < 0;
}

export function evaluateCrit(
  caster: CombatUnit,
  target: CombatUnit,
  spell: Spell | undefined,
  fromInvisibility: boolean,
  rng: () => number = Math.random,
): { isCrit: boolean; mult: number; consumedMark: boolean } {
  const conds = spell?.guaranteedCritIf ?? [];
  const markedStatus = target.statuses.find((s) => s.kind === 'marked' && s.turnsLeft > 0);
  let guaranteed = fromInvisibility;
  if (!guaranteed && conds.includes('from_invisibility') && fromInvisibility) guaranteed = true;
  if (!guaranteed && conds.includes('backstab') && isBackstab(caster, target)) guaranteed = true;
  if (!guaranteed && conds.includes('target_marked') && markedStatus) guaranteed = true;
  if (!guaranteed && conds.includes('target_below_hp_pct') && target.hp / Math.max(1, target.maxHp) < 0.4) {
    guaranteed = true;
  }

  const isCrit = guaranteed || rng() * 100 < getEffectiveCritChance(caster);
  if (!isCrit) return { isCrit: false, mult: 1, consumedMark: false };

  let mult = getEffectiveCritMult(caster) + (spell?.critBonusMult ?? 0);
  if (fromInvisibility) mult += 0.25;
  let consumedMark = false;
  if (markedStatus) {
    mult += (markedStatus.value || 25) / 100;
    consumedMark = true;
  }
  return { isCrit: true, mult, consumedMark };
}

export function syncCarriedPos(state: CombatState, carrier: CombatUnit): void {
  if (!carrier.carriedUnitId) return;
  const carried = state.units.find((u) => u.id === carrier.carriedUnitId && u.alive);
  if (carried) {
    carried.pos = { ...carrier.pos };
  } else {
    carrier.carriedUnitId = undefined;
  }
}

export function releaseCarriedOnDeath(state: CombatState, unit: CombatUnit): void {
  if (unit.carriedUnitId) {
    const carried = state.units.find((u) => u.id === unit.carriedUnitId);
    if (carried) {
      carried.carriedById = undefined;
      carried.pos = { ...unit.pos };
    }
    unit.carriedUnitId = undefined;
  }
  if (unit.carriedById) {
    const carrier = state.units.find((u) => u.id === unit.carriedById);
    if (carrier) carrier.carriedUnitId = undefined;
    unit.carriedById = undefined;
  }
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
  fortify = false,
): number {
  if (targetEffRes >= 100) return 0;
  const raw = baseAmount * (1 + Math.max(0, elemPct) / 100) * (1 + damageBonusPct);
  const afterRes = raw * Math.max(0, 1 - targetEffRes / 100);
  const vulnMod = vulnerable ? 0.25 + vulnerableExtraPct : 0;
  const fortMod = fortify ? 0.25 : 0;
  const mult = Math.max(0.25, 1 + vulnMod - fortMod);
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
  fortify = false,
): number {
  if (remainingTiles <= 0) return 0;
  const base = remainingTiles * (10 + casterLevel * 1.5) * pushDamageMult;
  const vulnMod = vulnerable ? 0.25 + vulnerableExtraPct : 0;
  const fortMod = fortify ? 0.25 : 0;
  const mult = Math.max(0.25, 1 + vulnMod - fortMod);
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
      const critTag = ev.isCrit ? 'CRIT! ' : '';
      g.lines.push({
        text: `${target}: ${critTag}-${totalDmg} HP${shieldTxt}`,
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
  let combinedRatio = 1;
  let hasLocker = false;
  let lockedByHeavy = false;
  for (const other of state.units) {
    if (!other.alive || other.team === unit.team) continue;
    if (manhattan(unit.pos, other.pos) === 1) {
      hasLocker = true;
      const heavy = isHeavyLocker(other);
      if (heavy) lockedByHeavy = true;
      const effTackle = Math.max(0, getEffectiveTackle(other) + (heavy ? 15 : 0));
      const effFlee = Math.max(0, getEffectiveFlee(unit));
      const ratio = Math.min(1, (effFlee + 2) / (2 * (effTackle + 2)));
      combinedRatio *= ratio;
    }
  }
  let mpTax = 0;
  let apTax = 0;
  if (hasLocker && combinedRatio < 1) {
    mpTax = Math.ceil((1 - combinedRatio) * unit.mp);
    apTax = Math.ceil((1 - combinedRatio) * unit.ap);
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
  if (
    unit.immobile ||
    unit.carriedById ||
    hasStatus(unit, 'grappled') ||
    unit.mp <= lock.mpTax ||
    unit.ap < lock.apTax
  ) {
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
  return state.units.find((u) => u.alive && !u.carriedById && samePos(u.pos, pos));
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
  isCrit?: boolean,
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
      isCrit,
    });
    return { hpLost: 0, killed: false };
  }
  // Reveal invisible unit if struck by non-poison damage (e.g. AoE)
  if ((unit.invisibleTurns ?? 0) > 0 && damageType !== 'poison') {
    unit.invisibleTurns = 0;
    unit.lastSeenPos = undefined;
    events.push({ type: 'buff', unitId: unit.id, label: 'Revealed!', pos: { ...unit.pos } });
  }
  // Spell Parry: next hit received grants +1 Arcane Charge
  const parryIdx = unit.statuses.findIndex((s) => s.kind === 'spell_parry' && s.turnsLeft > 0);
  if (parryIdx >= 0) {
    unit.statuses.splice(parryIdx, 1);
    unit.arcaneCharge = Math.min(MAX_ARCANE_CHARGE, (unit.arcaneCharge ?? 0) + 1);
    events.push({ type: 'buff', unitId: unit.id, label: '+1 Charge (Parry)', pos: { ...unit.pos } });
  }

  const shieldAbsorbed = Math.min(unit.shield, amount);
  unit.shield -= shieldAbsorbed;
  if (shieldAbsorbed > 0 && unit.shieldTimers && unit.shieldTimers.length > 0) {
    let rem = shieldAbsorbed;
    const nextTimers: { amount: number; turnsLeft: number }[] = [];
    for (const t of unit.shieldTimers) {
      if (rem <= 0) {
        nextTimers.push(t);
      } else if (t.amount <= rem) {
        rem -= t.amount;
      } else {
        nextTimers.push({ ...t, amount: t.amount - rem });
        rem = 0;
      }
    }
    unit.shieldTimers = nextTimers.length > 0 ? nextTimers : undefined;
  }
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
    isCrit,
  });

  let killed = false;
  if (unit.hp <= 0) {
    unit.alive = false;
    killed = true;
    events.push({ type: 'death', unitId: unit.id, pos: { ...unit.pos } });
  }
  return { hpLost, killed };
}

export function clearLinkStatus(state: CombatState, unitId: string): void {
  for (const u of state.units) {
    if (u.id === unitId || u.statuses.some((s) => s.kind === 'linked' && s.linkedUnitId === unitId)) {
      u.statuses = u.statuses.filter(
        (s) => !(s.kind === 'linked' && (u.id === unitId || s.linkedUnitId === unitId)),
      );
    }
  }
}

export function isValidTransposeFirstTarget(caster: CombatUnit, target?: CombatUnit): boolean {
  if (!target || !target.alive || target.team !== caster.team) return false;
  return target.id === caster.id || Boolean(target.isSummon && target.ownerUnitId === caster.id);
}

export function isValidTransposeSecondTarget(
  caster: CombatUnit,
  firstUnit: CombatUnit,
  secondUnit?: CombatUnit,
): boolean {
  if (!secondUnit || !secondUnit.alive || secondUnit.team !== caster.team) return false;
  if (secondUnit.id === firstUnit.id) return false;
  const firstIsCaster = firstUnit.id === caster.id;
  const firstIsOwnSummon = Boolean(firstUnit.isSummon && firstUnit.ownerUnitId === caster.id);
  const secondIsCaster = secondUnit.id === caster.id;
  const secondIsOwnSummon = Boolean(secondUnit.isSummon && secondUnit.ownerUnitId === caster.id);
  if (firstIsCaster) return secondIsOwnSummon;
  if (firstIsOwnSummon) return secondIsCaster || secondIsOwnSummon;
  return false;
}

function handleUnitDeathEffects(
  state: CombatState,
  victim: CombatUnit,
  events: CombatEvent[],
  killedByPush = false,
): void {
  clearGrappleLink(state, victim);
  clearLinkStatus(state, victim.id);
  cleanupOwnerSummons(state, victim.id, events);
  if (victim.team === 'enemy' && victim.enemyKind) {
    state.defeatedEnemies.push(victim.enemyKind);
  }
  if (victim.isBoss) {
    for (const add of state.units) {
      if (!add.alive || !add.bossAddKind) continue;
      add.hp = 0;
      add.alive = false;
      clearGrappleLink(state, add);
      events.push({ type: 'death', unitId: add.id, pos: { ...add.pos } });
    }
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

export function placeOrSwapUnitInPrep(state: CombatState, unitId: string, targetPos: GridPos): boolean {
  if (state.phase !== 'prep') return false;
  if (!inBounds(targetPos, state.width, state.height)) return false;

  if (state.isTraining) {
    if (state.tiles[targetPos.y]?.[targetPos.x] !== 'floor') return false;
    const unit = state.units.find((u) => u.id === unitId && u.alive);
    if (!unit) return false;
    const occupant = getUnitAt(state, targetPos);
    if (occupant && occupant.id !== unit.id) {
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

  const isPrep = state.prepTiles.some((p) => samePos(p, targetPos));
  if (!isPrep) return false;
  const unit = state.units.find((u) => u.id === unitId && u.team === 'player' && u.alive);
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

export function placeOrSwapHeroInPrep(state: CombatState, heroUnitId: string, targetPos: GridPos): boolean {
  return placeOrSwapUnitInPrep(state, heroUnitId, targetPos);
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
  chainDepth = 0,
  chainCount = 0,
  customEffects?: GroundZone['effects'],
): void {
  const owner = state.units.find((u) => u.id === zone.ownerId);
  const effectsToRun = customEffects ?? zone.effects;
  const chainMult = zone.kind === 'trap' ? 1 + chainCount * (zone.chainBonusPct ?? 0.1) : 1;
  for (const eff of effectsToRun) {
    if (!target.alive) break;
    if (eff.kind === 'damage') {
      const elemPct = owner ? getEffectiveElemPct(owner, eff.element) : 0;
      const effRes = getEffectiveRes(target, eff.element);
      const vuln = hasStatus(target, 'vulnerable');
      const dmg = Math.round(
        calcElementalDamage(
          eff.amount,
          elemPct,
          effRes,
          owner?.damageBonusPct ?? 0,
          vuln,
          owner?.vulnerableExtraPct ?? 0,
        ) * chainMult,
      );
      const res = applyDamageToUnit(target, dmg, eff.element, events, eff.element);
      if (res.killed) {
        releaseCarriedOnDeath(state, target);
        triggerPoisonContagionOnDeath(state, target, events);
        handleUnitDeathEffects(state, target, events, false);
      } else {
        checkBossThresholdTriggers(state, target, events);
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
    } else if (eff.kind === 'shield') {
      const amt = calcScaledShield(eff.amount, owner?.level ?? 1);
      target.shield += amt;
      events.push({ type: 'shield', unitId: target.id, amount: amt, pos: { ...target.pos } });
    } else if (eff.kind === 'cleanse') {
      const removed = cleanseNegativeStatus(target, eff.count, state);
      if (removed > 0) {
        events.push({ type: 'buff', unitId: target.id, label: 'Cleansed', pos: { ...target.pos } });
      }
    } else if (eff.kind === 'buff') {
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
    } else if (eff.kind === 'push') {
      const origin = samePos(target.pos, centerPos)
        ? owner?.pos ?? centerPos
        : eff.pushFromCenter
          ? centerPos
          : owner?.pos ?? centerPos;
      if (!samePos(target.pos, origin)) {
        const pseudoCaster = owner
          ? { ...owner, pos: { ...origin } }
          : { ...target, pos: { ...origin } };
        applyForcedMove(state, pseudoCaster, target, eff.tiles, false, events, {
          originPos: origin,
          chainDepth: chainDepth + 1,
          chainCount: chainCount + 1,
        });
      }
    } else if (eff.kind === 'pull' && !samePos(target.pos, centerPos)) {
      const pseudoCaster = owner
        ? { ...owner, pos: { ...centerPos } }
        : { ...target, pos: { ...centerPos } };
      applyForcedMove(state, pseudoCaster, target, eff.tiles, true, events, {
        originPos: centerPos,
        chainDepth: chainDepth + 1,
        chainCount: chainCount + 1,
      });
    }
  }
}

export function triggerTrapAt(
  state: CombatState,
  triggerUnit: CombatUnit,
  pos: GridPos,
  events: CombatEvent[],
  depth = 0,
  chainCount = 0,
  bonusChainPct = 0,
): boolean {
  if (depth >= MAX_TRAP_CHAIN_DEPTH) return false;
  const idx = state.zones.findIndex(
    (z) => z.kind === 'trap' && z.cells.some((c) => samePos(c, pos)),
  );
  if (idx < 0) return false;
  const [zone] = state.zones.splice(idx, 1);
  if (bonusChainPct > 0) {
    zone.chainBonusPct = (zone.chainBonusPct ?? 0.1) + bonusChainPct;
  }
  events.push({ type: 'zone_trigger', zoneKind: 'trap', name: zone.name, pos: { ...pos } });

  if (zone.triggerAoe === 'cross1' || zone.triggerAoe === 'circle1') {
    const area = getAoECells(pos, pos, zone.triggerAoe, state.width, state.height);
    const affected = area
      .map((p) => getUnitAt(state, p))
      .filter((u): u is CombatUnit => Boolean(u))
      .sort((a, b) => manhattan(b.pos, pos) - manhattan(a.pos, pos));
    for (const u of affected) {
      if (u.alive) applyZoneEffectsToUnit(state, zone, u, pos, events, depth, chainCount);
    }
  } else {
    applyZoneEffectsToUnit(state, zone, triggerUnit, pos, events, depth, chainCount);
  }
  return true;
}

export function applyPuddleEffectsToUnit(
  state: CombatState,
  zone: GroundZone,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  if (!unit.alive || zone.kind !== 'puddle') return;
  const isAlly = unit.team === zone.ownerTeam;
  const effs = isAlly ? (zone.allyEffects ?? []) : (zone.enemyEffects ?? []);
  if (effs.length === 0) return;
  applyZoneEffectsToUnit(state, zone, unit, unit.pos, events, 0, 0, effs);
}

export function triggerPuddlesAtPos(
  state: CombatState,
  unit: CombatUnit,
  pos: GridPos,
  events: CombatEvent[],
): void {
  const matching = state.zones.filter(
    (z) => z.kind === 'puddle' && z.cells.some((c) => samePos(c, pos)),
  );
  for (const zone of matching) {
    if (!unit.alive) break;
    events.push({ type: 'zone_trigger', zoneKind: 'puddle', name: zone.name, pos: { ...pos } });
    applyPuddleEffectsToUnit(state, zone, unit, events);
  }
}

export function triggerChemicalReaction(
  state: CombatState,
  caster: CombatUnit,
  elA: ElementId,
  elB: ElementId,
  cells: GridPos[],
  events: CombatEvent[],
  bonusMult = 1,
): string | null {
  const pair = [elA, elB].sort().join('+');
  const affectedUnits = cells
    .map((c) => getUnitAt(state, c))
    .filter((u): u is CombatUnit => Boolean(u && u.alive));

  if (pair === 'fire+water') {
    events.push({ type: 'log', text: `⚗️ Chemical Reaction: Scalding Steam!` });
    for (const u of affectedUnits) {
      if (u.team === caster.team) continue;
      const dmg = Math.round(
        calcElementalDamage(20, getEffectiveElemPct(caster, 'fire'), getEffectiveRes(u, 'fire'), caster.damageBonusPct, hasStatus(u, 'vulnerable')) * bonusMult,
      );
      const r = applyDamageToUnit(u, dmg, 'fire', events, 'fire');
      if (r.killed) {
        releaseCarriedOnDeath(state, u);
        triggerPoisonContagionOnDeath(state, u, events);
        handleUnitDeathEffects(state, u, events, false);
      } else {
        checkBossThresholdTriggers(state, u, events);
        maybeTriggerBossPhase2(state, u, events);
      }
      if (u.alive) {
        u.buffs.push({ stat: 'range', amount: -2, turnsLeft: 1 });
        addStatus(u, 'ap_drain', 1, 1);
        events.push({ type: 'status', unitId: u.id, label: '-2 Rng / -1 AP', color: '#0ea5e9', pos: { ...u.pos } });
      }
    }
    return 'Scalding Steam';
  }
  if (pair === 'fire+light') {
    events.push({ type: 'log', text: `⚗️ Chemical Reaction: Solar Flare!` });
    for (const u of affectedUnits) {
      if (u.team !== caster.team) {
        const dmg = Math.round(
          calcElementalDamage(26, getEffectiveElemPct(caster, 'light'), getEffectiveRes(u, 'light'), caster.damageBonusPct, hasStatus(u, 'vulnerable')) * bonusMult,
        );
        const r = applyDamageToUnit(u, dmg, 'light', events, 'light');
        if (r.killed) {
          releaseCarriedOnDeath(state, u);
          triggerPoisonContagionOnDeath(state, u, events);
          handleUnitDeathEffects(state, u, events, false);
        } else {
          checkBossThresholdTriggers(state, u, events);
          maybeTriggerBossPhase2(state, u, events);
        }
      } else {
        u.buffs.push({ stat: 'all_elem', amount: 15, turnsLeft: 2 });
        events.push({ type: 'buff', unitId: u.id, label: '+15% All Elem', pos: { ...u.pos } });
      }
    }
    return 'Solar Flare';
  }
  if (pair === 'light+water') {
    events.push({ type: 'log', text: `⚗️ Chemical Reaction: Elixir Mist!` });
    for (const u of affectedUnits) {
      if (u.team === caster.team) {
        const healAmt = Math.round(
          calcElementalHeal(18, getEffectiveElemPct(caster, 'water'), caster.healBonusPct) * bonusMult,
        );
        const actual = Math.min(u.maxHp - u.hp, healAmt);
        if (actual > 0) {
          u.hp += actual;
          events.push({ type: 'heal', unitId: u.id, amount: actual, element: 'water', pos: { ...u.pos } });
        }
        const removed = cleanseNegativeStatus(u, 1, state);
        if (removed > 0) events.push({ type: 'buff', unitId: u.id, label: 'Cleansed', pos: { ...u.pos } });
      } else {
        u.buffs.push({ stat: 'all_res', amount: -15, turnsLeft: 2 });
        events.push({ type: 'buff', unitId: u.id, label: '-15% All Res', pos: { ...u.pos } });
      }
    }
    return 'Elixir Mist';
  }
  return null;
}

function triggerGlyphsAtTurnStart(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  const matching = state.zones.filter(
    (z) => (z.kind === 'glyph' || z.kind === 'puddle') && z.cells.some((c) => samePos(c, unit.pos)),
  );
  for (const zone of matching) {
    if (!unit.alive) break;
    events.push({ type: 'zone_trigger', zoneKind: zone.kind, name: zone.name, pos: { ...unit.pos } });
    if (zone.kind === 'puddle') {
      applyPuddleEffectsToUnit(state, zone, unit, events);
    } else {
      applyZoneEffectsToUnit(state, zone, unit, unit.pos, events);
    }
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

  // Active Aura tick (Sanctuary heals nearby allies at turn start; passive auras never expire)
  if (unit.activeAura && unit.activeAura.turnsLeft > 0) {
    if (unit.activeAura.kind === 'sanctuary' && unit.alive) {
      for (const ally of state.units) {
        if (!ally.alive || ally.team !== unit.team) continue;
        if (manhattan(unit.pos, ally.pos) <= unit.activeAura.radius && ally.hp < ally.maxHp) {
          const healAmt = Math.min(ally.maxHp - ally.hp, unit.activeAura.value);
          ally.hp += healAmt;
          events.push({ type: 'heal', unitId: ally.id, amount: healAmt, element: 'water', pos: { ...ally.pos } });
        }
      }
    }
    if (!unit.activeAura.passive) {
      unit.activeAura.turnsLeft -= 1;
      if (unit.activeAura.turnsLeft <= 0) {
        unit.activeAura = undefined;
      }
    }
  }

  // 3. Trigger glyphs on unit's tile
  triggerGlyphsAtTurnStart(state, unit, events);

  // Reset per-turn flags & tick invisibility
  unit.thrownThisTurn = false;
  if ((unit.invisibleTurns ?? 0) > 0) {
    unit.invisibleTurns = Math.max(0, (unit.invisibleTurns ?? 0) - 1);
    if (unit.invisibleTurns === 0) {
      unit.lastSeenPos = undefined;
      events.push({ type: 'buff', unitId: unit.id, label: 'Stealth faded', pos: { ...unit.pos } });
    }
  }

  // 4. Tick poison statuses (mitigated by target's elemental resistance if element set)
  if (unit.alive) {
    for (const s of unit.statuses.slice()) {
      if (s.kind === 'poison' && unit.alive) {
        const effRes = s.element ? getEffectiveRes(unit, s.element) : 0;
        const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(s.value * Math.max(0, 1 - effRes / 100)));
        const res = applyDamageToUnit(unit, dmg, 'poison', events, s.element);
        if (s.escalating && unit.alive) {
          s.turnsActive = (s.turnsActive ?? 0) + 1;
          if (s.turnsActive === 2) {
            addStatus(unit, 'mp_drain', 1, 1);
            events.push({ type: 'status', unitId: unit.id, label: '-1 MP (Escalating)', color: statusColor('mp_drain'), pos: { ...unit.pos } });
          } else if (s.turnsActive >= 3) {
            addStatus(unit, 'ap_drain', 1, 1);
            addStatus(unit, 'vulnerable', 15, 2);
            events.push({ type: 'status', unitId: unit.id, label: '-1 AP / Vuln +15%', color: statusColor('ap_drain'), pos: { ...unit.pos } });
          }
        }
        if (res.killed) {
          releaseCarriedOnDeath(state, unit);
          triggerPoisonContagionOnDeath(state, unit, events);
          handleUnitDeathEffects(state, unit, events, false);
        } else {
          checkBossThresholdTriggers(state, unit, events);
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

  const turnStartStatuses = new Set<StatusKind>(['poison', 'ap_drain', 'mp_drain', 'grappled', 'overclock_explode']);
  unit.statuses = unit.statuses
    .map((s) => (turnStartStatuses.has(s.kind) ? { ...s, turnsLeft: s.turnsLeft - 1 } : s))
    .filter((s) => s.turnsLeft > 0);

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
  const playersAlive = state.units.some((u) => u.team === 'player' && !u.isSummon && u.alive);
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

    // Passive Naiad aura: allies ending their turn inside restore % missing HP
    if (ending.alive && ending.hp < ending.maxHp) {
      let maxPct = 0;
      for (const u of state.units) {
        if (!u.alive || u.team !== ending.team) continue;
        if (u.activeAura?.kind === 'tidal_renewal' && u.activeAura.turnsLeft > 0) {
          if (manhattan(ending.pos, u.pos) <= u.activeAura.radius) {
            maxPct = Math.max(maxPct, u.activeAura.value);
          }
        }
      }
      if (maxPct > 0) {
        const healAmt = Math.min(
          ending.maxHp - ending.hp,
          Math.max(1, Math.round((ending.maxHp - ending.hp) * (maxPct / 100))),
        );
        ending.hp += healAmt;
        preEvents.push({ type: 'heal', unitId: ending.id, amount: healAmt, element: 'water', pos: { ...ending.pos } });
      }
    }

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

    // Tick duration-based buffs, timed shields, and non-turn-start statuses at end of the unit's turn
    // so 1t buffs/shields remain active for the target's entire turn.
    const turnStartStatuses = new Set<StatusKind>(['poison', 'ap_drain', 'mp_drain', 'grappled', 'overclock_explode']);
    ending.buffs = ending.buffs
      .map((b) => ({ ...b, turnsLeft: b.turnsLeft - 1 }))
      .filter((b) => b.turnsLeft > 0);
    ending.statuses = ending.statuses
      .map((s) => (turnStartStatuses.has(s.kind) ? s : { ...s, turnsLeft: s.turnsLeft - 1 }))
      .filter((s) => s.turnsLeft > 0);
    if (ending.shieldTimers && ending.shieldTimers.length > 0) {
      const remainingTimers: { amount: number; turnsLeft: number }[] = [];
      for (const t of ending.shieldTimers) {
        const nextLeft = t.turnsLeft - 1;
        if (nextLeft <= 0) {
          ending.shield = Math.max(0, ending.shield - t.amount);
        } else {
          remainingTimers.push({ ...t, turnsLeft: nextLeft });
        }
      }
      ending.shieldTimers = remainingTimers.length > 0 ? remainingTimers : undefined;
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
          releaseCarriedOnDeath(state, victim);
          triggerPoisonContagionOnDeath(state, victim, preEvents);
          handleUnitDeathEffects(state, victim, preEvents, false);
        } else {
          checkBossThresholdTriggers(state, victim, preEvents);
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
    // Stepping into an invisible opposing unit reveals them and stops movement before entering
    const hidden = state.units.find(
      (u) => u.alive && u.team !== unit.team && (u.invisibleTurns ?? 0) > 0 && samePos(u.pos, step),
    );
    if (hidden) {
      hidden.invisibleTurns = 0;
      hidden.lastSeenPos = undefined;
      events.push({ type: 'buff', unitId: hidden.id, label: 'Revealed!', pos: { ...hidden.pos } });
      break;
    }
    const stepCost = getTileMoveCost(state.tiles[step.y][step.x], state.biomeHazardKind);
    updateFacing(unit, step);
    unit.pos = { ...step };
    syncCarriedPos(state, unit);
    unit.mp = Math.max(0, unit.mp - stepCost);
    traversed.push(step);
    if (unit.isBoss) checkBossMechanicTileTrigger(state, unit, events);
    applyTileHazardEnter(state, unit, events);
    if (triggerTrapAt(state, unit, step, events)) {
      break;
    }
    triggerPuddlesAtPos(state, unit, step, events);
  }

  events.push({ type: 'move', unitId: unit.id, path: traversed });
  appendEventsToLogGroups(state, events);
  checkBattleEnd(state);
  return { ok: true, events };
}

function getPuddlePullTarget(
  state: CombatState,
  targetPos: GridPos,
  unitPos: GridPos,
): GridPos | null {
  const cells = state.zones.filter((z) => z.kind === 'puddle').flatMap((z) => z.cells);
  if (cells.length === 0) return null;
  if (cells.some((c) => samePos(c, targetPos))) return targetPos;
  const candidates = cells.filter((c) => !samePos(c, unitPos));
  const pool = candidates.length > 0 ? candidates : cells;
  return pool.sort((a, b) => manhattan(unitPos, a) - manhattan(unitPos, b))[0];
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
  if (
    occupant &&
    occupant.team !== caster.team &&
    (occupant.invisibleTurns ?? 0) > 0 &&
    (spell.targetKind === 'enemy' || spell.targetKind === 'unit')
  ) {
    return { ok: false, reason: 'Target invisible' };
  }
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

  const carryEff = spell.effects.find((e) => e.kind === 'carry');
  if (spell.effects.some((e) => e.kind === 'recall')) {
    if (!occupant || occupant.team !== caster.team || !occupant.isSummon || occupant.ownerUnitId !== caster.id) {
      return { ok: false, reason: 'Requires your own summon' };
    }
  }
  if (spell.effects.some((e) => e.kind === 'link')) {
    if (!occupant || occupant.team !== caster.team || !occupant.isSummon || occupant.ownerUnitId !== caster.id) {
      return { ok: false, reason: 'Requires your own summon' };
    }
  }
  if (spell.effects.some((e) => e.kind === 'transpose')) {
    if (!isValidTransposeFirstTarget(caster, occupant)) {
      return { ok: false, reason: 'Select your summon or self' };
    }
  }
  if (carryEff && !caster.carriedUnitId) {
    if (!occupant) return { ok: false, reason: 'Requires unit to carry' };
    if (occupant.team !== caster.team && (isHeavyLocker(occupant) || occupant.isBoss || occupant.immobile)) {
      return { ok: false, reason: 'Target too heavy to carry' };
    }
  }
  if (spell.effects.some((e) => e.kind === 'throw') && !caster.carriedUnitId) {
    return { ok: false, reason: 'Not carrying a unit' };
  }
  if (
    spell.effects.some((e) => e.kind === 'detonate_trap') &&
    !state.zones.some((z) => z.kind === 'trap' && z.ownerTeam === caster.team && z.cells.some((c) => samePos(c, targetPos)))
  ) {
    return { ok: false, reason: 'No friendly trap there' };
  }
  if (
    spell.effects.some((e) => e.kind === 'trigger_puddle') &&
    !state.zones.some((z) => z.kind === 'puddle' && z.cells.some((c) => samePos(c, targetPos)))
  ) {
    return { ok: false, reason: 'No puddle there' };
  }
  if (
    spell.effects.some((e) => e.kind === 'push_to_puddle') &&
    !state.zones.some((z) => z.kind === 'puddle' && z.cells.length > 0)
  ) {
    return { ok: false, reason: 'Requires an active puddle' };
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
  options?: { allowDiagonal?: boolean; originPos?: GridPos; chainDepth?: number; chainCount?: number },
): void {
  if (!target.alive || steps <= 0) return;
  if (isImmuneToDisplacement(target) || target.carriedById || hasStatus(target, 'grappled') || hasStatus(target, 'push_immune')) return;

  let actualSteps = steps;
  if (target.biomeTraitId === 'shadowstep' && target.shadowstepUsedRound !== state.round) {
    actualSteps = Math.max(0, actualSteps - 1);
    target.shadowstepUsedRound = state.round;
  }
  if (actualSteps <= 0) return;
  const origin = options?.originPos ?? caster.pos;
  const chainDepth = options?.chainDepth ?? 0;
  const chainCount = options?.chainCount ?? 0;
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
        if (r1.killed) {
          releaseCarriedOnDeath(state, target);
          triggerPoisonContagionOnDeath(state, target, events);
          handleUnitDeathEffects(state, target, events, true);
        } else {
          checkBossThresholdTriggers(state, target, events);
          maybeTriggerBossPhase2(state, target, events);
        }
        if (r2.killed) {
          releaseCarriedOnDeath(state, blocker);
          triggerPoisonContagionOnDeath(state, blocker, events);
          handleUnitDeathEffects(state, blocker, events, true);
        } else {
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
    syncCarriedPos(state, target);
    remaining -= 1;
    if (target.isBoss) checkBossMechanicTileTrigger(state, target, events);
    applyTileHazardEnter(state, target, events);
    if (triggerTrapAt(state, target, next, events, chainDepth + 1, chainCount)) {
      if (target.isBoss && target.bossMechanic?.id === 'collision_crack' && target.bossMechanic.invulnerable) {
        target.bossMechanic.crackCount = (target.bossMechanic.crackCount ?? 0) + 1;
        if (target.bossMechanic.crackCount >= 2) {
          breakBossInvulnerability(target, 'Trap impact', events);
        }
      }
      break;
    }
    triggerPuddlesAtPos(state, target, next, events);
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
    if (r.killed) {
      releaseCarriedOnDeath(state, target);
      triggerPoisonContagionOnDeath(state, target, events);
      handleUnitDeathEffects(state, target, events, true);
    } else {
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

  const chargesConsumed = spell.chargeConsume
    ? Math.min(caster.arcaneCharge ?? 0, spell.chargeConsume)
    : 0;
  const remainingCharges = Math.max(0, (caster.arcaneCharge ?? 0) - chargesConsumed);

  for (const eff of spell.effects) {
    if (eff.kind === 'shield' && eff.target === 'self') {
      const missingRatio = Math.max(0, Math.min(1, (1 - caster.hp / Math.max(1, caster.maxHp)) / 0.75));
      const missingBonus = eff.bonusPerMissingHpPct ? Math.round(eff.bonusPerMissingHpPct * missingRatio) : 0;
      const chargeBonus =
        (eff.bonusPerCharge ? eff.bonusPerCharge * remainingCharges : 0) +
        (spell.chargeShieldPerStack ? spell.chargeShieldPerStack * chargesConsumed : 0);
      ensureEntry(caster, '#5dade2').parts.push(`+${calcScaledShield(eff.amount + missingBonus + chargeBonus, caster.level)}🛡`);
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
        let baseAmt = eff.amount + (spell.chargeDmgPerStack ? spell.chargeDmgPerStack * chargesConsumed : 0);
        if (eff.bonusDmgIfThrownThisTurn && target.thrownThisTurn) baseAmt += eff.bonusDmgIfThrownThisTurn;
        if (eff.bonusDmgIfCarrying && caster.carriedUnitId) baseAmt += eff.bonusDmgIfCarrying;
        if (eff.bonusDmgIfTaunted && hasStatus(target, 'taunt')) baseAmt += eff.bonusDmgIfTaunted;
        if (eff.bonusDmgBelowHpPct && target.hp / Math.max(1, target.maxHp) < eff.bonusDmgBelowHpPct.pct) {
          baseAmt = Math.round(baseAmt * (1 + eff.bonusDmgBelowHpPct.bonusPct / 100));
        }
        if (eff.bonusDmgPerDebuffPct && target.statuses.length > 0) {
          baseAmt = Math.round(baseAmt * (1 + (eff.bonusDmgPerDebuffPct * target.statuses.length) / 100));
        }
        const elemPct = getEffectiveElemPct(caster, eff.element) + getAuraElemBonus(state, caster);
        const effRes = getEffectiveRes(target, eff.element);
        const rawDmg = calcElementalDamage(
          baseAmt,
          elemPct,
          effRes,
          getEffectiveDamageBonusPct(caster),
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
          hasStatus(target, 'fortify'),
        );
        const auraMult = getAuraDamageDealtMult(state, caster) * getAuraDamageTakenMult(state, target);
        const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(rawDmg * auraMult));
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
        if (eff.excludeSelf && target.id === caster.id) continue;
        const chargeBonus =
          (eff.bonusPerCharge ? eff.bonusPerCharge * remainingCharges : 0) +
          (spell.chargeShieldPerStack ? spell.chargeShieldPerStack * chargesConsumed : 0);
        ensureEntry(target, '#5dade2').parts.push(`+${calcScaledShield(eff.amount + chargeBonus, caster.level)}🛡`);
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
      } else if (eff.kind === 'push_to_puddle') {
        if (isAlly) continue;
        const dest = getPuddlePullTarget(state, targetPos, target.pos);
        if (dest && !samePos(target.pos, dest)) {
          const sim = simulateForcedMove(state, caster, target, eff.tiles, true, { originPos: dest });
          const entry = ensureEntry(target, '#f7c948');
          entry.push = sim;
          entry.totalDmg += sim.collisionDamage;
          entry.parts.push(`Pull ${eff.tiles} → Puddle`);
        }
      } else if (eff.kind === 'charge') {
        if (isAlly) continue;
        const effRes = getEffectiveRes(target, eff.element);
        const rawDmg = calcElementalDamage(
          eff.damageAmount,
          getEffectiveElemPct(caster, eff.element),
          effRes,
          getEffectiveDamageBonusPct(caster),
          hasStatus(target, 'vulnerable'),
          caster.vulnerableExtraPct ?? 0,
        );
        const auraMult = getAuraDamageDealtMult(state, caster) * getAuraDamageTakenMult(state, target);
        const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(rawDmg * auraMult));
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
        if (eff.excludeSelf && target.id === caster.id) continue;
        ensureEntry(target, eff.amount < 0 ? '#f87171' : '#f9e79f').parts.push(buffLabel(eff.stat, eff.amount));
      } else if (eff.kind === 'status') {
        if (eff.target === 'enemy' && isAlly) continue;
        if (eff.target === 'ally' && !isAlly) continue;
        if (eff.target === 'summon' && (!isAlly || !target.isSummon)) continue;
        if (eff.target === 'non_summon_ally' && (!isAlly || target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        if (eff.excludeSelf && target.id === caster.id) continue;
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
  secondTargetPos?: GridPos,
): { ok: boolean; events: CombatEvent[]; reason?: string } {
  const events: CombatEvent[] = [];
  const caster = getActiveUnit(state);
  const spell = getUnitSpell(caster, spellId);
  if (!caster || caster.id !== casterId || !spell) {
    return { ok: false, events, reason: 'Invalid cast' };
  }
  const check = canCastSpell(state, caster, spell, targetPos);
  if (!check.ok) return { ok: false, events, reason: check.reason };
  if (spell.effects.some((e) => e.kind === 'transpose')) {
    const firstUnit = getUnitAt(state, targetPos);
    const secondUnit = secondTargetPos ? getUnitAt(state, secondTargetPos) : undefined;
    if (!firstUnit || !secondTargetPos || !isValidTransposeSecondTarget(caster, firstUnit, secondUnit)) {
      return { ok: false, events, reason: 'Select a valid second unit to swap' };
    }
    if (!inBounds(secondTargetPos, state.width, state.height) || !isInSpellGeometry(caster.pos, secondTargetPos, spell, getEffectiveRangeBonus(caster))) {
      return { ok: false, events, reason: 'Second target out of range' };
    }
  }

  caster.ap -= spell.apCost;
  caster.cooldowns[spell.id] = spell.cooldown;
  caster.castsThisTurn[spell.id] = (caster.castsThisTurn[spell.id] ?? 0) + 1;
  if (!samePos(caster.pos, targetPos)) updateFacing(caster, targetPos);

  // Self HP cost (bypasses shields, clamps at 1 HP, runs BEFORE effects so passive scales this cast)
  if (spell.selfHpCostPct && spell.selfHpCostPct > 0) {
    const rawCost = Math.max(1, Math.round((caster.maxHp * spell.selfHpCostPct) / 100));
    const nextHp = Math.max(1, caster.hp - rawCost);
    const actualLost = Math.max(0, caster.hp - nextHp);
    caster.hp = nextHp;
    if (actualLost > 0) {
      events.push({
        type: 'damage',
        unitId: caster.id,
        amount: actualLost,
        shieldAbsorbed: 0,
        damageType: spell.element !== 'neutral' ? spell.element : 'fire',
        element: spell.element !== 'neutral' ? spell.element : undefined,
        pos: { ...caster.pos },
      });
    }
  }

  const directTarget = getUnitAt(state, targetPos);
  if (directTarget) {
    const bySpell = (caster.castsPerTargetThisTurn ??= {});
    const byTarget = (bySpell[spell.id] ??= {});
    byTarget[directTarget.id] = (byTarget[directTarget.id] ?? 0) + 1;
  }

  // Invisibility break check (Ambush Crit triggers when a breaking spell is cast from stealth)
  const wasInvisible = (caster.invisibleTurns ?? 0) > 0;
  const spellBreaksStealth =
    spell.breaksInvisibility ??
    spell.effects.some((e) => e.kind === 'damage' || e.kind === 'charge');
  const ambushCrit = wasInvisible && spellBreaksStealth;
  if (ambushCrit) {
    caster.invisibleTurns = 0;
    caster.lastSeenPos = undefined;
    events.push({ type: 'buff', unitId: caster.id, label: 'Ambush!', pos: { ...caster.pos } });
  }

  // Arcane Charge consumption
  const chargesConsumed = spell.chargeConsume
    ? Math.min(caster.arcaneCharge ?? 0, spell.chargeConsume)
    : 0;
  if (chargesConsumed > 0) {
    caster.arcaneCharge = Math.max(0, (caster.arcaneCharge ?? 0) - chargesConsumed);
    events.push({
      type: 'buff',
      unitId: caster.id,
      label: `-${chargesConsumed} Charge`,
      pos: { ...caster.pos },
    });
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
      syncCarriedPos(state, caster);
      events.push({ type: 'teleport', unitId: caster.id, from, to: { ...targetPos } });
      triggerTrapAt(state, caster, targetPos, events, 1);
      triggerPuddlesAtPos(state, caster, targetPos, events);
      continue;
    }

    if (eff.kind === 'invisibility' && eff.target === 'self') {
      caster.invisibleTurns = eff.duration;
      caster.lastSeenPos = { ...caster.pos };
      events.push({ type: 'buff', unitId: caster.id, label: `Invisible (${eff.duration}t)`, pos: { ...caster.pos } });
      continue;
    }

    if (eff.kind === 'arcane_charge') {
      const prev = caster.arcaneCharge ?? 0;
      let gain = eff.delta;
      if (eff.perTwoTargets) {
        const hitCount = areaUnits.filter((u) => u.team !== caster.team && u.alive).length;
        gain = Math.min(2, Math.max(1, Math.floor(hitCount / 2)));
      }
      caster.arcaneCharge = eff.fillToMax
        ? MAX_ARCANE_CHARGE
        : Math.max(0, Math.min(MAX_ARCANE_CHARGE, prev + gain));
      const actual = caster.arcaneCharge - prev;
      if (actual !== 0) {
        events.push({
          type: 'buff',
          unitId: caster.id,
          label: `${actual > 0 ? '+' : ''}${actual} Charge (${caster.arcaneCharge}/${MAX_ARCANE_CHARGE})`,
          pos: { ...caster.pos },
        });
      }
      continue;
    }

    if (eff.kind === 'carry') {
      if (caster.carriedUnitId) {
        const carried = state.units.find((u) => u.id === caster.carriedUnitId && u.alive);
        if (carried) {
          carried.carriedById = undefined;
          carried.pos = { ...targetPos };
          events.push({ type: 'buff', unitId: carried.id, label: 'Dropped', pos: { ...targetPos } });
        }
        caster.carriedUnitId = undefined;
      } else if (directTarget && !directTarget.carriedById) {
        if (directTarget.team === caster.team || (!isHeavyLocker(directTarget) && !directTarget.isBoss && !directTarget.immobile)) {
          caster.carriedUnitId = directTarget.id;
          directTarget.carriedById = caster.id;
          directTarget.pos = { ...caster.pos };
          events.push({ type: 'buff', unitId: directTarget.id, label: 'Carried!', pos: { ...caster.pos } });
        }
      }
      continue;
    }

    if (eff.kind === 'throw') {
      if (caster.carriedUnitId) {
        const carried = state.units.find((u) => u.id === caster.carriedUnitId && u.alive);
        caster.carriedUnitId = undefined;
        if (carried) {
          const from = { ...carried.pos };
          carried.carriedById = undefined;
          carried.pos = { ...targetPos };
          carried.thrownThisTurn = true;
          events.push({ type: 'teleport', unitId: carried.id, from, to: { ...targetPos } });
          if (carried.team !== caster.team) {
            const fallDmg = calcCollisionDamage(
              Math.max(1, Math.min(3, manhattan(caster.pos, targetPos))),
              caster.level,
              caster.pushDamageMult,
              hasStatus(carried, 'vulnerable'),
              caster.vulnerableExtraPct ?? 0,
            );
            const res = applyDamageToUnit(carried, fallDmg, 'collision', events);
            if (res.killed) {
              triggerPoisonContagionOnDeath(state, carried, events);
              handleUnitDeathEffects(state, carried, events, true);
            } else {
              checkBossThresholdTriggers(state, carried, events);
              maybeTriggerBossPhase2(state, carried, events);
            }
          } else if (eff.allyShield) {
            const amt = calcScaledShield(eff.allyShield, caster.level);
            carried.shield += amt;
            events.push({ type: 'shield', unitId: carried.id, amount: amt, pos: { ...targetPos } });
          }
          if (carried.alive) {
            triggerTrapAt(state, carried, targetPos, events, 1);
            triggerPuddlesAtPos(state, carried, targetPos, events);
          }
        }
      }
      continue;
    }

    if (eff.kind === 'detonate_trap') {
      const trap = state.zones.find(
        (z) => z.kind === 'trap' && z.ownerTeam === caster.team && z.cells.some((c) => samePos(c, targetPos)),
      );
      if (trap) {
        triggerTrapAt(state, caster, targetPos, events, 0, 0, eff.bonusChainPct ?? 0);
      }
      continue;
    }

    if (eff.kind === 'trigger_puddle') {
      const puddle = state.zones.find((z) => z.kind === 'puddle' && z.cells.some((c) => samePos(c, targetPos)));
      if (puddle) {
        for (const c of puddle.cells) {
          const u = getUnitAt(state, c);
          if (u && u.alive) {
            applyPuddleEffectsToUnit(state, puddle, u, events);
          }
        }
      }
      continue;
    }

    if (eff.kind === 'expand_puddles') {
      const touched = state.zones.filter(
        (z) => z.kind === 'puddle' && z.cells.some((c) => area.some((a) => samePos(a, c))),
      );
      for (const z of touched) {
        z.turnsLeft += 1;
        const existing = new Set(z.cells.map(posKey));
        const added: GridPos[] = [];
        for (const c of z.cells) {
          for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
            const np = { x: c.x + d.x, y: c.y + d.y };
            const k = posKey(np);
            if (!existing.has(k) && inBounds(np, state.width, state.height) && state.tiles[np.y][np.x] !== 'wall' && state.tiles[np.y][np.x] !== 'void') {
              existing.add(k);
              added.push(np);
            }
          }
        }
        z.cells.push(...added);
        events.push({ type: 'log', text: `${z.name} expands (+1t)!` });
      }
      continue;
    }

    if (eff.kind === 'ignite_puddles') {
      const touched = state.zones.filter(
        (z) => z.kind === 'puddle' && z.cells.some((c) => area.some((a) => samePos(a, c))),
      );
      for (const z of touched) {
        for (const c of z.cells) {
          const u = getUnitAt(state, c);
          if (u && u.alive && u.team !== caster.team) {
            const dmg = calcElementalDamage(eff.bonusDmg, getEffectiveElemPct(caster, 'fire'), getEffectiveRes(u, 'fire'), caster.damageBonusPct, hasStatus(u, 'vulnerable'));
            const r = applyDamageToUnit(u, dmg, 'fire', events, 'fire');
            if (r.killed) {
              releaseCarriedOnDeath(state, u);
              triggerPoisonContagionOnDeath(state, u, events);
              handleUnitDeathEffects(state, u, events, false);
            } else {
              checkBossThresholdTriggers(state, u, events);
              maybeTriggerBossPhase2(state, u, events);
            }
          }
        }
      }
      continue;
    }

    if (eff.kind === 'all_reactions') {
      triggerChemicalReaction(state, caster, 'fire', 'water', area, events);
      triggerChemicalReaction(state, caster, 'fire', 'light', area, events);
      triggerChemicalReaction(state, caster, 'water', 'light', area, events);
      continue;
    }

    if (eff.kind === 'push_to_puddle') {
      for (const u of areaUnits) {
        if (u.team === caster.team || !u.alive) continue;
        const dest = getPuddlePullTarget(state, targetPos, u.pos);
        if (dest && !samePos(u.pos, dest)) {
          applyForcedMove(state, caster, u, eff.tiles, true, events, { originPos: dest });
        }
      }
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

    if (eff.kind === 'recall') {
      if (directTarget && directTarget.isSummon && directTarget.ownerUnitId === caster.id && directTarget.alive) {
        const srcId = directTarget.sourceSpellId;
        directTarget.hp = 0;
        directTarget.alive = false;
        clearGrappleLink(state, directTarget);
        clearLinkStatus(state, directTarget.id);
        events.push({ type: 'death', unitId: directTarget.id, pos: { ...directTarget.pos } });
        if (srcId) {
          const rem = caster.cooldowns[srcId] ?? 0;
          const cdRefund = Math.floor(rem / 2);
          if (cdRefund > 0) {
            caster.cooldowns[srcId] = Math.max(0, rem - cdRefund);
            events.push({ type: 'buff', unitId: caster.id, label: `-${cdRefund}t CD`, pos: { ...caster.pos } });
          } else {
            const apRefund = Math.floor((SPELLS[srcId]?.apCost ?? 0) / 2);
            if (apRefund > 0) {
              caster.ap += apRefund;
              events.push({ type: 'buff', unitId: caster.id, label: `+${apRefund} AP`, pos: { ...caster.pos } });
            }
          }
        }
      }
      continue;
    }

    if (eff.kind === 'transpose') {
      if (directTarget && secondTargetPos) {
        const secondUnit = getUnitAt(state, secondTargetPos);
        if (secondUnit && isValidTransposeSecondTarget(caster, directTarget, secondUnit)) {
          const posA = { ...directTarget.pos };
          const posB = { ...secondUnit.pos };
          directTarget.pos = posB;
          secondUnit.pos = posA;
          syncCarriedPos(state, directTarget);
          syncCarriedPos(state, secondUnit);
          events.push({ type: 'teleport', unitId: directTarget.id, from: posA, to: posB });
          events.push({ type: 'teleport', unitId: secondUnit.id, from: posB, to: posA });
        }
      }
      continue;
    }

    if (eff.kind === 'leash') {
      if (directTarget && directTarget.alive) {
        for (const u of state.units) {
          u.statuses = u.statuses.filter((s) => !(s.kind === 'leashed' && s.sourceUnitId === caster.id));
        }
        addStatus(directTarget, 'leashed', 1, eff.duration, { sourceUnitId: caster.id });
        events.push({
          type: 'status',
          unitId: directTarget.id,
          label: statusLabel('leashed', 1),
          color: statusColor('leashed'),
          pos: { ...directTarget.pos },
        });
      }
      continue;
    }

    if (eff.kind === 'link') {
      if (directTarget && directTarget.alive && directTarget.isSummon && directTarget.ownerUnitId === caster.id) {
        for (const u of state.units) {
          u.statuses = u.statuses.filter((s) => !(s.kind === 'linked' && s.sourceUnitId === caster.id));
        }
        addStatus(caster, 'linked', 50, eff.duration, { sourceUnitId: caster.id, linkedUnitId: directTarget.id });
        addStatus(directTarget, 'linked', 50, eff.duration, { sourceUnitId: caster.id, linkedUnitId: caster.id });
        events.push({
          type: 'status',
          unitId: directTarget.id,
          label: statusLabel('linked', 50),
          color: statusColor('linked'),
          pos: { ...directTarget.pos },
        });
      }
      continue;
    }

    if (eff.kind === 'summon') {
      const owned = state.units.filter((u) => u.alive && u.isSummon && u.ownerUnitId === caster.id);
      // Max 1 per species: replacing an existing summon of the same summonKind first
      const sameSpeciesIdx = owned.findIndex((u) => u.summonKind === eff.summonKind);
      if (sameSpeciesIdx >= 0) {
        const prev = owned.splice(sameSpeciesIdx, 1)[0];
        prev.hp = 0;
        prev.alive = false;
        clearGrappleLink(state, prev);
        clearLinkStatus(state, prev.id);
        events.push({ type: 'death', unitId: prev.id, pos: { ...prev.pos } });
        events.push({ type: 'log', text: `${prev.name} is replaced.` });
      }
      while (owned.length >= eff.maxActive) {
        const oldest = owned.shift()!;
        oldest.hp = 0;
        oldest.alive = false;
        clearGrappleLink(state, oldest);
        clearLinkStatus(state, oldest.id);
        events.push({ type: 'death', unitId: oldest.id, pos: { ...oldest.pos } });
        events.push({ type: 'log', text: `${oldest.name} is replaced.` });
      }
      const sid = `summon_${eff.summonKind}_${nextSummonSeq++}`;
      const fixedElement = spell.element !== 'neutral' ? spell.element : null;
      const bestEl = fixedElement ?? getBestElement(caster, 'water');
      const scaledMaxHp = eff.maxHp + Math.round(caster.maxHp * 0.45);
      const summonElem = zeroElementStats();
      summonElem[bestEl] = eff.baseElemPct + getEffectiveElemPct(caster, bestEl);
      const summonRes = zeroElementStats();
      for (const el of ELEMENT_ORDER) {
        const baseR = eff.baseRes?.[el] ?? 0;
        const playerBonus = caster.team === 'player' ? 15 : 0;
        summonRes[el] = Math.min(PLAYER_RES_CAP, Math.max(baseR, getEffectiveRes(caster, el)) + playerBonus);
      }
      // Neutral summons adapt their spell elements to caster's bestElement; elemental summons stay fixed
      const summonRank = caster.spellRanks?.[spell.id] ?? 1;
      const customSpells: Record<string, Spell> = {};
      if (caster.team === 'player' && !fixedElement) {
        const elCol = ELEMENTS[bestEl].color;
        for (const spId of eff.spellIds) {
          const base = getScaledSpell(spId, summonRank);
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
        sourceSpellId: spell.id,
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
        tackle: (eff.baseTackle ?? 10) + Math.round(getEffectiveTackle(caster) * 0.5),
        flee: (eff.baseFlee ?? 10) + Math.round(getEffectiveFlee(caster) * 0.5),
        critChance: eff.critChance ?? 5,
        critMult: eff.critMult ?? 1.5,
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
        spellRanks: Object.fromEntries(eff.spellIds.map((id) => [id, summonRank])),
        customSpells: Object.keys(customSpells).length > 0 ? customSpells : undefined,
        cooldowns: {},
        castsThisTurn: {},
        castsPerTargetThisTurn: {},
        buffs: [],
        statuses: [],
        alive: true,
        preferredRange: eff.preferredRange,
        activeAura: eff.passiveAura
          ? {
              kind: eff.passiveAura.kind,
              radius: eff.passiveAura.radius,
              value: eff.passiveAura.value,
              turnsLeft: 99,
              passive: true,
            }
          : undefined,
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
        if (eff.zoneKind === 'puddle' && eff.element) {
          const reactedCells = new Set<string>();
          const reactionsToRun: { elA: ElementId; elB: ElementId; cells: GridPos[] }[] = [];
          for (const existing of state.zones) {
            if (existing.kind !== 'puddle' || !existing.element || existing.element === eff.element) continue;
            const overlap = zoneCells.filter((c) => existing.cells.some((ec) => samePos(ec, c)));
            if (overlap.length > 0) {
              reactionsToRun.push({ elA: existing.element, elB: eff.element, cells: overlap });
              existing.cells = existing.cells.filter((ec) => !overlap.some((oc) => samePos(oc, ec)));
              for (const oc of overlap) reactedCells.add(posKey(oc));
            }
          }
          state.zones = state.zones.filter((z) => z.kind !== 'puddle' || z.cells.length > 0);
          for (const rx of reactionsToRun) {
            triggerChemicalReaction(state, caster, rx.elA, rx.elB, rx.cells, events);
            if (eff.doubleReaction) {
              triggerChemicalReaction(state, caster, rx.elA, rx.elB, rx.cells, events);
            }
          }
          const remainingCells = zoneCells.filter((c) => !reactedCells.has(posKey(c)));
          if (remainingCells.length > 0) {
            const puddle: GroundZone = {
              id: `zone_${nextZoneSeq++}`,
              kind: 'puddle',
              name: eff.name,
              ownerId: caster.id,
              ownerTeam: caster.team,
              color: eff.color,
              cells: remainingCells,
              turnsLeft: eff.duration,
              effects: eff.effects,
              element: eff.element,
              allyEffects: eff.allyEffects,
              enemyEffects: eff.enemyEffects,
            };
            state.zones.push(puddle);
            events.push({ type: 'zone_place', zoneKind: 'puddle', name: eff.name, pos: { ...targetPos } });
          }
          continue;
        }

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
          chainBonusPct: eff.chainBonusPct,
        };
        state.zones.push(zone);
        events.push({ type: 'zone_place', zoneKind: eff.zoneKind, name: eff.name, pos: { ...targetPos } });
      }
      continue;
    }

    if (eff.kind === 'activate_aura') {
      caster.activeAura = {
        kind: eff.auraKind,
        radius: eff.radius,
        value: eff.value,
        turnsLeft: eff.duration,
      };
      const auraName =
        eff.auraKind === 'protection'
          ? 'Protection Aura'
          : eff.auraKind === 'dread'
            ? 'Dread Aura'
            : 'Sanctuary Aura';
      events.push({ type: 'buff', unitId: caster.id, label: `${auraName} (${eff.duration}t)`, pos: { ...caster.pos } });
      continue;
    }

    if (eff.kind === 'shield' && eff.target === 'self') {
      const missingRatio = Math.max(0, Math.min(1, (1 - caster.hp / Math.max(1, caster.maxHp)) / 0.75));
      const missingBonus = eff.bonusPerMissingHpPct ? Math.round(eff.bonusPerMissingHpPct * missingRatio) : 0;
      const chargeBonus =
        (eff.bonusPerCharge ? eff.bonusPerCharge * (caster.arcaneCharge ?? 0) : 0) +
        (spell.chargeShieldPerStack ? spell.chargeShieldPerStack * chargesConsumed : 0);
      const enemiesHit = eff.bonusPerEnemyHit
        ? areaUnits.filter((u) => u.alive && u.team !== caster.team).length
        : 0;
      const enemyHitBonus = eff.bonusPerEnemyHit ? enemiesHit * eff.bonusPerEnemyHit : 0;
      const amt = calcScaledShield(eff.amount + missingBonus + chargeBonus + enemyHitBonus, caster.level);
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
        let baseAmt = eff.amount + (spell.chargeDmgPerStack ? spell.chargeDmgPerStack * chargesConsumed : 0);
        if (eff.bonusDmgIfThrownThisTurn && target.thrownThisTurn) {
          baseAmt += eff.bonusDmgIfThrownThisTurn;
        }
        if (eff.bonusDmgIfCarrying && caster.carriedUnitId) {
          baseAmt += eff.bonusDmgIfCarrying;
        }
        if (eff.bonusDmgIfTaunted && hasStatus(target, 'taunt')) {
          baseAmt += eff.bonusDmgIfTaunted;
        }
        if (eff.bonusDmgBelowHpPct && target.hp / Math.max(1, target.maxHp) < eff.bonusDmgBelowHpPct.pct) {
          baseAmt = Math.round(baseAmt * (1 + eff.bonusDmgBelowHpPct.bonusPct / 100));
        }
        if (eff.bonusDmgPerDebuffPct && target.statuses.length > 0) {
          baseAmt = Math.round(baseAmt * (1 + (eff.bonusDmgPerDebuffPct * target.statuses.length) / 100));
        }
        if (eff.bonusBackstabPct && isBackstab(caster, target)) {
          baseAmt = Math.round(baseAmt * (1 + eff.bonusBackstabPct / 100));
        }
        const elemPct = getEffectiveElemPct(caster, eff.element) + getAuraElemBonus(state, caster);
        const effRes = getEffectiveRes(target, eff.element);
        const critInfo = evaluateCrit(caster, target, spell, ambushCrit);
        if (critInfo.consumedMark) {
          target.statuses = target.statuses.filter((s) => s.kind !== 'marked');
        }
        const linkStatus = target.statuses.find((s) => s.kind === 'linked' && s.turnsLeft > 0 && s.linkedUnitId);
        const linkPartner = linkStatus
          ? state.units.find((u) => u.id === linkStatus.linkedUnitId && u.alive && u.id !== target.id)
          : undefined;
        let res: { hpLost: number; killed: boolean };
        if (linkPartner) {
          // Split raw pre-resistance damage 50/50 before each unit applies its own res, fortify, and shield
          const rawPreRes = baseAmt * (1 + Math.max(0, elemPct) / 100) * (1 + getEffectiveDamageBonusPct(caster));
          const primaryRaw = Math.ceil(rawPreRes / 2);
          const partnerRaw = Math.floor(rawPreRes / 2);
          const pDmg = effRes >= 100 ? 0 : Math.max(1, Math.round(
            calcElementalDamage(primaryRaw, 0, effRes, 0, hasStatus(target, 'vulnerable'), caster.vulnerableExtraPct ?? 0, hasStatus(target, 'fortify')) *
              critInfo.mult *
              getAuraDamageDealtMult(state, caster) *
              getAuraDamageTakenMult(state, target),
          ));
          const partnerRes = getEffectiveRes(linkPartner, eff.element);
          const sDmg = partnerRes >= 100 ? 0 : Math.max(1, Math.round(
            calcElementalDamage(partnerRaw, 0, partnerRes, 0, hasStatus(linkPartner, 'vulnerable'), caster.vulnerableExtraPct ?? 0, hasStatus(linkPartner, 'fortify')) *
              critInfo.mult *
              getAuraDamageDealtMult(state, caster) *
              getAuraDamageTakenMult(state, linkPartner),
          ));
          res = applyDamageToUnit(target, pDmg, eff.element, events, eff.element, caster, critInfo.isCrit);
          const sRes = applyDamageToUnit(linkPartner, sDmg, eff.element, events, eff.element, caster, false);
          if (sRes.killed) {
            releaseCarriedOnDeath(state, linkPartner);
            triggerPoisonContagionOnDeath(state, linkPartner, events);
            handleUnitDeathEffects(state, linkPartner, events, false);
          }
        } else {
          const rawDmg = calcElementalDamage(
            baseAmt,
            elemPct,
            effRes,
            getEffectiveDamageBonusPct(caster),
            hasStatus(target, 'vulnerable'),
            caster.vulnerableExtraPct ?? 0,
            hasStatus(target, 'fortify'),
          );
          const auraMult = getAuraDamageDealtMult(state, caster) * getAuraDamageTakenMult(state, target);
          const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(rawDmg * critInfo.mult * auraMult));
          res = applyDamageToUnit(target, dmg, eff.element, events, eff.element, caster, critInfo.isCrit);
        }
        const totalLifesteal =
          caster.lifestealPct +
          (hasEliteMod(caster, 'vampiric') ? 0.3 : 0) +
          (eff.lifestealPct ?? 0) +
          (spell.chargeLifestealPerStack ? spell.chargeLifestealPerStack * chargesConsumed : 0);
        if (totalLifesteal > 0 && res.hpLost > 0 && caster.hp < caster.maxHp) {
          const heal = Math.min(caster.maxHp - caster.hp, Math.max(1, Math.round(res.hpLost * totalLifesteal)));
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
          releaseCarriedOnDeath(state, target);
          triggerPoisonContagionOnDeath(state, target, events);
          handleUnitDeathEffects(state, target, events, false);
          if (caster.apOnKill > 0) {
            caster.ap += caster.apOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${caster.apOnKill} AP`, pos: { ...caster.pos } });
          }
          if (spell.refundApOnKill) {
            caster.ap += spell.refundApOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${spell.refundApOnKill} AP (Kill)`, pos: { ...caster.pos } });
          }
          if (spell.cdReduceOnCritKill && critInfo.isCrit) {
            caster.cooldowns[spell.id] = Math.max(0, (caster.cooldowns[spell.id] ?? 0) - spell.cdReduceOnCritKill);
          }
          if (spell.refundChargeOnKill) {
            caster.arcaneCharge = Math.min(MAX_ARCANE_CHARGE, (caster.arcaneCharge ?? 0) + spell.refundChargeOnKill);
          }
          if (spell.critMultOnKill) {
            caster.critMult = (caster.critMult ?? 1.5) + spell.critMultOnKill;
            events.push({ type: 'buff', unitId: caster.id, label: `+${Math.round(spell.critMultOnKill * 100)}% Crit Dmg`, pos: { ...caster.pos } });
          }
        } else {
          tryPhaseStep(state, target, events);
          checkBossThresholdTriggers(state, target, events);
          maybeTriggerBossPhase2(state, target, events);
        }
      } else if (eff.kind === 'tick_poisons') {
        if (isAlly) continue;
        for (const s of target.statuses.slice()) {
          if (s.kind !== 'poison' || !target.alive) continue;
          const effRes = s.element ? getEffectiveRes(target, s.element) : 0;
          const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(s.value * Math.max(0, 1 - effRes / 100)));
          const res = applyDamageToUnit(target, dmg, 'poison', events, s.element);
          if (res.killed) {
            releaseCarriedOnDeath(state, target);
            triggerPoisonContagionOnDeath(state, target, events);
            handleUnitDeathEffects(state, target, events, false);
          }
          if (eff.consumeTurn !== false) s.turnsLeft -= 1;
        }
        target.statuses = target.statuses.filter((s) => s.kind !== 'poison' || s.turnsLeft > 0);
      } else if (eff.kind === 'spread_poisons') {
        if (isAlly) continue;
        const poisons = target.statuses.filter((s) => s.kind === 'poison' && s.turnsLeft > 0);
        if (poisons.length > 0) {
          for (const other of state.units) {
            if (!other.alive || other.team === caster.team || other.id === target.id) continue;
            if (manhattan(target.pos, other.pos) <= eff.radius) {
              for (const p of poisons) {
                addStatus(other, 'poison', p.value, p.turnsLeft + (eff.bonusDuration ?? 0), {
                  element: p.element,
                  escalating: p.escalating,
                  turnsActive: p.turnsActive,
                });
              }
              events.push({ type: 'status', unitId: other.id, label: 'Poison Spread!', color: statusColor('poison'), pos: { ...other.pos } });
            }
          }
        }
      } else if (eff.kind === 'charge') {
        if (isAlly) continue;
        const landing = getChargeLandingPos(caster.pos, target.pos);
        if (landing && inBounds(landing, state.width, state.height) && isWalkableTile(state.tiles[landing.y][landing.x])) {
          const from = { ...caster.pos };
          caster.pos = { ...landing };
          syncCarriedPos(state, caster);
          events.push({ type: 'teleport', unitId: caster.id, from, to: { ...landing } });
          triggerTrapAt(state, caster, landing, events, 1);
          triggerPuddlesAtPos(state, caster, landing, events);
        }
        if (target.alive && caster.alive) {
          const effRes = getEffectiveRes(target, eff.element);
          const rawDmg = calcElementalDamage(
            eff.damageAmount,
            getEffectiveElemPct(caster, eff.element),
            effRes,
            getEffectiveDamageBonusPct(caster),
            hasStatus(target, 'vulnerable'),
            caster.vulnerableExtraPct ?? 0,
          );
          const auraMult = getAuraDamageDealtMult(state, caster) * getAuraDamageTakenMult(state, target);
          const dmg = effRes >= 100 ? 0 : Math.max(1, Math.round(rawDmg * auraMult));
          const res = applyDamageToUnit(target, dmg, eff.element, events, eff.element);
          if (res.killed) {
            releaseCarriedOnDeath(state, target);
            triggerPoisonContagionOnDeath(state, target, events);
            handleUnitDeathEffects(state, target, events, false);
          } else {
            checkBossThresholdTriggers(state, target, events);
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
        syncCarriedPos(state, caster);
        syncCarriedPos(state, target);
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
        syncCarriedPos(state, caster);
        events.push({ type: 'teleport', unitId: caster.id, from, to: { ...behind } });
        if (eff.grappleDuration && eff.grappleDuration > 0) {
          addStatus(caster, 'grappled', 1, eff.grappleDuration, { linkedUnitId: target.id, apHalved: true });
          addStatus(target, 'grappled', 1, eff.grappleDuration, { linkedUnitId: caster.id, apHalved: false });
          caster.mp = 0;
          target.mp = 0;
          events.push({ type: 'status', unitId: caster.id, label: 'Grappled', color: statusColor('grappled'), pos: { ...caster.pos } });
          events.push({ type: 'status', unitId: target.id, label: 'Grappled', color: statusColor('grappled'), pos: { ...target.pos } });
        }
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
        if (eff.excludeSelf && target.id === caster.id) continue;
        const chargeBonus =
          (eff.bonusPerCharge ? eff.bonusPerCharge * (caster.arcaneCharge ?? 0) : 0) +
          (spell.chargeShieldPerStack ? spell.chargeShieldPerStack * chargesConsumed : 0);
        const amt = calcScaledShield(eff.amount + chargeBonus, caster.level);
        addShieldToUnit(target, amt, eff.duration);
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
        if (eff.excludeSelf && target.id === caster.id) continue;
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
        if (eff.target === 'non_summon_ally' && (!isAlly || target.isSummon)) continue;
        if (eff.target === 'self' && target.id !== caster.id) continue;
        if (eff.excludeSelf && target.id === caster.id) continue;

        if (eff.status === 'ap_drain' || eff.status === 'mp_drain') {
          const stat = eff.status === 'ap_drain' ? 'ap' : 'mp';
          const removed = rollResourceDrain(
            eff.value,
            Math.max(0, getEffectiveGuile(caster) - getAuraGuilePenalty(state, caster)),
            Math.max(0, getEffectiveGuile(target) - getAuraGuilePenalty(state, target)),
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
          ...(eff.status === 'poison' && eff.escalating ? { escalating: true, turnsActive: eff.initialTurnsActive ?? 0 } : {}),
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
        const useCenter =
          (eff.kind === 'push' && eff.pushFromCenter) ||
          (eff.kind === 'pull' && eff.pullToCenter);
        applyForcedMove(state, caster, target, steps, eff.kind === 'pull', events, {
          allowDiagonal: eff.kind === 'push' && Boolean(eff.diagonalTiles),
          originPos: useCenter ? targetPos : undefined,
        });
      }
    }
  }

  appendEventsToLogGroups(state, events);
  checkBattleEnd(state);
  return { ok: true, events };
}
