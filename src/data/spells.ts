import {
  type AoEShape,
  type BuffStat,
  type CombatUnit,
  type ElementId,
  ELEMENTS,
  type RangeType,
  type Spell,
  type SpellEffect,
  type SpellElement,
} from '../types.ts';

type VfxKind = Spell['vfx'];

const elColor = (el: SpellElement): string => (el === 'neutral' ? '#64748b' : ELEMENTS[el].color);

function def(
  id: string,
  name: string,
  element: SpellElement,
  unlockLevel: number,
  apCost: number,
  minRange: number,
  maxRange: number,
  rangeType: RangeType,
  requiresLoS: boolean,
  aoe: AoEShape,
  cooldown: number,
  maxCastsPerTurn: number,
  targetKind: Spell['targetKind'],
  vfx: VfxKind,
  effects: SpellEffect[],
  description: string,
  extra?: Partial<
    Pick<
      Spell,
      | 'rangeModifiable'
      | 'maxCastsPerTarget'
      | 'rank3Aoe'
      | 'color'
      | 'guaranteedCritIf'
      | 'critBonusMult'
      | 'breaksInvisibility'
      | 'chargeConsume'
      | 'chargeDmgPerStack'
      | 'chargeShieldPerStack'
      | 'selfHpCostPct'
      | 'chargeLifestealPerStack'
      | 'refundApOnKill'
      | 'cdReduceOnCritKill'
      | 'refundChargeOnKill'
      | 'rank3Perk'
    >
  >,
): Spell {
  return {
    id,
    name,
    description,
    element,
    unlockLevel,
    apCost,
    minRange,
    maxRange,
    rangeType,
    requiresLoS,
    aoe,
    cooldown,
    maxCastsPerTurn,
    targetKind,
    color: extra?.color ?? elColor(element),
    vfx,
    effects,
    ...extra,
  };
}

const dmg = (amount: number, element: ElementId, target: 'enemy' | 'any' = 'enemy'): SpellEffect => ({
  kind: 'damage',
  amount,
  element,
  target,
});
const heal = (
  amount: number,
  element: ElementId | undefined,
  target: 'ally' | 'self' | 'any' | 'summon' = 'ally',
): SpellEffect => ({ kind: 'heal', amount, element, target });
const shd = (
  amount: number,
  target: 'ally' | 'self' | 'any' | 'summon' = 'self',
): SpellEffect => ({ kind: 'shield', amount, target });
const buff = (
  stat: BuffStat,
  amount: number,
  duration: number,
  target: 'ally' | 'self' | 'any' | 'summon' | 'non_summon_ally' | 'enemy' = 'self',
): SpellEffect => ({ kind: 'buff', stat, amount, duration, target });
const resShred = (el: ElementId | 'all_res', amount: number, duration: number): SpellEffect => ({
  kind: 'buff',
  stat: el === 'all_res' ? 'all_res' : (`res_${el}` as BuffStat),
  amount: -Math.abs(amount),
  duration,
  target: 'enemy',
});
const cln = (count: number, target: 'ally' | 'self' | 'any' | 'summon' = 'self'): SpellEffect => ({
  kind: 'cleanse',
  count,
  target,
});
const st = (
  status: 'poison' | 'vulnerable' | 'ap_drain' | 'mp_drain' | 'taunt' | 'overclock_explode',
  value: number,
  duration: number,
  target: 'enemy' | 'ally' | 'self' | 'any' | 'summon' = 'enemy',
  element?: ElementId,
): SpellEffect => ({ kind: 'status', status, value, duration, target, element });

const push = (tiles: number, target: 'enemy' | 'any' = 'enemy', extra?: { diagonalTiles?: number; pushFromCenter?: boolean }): SpellEffect => ({
  kind: 'push',
  tiles,
  target,
  ...extra,
});
const pull = (tiles: number, target: 'enemy' | 'any' = 'enemy'): SpellEffect => ({ kind: 'pull', tiles, target });
const chg = (damageAmount: number, element: ElementId, shieldAmount?: number): SpellEffect => ({
  kind: 'charge',
  target: 'enemy',
  damageAmount,
  element,
  shieldAmount,
});
const swp = (target: 'unit' | 'ally' | 'enemy' | 'summon' = 'unit'): SpellEffect => ({ kind: 'swap', target });
const tp: SpellEffect = { kind: 'teleport' };

