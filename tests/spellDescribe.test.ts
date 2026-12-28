import { describe, expect, it } from 'vitest';
import { SPELLS } from '../src/data/spells.ts';
import { describeSpellEffects, describeSpellSummary, renderSpellEffectsHtml } from '../src/ui/spellDescribe.ts';

describe('spellDescribe', () => {
  const allSpells = Object.values(SPELLS);

  it('generates a non-empty summary with zero digits for every spell', () => {
    const failures: string[] = [];
    for (const spell of allSpells) {
      const summary = describeSpellSummary(spell);
      if (summary.length === 0) failures.push(`${spell.id}: empty summary`);
      if (/\d/.test(summary)) failures.push(`${spell.id}: digit in summary "${summary}"`);
    }
    expect(failures).toEqual([]);
  });

  it('generates effect rows covering every modifier and spell-level flag', () => {
    const missing: string[] = [];
    for (const spell of allSpells) {
      const lines = describeSpellEffects(spell);
      if (lines.length === 0) {
        missing.push(`${spell.id}: no effect lines`);
        continue;
      }

      const parts: string[] = [];
      for (const l of lines) {
        parts.push(l.html);
        if (l.subLines) parts.push(...l.subLines);
      }
      const flat = parts.join(' | ');
      const check = (cond: unknown, token: string, label: string) => {
        if (cond && !flat.includes(token)) missing.push(`${spell.id}: missing ${label} ("${token}")`);
      };

      check(spell.selfHpCostPct, `${spell.selfHpCostPct}%`, 'selfHpCostPct');
      check(spell.chargeConsume, 'Arcane Charge', 'chargeConsume');
      check(spell.guaranteedCritIf?.length, 'Auto-crit', 'guaranteedCritIf');
      check(spell.breaksInvisibility === false, 'Stealth-safe', 'breaksInvisibility');
      check(spell.refundApOnKill, 'AP on kill', 'refundApOnKill');
      check(spell.cdReduceOnCritKill, 'cooldown', 'cdReduceOnCritKill');
      check(spell.refundChargeOnKill, 'Arcane Charge on kill', 'refundChargeOnKill');

      for (const eff of spell.effects) {
        if (eff.kind === 'damage') {
          check(eff.lifestealPct, 'damage dealt', 'lifestealPct');
          check(eff.bonusDmgIfTaunted, 'Taunted', 'bonusDmgIfTaunted');
          check(eff.bonusDmgBelowHpPct, 'below', 'bonusDmgBelowHpPct');
          check(eff.bonusDmgPerDebuffPct, 'per debuff', 'bonusDmgPerDebuffPct');
          check(eff.bonusDmgIfThrownThisTurn, 'thrown this turn', 'bonusDmgIfThrownThisTurn');
          check(eff.bonusDmgIfCarrying, 'carrying', 'bonusDmgIfCarrying');
        }
        if (eff.kind === 'shield') {
          check(eff.bonusPerCharge, 'per Arcane Charge held', 'bonusPerCharge');
          check(eff.bonusPerMissingHpPct, 'low HP', 'bonusPerMissingHpPct');
        }
        if (eff.kind === 'status') {
          check(eff.escalating, 'Escalates', 'escalating');
        }
        if (eff.kind === 'place_zone') {
          check(eff.allyEffects?.length, 'Allies:', 'allyEffects');
          check(eff.enemyEffects?.length, 'Enemies:', 'enemyEffects');
          check(eff.chainBonusPct, 'chain detonation', 'chainBonusPct');
          check(eff.doubleReaction, 'twice', 'doubleReaction');
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('spot-checks Radiant Smite modifier sub-row and value-free summary', () => {
    const smite = SPELLS.paladin_radiant_smite;
    expect(smite).toBeDefined();

    const summary = describeSpellSummary(smite);
    expect(summary).toBe('Deals Light damage to enemies with bonus damage against taunted targets.');
    expect(summary).not.toMatch(/\d/);

    const lines = describeSpellEffects(smite);
    const bookHtml = renderSpellEffectsHtml(lines, 'book');
    expect(bookHtml).toContain('Deals 21 Light dmg (enemy)');
    expect(bookHtml).toContain('↳ +6 bonus dmg vs Taunted targets');
  });
});
