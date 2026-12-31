import { BOSS_MECHANICS } from '../data/bossMechanics.ts';
import type {
  CombatEvent,
  CombatState,
  CombatUnit,
  ElementId,
  EliteModifierId,
  GridPos,
} from '../types.ts';
import { getAoECells, isWalkableTile } from './grid.ts';
import { CARDINAL_DIRS, inBounds, manhattan, samePos } from './iso.ts';
import { zeroElementStats } from '../types.ts';

let nextExplosionSeq = 1;
let nextAddSeq = 1;

export function hasEliteMod(unit: CombatUnit, mod: EliteModifierId): boolean {
  return Boolean(unit.eliteModifiers?.includes(mod));
}

export function isImmuneToDisplacement(unit: CombatUnit): boolean {
  return Boolean(unit.immobile) || hasEliteMod(unit, 'juggernaut');
}

export function findEmptyWalkableTileNear(
  state: CombatState,
  origin: GridPos,
  minDist: number,
  maxDist: number,
): GridPos | null {
  const candidates: GridPos[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const p = { x, y };
      const d = manhattan(origin, p);
      if (d < minDist || d > maxDist) continue;
      if (!isWalkableTile(state.tiles[y][x])) continue;
      if (state.units.some((u) => u.alive && samePos(u.pos, p))) continue;
      candidates.push(p);
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => Math.abs(manhattan(origin, a) - minDist) - Math.abs(manhattan(origin, b) - minDist));
  return candidates[0];
}

export function spawnBossAdd(
  state: CombatState,
  boss: CombatUnit,
  addKind: 'link_minion' | 'soul_totem' | 'blood_tether',
  pos: GridPos,
  events: CombatEvent[],
): CombatUnit {
  const isTotem = addKind === 'soul_totem';
  const hpMult = isTotem ? 0.16 : 0.22;
  const maxHp = Math.max(24, Math.round(boss.maxHp * hpMult));
  const id = `boss_add_${addKind}_${nextAddSeq++}`;
  const name =
    addKind === 'link_minion'
      ? 'Link Minion'
      : addKind === 'soul_totem'
        ? 'Soul Totem'
        : 'Tethered Acolyte';

  const unit: CombatUnit = {
    id,
    name,
    team: 'enemy',
    level: boss.level,
    enemyKind: isTotem ? 'shaman' : 'wooling',
    biomeId: boss.biomeId,
    element: boss.element,
    bossAddKind: addKind,
    immobile: isTotem,
    color: addKind === 'link_minion' ? '#f59e0b' : addKind === 'soul_totem' ? '#38bdf8' : '#ef4444',
    accentColor: '#fef08a',
    pos: { ...pos },
    hp: maxHp,
    maxHp,
    shield: 0,
    ap: isTotem ? 1 : 6,
    maxAp: isTotem ? 1 : 6,
    mp: isTotem ? 0 : 3,
    maxMp: isTotem ? 0 : 3,
    elem: { ...zeroElementStats(), [boss.element ?? 'dark']: 10 + boss.level * 5 },
    res: zeroElementStats(),
    guile: 5,
    initiative: Math.max(1, boss.initiative - 1),
    rangeBonus: 0,
    lifestealPct: 0,
    healBonusPct: 0,
    damageBonusPct: 0,
    pushDamageMult: 1,
    roundStartHeal: 0,
    apOnKill: 0,
    spellIds: isTotem ? [] : ['enemy_headbutt'],
    cooldowns: {},
    castsThisTurn: {},
    buffs: [],
    statuses: [],
    alive: true,
    xpReward: 15,
    goldReward: 8,
    preferredRange: 'melee',
  };

  state.units.push(unit);
  const idx = state.turnOrder.indexOf(boss.id);
  if (!isTotem && idx >= 0) {
    state.turnOrder.splice(idx + 1, 0, id);
    if (idx < state.activeIndex) state.activeIndex += 1;
  } else if (!isTotem) {
    state.turnOrder.push(id);
  }
  events.push({ type: 'buff', unitId: id, label: name, pos: { ...pos } });
  return unit;
}