const ALL_SPELLS: Spell[] = [
  // =========================================================================
  // 1. BRAM — Berserker (Fire / Dark / Wind / Neutral)
  // =========================================================================
  // Fire (HP-cost nukes + lifesteal)
  def('berserker_blood_cleave', 'Blood Cleave', 'fire', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(24, 'fire')], 'Brutal flame cleave paid in blood.', { selfHpCostPct: 10 }),
  def('berserker_cauterize_fang', 'Cauterize Fang', 'fire', 1, 3, 1, 2, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 16, element: 'fire', target: 'enemy', lifestealPct: 0.5 }], 'Searing bite that drinks back vitality.'),
  def('berserker_crimson_nova', 'Crimson Nova', 'fire', 2, 4, 0, 0, 'any', false, 'circle1', 1, 1, 'self', 'shockwave',
    [dmg(24, 'fire')], 'Erupts in burning blood around Bram.', { selfHpCostPct: 10 }),
  def('berserker_immolation_lunge', 'Immolation Lunge', 'fire', 4, 4, 1, 3, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(24, 'fire'), st('vulnerable', 15, 2)], 'Reckless blazing charge that exposes the target.', { selfHpCostPct: 10 }),
  def('berserker_hemorrhage_pyre', 'Hemorrhage Pyre', 'fire', 6, 5, 1, 3, 'any', true, 'cross1', 2, 1, 'enemy', 'shockwave',
    [dmg(34, 'fire')], 'Massive sacrificial eruption of crimson fire.', { selfHpCostPct: 15 }),
  // Dark (Heavy lifesteal + HP-cost)
  def('berserker_blood_drink', 'Blood Drink', 'dark', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 17, element: 'dark', target: 'enemy', lifestealPct: 0.6 }], 'Drains heavy life from a close foe.'),
  def('berserker_sanguine_lash', 'Sanguine Lash', 'dark', 1, 3, 1, 3, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [{ kind: 'damage', amount: 14, element: 'dark', target: 'enemy', lifestealPct: 0.45 }, pull(1)], 'Blood whip that yanks and siphons the target.'),
  def('berserker_vein_rend', 'Vein Rend', 'dark', 2, 4, 1, 1, 'linear', true, 'hammer', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 24, element: 'dark', target: 'enemy', lifestealPct: 0.35 }], 'Wide arterial sweep that feeds Bram’s rage.', { selfHpCostPct: 10 }),
  def('berserker_crimson_feast', 'Crimson Feast', 'dark', 4, 4, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'shockwave',
    [{ kind: 'damage', amount: 18, element: 'dark', target: 'enemy', lifestealPct: 0.55 }], 'Drains every adjacent enemy at once.'),
  def('berserker_exsanguinate', 'Exsanguinate', 'dark', 6, 5, 1, 2, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 28, element: 'dark', target: 'enemy', lifestealPct: 0.5, bonusDmgBelowHpPct: { pct: 0.5, bonusPct: 35 } }], 'Execution drain stronger on wounded foes.', { selfHpCostPct: 10 }),
  // Wind (Placement/mobility + self-damage & lifesteal)
  def('berserker_blood_pull', 'Blood Pull', 'wind', 1, 2, 1, 4, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [pull(3), dmg(10, 'wind')], 'Yanks a distant foe straight into melee.'),
  def('berserker_gale_reap', 'Gale Reap', 'wind', 1, 3, 1, 2, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 15, element: 'wind', target: 'enemy', lifestealPct: 0.45 }], 'Whirling slash that restores lost blood.'),
  def('berserker_assault_swap', 'Assault Swap', 'wind', 2, 3, 1, 4, 'any', false, 'single', 1, 1, 'unit', 'leap',
    [swp('unit'), dmg(15, 'wind')], 'Trades places with any unit, slashing enemies.'),
  def('berserker_tempest_rush', 'Tempest Rush', 'wind', 4, 4, 1, 3, 'any', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(23, 'wind'), push(2)], 'Sacrificial gale strike that blasts enemies back.', { selfHpCostPct: 10 }),
  def('berserker_maelstrom_fury', 'Maelstrom Fury', 'wind', 6, 5, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [{ kind: 'pull', tiles: 2, target: 'enemy', pullToCenter: true }, { kind: 'damage', amount: 22, element: 'wind', target: 'enemy', lifestealPct: 0.3 }], 'Draws nearby foes in and feeds on their blood.', { selfHpCostPct: 10 }),
  // Neutral (Self-damage boosts, swap, coagulation)
  def('berserker_blood_pact', 'Blood Pact', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [buff('dmg_pct', 25, 2, 'self')], 'Pays 10% max HP for +25% damage (stacks with passive).', { selfHpCostPct: 10 }),
  def('berserker_transposition', 'Transposition', 'neutral', 2, 2, 1, 5, 'any', false, 'single', 1, 1, 'unit', 'leap',
    [swp('unit')], 'Instantly swaps places with any unit.'),
  def('berserker_coagulation', 'Coagulation', 'neutral', 2, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [{ kind: 'shield', amount: 12, target: 'self', bonusPerMissingHpPct: 24 }], 'Hardens blood into a shield stronger at low HP.'),
  def('berserker_reckless_leap', 'Reckless Leap', 'neutral', 4, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp, buff('dmg_pct', 15, 2, 'self')], 'Bounds into the fray, paying blood for fury.', { selfHpCostPct: 10 }),
  def('berserker_undying_rage', 'Undying Rage', 'neutral', 6, 3, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [cln(1, 'self'), buff('dmg_pct', 35, 2, 'self'), buff('mp', 1, 2, 'self')], 'Purges debuffs and surges with +35% damage and +1 MP.', { selfHpCostPct: 10 }),

  // =========================================================================
  // 2. LINA — Archer (Wind / Fire / Water / Neutral)
  // =========================================================================
  // Wind
  def('archer_feather_shot', 'Feather Shot', 'wind', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(22, 'wind')], 'Reliable long-range fletched arrow.'),
  def('archer_retreat_shot', 'Retreat Shot', 'wind', 1, 2, 1, 4, 'star', true, 'single', 1, 1, 'unit', 'arrow',
    [dmg(10, 'wind'), { kind: 'self_push', tiles: 2, diagonalTiles: 1 }], 'Fires and kicks Lina backward along lines or diagonals.'),
  def('archer_gale_arrow', 'Gale Arrow', 'wind', 4, 3, 1, 5, 'star', true, 'single', 1, 1, 'enemy', 'arrow',
    [dmg(16, 'wind'), push(2, 'enemy', { diagonalTiles: 1 })], 'Repelling shot along cardinal lines or diagonals.'),
  def('archer_tailwind_volley', 'Tailwind Volley', 'wind', 9, 3, 3, 6, 'any', false, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(16, 'wind')], 'High-arc wind arrow that ignores Line of Sight.', { maxCastsPerTarget: 1 }),
  def('archer_hurricane_shaft', 'Hurricane Shaft', 'wind', 15, 4, 2, 7, 'linear', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(23, 'wind'), push(1, 'enemy', { pushFromCenter: true })], 'Explodes outward on impact.'),
  // Fire
  def('archer_spark_arrow', 'Spark Arrow', 'fire', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')], 'Ignited arrowhead.'),
  def('archer_flare_bolt', 'Flare Bolt', 'fire', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), resShred('fire', 15, 2)], 'Exposes target Fire resistance.', { maxCastsPerTarget: 1 }),
  def('archer_sun_volley', 'Sun Volley', 'fire', 4, 4, 2, 5, 'any', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(19, 'fire')], 'Rains burning arrows across a cross.'),
  def('archer_blaze_trap', 'Blaze Trap', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blaze Trap', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 18, element: 'fire' }, { kind: 'status', status: 'poison', value: 9, duration: 2, element: 'fire' }],
    }], 'Hidden incendiary snare with cross-blast.'),
  def('archer_supernova_arrow', 'Supernova Arrow', 'fire', 15, 4, 3, 6, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(28, 'fire')], 'Detonates a scorching solar burst.'),
  // Water
  def('archer_frost_arrow', 'Frost Arrow', 'water', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)], 'Chilling bolt that slows prey.'),
  def('archer_pin_down', 'Pin Down', 'water', 1, 3, 2, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(15, 'water'), st('mp_drain', 2, 1)], 'Pins a target’s movement.', { maxCastsPerTarget: 1 }),
  def('archer_icicle_pierce', 'Icicle Pierce', 'water', 4, 3, 2, 6, 'linear', true, 'line2', 1, 1, 'any', 'arrow',
    [dmg(18, 'water')], 'Pierces two tiles in a straight line.'),
  def('archer_rime_snare', 'Rime Snare', 'water', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Rime Snare', color: '#0ea5e9', duration: 3,
      effects: [{ kind: 'damage', amount: 15, element: 'water' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Hidden frost trap that steals MP.'),
  def('archer_glacial_skewer', 'Glacial Skewer', 'water', 15, 4, 3, 7, 'linear', true, 'single', 2, 1, 'enemy', 'arrow',
    [dmg(26, 'water'), st('ap_drain', 2, 1)], 'Long-range ice lance that numbs action points.'),
  // Neutral
  def('archer_eagle_eye', 'Eagle Eye', 'neutral', 1, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('range', 2, 2, 'ally'), buff('all_elem', 20, 2, 'ally')], 'Sharpens aim and elemental damage.'),
  def('archer_tumble', 'Tumble', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Quick evasive roll to an empty tile.'),
  def('archer_camouflage', 'Camouflage', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('mp', 1, 2, 'self')], 'Blends into cover for shield and speed.'),
  def('archer_grappling_hook', 'Grappling Hook', 'neutral', 12, 2, 2, 4, 'linear', true, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Zips along a straight line to an empty cell.'),
  def('archer_sharpshooter', 'Sharpshooter Stance', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 2, 1, 'self'), buff('guile', 20, 2, 'self')], 'Readies an extra burst of arrows.'),

  // =========================================================================
  // 3. MILA — Healer (Light / Water / Wind / Neutral)
  // =========================================================================
  // Light
  def('healer_radiant_word', 'Radiant Word', 'light', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'ally', 'heal',
    [heal(26, 'light', 'ally')], 'Warm hymn restoring an ally’s health.'),
  def('healer_sunbeam', 'Sunbeam', 'light', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(19, 'light'), resShred('light', 15, 2)], 'Searing shaft of daylight.'),
  def('healer_bloom_pulse', 'Bloom Pulse', 'light', 4, 4, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(18, 'light', 'ally'), dmg(15, 'light', 'enemy')], 'Heals allies and sears foes in a cross.'),
  def('healer_sanctuary_glyph', 'Sanctuary Glyph', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'heal',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Sanctuary Glyph', color: '#eab308', duration: 2,
      effects: [{ kind: 'heal', amount: 18, element: 'light' }, { kind: 'cleanse', count: 1 }],
    }], 'Soothing light glyph that heals and cleanses.', { rank3Aoe: 'circle2' }),
  def('healer_dawn_chorus', 'Dawn Chorus', 'light', 15, 4, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'heal',
    [heal(26, 'light', 'ally'), cln(1, 'ally')], 'Radiant wave mending and purifying allies.'),
  // Water
  def('healer_dew_bolt', 'Dew Bolt', 'water', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(23, 'water', 'ally'), dmg(19, 'water', 'enemy')], 'Dual-purpose bolt: heals allies or harms foes.'),
  def('healer_soothing_mist', 'Soothing Mist', 'water', 1, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'heal',
    [heal(15, 'water', 'ally')], 'Gentle restorative mist ignoring LoS.', { maxCastsPerTarget: 1 }),
  def('healer_time_sap', 'Time Sap', 'water', 4, 3, 1, 5, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(15, 'water'), st('ap_drain', 2, 1)], 'Slows an enemy’s tempo and steals AP.'),
  def('healer_tidal_font', 'Tidal Font', 'water', 9, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 1, 1)], 'Surging splash slowing foes in a cross.'),
  def('healer_deluge_renewal', 'Deluge Renewal', 'water', 15, 4, 0, 5, 'any', true, 'single', 2, 1, 'unit', 'beam',
    [heal(32, 'water', 'ally'), dmg(27, 'water', 'enemy'), st('ap_drain', 2, 1)], 'Powerful dual-tide cast.'),
  // Wind
  def('healer_zephyr_dart', 'Zephyr Dart', 'wind', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(14, 'wind')], 'Brisk air dart.'),
  def('healer_refreshing_breeze', 'Refreshing Breeze', 'wind', 1, 3, 0, 4, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), dmg(15, 'wind', 'enemy'), push(1, 'enemy')], 'Mends allies or nudges enemies back.'),
  def('healer_gale_ward', 'Gale Ward', 'wind', 4, 3, 1, 4, 'linear', true, 'single', 1, 1, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(16, 'wind', 'enemy'), push(2, 'enemy')], 'Boosts an ally’s stride or shoves an enemy.'),
  def('healer_cyclone_bell', 'Cyclone Bell', 'wind', 9, 3, 1, 4, 'any', false, 'ring1', 2, 1, 'any', 'shockwave',
    [dmg(15, 'wind'), push(1, 'enemy', { pushFromCenter: true })], 'Chimes outward to scatter adjacent foes.'),
  def('healer_tempest_blessing', 'Tempest Blessing', 'wind', 15, 4, 0, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(20, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(20, 'wind', 'enemy')], 'Blesses allies with speed while blasting foes.'),
  // Neutral
  def('healer_gust_of_wind', 'Gust of Wind', 'neutral', 1, 2, 1, 4, 'any', false, 'ring1', 1, 1, 'any', 'shockwave',
    [push(1, 'any', { pushFromCenter: true })], 'Pushes every unit adjacent to target tile outward.'),
  def('healer_breeze_tonic', 'Breeze Tonic', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'heal',
    [buff('ap', 2, 2, 'ally')], 'Invigorates an ally with extra AP.'),
  def('healer_aegis_veil', 'Aegis Veil', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 1, 1, 'ally', 'shield',
    [shd(22, 'ally'), cln(1, 'ally')], 'Shields an ally and clears one debuff.'),
  def('healer_rescue_swap', 'Rescue Swap', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'ally', 'leap',
    [swp('ally')], 'Trades places with an ally in danger.'),
  def('healer_guardian_angel', 'Guardian Angel', 'neutral', 18, 3, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'shield',
    [shd(35, 'ally'), buff('all_res', 20, 2, 'ally')], 'Heavy ward granting shield and elemental resistance.'),

  // =========================================================================
  // 4. ORIN — Paladin (Light / Earth / Water / Neutral)
  // =========================================================================
  // Light (Pure burst Smites)
  def('paladin_radiant_smite', 'Radiant Smite', 'light', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 21, element: 'light', target: 'enemy', bonusDmgIfTaunted: 6 }], 'Bursty holy smite; +6 dmg vs taunted foes.'),
  def('paladin_zeal_strike', 'Zeal Strike', 'light', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'light'), shd(8, 'self')], 'Righteous strike that raises a small shield.'),
  def('paladin_judgment_smite', 'Judgment Smite', 'light', 2, 4, 1, 2, 'any', true, 'single', 0, 1, 'enemy', 'beam',
    [dmg(24, 'light'), st('vulnerable', 15, 2)], 'Exposes the target while dealing heavy Light burst.'),
  def('paladin_sunbreaker', 'Sunbreaker', 'light', 4, 4, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 27, element: 'light', target: 'enemy', bonusDmgIfTaunted: 8 }], 'Crushing solar smite; +8 dmg vs taunted foes.'),
  def('paladin_divine_execution', 'Divine Execution', 'light', 6, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 34, element: 'light', target: 'enemy', bonusDmgBelowHpPct: { pct: 0.45, bonusPct: 30 } }], 'Finishing holy blow amplified below 45% HP.'),
  // Earth (Smite + Taunt / Grab / Push)
  def('paladin_bastion_smite', 'Bastion Smite', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(19, 'earth'), push(2)], 'Heavy shield smite that knocks foes back.'),
  def('paladin_oath_chain', 'Oath Chain', 'earth', 1, 2, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [pull(3), dmg(9, 'earth'), st('taunt', 1, 1)], 'Yanks a foe in and taunts them.'),
  def('paladin_shield_slam', 'Shield Slam', 'earth', 2, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(17, 'earth'), push(3), st('mp_drain', 1, 1)], 'Crushing bash for wall slams and slow.'),
  def('paladin_crushing_vow', 'Crushing Vow', 'earth', 4, 4, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(24, 'earth'), st('taunt', 1, 2), shd(10, 'self')], 'Locks down a foe with taunt and braces guard.'),
  def('paladin_cataclysm_smite', 'Cataclysm Smite', 'earth', 6, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'shockwave',
    [dmg(30, 'earth'), push(3), st('ap_drain', 1, 1)], 'Massive earth smite that shatters stance.'),
  // Water (Smite + Modest Heals & Cleanse)
  def('paladin_mending_smite', 'Mending Smite', 'water', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'water'), heal(9, 'water', 'self')], 'Tidal smite that mends Orin modestly.'),
  def('paladin_lay_on_hands', 'Lay on Hands', 'water', 1, 3, 0, 3, 'any', false, 'single', 0, 2, 'ally', 'heal',
    [heal(14, 'water', 'ally')], 'Modest emergency heal for an ally or self.'),
  def('paladin_purifying_smite', 'Purifying Smite', 'water', 2, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(19, 'water'), cln(1, 'self')], 'Cleansing water strike that purges a debuff.'),
  def('paladin_blessing_of_grace', 'Blessing of Grace', 'water', 4, 3, 0, 3, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(13, 'water', 'ally'), cln(1, 'ally'), shd(10, 'ally')], 'Soothes, cleanses, and lightly shields an ally.'),
  def('paladin_martyr_smite', 'Martyr Smite', 'water', 6, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(28, 'water'), heal(14, 'water', 'self'), shd(12, 'self')], 'Heavy water smite renewing health and shield.'),
  // Neutral (3 Moving Auras + Taunt + Charge)
  def('paladin_aura_protection', 'Aura of Protection', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [{ kind: 'activate_aura', auraKind: 'protection', radius: 3, value: 20, duration: 3 }], 'Moving aura: allies within 3 take -20% dmg.'),
  def('paladin_aura_dread', 'Aura of Dread', 'neutral', 2, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shockwave',
    [{ kind: 'activate_aura', auraKind: 'dread', radius: 3, value: 20, duration: 3 }], 'Moving aura: enemies within 3 deal -20% dmg.'),
  def('paladin_challenging_roar', 'Challenging Roar', 'neutral', 2, 2, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [st('taunt', 1, 2, 'enemy'), shd(12, 'self')], 'Taunts nearby enemies and raises shield.'),
  def('paladin_righteous_charge', 'Righteous Charge', 'neutral', 4, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(14, 'light'), st('taunt', 1, 1)], 'Charges a distant foe and forces their focus.'),
  def('paladin_aura_sanctuary', 'Aura of Sanctuary', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'heal',
    [{ kind: 'activate_aura', auraKind: 'sanctuary', radius: 3, value: 10, duration: 3 }, shd(10, 'self')], 'Moving aura: heals allies within 3 at turn start.'),

  // =========================================================================
  // 5. TINK — Artificer (Fire / Earth / Light / Neutral)
  // =========================================================================
  // Fire
  def('artificer_slag_shot', 'Slag Shot', 'fire', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')], 'Molten slug fired from a brass pistol.'),
  def('artificer_incendiary_bolt', 'Incendiary Bolt', 'fire', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), st('poison', 11, 2, 'enemy', 'fire')], 'Ignites targets for Fire burn damage.', { maxCastsPerTarget: 1 }),
  def('artificer_shrapnel_mortar', 'Shrapnel Mortar', 'fire', 4, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(20, 'fire'), st('vulnerable', 25, 1)], 'Indirect artillery leaving foes exposed.'),
  def('artificer_blast_mine', 'Blast Mine', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blast Mine', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 20, element: 'fire' }, { kind: 'push', tiles: 1 }],
    }], 'Explosive cross-blast proximity mine.'),
  def('artificer_hellfire_barrage', 'Hellfire Barrage', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(27, 'fire'), resShred('fire', 15, 2)], 'Heavy bombardment shredding Fire resistance.'),
  // Earth
  def('artificer_rivet_slug', 'Rivet Slug', 'earth', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(21, 'earth')], 'Dense steel rivet punch.'),
  def('artificer_caltrop_toss', 'Caltrop Toss', 'earth', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'earth'), st('mp_drain', 1, 1)], 'Scatters sharp spikes underfoot.', { maxCastsPerTarget: 1 }),
  def('artificer_drill_ram', 'Drill Ram', 'earth', 4, 3, 1, 1, 'linear', true, 'cone', 1, 1, 'enemy', 'slash',
    [dmg(19, 'earth'), push(1)], 'Steam-powered cone drill pushing enemies back.'),
  def('artificer_tremor_charge', 'Tremor Charge', 'earth', 9, 3, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(18, 'earth'), st('mp_drain', 2, 1)], 'Seismic canister crippling movement.'),
  def('artificer_siege_breaker', 'Siege Breaker', 'earth', 15, 4, 1, 5, 'linear', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(29, 'earth'), resShred('earth', 25, 2)], 'Armor-piercing rail shot.'),
  // Light
  def('artificer_bolt_wrench', 'Bolt Wrench', 'light', 1, 3, 0, 3, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [dmg(18, 'light', 'enemy'), heal(22, 'light', 'summon'), buff('all_elem', 20, 2, 'ally')], 'Zaps foes, repairs turrets, and tunes allies.'),
  def('artificer_arc_beam', 'Arc Beam', 'light', 1, 2, 1, 5, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'light')], 'Focused voltaic lance.'),
  def('artificer_magnetic_pull', 'Magnetic Pull', 'light', 4, 2, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(14, 'light'), pull(2)], 'Magnetized tether pulling a foe closer.'),
  def('artificer_tesla_coil', 'Tesla Coil', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Tesla Coil', color: '#eab308', duration: 2,
      effects: [{ kind: 'damage', amount: 16, element: 'light' }, { kind: 'status', status: 'ap_drain', value: 1, duration: 1 }],
    }], 'Shocking glyph that saps AP each turn.'),
  def('artificer_ion_cannon', 'Ion Cannon', 'light', 15, 4, 2, 6, 'linear', true, 'line2', 2, 1, 'any', 'beam',
    [dmg(28, 'light'), st('ap_drain', 2, 1)], 'Piercing beam overloading targets.'),
  // Neutral
  def('artificer_deploy_turret', 'Deploy Turret', 'neutral', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Clockwork Turret', maxHp: 72, ap: 4, mp: 0, baseElemPct: 10,
      spellIds: ['summon_turret_shot'], color: '#0d9488', accentColor: '#fef08a', immobile: true, preferredRange: 'ranged', maxActive: 2,
    }], 'Deploys an adaptive sentry matching Tink’s highest element.'),
  def('artificer_barricade', 'Barricade', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'shield',
    [shd(22, 'ally')], 'Rivets plating onto an ally or turret.', { maxCastsPerTarget: 1 }),
  def('artificer_overclock', 'Overclock', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('ap', 2, 1, 'ally'), buff('all_elem', 25, 1, 'ally'), st('overclock_explode', 26, 2, 'summon')], 'Boosts an ally; turrets explode after their turn.'),
  def('artificer_spring_pad', 'Spring Pad', 'neutral', 12, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Launches Tink to an open tile.'),
  def('artificer_deploy_beacon', 'Deploy Beacon', 'neutral', 18, 3, 1, 3, 'any', false, 'single', 5, 1, 'empty', 'shield',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Shield Beacon', maxHp: 90, ap: 4, mp: 0, baseElemPct: 0,
      spellIds: ['summon_beacon_pulse'], color: '#38bdf8', accentColor: '#fef08a', immobile: true, preferredRange: 'support', maxActive: 2,
    }], 'Deploys a beacon that shields and cleanses nearby allies.'),

  // =========================================================================
  // 6. VESPER — Summoner (Water / Earth / Dark / Neutral)
  // =========================================================================
  // Water
  def('summoner_dew_dart', 'Dew Dart', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(19, 'water')], 'Pure droplet lance.'),
  def('summoner_spirit_link', 'Spirit Link', 'water', 1, 2, 0, 4, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(20, 'water', 'ally'), shd(10, 'ally')], 'Heals and shields an ally or summon.'),
  def('summoner_mist_ripple', 'Mist Ripple', 'water', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [heal(16, 'water', 'ally'), dmg(15, 'water', 'enemy')], 'Soothing for allies, biting for foes.'),
  def('summoner_tidal_tether', 'Tidal Tether', 'water', 9, 3, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(18, 'water'), st('ap_drain', 2, 1)], 'Binds a foe’s actions in swirling water.'),
  def('summoner_fae_monsoon', 'Fae Monsoon', 'water', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [heal(24, 'water', 'ally'), dmg(24, 'water', 'enemy')], 'Tempest of spirit rain.'),
  // Earth
  def('summoner_thorn_lash', 'Thorn Lash', 'earth', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'earth')], 'Snap of briar vines.'),
  def('summoner_grasping_roots', 'Grasping Roots', 'earth', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(12, 'earth'), st('mp_drain', 2, 1)], 'Entangles a target’s feet.', { maxCastsPerTarget: 1 }),
  def('summoner_bramble_patch', 'Bramble Patch', 'earth', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(17, 'earth')], 'Erupts thorns across a cross.'),
  def('summoner_briar_snare', 'Briar Snare', 'earth', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Briar Snare', color: '#b45309', duration: 2,
      effects: [{ kind: 'damage', amount: 15, element: 'earth' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Thorn glyph draining MP on turn start.'),
  def('summoner_worldtree_wrath', 'Worldtree Wrath', 'earth', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(27, 'earth'), st('vulnerable', 25, 1)], 'Massive root upheaval exposing foes.'),
  // Dark
  def('summoner_spirit_bolt', 'Spirit Bolt', 'dark', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(21, 'dark')], 'Luminous mote from the spirit veil.'),
  def('summoner_hex_whisper', 'Hex Whisper', 'dark', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(11, 'dark'), st('poison', 11, 2, 'enemy', 'dark')], 'Curses a foe with Dark poison.', { maxCastsPerTarget: 1 }),
  def('summoner_soul_siphon', 'Soul Siphon', 'dark', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(17, 'dark'), heal(12, 'dark', 'self')], 'Steals vitality from the target.'),
  def('summoner_wailing_curse', 'Wailing Curse', 'dark', 9, 3, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(18, 'dark'), resShred('dark', 20, 2)], 'Shreds target Dark resistance.'),
  def('summoner_phantom_requiem', 'Phantom Requiem', 'dark', 15, 4, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'dark'), st('ap_drain', 1, 1)], 'Spectral chorus weakening foes in a cross.'),
  // Neutral
  def('summoner_summon_sprite', 'Summon Sprite', 'neutral', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'heal',
    [{
      kind: 'summon', summonKind: 'sprite', name: 'Meadow Sprite', maxHp: 60, ap: 6, mp: 4, baseElemPct: 10,
      spellIds: ['summon_sprite_bolt', 'summon_sprite_heal'], color: '#34d399', accentColor: '#a7f3d0', preferredRange: 'support', maxActive: 2,
    }], 'Calls an adaptive spirit that attacks or heals.'),
  def('summoner_wild_whip', 'Wild Whip', 'neutral', 2, 2, 1, 5, 'any', true, 'single', 1, 1, 'ally', 'beam',
    [buff('all_elem', 30, 2, 'summon'), buff('mp', 2, 2, 'summon'), buff('all_elem', 15, 2, 'non_summon_ally')], 'Spurs summons or empowers allies.'),
  def('summoner_summon_golem', 'Summon Golem', 'neutral', 6, 4, 1, 2, 'any', false, 'single', 5, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'golem', name: 'Bramble Golem', maxHp: 108, ap: 6, mp: 3, baseElemPct: 10,
      spellIds: ['summon_golem_bash'], color: '#6d28d9', accentColor: '#a7f3d0', heavyLocker: true, preferredRange: 'melee', maxActive: 2,
    }], 'Calls a heavy-locking adaptive golem.'),
  def('summoner_spirit_shift', 'Spirit Shift', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'summon', 'leap',
    [swp('summon')], 'Swaps places with an allied summon.'),
  def('summoner_pack_call', 'Pack Call', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [shd(20, 'self'), buff('ap', 1, 1, 'self'), shd(20, 'summon')], 'Fortifies Vesper and grants a burst of AP.'),

  // =========================================================================
  // 7. LYRA — Elementalist Mage (Fire / Water / Dark / Neutral)
  // =========================================================================
  // Fire
  def('mage_ember_lance', 'Ember Lance', 'fire', 1, 3, 1, 5, 'linear', true, 'line2', 0, 2, 'any', 'beam',
    [dmg(21, 'fire')], 'Piercing lance scorching two tiles.'),
  def('mage_cinder_bolt', 'Cinder Bolt', 'fire', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'fire')], 'Fast ember projectile.'),
  def('mage_flame_wave', 'Flame Wave', 'fire', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(18, 'fire')], 'Cross-shaped wave of fire.'),
  def('mage_meteor_glyph', 'Meteor Glyph', 'fire', 9, 4, 2, 5, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Meteor Glyph', color: '#ef4444', duration: 2,
      effects: [{ kind: 'damage', amount: 24, element: 'fire' }],
    }], 'Volatile Fire glyph (friendly fire ON).'),
  def('mage_cataclysm', 'Cataclysm', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(29, 'fire')], 'Incinerates a broad circular zone.'),
  // Water
  def('mage_ice_shard', 'Ice Shard', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)], 'Piercing shard slowing target movement.'),
  def('mage_snap_freeze', 'Snap Freeze', 'water', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(12, 'water'), st('ap_drain', 1, 1)], 'Quick chill sapping AP.', { maxCastsPerTarget: 1 }),
  def('mage_frost_nova', 'Frost Nova', 'water', 4, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 2, 1)], 'Freezes enemies in a cross.'),
  def('mage_glacier_push', 'Glacier Push', 'water', 9, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(18, 'water'), push(2)], 'Surges frost to shove foes away.'),
  def('mage_absolute_zero', 'Absolute Zero', 'water', 15, 4, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(27, 'water'), st('mp_drain', 3, 1), resShred('water', 20, 2)], 'Deep freeze immobilizing and shredding Water res.'),
  // Dark
  def('mage_chain_spark', 'Chain Spark', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(18, 'dark'), st('vulnerable', 25, 1)], 'Cracks defenses with void lightning.', { maxCastsPerTarget: 1 }),
  def('mage_void_pulse', 'Void Pulse', 'dark', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'dark')], 'Compact bolt of dark energy.'),
  def('mage_rift_pull', 'Rift Pull', 'dark', 4, 3, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(16, 'dark'), pull(2)], 'Pulls a target through a miniature rift.'),
  def('mage_entropy_rune', 'Entropy Rune', 'dark', 9, 3, 2, 5, 'any', false, 'single', 1, 1, 'enemy', 'beam',
    [dmg(20, 'dark'), st('ap_drain', 2, 1)], 'Indirect curse stealing AP.'),
  def('mage_singularity', 'Singularity', 'dark', 15, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'dark'), resShred('all_res', 15, 1)], 'Shreds all resistances across a cross.'),
  // Neutral
  def('mage_arcane_swap', 'Arcane Swap', 'neutral', 1, 2, 1, 5, 'any', true, 'single', 2, 1, 'unit', 'leap',
    [swp('unit')], 'Swaps positions with any unit in LoS.'),
  def('mage_mana_barrier', 'Mana Barrier', 'neutral', 2, 2, 0, 3, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(24, 'ally'), buff('all_elem', 20, 2, 'ally')], 'Shields and surges elemental power.'),
  def('mage_blink', 'Blink', 'neutral', 6, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Instant arcane step.'),
  def('mage_leyline_surge', 'Leyline Surge', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'beam',
    [buff('ap', 2, 1, 'self'), buff('range', 1, 2, 'self')], 'Channels bonus AP and spell range.'),
  def('mage_prismatic_ward', 'Prismatic Ward', 'neutral', 18, 3, 0, 3, 'any', false, 'cross1', 3, 1, 'any', 'shield',
    [shd(22, 'ally'), buff('all_res', 15, 2, 'ally')], 'Shields and fortifies allies in a cross.'),

  // =========================================================================
  // 8. KAEL — Martial Artist (Wind / Light / Dark / Neutral)
  // =========================================================================
  // Wind
  def('martial_gale_palm', 'Gale Palm', 'wind', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'wind')], 'Rapid wind-charged palm strike.'),
  def('martial_flying_kick', 'Flying Kick', 'wind', 1, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(19, 'wind')], 'Leaps down a line into a soaring kick.'),
  def('martial_dragon_push', 'Dragon Push', 'wind', 4, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(15, 'wind'), push(3)], 'Massive 3-tile knockback finisher.'),
  def('martial_whirlwind_kick', 'Whirlwind Kick', 'wind', 9, 3, 0, 0, 'any', false, 'ring1', 2, 1, 'self', 'shockwave',
    [dmg(18, 'wind'), push(1)], 'Spinning kick pushing adjacent foes back.'),
  def('martial_typhoon_strike', 'Typhoon Strike', 'wind', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(24, 'wind'), push(2)], 'Cone blast scattering enemies backward.'),
  // Light
  def('martial_sun_palm', 'Sun Palm', 'light', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(14, 'light')], 'Crisp radiant strike.'),
  def('martial_crescent_sweep', 'Crescent Sweep', 'light', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(17, 'light'), heal(10, 'light', 'self')], 'Wide staff-arc kick restoring chi.'),
  def('martial_chakra_burst', 'Chakra Burst', 'light', 4, 3, 0, 2, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [dmg(17, 'light', 'enemy'), heal(14, 'light', 'self')], 'Radiant pulse mending Kael.'),
  def('martial_golden_bell', 'Golden Bell', 'light', 9, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(19, 'light'), shd(18, 'self')], 'Striking palm that hardens Kael’s guard.'),
  def('martial_ascendant_fist', 'Ascendant Fist', 'light', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(27, 'light'), heal(18, 'light', 'self')], 'Cone of golden chi smashing foes.'),
  // Dark
  def('martial_shadow_jab', 'Shadow Jab', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'dark')], 'Low-cost venomous strike.'),
  def('martial_viper_fang', 'Viper Fang', 'dark', 1, 3, 1, 1, 'linear', true, 'line2', 0, 2, 'enemy', 'slash',
    [dmg(14, 'dark'), st('poison', 12, 2, 'enemy', 'dark')], 'Pierces two foes with nerve toxin.'),
  def('martial_pressure_point', 'Pressure Point', 'dark', 4, 3, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(15, 'dark'), st('ap_drain', 2, 1), st('vulnerable', 25, 1)], 'Paralyzes nerves for AP drain and vulnerability.'),
  def('martial_tendon_sweep', 'Tendon Sweep', 'dark', 9, 3, 1, 1, 'linear', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(17, 'dark'), st('mp_drain', 2, 1)], 'Wide sweep crippling enemy mobility.'),
  def('martial_death_touch', 'Death Touch', 'dark', 15, 4, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(31, 'dark'), resShred('dark', 25, 2)], 'Lethal dim-mak strike shredding Dark resistance.'),
  // Neutral
  def('martial_chi_stance', 'Chi Stance', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('all_elem', 25, 2, 'self'), buff('mp', 1, 2, 'self')], 'Enters a focused stance.'),
  def('martial_step_through', 'Step Through', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Flits to an open nearby cell.'),
  def('martial_submission', 'Submission', 'neutral', 6, 3, 1, 3, 'any', true, 'single', 4, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy', grappleDuration: 2 }], 'Jumps behind an enemy and locks both in a Grapple (caster AP halved).'),
  def('martial_breath_of_focus', 'Breath of Focus', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'heal',
    [cln(1, 'self'), buff('guile', 20, 2, 'self'), buff('all_res', 15, 2, 'self')], 'Centers breathing to shed debuffs and sharpen Guile.'),
  def('martial_flowing_counter', 'Flowing Counter', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 2, 1, 'self'), shd(25, 'self')], 'Readies a devastating counter burst.'),

  // =========================================================================
  // ENEMY SPELLS (17 Elemental Spells — Task 3 Profiles)
  // =========================================================================
  def('enemy_headbutt', 'Woolly Bump', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'earth')], 'A stubborn ramming charge.'),
  def('enemy_slime_spit', 'Bramble Spit', 'water', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'water'), st('poison', 6, 2, 'enemy', 'water')], 'Acidic glob that poisons targets.'),
  def('enemy_slime_bounce', 'Sticky Bounce', 'wind', 1, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(12, 'wind'), push(1)], 'Bounces into a hero and nudges them back.'),
  def('enemy_shiv', 'Rusty Shiv', 'fire', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(17, 'fire')], 'Jagged goblin stab.'),
  def('enemy_hamstring', 'Hamstring', 'earth', 1, 2, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(10, 'earth'), st('mp_drain', 1, 1)], 'Clips a hero’s heels.'),
  def('enemy_hex_bolt', 'Crippling Hex', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'dark'), st('ap_drain', 2, 1)], 'Specialist AP-draining hex.', { maxCastsPerTarget: 1 }),
  def('enemy_gob_heal', 'Moss Chant', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(22, 'water', 'ally')], 'Mends a wounded monster.'),
  def('enemy_hex_glyph', 'Hex Glyph', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Hex Glyph', color: '#9333ea', duration: 2,
      effects: [{ kind: 'damage', amount: 11, element: 'dark' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Drains MP from anyone standing inside.'),
  def('enemy_boss_stomp', 'Royal Stomp', 'earth', 1, 4, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'shockwave',
    [dmg(20, 'earth'), push(1)], 'Shakes the throne room.'),
  def('enemy_boss_decree', 'Crown Decree', 'light', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(21, 'light')], 'Blinding royal beam.'),
  def('enemy_boss_glyph', 'Royal Decree', 'fire', 1, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Royal Decree', color: '#ef4444', duration: 2,
      effects: [{ kind: 'damage', amount: 16, element: 'fire' }, { kind: 'status', status: 'vulnerable', value: 25, duration: 1 }],
    }], 'Scorching decree glyph.'),
  def('enemy_acid_lob', 'Acid Lob', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(14, 'water'), st('poison', 7, 2, 'enemy', 'water')], 'Corrosive spit.'),
  def('enemy_mire_slam', 'Mire Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(18, 'earth'), st('mp_drain', 1, 1)], 'Heavy mud-soaked slam.'),
  def('enemy_sludge_pull', 'Sludge Tendril', 'water', 1, 3, 2, 5, 'linear', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(11, 'water'), pull(2)], 'Yanks a distant hero through the mud.'),
  def('enemy_lethargy_spores', 'Lethargy Spores', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark'), st('mp_drain', 2, 1), st('ap_drain', 1, 1)], 'Specialist AP/MP-draining spores.', { maxCastsPerTarget: 1 }),
  def('enemy_spore_cloud', 'Spore Cloud', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Spore Cloud', color: '#9333ea', duration: 2,
      effects: [
        { kind: 'damage', amount: 11, element: 'dark' },
        { kind: 'status', status: 'poison', value: 7, duration: 2, element: 'dark' },
        { kind: 'status', status: 'ap_drain', value: 2, duration: 1 },
      ],
    }], 'Toxic fungal glyph draining AP.'),
  def('enemy_bog_mend', 'Bog Mend', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(24, 'water', 'ally')], 'Channels foul vitality into an ally.'),
  def('enemy_matriarch_lash', 'Matriarch Lash', 'dark', 1, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(22, 'dark'), pull(2), st('vulnerable', 25, 1)], 'Drags a hero closer and exposes them.'),
  def('enemy_bog_deluge', 'Bog Deluge', 'water', 1, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Bog Deluge', color: '#0ea5e9', duration: 2,
      effects: [
        { kind: 'damage', amount: 16, element: 'water' },
        { kind: 'status', status: 'poison', value: 10, duration: 2, element: 'water' },
        { kind: 'status', status: 'mp_drain', value: 2, duration: 1 },
      ],
    }], 'Floods a cross with venomous mire.'),

  // =========================================================================
  // ADAPTIVE SUMMON SPELLS
  // =========================================================================
  def('summon_turret_shot', 'Rivet Shot', 'light', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(18, 'light')], 'Fires a high-velocity bolt in the turret’s adaptive element.'),
  def('summon_beacon_pulse', 'Beacon Pulse', 'light', 1, 3, 0, 0, 'any', false, 'cross1', 0, 1, 'self', 'shield',
    [shd(16, 'ally'), cln(1, 'ally')], 'Shields and cleanses nearby allies.'),
  def('summon_sprite_bolt', 'Fey Spark', 'water', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(15, 'water')], 'Tiny dart of woodland energy.'),
  def('summon_sprite_heal', 'Dew Whisper', 'water', 1, 3, 1, 4, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(14, 'water', 'ally')], 'Restores a wounded ally.'),
  def('summon_golem_bash', 'Root Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'earth')], 'Heavy blow from thorny stone fists.'),

  // =========================================================================
  // 9. NYX — Assassin (Dark / Earth / Wind / Neutral)
  // =========================================================================
  // Dark — Critical & Burst
  def('assassin_shadow_shiv', 'Shadow Shiv', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(17, 'dark')], 'Guaranteed crit from stealth or backstab.', { guaranteedCritIf: ['backstab', 'from_invisibility'], rank3Perk: '+20% crit mult' }),
  def('assassin_mark_prey', 'Mark for Death', 'dark', 1, 2, 2, 5, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(10, 'dark'), { kind: 'status', status: 'marked', value: 25, duration: 2, target: 'enemy' }], 'Marks target for next crit (+25% dmg) and enables guaranteed crit.', { rank3Perk: 'Shreds 15% Dark res' }),
  def('assassin_throat_slit', 'Throat Slit', 'dark', 4, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 26, element: 'dark', target: 'enemy', bonusDmgBelowHpPct: { pct: 0.4, bonusPct: 35 } }], 'Lethal cut dealing +35% dmg below 40% HP; breaks stealth.', { guaranteedCritIf: ['from_invisibility'], refundApOnKill: 1, rank3Perk: 'Refund 1 AP on kill' }),
  def('assassin_dusk_fang', 'Dusk Fang', 'dark', 9, 3, 1, 3, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy' }, dmg(20, 'dark')], 'Dashes behind an enemy and slashes.', { guaranteedCritIf: ['backstab'], rank3Perk: 'Applies 15% vulnerable' }),
  def('assassin_eclipse_execute', 'Eclipse Execute', 'dark', 15, 4, 1, 2, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 36, element: 'dark', target: 'enemy', bonusDmgPerDebuffPct: 15 }], 'Guaranteed crit vs marked or from stealth; +15% dmg per debuff.', { guaranteedCritIf: ['target_marked', 'from_invisibility'], cdReduceOnCritKill: 1, rank3Perk: '-1 CD on crit kill' }),
  // Earth — Trap Network (breaksInvisibility: false)
  def('assassin_snare_trap', 'Snare Trap', 'earth', 1, 2, 1, 4, 'any', false, 'single', 0, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Snare Trap', color: '#b45309', duration: 3, chainBonusPct: 0.1,
      effects: [{ kind: 'damage', amount: 16, element: 'earth' }, { kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], 'Hidden snare draining MP. Safe for stealth.', { breaksInvisibility: false, rank3Perk: 'Triggers cross1 splash' }),
  def('assassin_repel_trap', 'Repel Trap', 'earth', 1, 2, 1, 4, 'any', false, 'single', 0, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Repel Trap', color: '#a16207', duration: 3, chainBonusPct: 0.1,
      effects: [{ kind: 'damage', amount: 12, element: 'earth' }, { kind: 'push', tiles: 2, pushFromCenter: true }],
    }], 'Pushes unit 2 tiles (chains into traps). Safe for stealth.', { breaksInvisibility: false, rank3Perk: 'Push distance becomes 3' }),
  def('assassin_drag_trap', 'Dragline Trap', 'earth', 4, 3, 1, 5, 'any', false, 'single', 1, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Dragline Trap', color: '#92400e', duration: 3, triggerAoe: 'cross1', chainBonusPct: 0.15,
      effects: [{ kind: 'damage', amount: 14, element: 'earth' }, { kind: 'pull', tiles: 2 }],
    }], 'Pulls nearby units toward trap center. Safe for stealth.', { breaksInvisibility: false, rank3Perk: '+15% dmg if chained' }),
  def('assassin_quicksand_trap', 'Quicksand Trap', 'earth', 9, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Quicksand Trap', color: '#78350f', duration: 3, triggerAoe: 'cross1', chainBonusPct: 0.1,
      effects: [
        { kind: 'damage', amount: 20, element: 'earth' },
        { kind: 'status', status: 'mp_drain', value: 2, duration: 1 },
        { kind: 'buff', stat: 'res_earth', amount: -15, duration: 2 },
      ],
    }], 'Slows and shreds Earth res in a cross. Safe for stealth.', { breaksInvisibility: false, rank3Perk: 'Adds grappled 1t' }),
  def('assassin_cataclysm_trap', 'Cataclysm Mine', 'earth', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Cataclysm Mine', color: '#ea580c', duration: 4, triggerAoe: 'circle1', chainBonusPct: 0.2,
      effects: [{ kind: 'damage', amount: 32, element: 'earth' }, { kind: 'push', tiles: 2, pushFromCenter: true }],
    }], 'Massive chain-detonation mine. Safe for stealth.', { breaksInvisibility: false, rank3Perk: '+20% chain escalation' }),
  // Wind — Escalating Poisons
  def('assassin_venom_dart', 'Venom Dart', 'wind', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [{ kind: 'status', status: 'poison', value: 12, duration: 3, element: 'wind', target: 'enemy', escalating: true }], 'Escalating poison (3t). Safe for stealth.', { breaksInvisibility: false, rank3Perk: '+3 poison base dmg' }),
  def('assassin_corrosive_mist', 'Corrosive Mist', 'wind', 1, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'beam',
    [dmg(10, 'wind'), { kind: 'status', status: 'poison', value: 9, duration: 2, element: 'wind', target: 'enemy', escalating: true }], 'Direct Wind blast plus escalating poison.', { rank3Aoe: 'circle1', rank3Perk: 'AoE upgrades to circle1' }),
  def('assassin_rupture_gale', 'Rupture Gale', 'wind', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(14, 'wind'), { kind: 'tick_poisons', consumeTurn: false }], 'Immediately ticks all poisons on target.', { rank3Perk: "Doesn't consume turnsLeft" }),
  def('assassin_pandemic_lash', 'Pandemic Lash', 'wind', 9, 3, 1, 4, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [{ kind: 'spread_poisons', radius: 2, bonusDuration: 1 }], 'Spreads target poisons to enemies within 2 tiles.', { breaksInvisibility: false, rank3Perk: 'Spread adds +1 turn' }),
  def('assassin_wither_tempest', 'Wither Tempest', 'wind', 15, 4, 1, 5, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [{ kind: 'status', status: 'poison', value: 20, duration: 3, element: 'wind', target: 'enemy', escalating: true, initialTurnsActive: 1 }], 'Escalating poison starting at Stage 2 (-1 MP).', { breaksInvisibility: false, rank3Perk: 'Ticks -1 AP immediately' }),
  // Neutral — Stealth, Placement & Utility
  def('assassin_vanish', 'Vanish', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [{ kind: 'invisibility', duration: 2, target: 'self' }, buff('mp', 1, 1, 'self')], 'Enter invisibility for 2 turns and gain +1 MP.', { breaksInvisibility: false, rank3Perk: 'Duration +1t (3t)' }),
  def('assassin_fear_shove', 'Dread Shove', 'neutral', 2, 2, 1, 2, 'linear', true, 'single', 1, 2, 'enemy', 'shockwave',
    [push(3)], 'Push 3 tiles with no direct dmg (safe for stealth).', { breaksInvisibility: false, rank3Perk: 'Works on diagonal' }),
  def('assassin_shadow_step', 'Shadow Step', 'neutral', 6, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Teleport to an empty cell without breaking stealth.', { breaksInvisibility: false, rank3Perk: 'Range +1' }),
  def('assassin_phantom_swap', 'Phantom Swap', 'neutral', 11, 2, 1, 4, 'any', false, 'single', 2, 1, 'unit', 'leap',
    [swp('unit'), buff('crit_chance', 15, 1, 'self')], 'Swap positions with any unit (triggers traps).', { breaksInvisibility: false, rank3Perk: 'Grants 15% crit chance' }),
  def('assassin_trap_detonate', 'Master Detonator', 'neutral', 17, 2, 1, 6, 'any', false, 'single', 3, 1, 'any', 'shockwave',
    [{ kind: 'detonate_trap', bonusChainPct: 0.25 }], 'Force-trigger a friendly trap immediately (safe for stealth).', { breaksInvisibility: false, rank3Perk: '+25% bonus chain dmg' }),

  // =========================================================================
  // 10. ROA — Placer/Support (Water / Wind / Earth / Neutral)
  // =========================================================================
  // Water — Debuffs & Pulls
  def('placer_undertow', 'Undertow', 'water', 1, 2, 2, 5, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'water'), pull(2)], 'Water current pulling a foe 2 tiles closer.', { rank3Perk: 'Pull distance becomes 3' }),
  def('placer_brine_splash', 'Brine Splash', 'water', 1, 3, 1, 4, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(15, 'water'), resShred('all_res', 15, 2)], 'Shreds 15% all resistances in a cross.', { rank3Perk: 'Shred becomes -20%' }),
  def('placer_mire_bind', 'Mire Bind', 'water', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(18, 'water'), st('mp_drain', 2, 1), st('vulnerable', 15, 1)], 'Slows and exposes target.', { rank3Perk: 'Adds ap_drain 1' }),
  def('placer_vortex_draw', 'Vortex Draw', 'water', 9, 3, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), { kind: 'pull', tiles: 1, target: 'enemy', pullToCenter: true }], 'Pulls all units in circle1 toward center.', { rank3Perk: 'Hits center for +8' }),
  def('placer_abyssal_dread', 'Abyssal Verdict', 'water', 15, 4, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'water'), st('vulnerable', 25, 2), resShred('all_res', 20, 2)], 'Heavy cross debuff shattering resistances.', { rank3Perk: 'Cleanse 1 buff from enemies' }),
  // Wind — High Mobility & Repositioning
  def('placer_gale_kick', 'Gale Kick', 'wind', 1, 2, 1, 1, 'linear', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'wind'), push(2)], 'Crisp melee kick shoving foes back 2 tiles.', { rank3Perk: 'Self gains +1 MP (1t)' }),
  def('placer_slipstream', 'Slipstream', 'wind', 1, 2, 1, 4, 'any', false, 'single', 1, 1, 'ally', 'leap',
    [swp('ally'), buff('mp', 1, 1, 'ally'), buff('mp', 1, 1, 'self')], 'Swap with an ally and boost both units MP.', { rank3Perk: 'Grants 14 shield to ally' }),
  def('placer_cyclone_leap', 'Cyclone Leap', 'wind', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'empty', 'leap',
    [tp, dmg(15, 'wind'), push(1, 'enemy', { pushFromCenter: true })], 'Teleport and knock adjacent foes outward.', { rank3Perk: 'AoE upgrades to ring1' }),
  def('placer_tailwind_surge', 'Tailwind Surge', 'wind', 9, 3, 0, 3, 'any', false, 'cross1', 2, 1, 'any', 'buff' as VfxKind,
    [buff('mp', 2, 1, 'ally'), buff('res_wind', 15, 2, 'ally')], 'Boosts ally mobility and wind resistance.', { rank3Perk: 'Cleanses 1 debuff' }),
  def('placer_tempest_toss', 'Tempest Toss', 'wind', 15, 4, 1, 4, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(24, 'wind'), push(3, 'enemy', { pushFromCenter: true })], 'Blasts and scatters all enemies outward.', { rank3Perk: '+50% collision bonus dmg' }),
  // Earth — Resistance, Guard & Throw Synergy
  def('placer_stone_palm', 'Stone Palm', 'earth', 1, 2, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(16, 'earth'), buff('all_res', 10, 2, 'self')], 'Solid strike stacking self resistance.', { rank3Perk: '+15% res per stack' }),
  def('placer_quake_slam', 'Quake Slam', 'earth', 1, 3, 1, 2, 'linear', true, 'staff', 0, 2, 'enemy', 'shockwave',
    [dmg(19, 'earth'), st('mp_drain', 1, 1)], 'Staff-arc slam slowing enemies.', { rank3Perk: 'Self gains 16 shield' }),
  def('placer_bulwark_throw', 'Bulwark Impact', 'earth', 4, 3, 1, 3, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 22, element: 'earth', target: 'enemy', bonusDmgIfThrownThisTurn: 10 }], 'Deals +10 bonus dmg if target was thrown this turn.', { rank3Perk: 'Applies taunt 1t' }),
  def('placer_granite_skin', 'Granite Skin', 'earth', 9, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [buff('all_res', 25, 2, 'self'), shd(28, 'self')], 'Massive guard boost and shield.', { rank3Perk: 'Reflects 10% dmg while active' }),
  def('placer_tectonic_drop', 'Tectonic Drop', 'earth', 15, 4, 1, 2, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [{ kind: 'damage', amount: 30, element: 'earth', target: 'enemy', bonusDmgIfCarrying: 12 }, resShred('earth', 15, 2), st('vulnerable', 15, 1)], 'Crushing drop dealing +12 dmg while carrying.', { rank3Perk: '+12 bonus if holding target' }),
  // Neutral — Carry, Throw & Support
  def('placer_hoist', 'Hoist', 'neutral', 1, 1, 1, 1, 'any', true, 'single', 0, 2, 'unit', 'leap',
    [{ kind: 'carry', target: 'unit' }], 'Carry an adjacent ally or enemy (heavy/boss immune).', { rank3Perk: 'Costs 0 AP once/turn' }),
  def('placer_hurl', 'Hurl', 'neutral', 2, 2, 1, 5, 'any', false, 'single', 0, 2, 'empty', 'leap',
    [{ kind: 'throw', range: 5, allyShield: 10 }], 'Throw carried unit. Enemies take fall dmg and trigger zones.', { rank3Perk: 'Range becomes 6' }),
  def('placer_anchor_ward', 'Anchor Ward', 'neutral', 6, 2, 0, 3, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(25, 'ally'), buff('all_res', 15, 2, 'ally')], 'Grants ally heavy shield and resistance.', { rank3Perk: 'Duration +1t' }),
  def('placer_rescue_pull', 'Rescue Pull', 'neutral', 11, 2, 2, 6, 'linear', false, 'single', 2, 1, 'ally', 'beam',
    [{ kind: 'pull', tiles: 5, target: 'any' }, cln(1, 'ally')], 'Pulls an ally safely adjacent and cleanses 1 debuff.', { rank3Perk: 'Grants +1 MP to ally' }),
  def('placer_colossus_pact', 'Colossus Pact', 'neutral', 17, 3, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 1, 2, 'self'), buff('mp', 1, 2, 'self'), buff('all_res', 20, 2, 'self'), { kind: 'status', status: 'push_immune', value: 1, duration: 2, target: 'self' }], 'Ultimate anchor buff: AP, MP, res, and push immunity.', { rank3Perk: 'Shields nearby allies 20' }),

  // =========================================================================
  // 11. SOREN — Spellsword (Light / Fire / Dark / Neutral)
  // =========================================================================
  // Light — Boosts, Wards & Empowered Cleave
  def('spellsword_sun_edge', 'Sun Edge', 'light', 1, 2, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'light'), { kind: 'arcane_charge', delta: 1 }, buff('all_elem', 10, 2, 'self')], 'Melee strike building +1 Arcane Charge and +10% all elem.', { rank3Perk: '+1 shield per hit' }),
  def('spellsword_aegis_arc', 'Aegis Arc', 'light', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(24, 'light'), { kind: 'arcane_charge', delta: 1 }, shd(14, 'self')], 'Staff cleave granting +1 Charge and shield.', { rank3Perk: 'Shield becomes 20' }),
  def('spellsword_prism_wave', 'Prism Wave', 'light', 4, 3, 2, 4, 'any', true, 'cross1', 1, 1, 'any', 'beam',
    [dmg(12, 'light'), shd(8, 'ally')], 'Consumes up to 2 Charges (+11 dmg & +6 ally shield/stack).', { chargeConsume: 2, chargeDmgPerStack: 11, chargeShieldPerStack: 6, rank3Aoe: 'circle1', rank3Perk: 'AoE becomes circle1' }),
  def('spellsword_radiant_lunge', 'Radiant Lunge', 'light', 9, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(24, 'light', 20), { kind: 'arcane_charge', delta: 1 }], 'Charges into battle for shield and +1 Charge.', { rank3Perk: 'Cleanse 1 debuff on self' }),
  def('spellsword_halo_nova', 'Halo Nova', 'light', 15, 4, 0, 3, 'any', false, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(16, 'light'), shd(15, 'ally')], 'Consumes up to 3 Charges (+13 dmg/stack) in a huge nova.', { chargeConsume: 3, chargeDmgPerStack: 13, rank3Perk: 'Grants +15% all_res (1t)' }),
  // Fire — Mid-Range Large AoE Magic
  def('spellsword_ember_sigil', 'Ember Sigil', 'fire', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(11, 'fire')], 'Consumes up to 1 Charge for +14 dmg.', { chargeConsume: 1, chargeDmgPerStack: 14, rank3Perk: 'Applies 5 Fire burn (2t)' }),
  def('spellsword_flame_sweep', 'Flame Sweep', 'fire', 1, 3, 1, 1, 'linear', true, 'cone', 0, 2, 'enemy', 'slash',
    [dmg(25, 'fire'), { kind: 'arcane_charge', delta: 1 }], 'Fiery cone sweep building +1 Charge.', { rank3Perk: '+1 MP (1t) on hit' }),
  def('spellsword_cinder_burst', 'Cinder Burst', 'fire', 4, 4, 2, 5, 'any', true, 'circle1', 1, 1, 'any', 'shockwave',
    [dmg(14, 'fire')], 'Consumes up to 2 Charges (+14 dmg/stack).', { chargeConsume: 2, chargeDmgPerStack: 14, rank3Perk: 'Self +15% all_elem (1t)' }),
  def('spellsword_pyre_step', 'Pyre Step', 'fire', 9, 3, 2, 4, 'any', false, 'ring1', 2, 1, 'empty', 'leap',
    [tp, dmg(22, 'fire'), { kind: 'arcane_charge', delta: 1 }], 'Teleport, blast ring1, and gain +1 Charge.', { rank3Perk: 'Leaves 5 Fire burn' }),
  def('spellsword_meteor_arcana', 'Meteor Arcana', 'fire', 15, 4, 2, 5, 'any', true, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(18, 'fire')], 'Consumes up to 3 Charges (+16 dmg/stack) in a massive meteor.', { chargeConsume: 3, chargeDmgPerStack: 16, rank3Perk: 'Adds vulnerable 15%' }),
  // Dark — Melee AoE & Siphon
  def('spellsword_void_slash', 'Void Slash', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [{ kind: 'damage', amount: 19, element: 'dark', target: 'enemy', lifestealPct: 0.3 }, { kind: 'arcane_charge', delta: 1 }], 'Drains 30% life and gains +1 Charge.', { rank3Perk: '+5% crit chance' }),
  def('spellsword_reaper_arc', 'Reaper Arc', 'dark', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(25, 'dark'), resShred('dark', 10, 2), { kind: 'arcane_charge', delta: 1 }], 'Staff slash shredding Dark res and gaining +1 Charge.', { rank3Perk: 'Res shred becomes -18%' }),
  def('spellsword_dusk_cleave', 'Dusk Cleave', 'dark', 4, 3, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'shockwave',
    [dmg(28, 'dark'), { kind: 'arcane_charge', delta: 1, perTwoTargets: true }], 'Ring cleave granting +1 Charge per 2 targets (max +2).', { rank3Perk: 'Heals 8 per target hit' }),
  def('spellsword_shadow_lance', 'Shadow Lance', 'dark', 9, 3, 2, 5, 'linear', true, 'line2', 1, 1, 'any', 'beam',
    [dmg(14, 'dark')], 'Consumes up to 2 Charges (+12 dmg & +10% lifesteal/stack).', { chargeConsume: 2, chargeDmgPerStack: 12, chargeLifestealPerStack: 0.1, rank3Perk: 'Range +1' }),
  def('spellsword_umbral_storm', 'Umbral Storm', 'dark', 15, 4, 1, 2, 'linear', true, 'hammer', 2, 1, 'enemy', 'shockwave',
    [{ kind: 'damage', amount: 22, element: 'dark', target: 'enemy', lifestealPct: 0.25 }], 'Consumes up to 3 Charges (+14 dmg/stack) and siphons 25%.', { chargeConsume: 3, chargeDmgPerStack: 14, refundChargeOnKill: 1, rank3Perk: 'Refunds 1 Charge on kill' }),
  // Neutral — Weaving, Mobility & Protection
  def('spellsword_arcane_edge', 'Arcane Edge', 'neutral', 1, 1, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [{ kind: 'arcane_charge', delta: 2 }, buff('all_elem', 15, 2, 'self')], 'Gain +2 Arcane Charges and +15% all elem.', { rank3Perk: 'Grants +10% crit (1t)' }),
  def('spellsword_blink_strike', 'Blink Strike', 'neutral', 2, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp, buff('mp', 1, 1, 'self')], 'Teleport to empty cell and gain +1 MP.', { rank3Perk: 'Range +1' }),
  def('spellsword_runic_ward', 'Runic Ward', 'neutral', 6, 2, 0, 2, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [{ kind: 'shield', amount: 22, target: 'ally', bonusPerCharge: 5 }], 'Shields ally (+5 per Charge held, not consumed).', { rank3Perk: 'Cleanse 1 debuff' }),
  def('spellsword_spell_parry', 'Spell Parry', 'neutral', 11, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('all_res', 20, 2, 'self'), { kind: 'status', status: 'spell_parry', value: 1, duration: 2, target: 'self' }], '+20% all res; next hit received grants +1 Charge.', { rank3Perk: 'Grants 20 shield' }),
  def('spellsword_convergence', 'Convergence', 'neutral', 17, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'beam',
    [{ kind: 'arcane_charge', delta: 0, fillToMax: true }, buff('ap', 1, 1, 'self')], 'Fill to 5 Arcane Charges and gain +1 AP.', { rank3Perk: '+15% crit_mult (1t)' }),

  // =========================================================================
  // 12. LYRA — Alchemist (Fire / Water / Light / Neutral)
  // =========================================================================
  // Fire — Volatile Flasks & Ignite
  def('alchemist_ember_flask', 'Ember Flask', 'fire', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'any', 'arrow',
    [dmg(15, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Fire Puddle', color: '#ef4444', duration: 2, element: 'fire',
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 10, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 6, element: 'fire' }],
    }], 'Leaves a Fire puddle (allies +10% elem / enemies 6 Fire dmg).', { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_alembic_toss', 'Alembic Toss', 'fire', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(16, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Fire Puddle', color: '#ef4444', duration: 2, element: 'fire',
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 10, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 6, element: 'fire' }],
    }], 'Tosses a cross1 Fire puddle.', { rank3Perk: '+3 puddle Fire dmg' }),
  def('alchemist_flash_burn', 'Flash Burn', 'fire', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(20, 'fire'), resShred('fire', 15, 2), { kind: 'ignite_puddles', bonusDmg: 10 }], 'Shreds Fire res and ignites existing puddles for +10.', { rank3Aoe: 'circle1', rank3Perk: 'AoE becomes circle1' }),
  def('alchemist_magma_vial', 'Magma Vial', 'fire', 9, 3, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(22, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Magma Puddle', color: '#dc2626', duration: 3, element: 'fire',
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 12, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 8, element: 'fire' }, { kind: 'status', status: 'vulnerable', value: 10, duration: 1 }],
    }], 'Volatile circle1 Fire puddle inflicting vulnerable.', { rank3Perk: 'Allies gain +1 MP inside' }),
  def('alchemist_inferno_distill', 'Inferno Distillate', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(30, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Scorched Puddle', color: '#b91c1c', duration: 3, element: 'fire', doubleReaction: true,
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 15, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 10, element: 'fire' }],
    }], 'Double-triggers reactions on overlapped puddles.', { rank3Perk: 'Leaves 3t scorched puddle' }),
  // Water — Elixir Puddles & Debuffs
  def('alchemist_tonic_flask', 'Tonic Flask', 'water', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'unit', 'arrow',
    [heal(16, 'water', 'ally'), dmg(13, 'water'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Water Puddle', color: '#0ea5e9', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 6, element: 'water' }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], 'Heals ally / damages foe and leaves a Water puddle.', { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_mist_bomb', 'Mist Bomb', 'water', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(14, 'water'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Mist Puddle', color: '#0284c7', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 8, element: 'water' }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], 'Cross1 Water puddle mending allies and shredding foes.', { rank3Perk: 'Duration +1t' }),
  def('alchemist_frost_brine', 'Frost Brine', 'water', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(18, 'water'), st('mp_drain', 1, 1), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Brine Puddle', color: '#0369a1', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 6, element: 'water' }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], 'Chilling flask draining MP and leaving a Water puddle.', { rank3Perk: 'Adds ap_drain 1' }),
  def('alchemist_soothing_pool', 'Soothing Pool', 'water', 9, 3, 1, 5, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [heal(22, 'water', 'ally'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Soothing Pool', color: '#38bdf8', duration: 3, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 8, element: 'water' }, { kind: 'cleanse', count: 1 }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], 'Restorative Water puddle cleansing allies each turn.', { rank3Perk: 'Allies gain 12 shield' }),
  def('alchemist_deluge_flask', 'Deluge Flask', 'water', 15, 4, 2, 5, 'any', false, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(22, 'water'), heal(22, 'water', 'ally'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Deluge Pool', color: '#0ea5e9', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 10, element: 'water' }],
      enemyEffects: [{ kind: 'damage', amount: 8, element: 'water' }],
    }], 'Massive circle2 Water puddle.', { rank3Perk: 'Triggers reactions twice' }),
  // Light — Radiant Catalysts & Buff Puddles
  def('alchemist_lumen_vial', 'Lumen Vial', 'light', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'any', 'arrow',
    [dmg(14, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Light Puddle', color: '#eab308', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'shield', amount: 10 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], 'Leaves a Light puddle shielding allies and shredding foes.', { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_sun_elixir', 'Sun Elixir', 'light', 1, 3, 1, 5, 'any', true, 'cross1', 0, 2, 'any', 'heal',
    [buff('all_elem', 15, 2, 'ally'), dmg(15, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Sun Puddle', color: '#facc15', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'shield', amount: 10 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], 'Buffs allies, blasts foes, and leaves a Light puddle.', { rank3Perk: 'Duration +1t' }),
  def('alchemist_purify_spray', 'Purify Spray', 'light', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'heal',
    [cln(1, 'ally'), dmg(18, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Pure Puddle', color: '#fde047', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'cleanse', count: 1 }, { kind: 'shield', amount: 8 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], 'Cleanses allies and leaves a Light puddle.', { rank3Perk: 'Cleanse becomes 2' }),
  def('alchemist_golden_catalyst', 'Golden Catalyst', 'light', 9, 3, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'beam',
    [dmg(20, 'light'), { kind: 'expand_puddles' }], 'Expands touched puddles by 1 tile and adds +1t.', { rank3Perk: 'Allies gain +1 AP (1t)' }),
  def('alchemist_panacea_flask', 'Panacea Flask', 'light', 15, 4, 1, 5, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [shd(26, 'ally'), buff('all_res', 15, 2, 'ally'), dmg(26, 'light'), st('vulnerable', 20, 2)], 'Massive radiant buff/debuff flask.', { rank3Perk: 'Leaves Light puddle (3t)' }),
  // Neutral — Mixing, Propulsion & Utility
  def('alchemist_splash_step', 'Splash Step', 'neutral', 1, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp, {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Splash Puddle', color: '#0ea5e9', duration: 1, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 5, element: 'water' }],
      enemyEffects: [{ kind: 'damage', amount: 5, element: 'water' }],
    }], 'Dash to empty cell and leave a 1-turn puddle.', { rank3Perk: 'Range +1' }),
  def('alchemist_stir_draft', 'Stirring Draft', 'neutral', 2, 2, 1, 4, 'any', true, 'cross1', 1, 2, 'any', 'shockwave',
    [{ kind: 'push_to_puddle', tiles: 1 }], 'Pulls enemies 1 tile toward the nearest puddle.', { rank3Perk: 'Push distance becomes 2' }),
  def('alchemist_distill', 'Distill', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 1, 2, 'self'), buff('guile', 20, 2, 'self')], 'Boosts AP and Guile for 2 turns.', { rank3Perk: 'Refreshes lowest CD' }),
  def('alchemist_volatile_mix', 'Volatile Mix', 'neutral', 11, 2, 1, 5, 'any', false, 'single', 2, 1, 'any', 'shockwave',
    [{ kind: 'trigger_puddle', bonusReactionPct: 0.3 }], 'Force-triggers a puddle immediate tick on all occupants.', { rank3Perk: '+30% reaction bonus' }),
  def('alchemist_magnum_opus', 'Magnum Opus', 'neutral', 17, 3, 2, 5, 'any', false, 'circle1', 4, 1, 'any', 'shockwave',
    [{ kind: 'all_reactions' }], 'Triggers Scalding Steam, Solar Flare, and Elixir Mist in circle1.', { rank3Perk: 'Leaves 2t prismatic puddle' }),

  // =========================================================================
  // MODULAR ARCHETYPE ENEMY SPELLS (Re-skinned per Biome Element)
  // =========================================================================
  // Bruiser
  def('mod_bruiser_slam', 'Crushing Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(17, 'earth'), push(1)], 'Heavy blow that drives the target back.'),
  def('mod_bruiser_charge', 'Battering Charge', 'earth', 1, 3, 2, 4, 'linear', true, 'single', 2, 1, 'enemy', 'leap',
    [{ kind: 'charge', target: 'enemy', damageAmount: 16, element: 'earth', shieldAmount: 10 }], 'Closes the gap and slams into a hero.'),
  def('mod_bruiser_cleave', 'Wide Cleave', 'earth', 1, 4, 1, 1, 'any', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(18, 'earth')], 'Sweeps three tiles across the front.'),
  def('mod_bruiser_rage', 'Blood Frenzy', 'earth', 1, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shockwave',
    [buff('all_elem', 25, 2, 'self'), shd(14, 'self')], 'Surges with raw aggression.'),

  // Skirmisher
  def('mod_skirm_rend', 'Flank Rend', 'wind', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'wind'), st('vulnerable', 20, 1)], 'Swift strike that exposes armor.'),
  def('mod_skirm_venom', 'Venom Cut', 'water', 1, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(11, 'water'), st('poison', 7, 2, 'enemy', 'water')], 'Quick slash coated in venom.'),
  def('mod_skirm_vault', 'Skirmish Vault', 'wind', 1, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Leaps cleanly to a flanking tile.'),
  def('mod_skirm_hamstring', 'Ankle Slice', 'wind', 1, 2, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(10, 'wind'), st('mp_drain', 1, 1)], 'Clips mobility to trap a foe.'),

  // Sniper
  def('mod_sniper_bolt', 'Piercing Shot', 'fire', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(15, 'fire')], 'Long-range elemental projectile.'),
  def('mod_sniper_volley', 'Scatter Volley', 'fire', 1, 4, 2, 5, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(13, 'fire')], 'Explosive shot striking a small cross.'),
  def('mod_sniper_pushshot', 'Repelling Shot', 'wind', 1, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'arrow',
    [dmg(11, 'wind'), push(2)], 'Shoves encroaching melee back.'),
  def('mod_sniper_mark', 'Hunter’s Mark', 'dark', 1, 2, 2, 6, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [st('vulnerable', 25, 2)], 'Marks a target to take +25% damage.'),

  // Hexer
  def('mod_hex_curse', 'Withering Hex', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark'), st('ap_drain', 1, 1)], 'Drains AP with a lingering curse.', { maxCastsPerTarget: 1 }),
  def('mod_hex_mend', 'Dark Mend', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(22, 'water', 'ally')], 'Restores an ally’s vitality.'),
  def('mod_hex_ward', 'Rite of Shell', 'light', 1, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(22, 'ally')], 'Wraps an ally in a protective barrier.'),
  def('mod_hex_glyph', 'Curse Glyph', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Curse Glyph', color: '#9333ea', duration: 2,
      effects: [{ kind: 'damage', amount: 11, element: 'dark' }, { kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], 'Inscribes a draining glyph.'),
  def('mod_hex_shred', 'Frailty Pulse', 'dark', 1, 3, 1, 4, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(10, 'dark'), buff('all_res', -15, 2, 'enemy')], 'Corrodes a hero’s elemental resistances.'),

  // Locker
  def('mod_locker_pull', 'Iron Grasp', 'earth', 1, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(12, 'earth'), pull(2)], 'Drags a hero straight into melee lock.'),
  def('mod_locker_taunt', 'Iron Challenge', 'earth', 1, 2, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shield',
    [st('taunt', 1, 1, 'enemy'), shd(18, 'self')], 'Forces nearby heroes to focus the locker.'),
  def('mod_locker_bash', 'Shield Bash', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(15, 'earth'), st('mp_drain', 1, 1)], 'Heavy bash that pins enemies in place.'),
  def('mod_locker_fortify', 'Stone Aegis', 'earth', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(24, 'self'), buff('all_res', 15, 2, 'self')], 'Hardens defenses on a chokepoint.'),

  // Assassin
  def('mod_assn_strike', 'Shadow Fang', 'dark', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'dark')], 'High-burst backline strike.'),
  def('mod_assn_blink', 'Shadow Blink', 'dark', 1, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Blinks behind cover or onto the backline.'),
  def('mod_assn_expose', 'Lethal Mark', 'dark', 1, 2, 1, 2, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [st('vulnerable', 25, 2), dmg(9, 'dark')], 'Exposes a squishy hero before bursting.'),
  def('mod_assn_poison', 'Rupture Blade', 'dark', 1, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(13, 'dark'), st('poison', 8, 2, 'enemy', 'dark')], 'Leaves a deep venomous wound.'),

  // Summoner
  def('mod_sum_spawn', 'Raise Minion', 'dark', 1, 4, 1, 3, 'any', false, 'single', 3, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'sprite', name: 'Biome Thrall', maxHp: 28, ap: 6, mp: 3, baseElemPct: 10,
      spellIds: ['enemy_headbutt'], color: '#64748b', accentColor: '#cbd5e1', preferredRange: 'melee', maxActive: 2,
    }], 'Calls forth a minor thrall to overwhelm foes.'),
  def('mod_sum_rally', 'War Chorus', 'light', 1, 3, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'heal',
    [buff('all_elem', 20, 2, 'ally'), shd(12, 'ally')], 'Empowers nearby allies.'),
  def('mod_sum_bolt', 'Spirit Bolt', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark')], 'Ranged bolt of ambient energy.'),
  def('mod_sum_totem', 'Warding Totem', 'light', 1, 3, 1, 3, 'any', false, 'single', 3, 1, 'empty', 'shield',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Rune Totem', maxHp: 24, ap: 4, mp: 0, baseElemPct: 5,
      spellIds: ['summon_beacon_pulse'], color: '#94a3b8', accentColor: '#facc15', immobile: true, preferredRange: 'support', maxActive: 1,
    }], 'Places an immobile totem that shields allies.'),
];

