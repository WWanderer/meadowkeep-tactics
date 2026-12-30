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

function describeEffectProse(e: SpellEffect): string {
  switch (e.kind) {
    case 'damage': {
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
    case 'heal': {
      const elTxt = e.element ? ` with ${ELEMENTS[e.element].name}` : '';
      return `heals ${targetPhrase(e.target)}${elTxt}`;
    }
    case 'shield': {
      const mods: string[] = [];
      if (e.bonusPerCharge) mods.push('scaled by Arcane Charges');
      if (e.bonusPerMissingHpPct) mods.push('scaled by missing HP');
      const tail = mods.length > 0 ? ` ${mods.join(', ')}` : '';
      const who = e.excludeSelf ? `other ${targetPhrase(e.target)}` : targetPhrase(e.target);
      return `grants shield to ${who}${tail}`;
    }
    case 'activate_aura': {
      const auraName =
        e.auraKind === 'protection'
          ? 'Protection'
          : e.auraKind === 'dread'
            ? 'Dread'
            : e.auraKind === 'overgrowth'
              ? 'Overgrowth'
              : e.auraKind === 'tidal_renewal'
                ? 'Tidal Renewal'
                : e.auraKind === 'draconic_fervor'
                  ? 'Draconic Fervor'
                  : 'Sanctuary';
      return `activates a moving ${auraName} aura`;
    }
    case 'cleanse':
      return `cleanses debuffs from ${targetPhrase(e.target)}`;
    case 'push': {
      const extras: string[] = [];
      if (e.pushFromCenter) extras.push('outward from center');
      if (e.diagonalTiles) extras.push('along lines or diagonals');
      const tail = extras.length > 0 ? ` ${extras.join(' ')}` : '';
      return `pushes ${targetPhrase(e.target)} back${tail}`;
    }
    case 'self_push':
      return e.diagonalTiles
        ? 'pushes the caster backward along lines or diagonals'
        : 'pushes the caster backward';
    case 'pull':
      return e.pullToCenter
        ? `pulls ${targetPhrase(e.target)} toward center`
        : `pulls ${targetPhrase(e.target)} closer`;
    case 'charge': {
      const sh = e.shieldAmount ? ' and gaining shield' : '';
      return `charges to an enemy dealing ${ELEMENTS[e.element].name} damage${sh}`;
    }
    case 'swap':
      return `swaps positions with ${targetPhrase(e.target)}`;
    case 'transpose':
      return 'swaps owned summons or a summon with the caster';
    case 'recall':
      return 'destroys an owned summon to refund half its remaining cooldown (or half AP cost)';
    case 'leash':
      return 'marks a unit so owner summons prioritize it';
    case 'link':
      return 'splits raw damage evenly between caster and linked summon';
    case 'jump_behind':
      return e.grappleDuration
        ? 'jumps behind an enemy and grapples both units'
        : 'jumps behind an enemy';
    case 'teleport':
      return 'teleports to an empty cell';
    case 'invisibility':
      return `grants invisibility to ${targetPhrase(e.target)}`;
    case 'carry':
      return `picks up an adjacent ${e.target === 'unit' ? 'unit' : e.target}`;
    case 'throw':
      return e.allyShield
        ? 'throws the carried unit, shielding thrown allies'
        : 'throws the carried unit';
    case 'arcane_charge':
      if (e.fillToMax) return 'fills Arcane Charges to max';
      if (e.perTwoTargets) return 'grants Arcane Charges per nearby targets hit';
      return 'grants Arcane Charges';
    case 'summon':
      return `summons a ${stripDigits(e.name)}`;
    case 'buff':
      return `${e.amount < 0 ? 'reduces' : 'boosts'} ${buffStatName(e.stat)} on ${targetPhrase(e.target)}`;
    case 'status': {
      const base = `inflicts ${statusProseName(e.status, e.element, e.escalating)} on ${targetPhrase(e.target)}`;
      return e.initialTurnsActive ? `${base} starting at an escalated stage` : base;
    }
    case 'place_zone': {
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
    case 'detonate_trap':
      return e.bonusChainPct
        ? 'detonates a friendly trap with bonus chain damage'
        : 'detonates a friendly trap';
    case 'tick_poisons':
      return e.consumeTurn === false
        ? 'immediately triggers all poisons on the target without consuming duration'
        : 'immediately triggers all poisons on the target';
    case 'spread_poisons':
      return e.bonusDuration
        ? 'spreads target poisons to nearby enemies, extending their duration'
        : 'spreads target poisons to nearby enemies';
    case 'trigger_puddle':
      return e.bonusReactionPct
        ? 'force-triggers a puddle on all occupants with bonus reaction power'
        : 'force-triggers a puddle on all occupants';
    case 'expand_puddles':
      return 'expands touched puddles and extends their duration';
    case 'ignite_puddles':
      return 'ignites existing puddles for bonus Fire damage';
    case 'all_reactions':
      return 'triggers all elemental puddle reactions in the area';
    case 'push_to_puddle':
      return 'pulls enemies toward the clicked or nearest puddle';
    default:
      return assertNever(e);
  }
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

function formatZoneSubEffectWithDiff(
  ze: ZoneEffect,
  cz?: ZoneEffect,
  prefix = '',
): string {
  let body = '';
  switch (ze.kind) {
    case 'damage':
      body = `${ELEMENTS[ze.element].icon} Deals ${val(ze.amount, cz?.kind === 'damage' ? cz.amount : undefined)} ${ELEMENTS[ze.element].name} dmg`;
      break;
    case 'heal':
      body = `💚 Heals ${val(ze.amount, cz?.kind === 'heal' ? cz.amount : undefined)} HP`;
      break;
    case 'shield':
      body = `🛡️ +${val(ze.amount, cz?.kind === 'shield' ? cz.amount : undefined)} Shield`;
      break;
    case 'push':
      body = `💨 Pushes ${val(ze.tiles, cz?.kind === 'push' ? cz.tiles : undefined, ' tile(s)')}${ze.pushFromCenter ? ' outward' : ''}`;
      break;
    case 'pull':
      body = `🪝 Pulls ${val(ze.tiles, cz?.kind === 'pull' ? cz.tiles : undefined, ' tile(s)')}`;
      break;
    case 'buff': {
      const cAmt = cz?.kind === 'buff' ? cz.amount : undefined;
      const cDur = cz?.kind === 'buff' ? cz.duration : undefined;
      const label = cAmt !== undefined && cAmt !== ze.amount
        ? `${escapeHtml(buffLabel(ze.stat, cAmt))} → ${escapeHtml(buffLabel(ze.stat, ze.amount))}`
        : escapeHtml(buffLabel(ze.stat, ze.amount));
      body = `${ze.amount < 0 ? '🔻' : '⚡'} ${label} for ${val(ze.duration, cDur, 't')}`;
      break;
    }
    case 'cleanse':
      body = `✨ Cleanses ${ze.count} debuff(s)`;
      break;
    case 'status': {
      const cDur = cz?.kind === 'status' ? cz.duration : undefined;
      body = `🎯 Inflicts ${formatStatusEffectText(ze.status, ze.value, ze.element)} for ${val(ze.duration, cDur, 't')}`;
      break;
    }
    default:
      return assertNever(ze);
  }
  return prefix ? `${prefix}${body}` : body;
}

export function describeSpellEffects(
  preview: Spell,
  opts?: { compare?: Spell; critMult?: number },
): EffectLine[] {
  const lines: EffectLine[] = [];
  const compare = opts?.compare;
  const critMult = opts?.critMult;
  const aoeLabel = formatAoELabel(preview.aoe);

  // Cost rows (top)
  if (preview.selfHpCostPct) {
    lines.push({
      kind: 'cost',
      icon: '🩸',
      html: `Costs <strong>${preview.selfHpCostPct}%</strong> max HP (bypasses shield, clamps at 1 HP)`,
    });
  }
  if (preview.chargeConsume) {
    const subLines: string[] = [];
    if (preview.chargeDmgPerStack) subLines.push(`+${preview.chargeDmgPerStack} dmg per Charge`);
    if (preview.chargeShieldPerStack) subLines.push(`+${preview.chargeShieldPerStack} Shield per Charge`);
    if (preview.chargeLifestealPerStack) {
      subLines.push(`+${Math.round(preview.chargeLifestealPerStack * 100)}% lifesteal per Charge`);
    }
    lines.push({
      kind: 'cost',
      icon: '✨',
      html: `Consumes up to <strong>${preview.chargeConsume}</strong> Arcane Charge(s)`,
      subLines: subLines.length > 0 ? subLines : undefined,
    });
  }

  // Main effect rows
  for (let i = 0; i < preview.effects.length; i++) {
    const e = preview.effects[i];
    const c = compare?.effects[i];

    switch (e.kind) {
      case 'damage': {
        const meta = ELEMENTS[e.element];
        const cAmt = c?.kind === 'damage' ? c.amount : undefined;
        const critHtml = critMult
          ? ` <span class="crit-inline">(Crit ${Math.round(e.amount * critMult)})</span>`
          : '';
        const subLines: string[] = [];
        if (e.lifestealPct) subLines.push(`Heals caster for ${Math.round(e.lifestealPct * 100)}% of damage dealt`);
        if (e.bonusDmgIfTaunted) subLines.push(`+${e.bonusDmgIfTaunted} bonus dmg vs Taunted targets`);
        if (e.bonusDmgBelowHpPct) {
          subLines.push(`+${e.bonusDmgBelowHpPct.bonusPct}% dmg if target below ${Math.round(e.bonusDmgBelowHpPct.pct * 100)}% HP`);
        }
        if (e.bonusDmgPerDebuffPct) subLines.push(`+${e.bonusDmgPerDebuffPct}% dmg per debuff on target`);
        if (e.bonusDmgIfThrownThisTurn) subLines.push(`+${e.bonusDmgIfThrownThisTurn} bonus dmg if target was thrown this turn`);
        if (e.bonusDmgIfCarrying) subLines.push(`+${e.bonusDmgIfCarrying} bonus dmg while carrying a unit`);
        lines.push({
          kind: 'effect',
          icon: meta.icon,
          html: `Deals ${val(e.amount, cAmt)} ${meta.name} dmg (${e.target})${critHtml}`,
          aoeLabel,
          subLines: subLines.length > 0 ? subLines : undefined,
        });
        break;
      }
      case 'heal': {
        const cAmt = c?.kind === 'heal' ? c.amount : undefined;
        const elTxt = e.element ? ` (${ELEMENTS[e.element].icon}${ELEMENTS[e.element].name})` : '';
        lines.push({
          kind: 'effect',
          icon: '💚',
          html: `Heals ${val(e.amount, cAmt)} HP${elTxt} (${e.target})`,
          aoeLabel,
        });
        break;
      }
      case 'shield': {
        const cAmt = c?.kind === 'shield' ? c.amount : undefined;
        const subLines: string[] = [];
        if (e.bonusPerCharge) subLines.push(`+${e.bonusPerCharge} Shield per Arcane Charge held`);
        if (e.bonusPerMissingHpPct) subLines.push(`Up to +${e.bonusPerMissingHpPct} Shield at low HP`);
        lines.push({
          kind: 'effect',
          icon: '🛡️',
          html: `+${val(e.amount, cAmt)} Shield (${e.target})`,
          aoeLabel,
          subLines: subLines.length > 0 ? subLines : undefined,
        });
        break;
      }
      case 'activate_aura': {
        const auraName = e.auraKind === 'protection' ? 'Protection' : e.auraKind === 'dread' ? 'Dread' : 'Sanctuary';
        const sub =
          e.auraKind === 'protection'
            ? `Allies within ${e.radius} take -${e.value}% dmg`
            : e.auraKind === 'dread'
              ? `Enemies within ${e.radius} deal -${e.value}% dmg`
              : `Heals allies within ${e.radius} for ${e.value} HP at turn start`;
        lines.push({
          kind: 'effect',
          icon: '✨',
          html: `Moving ${auraName} Aura (r${e.radius}, ${e.duration}t)`,
          aoeLabel,
          subLines: [sub],
        });
        break;
      }
      case 'cleanse':
        lines.push({
          kind: 'effect',
          icon: '✨',
          html: `Cleanses ${e.count} debuff(s) (${e.target})`,
          aoeLabel,
        });
        break;
      case 'push': {
        const cTiles = c?.kind === 'push' ? c.tiles : undefined;
        const diagNote = e.diagonalTiles ? ` (${e.diagonalTiles} diag)` : '';
        const dirNote = e.pushFromCenter ? ' outward from center' : '';
        lines.push({
          kind: 'effect',
          icon: '💨',
          html: `Pushes ${val(e.tiles, cTiles, ' tile(s)')}${diagNote}${dirNote} (${e.target})`,
          aoeLabel,
        });
        break;
      }
      case 'self_push': {
        const diagNote = e.diagonalTiles ? ` (${e.diagonalTiles} diag)` : '';
        lines.push({
          kind: 'effect',
          icon: '↩️',
          html: `Pushes caster back ${e.tiles} tile(s)${diagNote}`,
          aoeLabel,
        });
        break;
      }
      case 'pull': {
        const cTiles = c?.kind === 'pull' ? c.tiles : undefined;
        const dirNote = e.pullToCenter ? ' toward center' : ' toward caster';
        lines.push({
          kind: 'effect',
          icon: '🪝',
          html: `Pulls ${val(e.tiles, cTiles, ' tile(s)')}${dirNote} (${e.target})`,
          aoeLabel,
        });
        break;
      }
      case 'charge': {
        const meta = ELEMENTS[e.element];
        const cDmg = c?.kind === 'charge' ? c.damageAmount : undefined;
        const cShd = c?.kind === 'charge' ? c.shieldAmount : undefined;
        const critHtml = critMult
          ? ` <span class="crit-inline">(Crit ${Math.round(e.damageAmount * critMult)})</span>`
          : '';
        const subLines = e.shieldAmount
          ? [`+${val(e.shieldAmount, cShd)} Shield on self`]
          : undefined;
        lines.push({
          kind: 'effect',
          icon: meta.icon,
          html: `Charges to target, deals ${val(e.damageAmount, cDmg)} ${meta.name} dmg${critHtml}`,
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'swap':
        lines.push({
          kind: 'effect',
          icon: '🔄',
          html: `Swaps positions with target (${e.target})`,
          aoeLabel,
        });
        break;
      case 'transpose':
        lines.push({
          kind: 'effect',
          icon: '🔄',
          html: 'Select 2 owned summons (or 1 summon and self) to <strong>swap positions</strong>',
          aoeLabel,
        });
        break;
      case 'recall':
        lines.push({
          kind: 'effect',
          icon: '↩️',
          html: 'Destroys own summon; refunds <strong>half remaining CD</strong> (or half AP cost if 0t)',
          aoeLabel,
        });
        break;
      case 'leash':
        lines.push({
          kind: 'effect',
          icon: '🎯',
          html: `Marks target for <strong>${e.duration}t</strong> (summons prioritize it)`,
          aoeLabel,
        });
        break;
      case 'link':
        lines.push({
          kind: 'effect',
          icon: '🔗',
          html: `Links summon for <strong>${e.duration}t</strong> (raw dmg split 50/50)`,
          aoeLabel,
        });
        break;
      case 'jump_behind': {
        const subLines = e.grappleDuration
          ? [`Grapples both units for ${e.grappleDuration}t (0 MP, caster ½ AP)`]
          : undefined;
        lines.push({
          kind: 'effect',
          icon: '🤼',
          html: 'Jumps behind target',
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'teleport':
        lines.push({
          kind: 'effect',
          icon: '🦘',
          html: 'Teleports caster to target empty cell',
          aoeLabel,
        });
        break;
      case 'invisibility':
        lines.push({
          kind: 'effect',
          icon: '👻',
          html: `Grants Invisibility for ${e.duration}t (${e.target})`,
          aoeLabel,
        });
        break;
      case 'carry':
        lines.push({
          kind: 'effect',
          icon: '🤲',
          html: `Picks up adjacent ${e.target} (heavy/boss immune)`,
          aoeLabel,
        });
        break;
      case 'throw': {
        const subLines = e.allyShield ? [`Thrown ally gains +${e.allyShield} Shield`] : undefined;
        lines.push({
          kind: 'effect',
          icon: '🚀',
          html: `Throws carried unit (range ${e.range}, foes take fall dmg &amp; trigger zones)`,
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'arcane_charge': {
        const lbl = e.fillToMax
          ? 'Fills Arcane Charges to 5'
          : e.perTwoTargets
            ? `+${e.delta} Arcane Charge per 2 targets hit`
            : `+${e.delta} Arcane Charge(s)`;
        lines.push({
          kind: 'effect',
          icon: '✨',
          html: lbl,
          aoeLabel,
        });
        break;
      }
      case 'summon': {
        const cHp = c?.kind === 'summon' ? c.maxHp : undefined;
        lines.push({
          kind: 'effect',
          icon: '🤖',
          html: `Summons ${escapeHtml(e.name)} (${val(e.maxHp, cHp, ' HP')}, adaptive element, max ${e.maxActive})`,
          aoeLabel,
        });
        break;
      }
      case 'buff': {
        const cAmt = c?.kind === 'buff' ? c.amount : undefined;
        const cDur = c?.kind === 'buff' ? c.duration : undefined;
        const label =
          cAmt !== undefined && cAmt !== e.amount
            ? `${escapeHtml(buffLabel(e.stat, cAmt))} → <span class="val-up">${escapeHtml(buffLabel(e.stat, e.amount))}</span>`
            : escapeHtml(buffLabel(e.stat, e.amount));
        lines.push({
          kind: 'effect',
          icon: e.amount < 0 ? '🔻' : '⚡',
          html: `${label} for ${val(e.duration, cDur, 't')} (${e.target})`,
          aoeLabel,
        });
        break;
      }
      case 'status': {
        const cDur = c?.kind === 'status' ? c.duration : undefined;
        const subLines: string[] = [];
        if (e.escalating) subLines.push('Escalates each turn');
        if (e.initialTurnsActive) subLines.push(`Starts at Stage ${e.initialTurnsActive + 1}`);
        lines.push({
          kind: 'effect',
          icon: '🎯',
          html: `Inflicts ${formatStatusEffectText(e.status, e.value, e.element)} for ${val(e.duration, cDur, 't')} (${e.target})`,
          aoeLabel,
          subLines: subLines.length > 0 ? subLines : undefined,
        });
        break;
      }
      case 'place_zone': {
        const icon = e.zoneKind === 'trap' ? '🪤' : e.zoneKind === 'puddle' ? '🧪' : '💠';
        const triggerWhen = e.zoneKind === 'trap' ? 'on step' : e.zoneKind === 'puddle' ? 'on enter / turn start' : 'turn start';
        const ffNote = e.zoneKind === 'puddle' ? 'dual-effect' : 'friendly fire';
        const subLines: string[] = [];
        for (let zi = 0; zi < e.effects.length; zi++) {
          const cz = c?.kind === 'place_zone' ? c.effects[zi] : undefined;
          subLines.push(formatZoneSubEffectWithDiff(e.effects[zi], cz));
        }
        if (e.allyEffects?.length) {
          for (let zi = 0; zi < e.allyEffects.length; zi++) {
            const cz = c?.kind === 'place_zone' ? c.allyEffects?.[zi] : undefined;
            subLines.push(formatZoneSubEffectWithDiff(e.allyEffects[zi], cz, 'Allies: '));
          }
        }
        if (e.enemyEffects?.length) {
          for (let zi = 0; zi < e.enemyEffects.length; zi++) {
            const cz = c?.kind === 'place_zone' ? c.enemyEffects?.[zi] : undefined;
            subLines.push(formatZoneSubEffectWithDiff(e.enemyEffects[zi], cz, 'Enemies: '));
          }
        }
        if (e.chainBonusPct) {
          subLines.push(`+${Math.round(e.chainBonusPct * 100)}% chain detonation bonus`);
        }
        if (e.doubleReaction) {
          subLines.push('Triggers elemental reactions twice on overlap');
        }
        lines.push({
          kind: 'effect',
          icon,
          html: `Places ${escapeHtml(e.name)} (${e.duration}t, ${triggerWhen}, ${ffNote})`,
          aoeLabel: e.triggerAoe ? formatAoELabel(e.triggerAoe) : aoeLabel,
          subLines: subLines.length > 0 ? subLines : undefined,
        });
        break;
      }
      case 'detonate_trap': {
        const subLines = e.bonusChainPct
          ? [`+${Math.round(e.bonusChainPct * 100)}% bonus chain dmg`]
          : undefined;
        lines.push({
          kind: 'effect',
          icon: '💣',
          html: 'Force-detonates a friendly trap',
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'tick_poisons': {
        const subLines = e.consumeTurn === false ? ['Does not consume poison duration'] : undefined;
        lines.push({
          kind: 'effect',
          icon: '☠️',
          html: 'Immediately triggers all poisons on target',
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'spread_poisons': {
        const subLines = e.bonusDuration
          ? [`Spread poisons gain +${e.bonusDuration}t duration`]
          : undefined;
        lines.push({
          kind: 'effect',
          icon: '☠️',
          html: `Spreads target poisons to enemies within ${e.radius} tiles`,
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'trigger_puddle': {
        const subLines = e.bonusReactionPct
          ? [`+${Math.round(e.bonusReactionPct * 100)}% reaction bonus`]
          : undefined;
        lines.push({
          kind: 'effect',
          icon: '🧪',
          html: 'Force-triggers a puddle tick on all occupants',
          aoeLabel,
          subLines,
        });
        break;
      }
      case 'expand_puddles':
        lines.push({
          kind: 'effect',
          icon: '🧪',
          html: 'Expands touched puddles by 1 tile and extends duration by +1t',
          aoeLabel,
        });
        break;
      case 'ignite_puddles':
        lines.push({
          kind: 'effect',
          icon: '🔥',
          html: `Ignites touched puddles for +${e.bonusDmg} Fire dmg`,
          aoeLabel,
        });
        break;
      case 'all_reactions':
        lines.push({
          kind: 'effect',
          icon: '⚗️',
          html: 'Triggers all 3 elemental puddle reactions (Scalding Steam, Solar Flare, Elixir Mist)',
          aoeLabel,
        });
        break;
      case 'push_to_puddle':
        lines.push({
          kind: 'effect',
          icon: '💨',
          html: `Pulls enemies ${e.tiles} tile(s) toward the clicked or nearest puddle (requires a puddle)`,
          aoeLabel,
        });
        break;
      default:
        assertNever(e);
    }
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