export function spawnBroodmotherFodder(
  state: CombatState,
  parent: CombatUnit,
  events: CombatEvent[],
): void {
  const maxHp = Math.max(16, Math.round(parent.maxHp * 0.3));
  const spots: GridPos[] = [];
  for (const d of CARDINAL_DIRS) {
    const p = { x: parent.pos.x + d.x, y: parent.pos.y + d.y };
    if (!inBounds(p, state.width, state.height)) continue;
    if (!isWalkableTile(state.tiles[p.y][p.x])) continue;
    if (state.units.some((u) => u.alive && samePos(u.pos, p))) continue;
    spots.push(p);
    if (spots.length >= 2) break;
  }
  const insertAt = state.turnOrder.indexOf(parent.id);
  for (const pos of spots) {
    const id = `fodder_${nextAddSeq++}`;
    const fodder: CombatUnit = {
      id,
      name: `${parent.biomeId ? 'Biome' : 'Wild'} Spawnling`,
      team: 'enemy',
      level: parent.level,
      enemyKind: 'wooling',
      biomeId: parent.biomeId,
      element: parent.element,
      color: parent.color,
      accentColor: parent.accentColor,
      pos: { ...pos },
      hp: maxHp,
      maxHp,
      shield: 0,
      ap: 6,
      maxAp: 6,
      mp: 3,
      maxMp: 3,
      elem: { ...zeroElementStats(), [parent.element ?? 'earth']: Math.round((parent.elem[parent.element ?? 'earth'] ?? 10) * 0.6) },
      res: zeroElementStats(),
      guile: 2,
      initiative: Math.max(1, parent.initiative - 10),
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
      xpReward: 10,
      goldReward: 5,
      preferredRange: 'melee',
    };
    state.units.push(fodder);
    if (insertAt >= 0) {
      state.turnOrder.splice(insertAt + 1, 0, id);
      if (insertAt < state.activeIndex) state.activeIndex += 1;
    } else {
      state.turnOrder.push(id);
    }
    events.push({ type: 'buff', unitId: id, label: 'Spawned!', pos: { ...pos } });
  }
}

export function initBossMechanicAtCombatStart(state: CombatState, events: CombatEvent[]): void {
  const boss = state.units.find((u) => u.alive && u.isBoss && u.bossMechanic);
  if (!boss || !boss.bossMechanic) return;
  const m = boss.bossMechanic;
  if (m.id === 'glyph_conduit') {
    const p = findEmptyWalkableTileNear(state, boss.pos, 2, 4);
    if (p) m.conduitPos = p;
  } else if (m.id === 'sacrificial_link') {
    const p = findEmptyWalkableTileNear(state, boss.pos, 1, 3);
    if (p) spawnBossAdd(state, boss, 'link_minion', p, events);
  } else if (m.id === 'collision_crack') {
    const p = findEmptyWalkableTileNear(state, boss.pos, 2, 4);
    if (p) m.unstableRunePos = p;
  } else if (m.id === 'range_ward') {
    m.rangeWardPhase = 'close';
  }
  events.push({
    type: 'boss_phase',
    unitId: boss.id,
    label: `🛡️ ${BOSS_MECHANICS[m.id].name}`,
    pos: { ...boss.pos },
  });
}

export function breakBossInvulnerability(
  boss: CombatUnit,
  reason: string,
  events: CombatEvent[],
): void {
  const m = boss.bossMechanic;
  if (!m || !m.invulnerable) return;
  m.invulnerable = false;
  m.vulnerableTurnsLeft = BOSS_MECHANICS[m.id].vulnerableTurns;
  m.elementsHitThisRound = [];
  m.crackCount = 0;
  m.conduitPos = undefined;
  m.unstableRunePos = undefined;
  events.push({
    type: 'boss_phase',
    unitId: boss.id,
    label: `🔓 VULNERABLE! (${reason})`,
    pos: { ...boss.pos },
  });
  events.push({
    type: 'log',
    text: `🔓 ${boss.name}'s invulnerability breaks (${reason})!`,
  });
}

export function checkBossMechanicTileTrigger(
  _state: CombatState,
  boss: CombatUnit,
  events: CombatEvent[],
): void {
  const m = boss.bossMechanic;
  if (!m || !m.invulnerable) return;
  if (m.id === 'glyph_conduit' && m.conduitPos && samePos(boss.pos, m.conduitPos)) {
    breakBossInvulnerability(boss, 'Conduit activated', events);
  } else if (m.id === 'collision_crack' && m.unstableRunePos && samePos(boss.pos, m.unstableRunePos)) {
    breakBossInvulnerability(boss, 'Unstable Rune', events);
  }
}