export const SPELLS: Record<string, Spell> = Object.fromEntries(ALL_SPELLS.map((s) => [s.id, s]));

export const MAX_SPELL_RANK = 3;

export function getRank3PerkLabel(spell: Spell): string {
  if (spell.rank3Aoe) return 'AoE → Circle 2';
  if (spell.cooldown >= 2) return '-1 CD';
  if (spell.maxRange >= 2 && spell.rangeModifiable !== false) return '+1 Range';
  if (spell.effects.some((e) => e.kind === 'push' || e.kind === 'pull')) return '+1 Push/Pull';
  if (spell.effects.some((e) => e.kind === 'status' || e.kind === 'buff')) return '+1 Turn';
  return '+15% Power';
}

export function getScaledSpell(spellId: string, rank = 1): Spell | undefined {
  const base = SPELLS[spellId];
  if (!base) return undefined;
  const clamped = Math.max(1, Math.min(MAX_SPELL_RANK, Math.floor(rank)));
  if (clamped <= 1) return base;

  const isRank3 = clamped === 3;
  const perk = isRank3 ? getRank3PerkLabel(base) : null;
  const mult = clamped === 2 ? 1.2 : perk === '+15% Power' ? 1.55 : 1.4;

  const effects = base.effects.map((eff) => {
    if (eff.kind === 'damage' || eff.kind === 'heal' || eff.kind === 'shield') {
      return { ...eff, amount: Math.round(eff.amount * mult) };
    }
    if (eff.kind === 'charge') {
      return {
        ...eff,
        damageAmount: Math.round(eff.damageAmount * mult),
        shieldAmount: eff.shieldAmount ? Math.round(eff.shieldAmount * mult) : undefined,
      };
    }
    if (eff.kind === 'summon') {
      return { ...eff, maxHp: Math.round(eff.maxHp * mult) };
    }
    if (eff.kind === 'buff') {
      return {
        ...eff,
        amount: Math.round(eff.amount * mult),
        duration: perk === '+1 Turn' ? eff.duration + 1 : eff.duration,
      };
    }
    if (eff.kind === 'status') {
      return {
        ...eff,
        value: eff.status === 'overclock_explode' || eff.status === 'poison'
          ? Math.round(eff.value * mult)
          : eff.value,
        duration: perk === '+1 Turn' ? eff.duration + 1 : eff.duration,
      };
    }
    if (eff.kind === 'push' || eff.kind === 'pull') {
      return { ...eff, tiles: perk === '+1 Push/Pull' ? eff.tiles + 1 : eff.tiles };
    }
    if (eff.kind === 'place_zone') {
      const scaleZoneList = (list?: typeof eff.effects) =>
        list?.map((ze) => {
          if (ze.kind === 'damage' || ze.kind === 'heal' || ze.kind === 'shield') {
            return { ...ze, amount: Math.round(ze.amount * mult) };
          }
          if (ze.kind === 'push' && perk === '+1 Push/Pull') {
            return { ...ze, tiles: ze.tiles + 1 };
          }
          if (ze.kind === 'status' && perk === '+1 Turn') {
            return { ...ze, duration: ze.duration + 1 };
          }
          return ze;
        });
      return {
        ...eff,
        effects: scaleZoneList(eff.effects) ?? eff.effects,
        allyEffects: scaleZoneList(eff.allyEffects),
        enemyEffects: scaleZoneList(eff.enemyEffects),
      };
    }
    return eff;
  });

  return {
    ...base,
    aoe: isRank3 && base.rank3Aoe ? base.rank3Aoe : base.aoe,
    cooldown: perk === '-1 CD' ? Math.max(0, base.cooldown - 1) : base.cooldown,
    maxRange: perk === '+1 Range' ? base.maxRange + 1 : base.maxRange,
    effects,
  };
}

export function getUnitSpell(unit: CombatUnit | undefined, spellId: string): Spell | undefined {
  if (unit?.customSpells?.[spellId]) return unit.customSpells[spellId];
  return getScaledSpell(spellId, unit?.spellRanks?.[spellId] ?? 1);
}
