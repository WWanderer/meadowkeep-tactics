import { buffLabel } from '../engine/combat.ts';
import {
  type AoEShape,
  type BuffStat,
  type CritCondition,
  type ElementId,
  ELEMENTS,
  type Spell,
  type SpellEffect,
  type StatusKind,
  type ZoneEffect,
} from '../types.ts';

export interface EffectLine {
  icon: string;
  html: string;
  aoeLabel?: string;
  subLines?: string[];
  kind: 'cost' | 'effect' | 'trigger';
}

function assertNever(x: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(x)}`);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function stripDigits(s: string): string {
  return s.replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
}

export function formatAoELabel(aoe: AoEShape): string {
  if (aoe === 'cross1') return 'Cross (1)';
  if (aoe === 'cross2') return 'Cross (2)';
  if (aoe === 'circle1') return 'Circle (1)';
  if (aoe === 'circle2') return 'Circle (2)';
  if (aoe === 'line2') return 'Line (2)';
  if (aoe === 'ring1') return 'Ring (1)';
  if (aoe === 'staff') return 'Staff (3)';
  if (aoe === 'hammer') return 'Hammer (4)';
  if (aoe === 'cone') return 'Cone (4)';
  return 'Single';
}

export function formatStatusEffectText(status: StatusKind, value: number, element?: ElementId): string {
  if (status === 'poison') {
    const elTxt = element ? `${ELEMENTS[element].icon}${ELEMENTS[element].name} ` : '';
    return `${elTxt}Poison (${value}/t, mitigated by Res%)`;
  }
  if (status === 'vulnerable') return `Vulnerable (+${value}% post-res & collision dmg)`;
  if (status === 'fortify') return `Fortify (-${value}% final dmg taken)`;
  if (status === 'leashed') return 'Leashed (prioritized by owner summons)';
  if (status === 'linked') return 'Linked (splits raw damage 50/50)';
  if (status === 'ap_drain') return `-${value} AP (Guile contested)`;
  if (status === 'mp_drain') return `-${value} MP (Guile contested)`;
  if (status === 'taunt') return 'Taunted (enemies prioritize caster)';
  if (status === 'grappled') return 'Grappled (0 MP, push-immune)';
  if (status === 'overclock_explode') return `Explodes after turn (${value} adaptive dmg, Circle 2, friendly fire)`;
  if (status === 'marked') return `Marked (+${value}% crit dmg & enables guaranteed crit)`;
  if (status === 'push_immune') return 'Immune to push and pull';
  if (status === 'spell_parry') return 'Next hit received grants +1 Arcane Charge';
  if (status === 'undying') return 'Undying (lethal damage clamps HP to 1)';
  return assertNever(status);
}

function buffStatName(stat: BuffStat): string {
  if (stat === 'ap') return 'AP';
  if (stat === 'mp') return 'MP';
  if (stat === 'guile') return 'Guile';
  if (stat === 'tackle') return 'Tackle';
  if (stat === 'flee') return 'Flee';
  if (stat === 'range') return 'Range';
  if (stat === 'all_elem') return 'all elemental damage';
  if (stat === 'all_res') return 'all resistances';
  if (stat === 'crit_chance') return 'critical chance';
  if (stat === 'crit_mult') return 'critical damage';
  if (stat === 'dmg_pct') return 'damage';
  if (stat === 'res_earth') return 'Earth resistance';
  if (stat === 'res_wind') return 'Wind resistance';
  if (stat === 'res_fire') return 'Fire resistance';
  if (stat === 'res_water') return 'Water resistance';
  if (stat === 'res_light') return 'Light resistance';
  if (stat === 'res_dark') return 'Dark resistance';
  return `${ELEMENTS[stat].name} damage`;
}

function statusProseName(status: StatusKind, element?: ElementId, escalating?: boolean): string {
  if (status === 'poison') {
    const el = element ? `${ELEMENTS[element].name} ` : '';
    return escalating ? `escalating ${el}poison` : `${el}poison`;
  }
  if (status === 'vulnerable') return 'vulnerability';
  if (status === 'fortify') return 'fortification';
  if (status === 'leashed') return 'leash mark';
  if (status === 'linked') return 'damage link';
  if (status === 'ap_drain') return 'AP drain';
  if (status === 'mp_drain') return 'MP drain';
  if (status === 'taunt') return 'taunt';
  if (status === 'grappled') return 'grapple';
  if (status === 'overclock_explode') return 'delayed detonation';
  if (status === 'marked') return 'mark';
  if (status === 'push_immune') return 'push immunity';
  if (status === 'spell_parry') return 'spell parry';
  if (status === 'undying') return 'undying state';
  return assertNever(status);
}

function targetPhrase(target: string): string {
  if (target === 'enemy') return 'enemies';
  if (target === 'ally') return 'allies';
  if (target === 'self') return 'self';
  if (target === 'summon') return 'summons';
  if (target === 'non_summon_ally') return 'non-summon allies';
  if (target === 'unit') return 'any unit';
  return 'any target';
}

function critConditionLabel(cond: CritCondition): string {
  if (cond === 'backstab') return 'backstab';
  if (cond === 'from_invisibility') return 'from stealth';
  if (cond === 'target_marked') return 'vs marked';
  if (cond === 'target_below_hp_pct') return 'vs wounded';
  return assertNever(cond);
}

function describeZoneEffectProse(ze: ZoneEffect): string {
  if (ze.kind === 'damage') return `deals ${ELEMENTS[ze.element].name} damage`;
  if (ze.kind === 'heal') return ze.element ? `heals with ${ELEMENTS[ze.element].name}` : 'heals';
  if (ze.kind === 'shield') return 'grants shield';
  if (ze.kind === 'cleanse') return 'cleanses debuffs';
  if (ze.kind === 'buff') {
    return `${ze.amount < 0 ? 'reduces' : 'boosts'} ${buffStatName(ze.stat)}`;
  }
  if (ze.kind === 'status') return `inflicts ${statusProseName(ze.status, ze.element)}`;
  if (ze.kind === 'push') return ze.pushFromCenter ? 'pushes outward' : 'pushes back';
  if (ze.kind === 'pull') return 'pulls closer';
  return assertNever(ze);
}

const AURA_PROSE_NAMES: Record<string, string> = {
  protection: 'Protection',
  dread: 'Dread',
  overgrowth: 'Overgrowth',
  tidal_renewal: 'Tidal Renewal',
  draconic_fervor: 'Draconic Fervor',
};

function describeDamageProse(e: Extract<SpellEffect, { kind: 'damage' }>): string {
  const mods: string[] = [];
  if (e.lifestealPct) mods.push('with lifesteal');
  if (e.bonusDmgIfTaunted) mods.push('with bonus damage against taunted targets');
  if (e.bonusDmgBelowHpPct) mods.push('with bonus damage against wounded targets');
  if (e.bonusDmgPerDebuffPct) mods.push('scaled by target debuffs');
  if (e.bonusDmgIfThrownThisTurn) mods.push('with bonus damage against thrown targets');
  if (e.bonusDmgIfCarrying) mods.push('with bonus damage while carrying a unit');
  const tail = mods.length > 0 ? ` ${mods.join(', ')}` : '';
  return `deals ${ELEMENTS[e.element].name} damage to ${targetPhrase(e.target)}${tail}`;
}

function describePlaceZoneProse(e: Extract<SpellEffect, { kind: 'place_zone' }>): string {
  const parts: string[] = [];
  if (e.effects.length > 0) parts.push(e.effects.map(describeZoneEffectProse).join(', '));
  if (e.allyEffects?.length) parts.push(`allies: ${e.allyEffects.map(describeZoneEffectProse).join(', ')}`);
  if (e.enemyEffects?.length) parts.push(`enemies: ${e.enemyEffects.map(describeZoneEffectProse).join(', ')}`);
  const extras: string[] = [];
  if (e.chainBonusPct) extras.push('with chain bonus');
  if (e.doubleReaction) extras.push('double-triggering reactions');
  const inner = parts.length > 0 ? ` that ${parts.join('; ')}` : '';
  const tail = extras.length > 0 ? ` ${extras.join(' and ')}` : '';
  return `places a ${e.zoneKind}${inner}${tail}`;
}

const CORE_PROSE_HANDLERS: Partial<{ [K in SpellEffect['kind']]: (e: Extract<SpellEffect, { kind: K }>) => string }> = {
  damage: (e) => describeDamageProse(e),
  heal: (e) => `heals ${targetPhrase(e.target)}${e.element ? ` with ${ELEMENTS[e.element].name}` : ''}`,
  shield: (e) => {
    const mods: string[] = [];
    if (e.maxHpPct) mods.push(e.perEnemyHit ? 'per enemy hit based on max HP' : 'based on max HP');
    if (e.requireEnemyHit && !e.perEnemyHit) mods.push('if an enemy takes damage');
    if (e.bonusPerCharge) mods.push('scaled by Arcane Charges');
    if (e.bonusPerMissingHpPct) mods.push('scaled by missing HP');
    const who = e.excludeSelf ? `other ${targetPhrase(e.target)}` : targetPhrase(e.target);
    return `grants shield to ${who}${mods.length > 0 ? ` ${mods.join(', ')}` : ''}`;
  },
  activate_aura: (e) => `activates a moving ${AURA_PROSE_NAMES[e.auraKind] ?? 'Sanctuary'} aura`,
  cleanse: (e) => `cleanses debuffs from ${targetPhrase(e.target)}`,
  charge: (e) => `charges to an enemy dealing ${ELEMENTS[e.element].name} damage${e.shieldAmount ? ' and gaining shield' : ''}`,
  buff: (e) => e.stealPerEnemyHit
    ? `steals ${buffStatName(e.stat)} from enemies hit`
    : e.missingHpBonus
      ? `boosts ${buffStatName(e.stat)} on ${targetPhrase(e.target)} scaled by missing HP`
      : `${e.amount < 0 ? 'reduces' : 'boosts'} ${buffStatName(e.stat)} on ${targetPhrase(e.target)}`,
  status: (e) => {
    const base = `inflicts ${statusProseName(e.status, e.element, e.escalating)} on ${targetPhrase(e.target)}`;
    return e.initialTurnsActive ? `${base} starting at an escalated stage` : base;
  },
  place_zone: (e) => describePlaceZoneProse(e),
};

const EFFECT_PROSE_MAP: { [K in SpellEffect['kind']]: (e: Extract<SpellEffect, { kind: K }>) => string } = {
  damage: (e) => describeDamageProse(e),
  heal: (e) => CORE_PROSE_HANDLERS.heal?.(e) ?? '',
  shield: (e) => CORE_PROSE_HANDLERS.shield?.(e) ?? '',
  activate_aura: (e) => CORE_PROSE_HANDLERS.activate_aura?.(e) ?? '',
  cleanse: (e) => CORE_PROSE_HANDLERS.cleanse?.(e) ?? '',
  charge: (e) => CORE_PROSE_HANDLERS.charge?.(e) ?? '',
  buff: (e) => CORE_PROSE_HANDLERS.buff?.(e) ?? '',
  status: (e) => CORE_PROSE_HANDLERS.status?.(e) ?? '',
  place_zone: (e) => CORE_PROSE_HANDLERS.place_zone?.(e) ?? '',
  push: (e) => `pushes ${targetPhrase(e.target)} back${e.pushFromCenter ? ' outward from center' : ''}${e.diagonalTiles ? ' along lines or diagonals' : ''}`,
  self_push: (e) => e.diagonalTiles ? 'pushes the caster backward along lines or diagonals' : 'pushes the caster backward',
  pull: (e) => e.pullToCenter ? `pulls ${targetPhrase(e.target)} toward center` : `pulls ${targetPhrase(e.target)} closer`,
  swap: (e) => `swaps positions with ${targetPhrase(e.target)}`,
  symmetrical_swap: () => 'teleports symmetrically across the target (swaps if occupied)',
  transpose: () => 'swaps owned summons or a summon with the caster',
  recall: () => 'destroys an owned summon to refund half its remaining cooldown (or half AP cost)',
  leash: () => 'marks a unit so owner summons prioritize it',
  link: () => 'splits raw damage evenly between caster and linked summon',
  jump_behind: (e) => e.grappleDuration ? 'jumps behind an enemy and grapples both units' : 'jumps behind an enemy',
  teleport: () => 'teleports to an empty cell',
  invisibility: (e) => `grants invisibility to ${targetPhrase(e.target)}`,
  carry: (e) => `picks up an adjacent ${e.target === 'unit' ? 'unit' : e.target}`,
  throw: (e) => e.allyShield ? 'throws the carried unit, shielding thrown allies' : 'throws the carried unit',
  arcane_charge: (e) => e.fillToMax ? 'fills Arcane Charges to max' : e.perTwoTargets ? 'grants Arcane Charges per nearby targets hit' : 'grants Arcane Charges',
  summon: (e) => `summons a ${stripDigits(e.name)}`,
  detonate_trap: (e) => e.bonusChainPct ? 'detonates a friendly trap with bonus chain damage' : 'detonates a friendly trap',
  tick_poisons: (e) => e.consumeTurn === false ? 'immediately triggers all poisons on the target without consuming duration' : 'immediately triggers all poisons on the target',
  spread_poisons: (e) => e.bonusDuration ? 'spreads target poisons to nearby enemies, extending their duration' : 'spreads target poisons to nearby enemies',
  trigger_puddle: (e) => e.bonusReactionPct ? 'force-triggers a puddle on all occupants with bonus reaction power' : 'force-triggers a puddle on all occupants',
  expand_puddles: () => 'expands touched puddles and extends their duration',
  ignite_puddles: () => 'ignites existing puddles for bonus Fire damage',
  all_reactions: () => 'triggers all elemental puddle reactions in the area',
  push_to_puddle: () => 'pulls enemies toward the clicked or nearest puddle',
};

function callCoreProse(e: SpellEffect): string | null {
  if (e.kind === 'damage') return EFFECT_PROSE_MAP.damage(e);
  if (e.kind === 'heal') return EFFECT_PROSE_MAP.heal(e);
  if (e.kind === 'shield') return EFFECT_PROSE_MAP.shield(e);
  if (e.kind === 'activate_aura') return EFFECT_PROSE_MAP.activate_aura(e);
  if (e.kind === 'cleanse') return EFFECT_PROSE_MAP.cleanse(e);
  if (e.kind === 'charge') return EFFECT_PROSE_MAP.charge(e);
  if (e.kind === 'buff') return EFFECT_PROSE_MAP.buff(e);
  if (e.kind === 'status') return EFFECT_PROSE_MAP.status(e);
  if (e.kind === 'place_zone') return EFFECT_PROSE_MAP.place_zone(e);
  if (e.kind === 'push') return EFFECT_PROSE_MAP.push(e);
  if (e.kind === 'self_push') return EFFECT_PROSE_MAP.self_push(e);
  if (e.kind === 'pull') return EFFECT_PROSE_MAP.pull(e);
  if (e.kind === 'swap') return EFFECT_PROSE_MAP.swap(e);
  if (e.kind === 'symmetrical_swap') return EFFECT_PROSE_MAP.symmetrical_swap(e);
  if (e.kind === 'transpose') return EFFECT_PROSE_MAP.transpose(e);
  if (e.kind === 'recall') return EFFECT_PROSE_MAP.recall(e);
  return null;
}

function callProse(e: SpellEffect): string {
  const core = callCoreProse(e);
  if (core !== null) return core;
  if (e.kind === 'leash') return EFFECT_PROSE_MAP.leash(e);
  if (e.kind === 'link') return EFFECT_PROSE_MAP.link(e);
  if (e.kind === 'jump_behind') return EFFECT_PROSE_MAP.jump_behind(e);
  if (e.kind === 'teleport') return EFFECT_PROSE_MAP.teleport(e);
  if (e.kind === 'invisibility') return EFFECT_PROSE_MAP.invisibility(e);
  if (e.kind === 'carry') return EFFECT_PROSE_MAP.carry(e);
  if (e.kind === 'throw') return EFFECT_PROSE_MAP.throw(e);
  if (e.kind === 'arcane_charge') return EFFECT_PROSE_MAP.arcane_charge(e);
  if (e.kind === 'summon') return EFFECT_PROSE_MAP.summon(e);
  if (e.kind === 'detonate_trap') return EFFECT_PROSE_MAP.detonate_trap(e);
  if (e.kind === 'tick_poisons') return EFFECT_PROSE_MAP.tick_poisons(e);
  if (e.kind === 'spread_poisons') return EFFECT_PROSE_MAP.spread_poisons(e);
  if (e.kind === 'trigger_puddle') return EFFECT_PROSE_MAP.trigger_puddle(e);
  if (e.kind === 'expand_puddles') return EFFECT_PROSE_MAP.expand_puddles(e);
  if (e.kind === 'ignite_puddles') return EFFECT_PROSE_MAP.ignite_puddles(e);
  if (e.kind === 'all_reactions') return EFFECT_PROSE_MAP.all_reactions(e);
  if (e.kind === 'push_to_puddle') return EFFECT_PROSE_MAP.push_to_puddle(e);
  return '';
}

function describeEffectProse(e: SpellEffect): string {
  return callProse(e);
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s;
}

export function describeSpellSummary(spell: Spell): string {
  const sentences: string[] = [];

  if (spell.selfHpCostPct) {
    sentences.push('Costs max HP.');
  }
  if (spell.chargeConsume) {
    const bonuses: string[] = [];
    if (spell.chargeDmgPerStack) bonuses.push('bonus damage');
    if (spell.chargeShieldPerStack) bonuses.push('bonus shield');
    if (spell.chargeLifestealPerStack) bonuses.push('bonus lifesteal');
    const tail = bonuses.length > 0 ? ` for ${bonuses.join(' and ')}` : '';
    sentences.push(`Consumes Arcane Charges${tail}.`);
  }

  if (spell.effects.length > 0) {
    const effectClauses = spell.effects.map(describeEffectProse);
    sentences.push(`${capitalize(effectClauses.join('; '))}.`);
  }

  if (spell.guaranteedCritIf?.length) {
    const conds = spell.guaranteedCritIf.map(critConditionLabel).join(' or ');
    const bonus = spell.critBonusMult ? ' with bonus critical damage' : '';
    sentences.push(`Auto-crits ${conds}${bonus}.`);
  } else if (spell.critBonusMult) {
    sentences.push('Deals bonus critical damage.');
  }

  if (spell.breaksInvisibility === false) {
    sentences.push('Does not break invisibility.');
  }
  if (spell.refundApOnKill) {
    sentences.push('Refunds AP on kill.');
  }
  if (spell.cdReduceOnCritKill) {
    sentences.push('Reduces cooldown on critical kill.');
  }
  if (spell.refundChargeOnKill) {
    sentences.push('Refunds Arcane Charge on kill.');
  }

  return sentences.join(' ');
}

function val(prev: number, cur?: number, suffix = ''): string {
  if (cur !== undefined && prev !== cur) {
    return `<span class="val-up">${cur} → ${prev}${suffix}</span>`;
  }
  return `${prev}${suffix}`;
}

function formatZoneBuffBody(ze: Extract<ZoneEffect, { kind: 'buff' }>, cz?: ZoneEffect): string {
  const cAmt = cz?.kind === 'buff' ? cz.amount : undefined;
  const label = cAmt !== undefined && cAmt !== ze.amount
    ? `${escapeHtml(buffLabel(ze.stat, cAmt))} → ${escapeHtml(buffLabel(ze.stat, ze.amount))}`
    : escapeHtml(buffLabel(ze.stat, ze.amount));
  const dur = val(ze.duration, cz?.kind === 'buff' ? cz.duration : undefined, 't');
  return `${ze.amount < 0 ? '🔻' : '⚡'} ${label} for ${dur}`;
}

function formatZoneStatusBody(ze: Extract<ZoneEffect, { kind: 'status' }>, cz?: ZoneEffect): string {
  const dur = val(ze.duration, cz?.kind === 'status' ? cz.duration : undefined, 't');
  return `🎯 Inflicts ${formatStatusEffectText(ze.status, ze.value, ze.element)} for ${dur}`;
}

function formatZoneSubBody(ze: ZoneEffect, cz?: ZoneEffect): string {
  if (ze.kind === 'damage') return `${ELEMENTS[ze.element].icon} Deals ${val(ze.amount, cz?.kind === 'damage' ? cz.amount : undefined)} ${ELEMENTS[ze.element].name} dmg`;
  if (ze.kind === 'heal') return `💚 Heals ${val(ze.amount, cz?.kind === 'heal' ? cz.amount : undefined)} HP`;
  if (ze.kind === 'shield') return `🛡️ +${val(ze.amount, cz?.kind === 'shield' ? cz.amount : undefined)} Shield${ze.duration ? ` (${ze.duration}t)` : ''}`;
  if (ze.kind === 'push') return `💨 Pushes ${val(ze.tiles, cz?.kind === 'push' ? cz.tiles : undefined, ' tile(s)')}${ze.pushFromCenter ? ' outward' : ''}`;
  if (ze.kind === 'pull') return `🪝 Pulls ${val(ze.tiles, cz?.kind === 'pull' ? cz.tiles : undefined, ' tile(s)')}`;
  if (ze.kind === 'cleanse') return `✨ Cleanses ${ze.count} debuff(s)`;
  if (ze.kind === 'status') return formatZoneStatusBody(ze, cz);
  return formatZoneBuffBody(ze, cz);
}

function formatZoneSubEffectWithDiff(ze: ZoneEffect, cz?: ZoneEffect, prefix = ''): string {
  const body = formatZoneSubBody(ze, cz);
  return prefix ? `${prefix}${body}` : body;
}

function describeDamageLine(e: Extract<SpellEffect, { kind: 'damage' }>, c: SpellEffect | undefined, aoeLabel: string, critMult?: number): EffectLine {
  const meta = ELEMENTS[e.element];
  const cAmt = c?.kind === 'damage' ? c.amount : undefined;
  const critHtml = critMult ? ` <span class="crit-inline">(Crit ${Math.round(e.amount * critMult)})</span>` : '';
  const subLines: string[] = [];
  if (e.lifestealPct) subLines.push(`Heals caster for ${Math.round(e.lifestealPct * 100)}% of damage dealt`);
  if (e.bonusDmgIfTaunted) subLines.push(`+${e.bonusDmgIfTaunted} bonus dmg vs Taunted targets`);
  if (e.bonusDmgBelowHpPct) subLines.push(`+${e.bonusDmgBelowHpPct.bonusPct}% dmg if target below ${Math.round(e.bonusDmgBelowHpPct.pct * 100)}% HP`);
  if (e.bonusDmgPerDebuffPct) subLines.push(`+${e.bonusDmgPerDebuffPct}% dmg per debuff on target`);
  if (e.bonusDmgIfThrownThisTurn) subLines.push(`+${e.bonusDmgIfThrownThisTurn} bonus dmg if target was thrown this turn`);
  if (e.bonusDmgIfCarrying) subLines.push(`+${e.bonusDmgIfCarrying} bonus dmg while carrying a unit`);
  if (e.bonusDmgPerBuffSource) subLines.push(`+${e.bonusDmgPerBuffSource.amount} base dmg per active stack`);
  return {
    kind: 'effect',
    icon: meta.icon,
    html: `Deals ${val(e.amount, cAmt)} ${meta.name} dmg (${e.target})${critHtml}`,
    aoeLabel,
    subLines: subLines.length > 0 ? subLines : undefined,
  };
}

function describePlaceZoneLine(e: Extract<SpellEffect, { kind: 'place_zone' }>, c: SpellEffect | undefined, aoeLabel: string): EffectLine {
  const icon = e.zoneKind === 'trap' ? '🪤' : e.zoneKind === 'puddle' ? '🧪' : '💠';
  const triggerWhen = e.zoneKind === 'trap' ? 'on step' : e.zoneKind === 'puddle' ? 'on enter / turn start' : 'turn start';
  const ffNote = e.zoneKind === 'puddle' ? 'dual-effect' : 'friendly fire';
  const subLines: string[] = [];
  e.effects.forEach((ze, zi) => subLines.push(formatZoneSubEffectWithDiff(ze, c?.kind === 'place_zone' ? c.effects[zi] : undefined)));
  e.allyEffects?.forEach((ze, zi) => subLines.push(formatZoneSubEffectWithDiff(ze, c?.kind === 'place_zone' ? c.allyEffects?.[zi] : undefined, 'Allies: ')));
  e.enemyEffects?.forEach((ze, zi) => subLines.push(formatZoneSubEffectWithDiff(ze, c?.kind === 'place_zone' ? c.enemyEffects?.[zi] : undefined, 'Enemies: ')));
  if (e.chainBonusPct) subLines.push(`+${Math.round(e.chainBonusPct * 100)}% chain detonation bonus`);
  if (e.doubleReaction) subLines.push('Triggers elemental reactions twice on overlap');
  return {
    kind: 'effect',
    icon,
    html: `Places ${escapeHtml(e.name)} (${e.duration}t, ${triggerWhen}, ${ffNote})`,
    aoeLabel: e.triggerAoe ? formatAoELabel(e.triggerAoe) : aoeLabel,
    subLines: subLines.length > 0 ? subLines : undefined,
  };
}

function describeShieldLine(e: Extract<SpellEffect, { kind: 'shield' }>, c: SpellEffect | undefined, aoeLabel: string): EffectLine {
  const subLines: string[] = [];
  if (e.requireEnemyHit && !e.perEnemyHit) subLines.push('Only if at least 1 enemy takes damage');
  if (e.bonusPerCharge) subLines.push(`+${e.bonusPerCharge} Shield per Arcane Charge held`);
  if (e.bonusPerMissingHpPct) subLines.push(`Up to +${e.bonusPerMissingHpPct} Shield at low HP`);
  const html = e.maxHpPct
    ? `+${val(e.maxHpPct, c?.kind === 'shield' ? c.maxHpPct : undefined, '%')} max HP Shield${e.perEnemyHit ? ' per enemy hit' : ''} (${e.target})${e.duration ? ` (${e.duration}t)` : ''}`
    : `+${val(e.amount, c?.kind === 'shield' ? c.amount : undefined)} Shield (${e.target})${e.duration ? ` (${e.duration}t)` : ''}`;
  return {
    kind: 'effect',
    icon: '🛡️',
    html,
    aoeLabel,
    subLines: subLines.length > 0 ? subLines : undefined,
  };
}

function describeBuffLine(e: Extract<SpellEffect, { kind: 'buff' }>, c: SpellEffect | undefined, aoeLabel: string): EffectLine {
  const cAmt = c?.kind === 'buff' ? c.amount : undefined;
  const label = cAmt !== undefined && cAmt !== e.amount
    ? `${escapeHtml(buffLabel(e.stat, cAmt))} → <span class="val-up">${escapeHtml(buffLabel(e.stat, e.amount))}</span>`
    : escapeHtml(buffLabel(e.stat, e.amount));
  const dur = val(e.duration, c?.kind === 'buff' ? c.duration : undefined, 't');
  const subLines: string[] = [];
  if (e.stealPerEnemyHit) subLines.push('Steals per enemy hit; recasting overrides previous boost');
  if (e.missingHpBonus) subLines.push(`+${val(e.missingHpBonus, c?.kind === 'buff' ? c.missingHpBonus : undefined)} max bonus at 25% HP (snapshotted on cast)`);
  if (e.maxStacks) subLines.push(`Stacks up to ${e.maxStacks}×`);
  return {
    kind: 'effect',
    icon: e.amount < 0 ? '🔻' : '⚡',
    html: `${label} for ${dur} (${e.target})`,
    aoeLabel,
    subLines: subLines.length > 0 ? subLines : undefined,
  };
}

function describeStatusLine(e: Extract<SpellEffect, { kind: 'status' }>, c: SpellEffect | undefined, aoeLabel: string): EffectLine {
  const subLines: string[] = [];
  if (e.escalating) subLines.push('Escalates each turn');
  if (e.initialTurnsActive) subLines.push(`Starts at Stage ${e.initialTurnsActive + 1}`);
  const dur = val(e.duration, c?.kind === 'status' ? c.duration : undefined, 't');
  return {
    kind: 'effect',
    icon: '🎯',
    html: `Inflicts ${formatStatusEffectText(e.status, e.value, e.element)} for ${dur} (${e.target})`,
    aoeLabel,
    subLines: subLines.length > 0 ? subLines : undefined,
  };
}

function describeAuraLine(e: Extract<SpellEffect, { kind: 'activate_aura' }>, aoeLabel: string): EffectLine {
  const auraName = AURA_PROSE_NAMES[e.auraKind] ?? 'Sanctuary';
  const sub = e.auraKind === 'protection'
    ? `Allies within ${e.radius} take -${e.value}% dmg`
    : e.auraKind === 'dread'
      ? `Enemies within ${e.radius} deal -${e.value}% dmg`
      : `Heals allies within ${e.radius} for ${e.value} HP at turn start`;
  return { kind: 'effect', icon: '✨', html: `Moving ${auraName} Aura (r${e.radius}, ${e.duration}t)`, aoeLabel, subLines: [sub] };
}

function describeSimpleEffectLine(e: SpellEffect, c: SpellEffect | undefined, aoeLabel: string, critMult?: number): EffectLine | null {
  if (e.kind === 'push') {
    return { kind: 'effect', icon: '💨', html: `Pushes ${val(e.tiles, c?.kind === 'push' ? c.tiles : undefined, ' tile(s)')}${e.diagonalTiles ? ` (${e.diagonalTiles} diag)` : ''}${e.pushFromCenter ? ' outward from center' : ''} (${e.target})`, aoeLabel };
  }
  if (e.kind === 'self_push') {
    return { kind: 'effect', icon: '↩️', html: `Pushes caster back ${e.tiles} tile(s)${e.diagonalTiles ? ` (${e.diagonalTiles} diag)` : ''}`, aoeLabel };
  }
  if (e.kind === 'pull') {
    return { kind: 'effect', icon: '🪝', html: `Pulls ${val(e.tiles, c?.kind === 'pull' ? c.tiles : undefined, ' tile(s)')}${e.pullToCenter ? ' toward center' : ' toward caster'} (${e.target})`, aoeLabel };
  }
  if (e.kind === 'charge') {
    const meta = ELEMENTS[e.element];
    const critHtml = critMult ? ` <span class="crit-inline">(Crit ${Math.round(e.damageAmount * critMult)})</span>` : '';
    return {
      kind: 'effect', icon: meta.icon,
      html: `Charges to target, deals ${val(e.damageAmount, c?.kind === 'charge' ? c.damageAmount : undefined)} ${meta.name} dmg${critHtml}`,
      aoeLabel,
      subLines: e.shieldAmount ? [`+${val(e.shieldAmount, c?.kind === 'charge' ? c.shieldAmount : undefined)} Shield on self`] : undefined,
    };
  }
  return null;
}

function describeUtilityEffectLine(e: SpellEffect, aoeLabel: string): EffectLine | null {
  if (e.kind === 'swap') return { kind: 'effect', icon: '🔄', html: `Swaps positions with target (${e.target})`, aoeLabel };
  if (e.kind === 'symmetrical_swap') return { kind: 'effect', icon: '🔄', html: 'Teleports symmetrically across target (swaps if occupied)', aoeLabel };
  if (e.kind === 'transpose') return { kind: 'effect', icon: '🔄', html: 'Select 2 owned summons (or 1 summon and self) to <strong>swap positions</strong>', aoeLabel };
  if (e.kind === 'recall') return { kind: 'effect', icon: '↩️', html: 'Destroys own summon; refunds <strong>half remaining CD</strong> (or half AP cost if 0t)', aoeLabel };
  if (e.kind === 'leash') return { kind: 'effect', icon: '🎯', html: `Marks target for <strong>${e.duration}t</strong> (summons prioritize it)`, aoeLabel };
  if (e.kind === 'link') return { kind: 'effect', icon: '🔗', html: `Links summon for <strong>${e.duration}t</strong> (raw dmg split 50/50)`, aoeLabel };
  if (e.kind === 'jump_behind') return { kind: 'effect', icon: '🤼', html: 'Jumps behind target', aoeLabel, subLines: e.grappleDuration ? [`Grapples both units for ${e.grappleDuration}t (0 MP, caster ½ AP)`] : undefined };
  if (e.kind === 'teleport') return { kind: 'effect', icon: '🦘', html: 'Teleports caster to target empty cell', aoeLabel };
  if (e.kind === 'invisibility') return { kind: 'effect', icon: '👻', html: `Grants Invisibility for ${e.duration}t (${e.target})`, aoeLabel };
  if (e.kind === 'carry') return { kind: 'effect', icon: '🤲', html: `Picks up adjacent ${e.target} (heavy/boss immune)`, aoeLabel };
  if (e.kind === 'throw') return { kind: 'effect', icon: '🚀', html: `Throws carried unit (range ${e.range}, foes take fall dmg &amp; trigger zones)`, aoeLabel, subLines: e.allyShield ? [`Thrown ally gains +${e.allyShield} Shield`] : undefined };
  return null;
}

function describeMiscEffectLine(e: SpellEffect, c: SpellEffect | undefined, aoeLabel: string): EffectLine | null {
  if (e.kind === 'arcane_charge') {
    const lbl = e.fillToMax ? 'Fills Arcane Charges to 5' : e.perTwoTargets ? `+${e.delta} Arcane Charge per 2 targets hit` : `+${e.delta} Arcane Charge(s)`;
    return { kind: 'effect', icon: '✨', html: lbl, aoeLabel };
  }
  if (e.kind === 'summon') {
    return { kind: 'effect', icon: '🤖', html: `Summons ${escapeHtml(e.name)} (${val(e.maxHp, c?.kind === 'summon' ? c.maxHp : undefined, ' HP')}, adaptive element, max ${e.maxActive})`, aoeLabel };
  }
  if (e.kind === 'detonate_trap') {
    return { kind: 'effect', icon: '💣', html: 'Force-detonates a friendly trap', aoeLabel, subLines: e.bonusChainPct ? [`+${Math.round(e.bonusChainPct * 100)}% bonus chain dmg`] : undefined };
  }
  if (e.kind === 'tick_poisons') {
    return { kind: 'effect', icon: '☠️', html: 'Immediately triggers all poisons on target', aoeLabel, subLines: e.consumeTurn === false ? ['Does not consume poison duration'] : undefined };
  }
  if (e.kind === 'spread_poisons') {
    return { kind: 'effect', icon: '☠️', html: `Spreads target poisons to enemies within ${e.radius} tiles`, aoeLabel, subLines: e.bonusDuration ? [`Spread poisons gain +${e.bonusDuration}t duration`] : undefined };
  }
  if (e.kind === 'trigger_puddle') {
    return { kind: 'effect', icon: '🧪', html: 'Force-triggers a puddle tick on all occupants', aoeLabel, subLines: e.bonusReactionPct ? [`+${Math.round(e.bonusReactionPct * 100)}% reaction bonus`] : undefined };
  }
  if (e.kind === 'expand_puddles') return { kind: 'effect', icon: '🧪', html: 'Expands touched puddles by 1 tile and extends duration by +1t', aoeLabel };
  if (e.kind === 'ignite_puddles') return { kind: 'effect', icon: '🔥', html: `Ignites touched puddles for +${e.bonusDmg} Fire dmg`, aoeLabel };
  if (e.kind === 'all_reactions') return { kind: 'effect', icon: '⚗️', html: 'Triggers all 3 elemental puddle reactions (Scalding Steam, Solar Flare, Elixir Mist)', aoeLabel };
  if (e.kind === 'push_to_puddle') return { kind: 'effect', icon: '💨', html: `Pulls enemies ${e.tiles} tile(s) toward the clicked or nearest puddle (requires a puddle)`, aoeLabel };
  return null;
}

function describeEffectLine(e: SpellEffect, c: SpellEffect | undefined, aoeLabel: string, critMult?: number): EffectLine | null {
  if (e.kind === 'damage') return describeDamageLine(e, c, aoeLabel, critMult);
  if (e.kind === 'heal') {
    const elTxt = e.element ? ` (${ELEMENTS[e.element].icon}${ELEMENTS[e.element].name})` : '';
    return { kind: 'effect', icon: '💚', html: `Heals ${val(e.amount, c?.kind === 'heal' ? c.amount : undefined)} HP${elTxt} (${e.target})`, aoeLabel };
  }
  if (e.kind === 'shield') return describeShieldLine(e, c, aoeLabel);
  if (e.kind === 'activate_aura') return describeAuraLine(e, aoeLabel);
  if (e.kind === 'cleanse') return { kind: 'effect', icon: '✨', html: `Cleanses ${e.count} debuff(s) (${e.target})`, aoeLabel };
  if (e.kind === 'buff') return describeBuffLine(e, c, aoeLabel);
  if (e.kind === 'status') return describeStatusLine(e, c, aoeLabel);
  if (e.kind === 'place_zone') return describePlaceZoneLine(e, c, aoeLabel);
  return describeSimpleEffectLine(e, c, aoeLabel, critMult)
    ?? describeUtilityEffectLine(e, aoeLabel)
    ?? describeMiscEffectLine(e, c, aoeLabel);
}

export function describeSpellEffects(
  preview: Spell,
  opts?: { compare?: Spell; critMult?: number },
): EffectLine[] {
  const lines: EffectLine[] = [];
  const compare = opts?.compare;
  const critMult = opts?.critMult;
  const aoeLabel = formatAoELabel(preview.aoe);

  if (preview.selfHpCostPct) {
    lines.push({ kind: 'cost', icon: '🩸', html: `Costs <strong>${preview.selfHpCostPct}%</strong> max HP (bypasses shield, clamps at 1 HP)` });
  }
  if (preview.chargeConsume) {
    const subLines: string[] = [];
    if (preview.chargeDmgPerStack) subLines.push(`+${preview.chargeDmgPerStack} dmg per Charge`);
    if (preview.chargeShieldPerStack) subLines.push(`+${preview.chargeShieldPerStack} Shield per Charge`);
    if (preview.chargeLifestealPerStack) subLines.push(`+${Math.round(preview.chargeLifestealPerStack * 100)}% lifesteal per Charge`);
    lines.push({ kind: 'cost', icon: '✨', html: `Consumes up to <strong>${preview.chargeConsume}</strong> Arcane Charge(s)`, subLines: subLines.length > 0 ? subLines : undefined });
  }

  for (let i = 0; i < preview.effects.length; i++) {
    const line = describeEffectLine(preview.effects[i], compare?.effects[i], aoeLabel, critMult);
    if (line) lines.push(line);
  }

  // Trigger / flag rows (bottom)
  if (preview.guaranteedCritIf?.length) {
    const conds = preview.guaranteedCritIf.map(critConditionLabel).join(' or ');
    lines.push({
      kind: 'trigger',
      icon: '🎯',
      html: `Auto-crit: ${conds}`,
    });
  }
  if (preview.critBonusMult) {
    lines.push({
      kind: 'trigger',
      icon: '💥',
      html: `+${Math.round(preview.critBonusMult * 100)}% critical damage multiplier`,
    });
  }
  if (preview.breaksInvisibility === false) {
    lines.push({
      kind: 'trigger',
      icon: '👻',
      html: 'Stealth-safe (does not break Invisibility)',
    });
  }
  if (preview.refundApOnKill) {
    lines.push({
      kind: 'trigger',
      icon: '⚡',
      html: `Refunds +${preview.refundApOnKill} AP on kill`,
    });
  }
  if (preview.cdReduceOnCritKill) {
    lines.push({
      kind: 'trigger',
      icon: '⏱️',
      html: `Reduces cooldown by ${preview.cdReduceOnCritKill}t on critical kill`,
    });
  }
  if (preview.refundChargeOnKill) {
    lines.push({
      kind: 'trigger',
      icon: '✨',
      html: `Refunds +${preview.refundChargeOnKill} Arcane Charge on kill`,
    });
  }

  return lines;
}

export function renderSpellEffectsHtml(lines: EffectLine[], mode: 'book' | 'tooltip'): string {
  const out: string[] = [];
  for (const line of lines) {
    if (mode === 'book') {
      const kindCls = line.kind === 'cost' ? ' effect-row-cost' : line.kind === 'trigger' ? ' effect-row-trigger' : '';
      const aoe = line.aoeLabel ? `<span class="effect-aoe">${line.aoeLabel}</span>` : '';
      out.push(`<div class="effect-row${kindCls}"><span>${line.icon} ${line.html}</span>${aoe}</div>`);
      if (line.subLines) {
        for (const sub of line.subLines) {
          out.push(`<div class="effect-row sub-effect"><span>↳ ${sub}</span></div>`);
        }
      }
    } else {
      const kindCls = line.kind === 'cost' ? ' dc-eff-cost' : line.kind === 'trigger' ? ' dc-eff-trigger' : '';
      out.push(`<div class="dc-eff-row${kindCls}">${line.icon} ${line.html}</div>`);
      if (line.subLines) {
        for (const sub of line.subLines) {
          out.push(`<div class="dc-eff-row sub">↳ ${sub}</div>`);
        }
      }
    }
  }
  return out.join('');
}