export function checkBossAddDeathMechanic(
  state: CombatState,
  deadUnit: CombatUnit,
  events: CombatEvent[],
): void {
  if (!deadUnit.bossAddKind) return;
  const boss = state.units.find((u) => u.alive && u.isBoss && u.bossMechanic);
  if (!boss || !boss.bossMechanic || !boss.bossMechanic.invulnerable) return;
  const m = boss.bossMechanic;

  if (deadUnit.bossAddKind === 'link_minion' && m.id === 'sacrificial_link') {
    if (manhattan(deadUnit.pos, boss.pos) <= 2) {
      breakBossInvulnerability(boss, 'Sacrificial Link severed', events);
    } else {
      const p = findEmptyWalkableTileNear(state, boss.pos, 1, 3);
      if (p) spawnBossAdd(state, boss, 'link_minion', p, events);
      events.push({
        type: 'log',
        text: `Link Minion died too far from ${boss.name}! Another spawns nearby.`,
      });
    }
  } else if (deadUnit.bossAddKind === 'soul_totem' && m.id === 'soul_totems') {
    const aliveTotems = state.units.filter((u) => u.alive && u.bossAddKind === 'soul_totem');
    if (aliveTotems.length === 0) {
      breakBossInvulnerability(boss, 'All Soul Totems destroyed', events);
    }
  } else if (deadUnit.bossAddKind === 'blood_tether' && m.id === 'blood_tether') {
    const aliveTethers = state.units.filter((u) => u.alive && u.bossAddKind === 'blood_tether');
    if (aliveTethers.length === 0) {
      breakBossInvulnerability(boss, 'Blood Tether broken', events);
    }
  }
}

export function checkBossThresholdTriggers(
  state: CombatState,
  boss: CombatUnit,
  events: CombatEvent[],
): void {
  const m = boss.bossMechanic;
  if (!m || m.kind !== 'threshold' || !boss.alive) return;
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  for (const threshold of [0.66, 0.33]) {
    if (ratio > threshold || m.triggeredThresholds.includes(threshold)) continue;
    m.triggeredThresholds.push(threshold);
    m.invulnerable = true;

    if (m.id === 'soul_totems') {
      const count = state.difficulty === 'nightmare' ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const p = findEmptyWalkableTileNear(state, boss.pos, 2, 5);
        if (p) spawnBossAdd(state, boss, 'soul_totem', p, events);
      }
      events.push({
        type: 'boss_phase',
        unitId: boss.id,
        label: '🛡️ Soul Totems!',
        pos: { ...boss.pos },
      });
    } else if (m.id === 'crystalline_shell') {
      m.shellHitsLeft = m.shellHitsMax ?? 6;
      events.push({
        type: 'boss_phase',
        unitId: boss.id,
        label: `🛡️ Crystalline Shell (${m.shellHitsLeft} hits)`,
        pos: { ...boss.pos },
      });
    } else if (m.id === 'blood_tether') {
      for (let i = 0; i < 2; i++) {
        const p = findEmptyWalkableTileNear(state, boss.pos, 2, 4);
        if (p) spawnBossAdd(state, boss, 'blood_tether', p, events);
      }
      events.push({
        type: 'boss_phase',
        unitId: boss.id,
        label: '🛡️ Blood Tether!',
        pos: { ...boss.pos },
      });
    }
  }
}

function resetBossPuzzleMechanic(
  state: CombatState,
  boss: CombatUnit,
  m: NonNullable<CombatUnit['bossMechanic']>,
  events: CombatEvent[],
): void {
  m.invulnerable = true;
  m.elementsHitThisRound = [];
  m.crackCount = 0;
  if (m.id === 'glyph_conduit') {
    m.conduitPos = findEmptyWalkableTileNear(state, boss.pos, 2, 4) ?? undefined;
  } else if (m.id === 'sacrificial_link') {
    const hasMinion = state.units.some((u) => u.alive && u.bossAddKind === 'link_minion');
    const p = !hasMinion ? findEmptyWalkableTileNear(state, boss.pos, 1, 3) : null;
    if (p) spawnBossAdd(state, boss, 'link_minion', p, events);
  } else if (m.id === 'collision_crack') {
    m.unstableRunePos = findEmptyWalkableTileNear(state, boss.pos, 2, 4) ?? undefined;
  } else if (m.id === 'range_ward') {
    m.rangeWardPhase = m.rangeWardPhase === 'close' ? 'far' : 'close';
  }
  events.push({
    type: 'boss_phase',
    unitId: boss.id,
    label: `🔒 ${BOSS_MECHANICS[m.id].name} resets!`,
    pos: { ...boss.pos },
  });
}

export function onBossTurnStartMechanic(
  state: CombatState,
  boss: CombatUnit,
  events: CombatEvent[],
): void {
  const m = boss.bossMechanic;
  if (!m) return;
  if (m.invulnerable && m.id === 'soul_totems' && !state.units.some((u) => u.alive && u.bossAddKind === 'soul_totem')) {
    breakBossInvulnerability(boss, 'All Soul Totems destroyed', events);
  } else if (m.invulnerable && m.id === 'blood_tether' && !state.units.some((u) => u.alive && u.bossAddKind === 'blood_tether')) {
    breakBossInvulnerability(boss, 'Blood Tether broken', events);
  }
  if (m.id === 'blood_tether' && state.units.some((u) => u.alive && u.bossAddKind === 'blood_tether')) {
    boss.ap = Math.max(1, boss.ap - 1);
  }
  if (m.kind !== 'puzzle') return;

  if (!m.invulnerable) {
    m.vulnerableTurnsLeft -= 1;
    if (m.vulnerableTurnsLeft <= 0) resetBossPuzzleMechanic(state, boss, m, events);
  } else if (m.id === 'range_ward') {
    m.rangeWardPhase = m.rangeWardPhase === 'close' ? 'far' : 'close';
  }
}

function handleShellHitUnlock(
  boss: CombatUnit,
  m: NonNullable<CombatUnit['bossMechanic']>,
  events: CombatEvent[],
): void {
  if ((m.shellHitsLeft ?? 0) <= 0) return;
  m.shellHitsLeft = Math.max(0, (m.shellHitsLeft ?? 0) - 1);
  if (m.shellHitsLeft <= 0) breakBossInvulnerability(boss, 'Shell shattered', events);
}

function handleCollisionCrackHit(
  boss: CombatUnit,
  m: NonNullable<CombatUnit['bossMechanic']>,
  damageType: ElementId | 'collision' | 'poison',
  events: CombatEvent[],
): void {
  if (damageType === 'collision') {
    breakBossInvulnerability(boss, 'Collision impact', events);
    return;
  }
  if (damageType !== 'poison') return;
  m.crackCount = (m.crackCount ?? 0) + 1;
  if (m.crackCount >= 2) breakBossInvulnerability(boss, 'Shell cracked', events);
}

export function onBossHitUnlockCheck(
  boss: CombatUnit,
  attacker: CombatUnit | undefined,
  damageType: ElementId | 'collision' | 'poison',
  events: CombatEvent[],
): void {
  const m = boss.bossMechanic;
  if (!m || !m.invulnerable) return;

  if (m.id === 'crystalline_shell') {
    handleShellHitUnlock(boss, m, events);
    return;
  }
  if (m.id === 'elemental_resonance') {
    const key = damageType === 'collision' || damageType === 'poison' ? `indirect_${damageType}` : damageType;
    const set = (m.elementsHitThisRound ??= []);
    if (!set.includes(key)) set.push(key);
    if (set.length >= 2) breakBossInvulnerability(boss, 'Elemental Resonance', events);
    return;
  }
  if (m.id === 'range_ward' && attacker) {
    const dist = manhattan(attacker.pos, boss.pos);
    const ok = m.rangeWardPhase === 'close' ? dist >= 4 : dist <= 2;
    if (ok) breakBossInvulnerability(boss, `Ward pierced at range ${dist}`, events);
    return;
  }
  if (m.id === 'collision_crack') {
    handleCollisionCrackHit(boss, m, damageType, events);
  }
}

export function queueVolatileExplosion(
  state: CombatState,
  unit: CombatUnit,
  instant: boolean,
  applyBlast: (cells: GridPos[], dmg: number, el: ElementId, label: string) => void,
): void {
  const cells = getAoECells(unit.pos, unit.pos, 'cross1', state.width, state.height);
  const el: ElementId = unit.element ?? 'fire';
  const dmg = Math.max(14, Math.round(unit.maxHp * 0.25));
  if (instant) {
    applyBlast(cells, dmg, el, `${unit.name} explodes!`);
    return;
  }
  state.pendingExplosions ??= [];
  state.pendingExplosions.push({
    id: `exp_${nextExplosionSeq++}`,
    pos: { ...unit.pos },
    cells,
    damage: dmg,
    element: el,
    turnsLeft: 1,
    sourceName: unit.name,
  });
}

export function tryPhaseStep(
  state: CombatState,
  unit: CombatUnit,
  events: CombatEvent[],
): void {
  if (!unit.alive || !hasEliteMod(unit, 'phase_step')) return;
  if (unit.phaseStepUsedRound === state.round) return;
  const dest = findEmptyWalkableTileNear(state, unit.pos, 2, 2);
  if (!dest) return;
  unit.phaseStepUsedRound = state.round;
  const from = { ...unit.pos };
  unit.pos = dest;
  events.push({ type: 'teleport', unitId: unit.id, from, to: dest });
}
