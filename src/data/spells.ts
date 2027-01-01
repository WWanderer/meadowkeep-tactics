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
      | 'critMultOnKill'
      | 'rank3Perk'
    >
  >,
): Spell {
  return {
    id,
    name,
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
  duration = 2,
): SpellEffect => ({ kind: 'shield', amount, target, duration });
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
  status: 'poison' | 'vulnerable' | 'fortify' | 'ap_drain' | 'mp_drain' | 'taunt' | 'overclock_explode',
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
  // 1. BRAM — Berserker (Fire / Earth / Wind / Neutral)
  // =========================================================================
  // Fire (Highest raw damage output)
  def('berserker_cinder_leech', 'Cinder Leech', 'fire', 1, 3, 1, 3, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 17, element: 'fire', target: 'enemy', lifestealPct: 0.5 }], { rangeModifiable: false }),
  def('berserker_searing_sweep', 'Searing Sweep', 'fire', 1, 2, 1, 3, 'linear', true, 'staff', 0, 2, 'any', 'slash',
    [dmg(13, 'fire'), push(1)], { rangeModifiable: false }),
  def('berserker_crimson_nova', 'Crimson Nova', 'fire', 4, 4, 1, 2, 'any', true, 'circle2', 0, 1, 'any', 'shockwave',
    [
      { kind: 'damage', amount: 20, element: 'fire', target: 'enemy', lifestealPct: 0.5 },
      { kind: 'buff', stat: 'all_elem', amount: 20, duration: 2, target: 'self', sourceId: 'berserker_crimson_nova', replaceBySource: true, stealPerEnemyHit: true },
    ], { rangeModifiable: false }),
  def('berserker_thermal_sunder', 'Thermal Sunder', 'fire', 9, 3, 1, 3, 'any', true, 'cross1', 0, 1, 'any', 'shockwave',
    [dmg(24, 'fire'), resShred('all_res', 15, 2)], { selfHpCostPct: 5, rangeModifiable: false }),
  def('berserker_infernal_pyre', 'Infernal Pyre', 'fire', 15, 4, 0, 3, 'any', true, 'cross2', 0, 2, 'any', 'shockwave',
    [dmg(28, 'fire'), buff('all_elem', 20, 2, 'self')], { selfHpCostPct: 10, rangeModifiable: false }),
  // Earth (Tanky hindrance: shields, resistances, anti-flee)
  def('berserker_granite_bite', 'Granite Bite', 'earth', 1, 3, 0, 0, 'any', false, 'cross1', 0, 2, 'self', 'slash',
    [{ kind: 'damage', amount: 16, element: 'earth', target: 'enemy', lifestealPct: 0.5 }], { rangeModifiable: false }),
  def('berserker_quake_hook', 'Quake Hook', 'earth', 1, 2, 1, 3, 'linear', true, 'staff', 0, 2, 'any', 'beam',
    [dmg(12, 'earth'), pull(1)], { rangeModifiable: false }),
  def('berserker_dust_cloud', 'Dust Cloud', 'earth', 4, 3, 1, 2, 'any', true, 'circle2', 1, 1, 'any', 'shockwave',
    [dmg(18, 'earth'), buff('flee', -20, 2, 'enemy')], { rangeModifiable: false }),
  def('berserker_ironclad_strike', 'Ironclad Strike', 'earth', 9, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [
      { kind: 'damage', amount: 20, element: 'earth', target: 'enemy', bonusDmgPerBuffSource: { sourceId: 'berserker_ironclad_strike', amount: 5 } },
      { kind: 'buff', stat: 'all_res', amount: 4, duration: 2, target: 'self', sourceId: 'berserker_ironclad_strike', maxStacks: 3 },
    ], { rangeModifiable: false }),
  def('berserker_tectonic_bastion', 'Tectonic Bastion', 'earth', 15, 4, 0, 0, 'any', false, 'circle2', 0, 2, 'self', 'shockwave',
    [dmg(22, 'earth'), { kind: 'shield', amount: 0, maxHpPct: 5, requireEnemyHit: true, perEnemyHit: true, target: 'self', duration: 2 }], { selfHpCostPct: 10, rangeModifiable: false }),
  // Wind (High mobility & micro-placement)
  def('berserker_gale_reaver', 'Gale Reaver', 'wind', 1, 3, 1, 2, 'any', true, 'cross1', 0, 2, 'any', 'slash',
    [{ kind: 'damage', amount: 16, element: 'wind', target: 'enemy', lifestealPct: 0.5 }], { rangeModifiable: false }),
  def('berserker_mirror_flank', 'Mirror Flank', 'wind', 1, 2, 1, 2, 'any', true, 'single', 0, 2, 'unit', 'leap',
    [dmg(13, 'wind'), { kind: 'symmetrical_swap', target: 'unit' }], { rangeModifiable: false }),
  def('berserker_tempest_switch', 'Tempest Switch', 'wind', 4, 2, 1, 3, 'any', false, 'single', 1, 1, 'unit', 'leap',
    [swp('unit'), dmg(14, 'wind')], { rangeModifiable: false }),
  def('berserker_vortex_leap', 'Vortex Leap', 'wind', 9, 3, 1, 3, 'any', false, 'ring1', 1, 1, 'empty', 'leap',
    [tp, dmg(20, 'wind'), { kind: 'push', tiles: 1, target: 'any', pushFromCenter: true, excludeSelf: true }], { selfHpCostPct: 5, rangeModifiable: false }),
  def('berserker_cyclone_draw', 'Cyclone Draw', 'wind', 15, 4, 1, 3, 'any', true, 'circle2', 0, 2, 'any', 'shockwave',
    [dmg(24, 'wind'), { kind: 'pull', tiles: 2, target: 'any' }], { selfHpCostPct: 10, rangeModifiable: false }),
  // Neutral (Displacement, sustain, low-HP risk/reward)
  def('berserker_blood_pull', 'Blood Pull', 'neutral', 1, 2, 1, 5, 'linear', true, 'single', 0, 1, 'unit', 'beam',
    [{ kind: 'pull', tiles: 3, target: 'any' }], { rangeModifiable: false }),
  def('berserker_transposition', 'Transposition', 'neutral', 2, 2, 1, 5, 'any', false, 'single', 2, 1, 'unit', 'leap',
    [swp('unit')], { rangeModifiable: false }),
  def('berserker_coagulation', 'Coagulation', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [{ kind: 'shield', amount: 0, maxHpPct: 15, target: 'self', duration: 2 }, cln(1, 'self')], { rangeModifiable: false }),
  def('berserker_blood_rage', 'Blood Rage', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 4, 1, 'self', 'shield',
    [{ kind: 'buff', stat: 'crit_chance', amount: 10, missingHpBonus: 10, duration: 2, target: 'self' }], { rangeModifiable: false }),
  def('berserker_undying_grit', 'Undying Grit', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 6, 1, 'self', 'shield',
    [{ kind: 'status', status: 'undying', value: 1, duration: 1, target: 'self' }], { rangeModifiable: false }),

  // =========================================================================
  // 2. LINA — Archer (Wind / Fire / Water / Neutral)
  // =========================================================================
  // Wind
  def('archer_feather_shot', 'Feather Shot', 'wind', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(22, 'wind')]),
  def('archer_retreat_shot', 'Retreat Shot', 'wind', 1, 2, 1, 4, 'star', true, 'single', 1, 1, 'unit', 'arrow',
    [dmg(10, 'wind'), { kind: 'self_push', tiles: 2, diagonalTiles: 1 }]),
  def('archer_gale_arrow', 'Gale Arrow', 'wind', 4, 3, 1, 5, 'star', true, 'single', 1, 1, 'enemy', 'arrow',
    [dmg(16, 'wind'), push(2, 'enemy', { diagonalTiles: 1 })]),
  def('archer_tailwind_volley', 'Tailwind Volley', 'wind', 9, 3, 3, 6, 'any', false, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(16, 'wind')], { maxCastsPerTarget: 1 }),
  def('archer_hurricane_shaft', 'Hurricane Shaft', 'wind', 15, 4, 2, 7, 'linear', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(23, 'wind'), push(1, 'enemy', { pushFromCenter: true })]),
  // Fire
  def('archer_spark_arrow', 'Spark Arrow', 'fire', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')]),
  def('archer_flare_bolt', 'Flare Bolt', 'fire', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), resShred('fire', 15, 2)], { maxCastsPerTarget: 1 }),
  def('archer_sun_volley', 'Sun Volley', 'fire', 4, 4, 2, 5, 'any', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(19, 'fire')]),
  def('archer_blaze_trap', 'Blaze Trap', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blaze Trap', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 18, element: 'fire' }, { kind: 'status', status: 'poison', value: 9, duration: 2, element: 'fire' }],
    }]),
  def('archer_supernova_arrow', 'Supernova Arrow', 'fire', 15, 4, 3, 6, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(28, 'fire')]),
  // Water
  def('archer_frost_arrow', 'Frost Arrow', 'water', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)]),
  def('archer_pin_down', 'Pin Down', 'water', 1, 3, 2, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(15, 'water'), st('mp_drain', 2, 1)], { maxCastsPerTarget: 1 }),
  def('archer_icicle_pierce', 'Icicle Pierce', 'water', 4, 3, 2, 6, 'linear', true, 'line2', 1, 1, 'any', 'arrow',
    [dmg(18, 'water')]),
  def('archer_rime_snare', 'Rime Snare', 'water', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Rime Snare', color: '#0ea5e9', duration: 3,
      effects: [{ kind: 'damage', amount: 15, element: 'water' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }]),
  def('archer_glacial_skewer', 'Glacial Skewer', 'water', 15, 4, 3, 7, 'linear', true, 'single', 2, 1, 'enemy', 'arrow',
    [dmg(26, 'water'), st('ap_drain', 2, 1)]),
  // Neutral
  def('archer_eagle_eye', 'Eagle Eye', 'neutral', 1, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('range', 2, 2, 'ally'), buff('all_elem', 20, 2, 'ally')]),
  def('archer_tumble', 'Tumble', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('archer_camouflage', 'Camouflage', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('mp', 1, 2, 'self')]),
  def('archer_grappling_hook', 'Grappling Hook', 'neutral', 12, 2, 2, 4, 'linear', true, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('archer_sharpshooter', 'Sharpshooter Stance', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 2, 1, 'self'), buff('guile', 20, 2, 'self')]),

  // =========================================================================
  // 3. MILA — Healer (Light / Water / Wind / Neutral)
  // =========================================================================
  // Light
  def('healer_radiant_word', 'Radiant Word', 'light', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'ally', 'heal',
    [heal(26, 'light', 'ally')]),
  def('healer_sunbeam', 'Sunbeam', 'light', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(19, 'light'), resShred('light', 15, 2)]),
  def('healer_bloom_pulse', 'Bloom Pulse', 'light', 4, 4, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(18, 'light', 'ally'), dmg(15, 'light', 'enemy')]),
  def('healer_sanctuary_glyph', 'Sanctuary Glyph', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'heal',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Sanctuary Glyph', color: '#eab308', duration: 2,
      effects: [{ kind: 'heal', amount: 18, element: 'light' }, { kind: 'cleanse', count: 1 }],
    }], { rank3Aoe: 'circle2' }),
  def('healer_dawn_chorus', 'Dawn Chorus', 'light', 15, 4, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'heal',
    [heal(26, 'light', 'ally'), cln(1, 'ally')]),
  // Water
  def('healer_dew_bolt', 'Dew Bolt', 'water', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(23, 'water', 'ally'), dmg(19, 'water', 'enemy')]),
  def('healer_soothing_mist', 'Soothing Mist', 'water', 1, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'heal',
    [heal(15, 'water', 'ally')], { maxCastsPerTarget: 1 }),
  def('healer_time_sap', 'Time Sap', 'water', 4, 3, 1, 5, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(15, 'water'), st('ap_drain', 2, 1)]),
  def('healer_tidal_font', 'Tidal Font', 'water', 9, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 1, 1)]),
  def('healer_deluge_renewal', 'Deluge Renewal', 'water', 15, 4, 0, 5, 'any', true, 'single', 2, 1, 'unit', 'beam',
    [heal(32, 'water', 'ally'), dmg(27, 'water', 'enemy'), st('ap_drain', 2, 1)]),
  // Wind
  def('healer_zephyr_dart', 'Zephyr Dart', 'wind', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(14, 'wind')]),
  def('healer_refreshing_breeze', 'Refreshing Breeze', 'wind', 1, 3, 0, 4, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), dmg(15, 'wind', 'enemy'), push(1, 'enemy')]),
  def('healer_gale_ward', 'Gale Ward', 'wind', 4, 3, 1, 4, 'linear', true, 'single', 1, 1, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(16, 'wind', 'enemy'), push(2, 'enemy')]),
  def('healer_cyclone_bell', 'Cyclone Bell', 'wind', 9, 3, 1, 4, 'any', false, 'ring1', 2, 1, 'any', 'shockwave',
    [dmg(15, 'wind'), push(1, 'enemy', { pushFromCenter: true })]),
  def('healer_tempest_blessing', 'Tempest Blessing', 'wind', 15, 4, 0, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(20, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(20, 'wind', 'enemy')]),
  // Neutral
  def('healer_gust_of_wind', 'Gust of Wind', 'neutral', 1, 2, 1, 4, 'any', false, 'ring1', 1, 1, 'any', 'shockwave',
    [push(1, 'any', { pushFromCenter: true })]),
  def('healer_breeze_tonic', 'Breeze Tonic', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'heal',
    [buff('ap', 2, 2, 'ally')]),
  def('healer_aegis_veil', 'Aegis Veil', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 1, 1, 'ally', 'shield',
    [shd(22, 'ally'), cln(1, 'ally')]),
  def('healer_rescue_swap', 'Rescue Swap', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'ally', 'leap',
    [swp('ally')]),
  def('healer_guardian_angel', 'Guardian Angel', 'neutral', 18, 3, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'shield',
    [shd(35, 'ally'), buff('all_res', 20, 2, 'ally')]),

  // =========================================================================
  // 4. ORIN — Paladin (Light / Earth / Water / Neutral)
  // =========================================================================
  // Light (Pure burst Smites)
  def('paladin_radiant_smite', 'Radiant Smite', 'light', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [{ kind: 'damage', amount: 21, element: 'light', target: 'enemy', bonusDmgIfTaunted: 6 }]),
  def('paladin_zeal_strike', 'Zeal Strike', 'light', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'light'), shd(8, 'self')]),
  def('paladin_judgment_smite', 'Judgment Smite', 'light', 4, 4, 1, 2, 'any', true, 'single', 0, 1, 'enemy', 'beam',
    [dmg(24, 'light'), st('vulnerable', 15, 2)]),
  def('paladin_sunbreaker', 'Sunbreaker', 'light', 9, 4, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 27, element: 'light', target: 'enemy', bonusDmgIfTaunted: 8 }]),
  def('paladin_divine_execution', 'Divine Execution', 'light', 15, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 34, element: 'light', target: 'enemy', bonusDmgBelowHpPct: { pct: 0.45, bonusPct: 30 } }]),
  // Earth (Smite + Taunt / Grab / Push)
  def('paladin_bastion_smite', 'Bastion Smite', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(19, 'earth'), push(2)]),
  def('paladin_oath_chain', 'Oath Chain', 'earth', 1, 2, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [pull(3), dmg(9, 'earth'), st('taunt', 1, 1)]),
  def('paladin_shield_slam', 'Shield Slam', 'earth', 4, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(17, 'earth'), push(3), st('mp_drain', 1, 1)]),
  def('paladin_crushing_vow', 'Crushing Vow', 'earth', 9, 4, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(24, 'earth'), st('taunt', 1, 2), shd(10, 'self')]),
  def('paladin_cataclysm_smite', 'Cataclysm Smite', 'earth', 15, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'shockwave',
    [dmg(30, 'earth'), push(3), st('ap_drain', 1, 1)]),
  // Water (Smite + Modest Heals & Cleanse)
  def('paladin_mending_smite', 'Mending Smite', 'water', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'water'), heal(9, 'water', 'self')]),
  def('paladin_lay_on_hands', 'Lay on Hands', 'water', 1, 3, 0, 3, 'any', false, 'single', 0, 2, 'ally', 'heal',
    [heal(14, 'water', 'ally')]),
  def('paladin_purifying_smite', 'Purifying Smite', 'water', 4, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(19, 'water'), cln(1, 'self')]),
  def('paladin_blessing_of_grace', 'Blessing of Grace', 'water', 9, 3, 0, 3, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(13, 'water', 'ally'), cln(1, 'ally'), shd(10, 'ally')]),
  def('paladin_martyr_smite', 'Martyr Smite', 'water', 15, 5, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(28, 'water'), heal(14, 'water', 'self'), shd(12, 'self')]),
  // Neutral (3 Moving Auras + Taunt + Charge)
  def('paladin_aura_protection', 'Aura of Protection', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [{ kind: 'activate_aura', auraKind: 'protection', radius: 3, value: 20, duration: 3 }]),
  def('paladin_aura_dread', 'Aura of Dread', 'neutral', 2, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shockwave',
    [{ kind: 'activate_aura', auraKind: 'dread', radius: 3, value: 20, duration: 3 }]),
  def('paladin_challenging_roar', 'Challenging Roar', 'neutral', 6, 2, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [st('taunt', 1, 2, 'enemy'), shd(12, 'self')]),
  def('paladin_righteous_charge', 'Righteous Charge', 'neutral', 12, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(14, 'light'), st('taunt', 1, 1)]),
  def('paladin_aura_sanctuary', 'Aura of Sanctuary', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'heal',
    [{ kind: 'activate_aura', auraKind: 'sanctuary', radius: 3, value: 10, duration: 3 }, shd(10, 'self')]),

  // =========================================================================
  // 5. TINK — Artificer (Fire / Earth / Light / Neutral)
  // =========================================================================
  // Fire
  def('artificer_slag_shot', 'Slag Shot', 'fire', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')]),
  def('artificer_incendiary_bolt', 'Incendiary Bolt', 'fire', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), st('poison', 11, 2, 'enemy', 'fire')], { maxCastsPerTarget: 1 }),
  def('artificer_shrapnel_mortar', 'Shrapnel Mortar', 'fire', 4, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(20, 'fire'), st('vulnerable', 25, 1)]),
  def('artificer_blast_mine', 'Blast Mine', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blast Mine', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 20, element: 'fire' }, { kind: 'push', tiles: 1 }],
    }]),
  def('artificer_hellfire_barrage', 'Hellfire Barrage', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(27, 'fire'), resShred('fire', 15, 2)]),
  // Earth
  def('artificer_rivet_slug', 'Rivet Slug', 'earth', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(21, 'earth')]),
  def('artificer_caltrop_toss', 'Caltrop Toss', 'earth', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'earth'), st('mp_drain', 1, 1)], { maxCastsPerTarget: 1 }),
  def('artificer_drill_ram', 'Drill Ram', 'earth', 4, 3, 1, 1, 'linear', true, 'cone', 1, 1, 'enemy', 'slash',
    [dmg(19, 'earth'), push(1)]),
  def('artificer_tremor_charge', 'Tremor Charge', 'earth', 9, 3, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(18, 'earth'), st('mp_drain', 2, 1)]),
  def('artificer_siege_breaker', 'Siege Breaker', 'earth', 15, 4, 1, 5, 'linear', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(29, 'earth'), resShred('earth', 25, 2)]),
  // Light
  def('artificer_bolt_wrench', 'Bolt Wrench', 'light', 1, 3, 0, 3, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [dmg(18, 'light', 'enemy'), heal(22, 'light', 'summon'), buff('all_elem', 20, 2, 'ally')]),
  def('artificer_arc_beam', 'Arc Beam', 'light', 1, 2, 1, 5, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'light')]),
  def('artificer_magnetic_pull', 'Magnetic Pull', 'light', 4, 2, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(14, 'light'), pull(2)]),
  def('artificer_tesla_coil', 'Tesla Coil', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Tesla Coil', color: '#eab308', duration: 2,
      effects: [{ kind: 'damage', amount: 16, element: 'light' }, { kind: 'status', status: 'ap_drain', value: 1, duration: 1 }],
    }]),
  def('artificer_ion_cannon', 'Ion Cannon', 'light', 15, 4, 2, 6, 'linear', true, 'line2', 2, 1, 'any', 'beam',
    [dmg(28, 'light'), st('ap_drain', 2, 1)]),
  // Neutral
  def('artificer_deploy_turret', 'Deploy Turret', 'neutral', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Clockwork Turret', maxHp: 72, ap: 4, mp: 0, baseElemPct: 10,
      spellIds: ['summon_turret_shot'], color: '#0d9488', accentColor: '#fef08a', immobile: true, preferredRange: 'ranged', maxActive: 2,
    }]),
  def('artificer_barricade', 'Barricade', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'shield',
    [shd(22, 'ally')], { maxCastsPerTarget: 1 }),
  def('artificer_overclock', 'Overclock', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('ap', 2, 1, 'ally'), buff('all_elem', 25, 1, 'ally'), st('overclock_explode', 26, 2, 'summon')]),
  def('artificer_spring_pad', 'Spring Pad', 'neutral', 12, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('artificer_deploy_beacon', 'Deploy Beacon', 'neutral', 18, 3, 1, 3, 'any', false, 'single', 5, 1, 'empty', 'shield',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Shield Beacon', maxHp: 90, ap: 4, mp: 0, baseElemPct: 0,
      spellIds: ['summon_beacon_pulse'], color: '#38bdf8', accentColor: '#fef08a', immobile: true, preferredRange: 'support', maxActive: 2,
    }]),

  // =========================================================================
  // 6. VESPER — Summoner (Water / Earth / Dark / Neutral)
  // =========================================================================
  // Water — Team Support, Boosts & Long-Range Focus
  def('summoner_summon_sprite', 'Summon: Sprite', 'water', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'heal',
    [{
      kind: 'summon', summonKind: 'sprite', name: 'Sprite', maxHp: 60, ap: 6, mp: 4, baseElemPct: 10,
      baseTackle: 5, baseFlee: 25,
      spellIds: ['summon_sprite_dewdrop', 'summon_sprite_dart'], color: '#38bdf8', accentColor: '#e0f2fe', preferredRange: 'support', maxActive: 2,
    }]),
  def('summoner_tidal_pulse', 'Tidal Pulse', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'any', 'beam',
    [dmg(15, 'water', 'enemy'), heal(16, 'water', 'ally')], { rangeModifiable: true }),
  def('summoner_flow_state', 'Flow State', 'water', 4, 2, 0, 4, 'any', false, 'cross1', 3, 1, 'any', 'heal',
    [buff('ap', 2, 2, 'summon'), { kind: 'buff', stat: 'ap', amount: 1, duration: 1, target: 'non_summon_ally', excludeSelf: true }]),
  def('summoner_riptide', 'Riptide', 'water', 9, 3, 1, 4, 'linear', true, 'cone', 2, 1, 'any', 'shockwave',
    [dmg(14, 'water'), push(1)]),
  def('summoner_summon_naiad', 'Summon: Naiad', 'water', 15, 4, 1, 3, 'any', false, 'single', 5, 1, 'empty', 'heal',
    [{
      kind: 'summon', summonKind: 'naiad', name: 'Naiad', maxHp: 78, ap: 6, mp: 4, baseElemPct: 15,
      baseTackle: 5, baseFlee: 25,
      passiveAura: { kind: 'tidal_renewal', radius: 2, value: 5 },
      spellIds: ['summon_naiad_bloomwave', 'summon_naiad_grace'], color: '#0ea5e9', accentColor: '#bae6fd', preferredRange: 'support', maxActive: 2,
    }]),
  // Earth — Shields, Tackle & Movement Hinder
  def('summoner_summon_golem', 'Summon: Rock Golem', 'earth', 1, 4, 1, 2, 'any', false, 'single', 5, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'golem', name: 'Rock Golem', maxHp: 110, ap: 6, mp: 3, baseElemPct: 10,
      baseTackle: 25, baseFlee: 5,
      spellIds: ['summon_golem_tug', 'summon_golem_slam'], color: '#92400e', accentColor: '#fde68a', heavyLocker: true, preferredRange: 'melee', maxActive: 2,
    }]),
  def('summoner_earthen_ward', 'Earthen Ward', 'earth', 1, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'shield',
    [{ kind: 'shield', amount: 14, target: 'ally', excludeSelf: true, duration: 2 }, dmg(13, 'earth', 'enemy')]),
  def('summoner_fortify', 'Fortify', 'earth', 4, 2, 0, 4, 'any', false, 'cross1', 3, 1, 'any', 'shield',
    [
      { kind: 'status', status: 'fortify', value: 25, duration: 2, target: 'summon' },
      { kind: 'status', status: 'fortify', value: 25, duration: 1, target: 'non_summon_ally', excludeSelf: true },
    ]),
  def('summoner_seismic_crush', 'Seismic Crush', 'earth', 9, 4, 1, 4, 'any', true, 'single', 2, 1, 'enemy', 'shockwave',
    [dmg(23, 'earth'), st('mp_drain', 2, 1)]),
  def('summoner_summon_tree', 'Summon: Living Tree', 'earth', 15, 4, 1, 2, 'any', false, 'single', 5, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'living_tree', name: 'Living Tree', maxHp: 125, ap: 6, mp: 3, baseElemPct: 15,
      baseTackle: 25, baseFlee: 5,
      passiveAura: { kind: 'overgrowth', radius: 2, value: 15 },
      spellIds: ['summon_tree_grasp', 'summon_tree_slam'], color: '#3f6212', accentColor: '#a3e635', heavyLocker: true, preferredRange: 'melee', maxActive: 2,
    }]),
  // Dark — Damage & Amplification
  def('summoner_summon_imp', 'Summon: Cutthroat Imp', 'dark', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'leap',
    [{
      kind: 'summon', summonKind: 'imp', name: 'Cutthroat Imp', maxHp: 65, ap: 6, mp: 5, baseElemPct: 10,
      baseTackle: 15, baseFlee: 15, critChance: 15, critMult: 1.5,
      spellIds: ['summon_imp_backlash', 'summon_imp_coup'], color: '#6b21a8', accentColor: '#f0abfc', preferredRange: 'melee', maxActive: 2,
    }]),
  def('summoner_hex', 'Hex', 'dark', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'any', 'beam',
    [resShred('all_res', 20, 1), buff('all_elem', 25, 1, 'ally')], { maxCastsPerTarget: 1 }),
  def('summoner_malevolence', 'Malevolence', 'dark', 4, 2, 0, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [buff('dmg_pct', 25, 2, 'summon'), { kind: 'buff', stat: 'dmg_pct', amount: 15, duration: 1, target: 'non_summon_ally', excludeSelf: true }]),
  def('summoner_blight_nova', 'Blight Nova', 'dark', 9, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(18, 'dark'), st('poison', 10, 2, 'enemy', 'dark')]),
  def('summoner_summon_dragon', 'Summon: Baby Dragon', 'dark', 15, 4, 1, 3, 'any', false, 'single', 5, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'baby_dragon', name: 'Baby Dragon', maxHp: 90, ap: 6, mp: 4, baseElemPct: 15,
      baseTackle: 15, baseFlee: 15,
      passiveAura: { kind: 'draconic_fervor', radius: 2, value: 25 },
      spellIds: ['summon_dragon_breath', 'summon_dragon_fang'], color: '#4c1d95', accentColor: '#fb7185', preferredRange: 'ranged', maxActive: 2,
    }]),
  // Neutral — Summon Control, Positioning & Tempo
  def('summoner_leash', 'Leash', 'neutral', 1, 1, 1, 6, 'any', false, 'single', 1, 1, 'unit', 'beam',
    [{ kind: 'leash', duration: 2 }]),
  def('summoner_transpose', 'Transpose', 'neutral', 2, 2, 0, 6, 'any', false, 'single', 2, 1, 'unit', 'leap',
    [{ kind: 'transpose' }]),
  def('summoner_recall', 'Recall', 'neutral', 6, 1, 0, 6, 'any', false, 'single', 1, 1, 'summon', 'beam',
    [{ kind: 'recall' }]),
  def('summoner_tailwind', 'Tailwind', 'neutral', 12, 2, 0, 4, 'any', false, 'cross1', 3, 1, 'any', 'heal',
    [buff('mp', 2, 2, 'summon'), { kind: 'buff', stat: 'mp', amount: 1, duration: 1, target: 'non_summon_ally', excludeSelf: true }]),
  def('summoner_link', 'Link', 'neutral', 18, 2, 0, 5, 'any', false, 'single', 3, 1, 'summon', 'shield',
    [{ kind: 'link', duration: 2 }]),

  // =========================================================================
  // 7. LYRA — Elementalist Mage (Fire / Water / Dark / Neutral)
  // =========================================================================
  // Fire
  def('mage_ember_lance', 'Ember Lance', 'fire', 1, 3, 1, 5, 'linear', true, 'line2', 0, 2, 'any', 'beam',
    [dmg(21, 'fire')]),
  def('mage_cinder_bolt', 'Cinder Bolt', 'fire', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'fire')]),
  def('mage_flame_wave', 'Flame Wave', 'fire', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(18, 'fire')]),
  def('mage_meteor_glyph', 'Meteor Glyph', 'fire', 9, 4, 2, 5, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Meteor Glyph', color: '#ef4444', duration: 2,
      effects: [{ kind: 'damage', amount: 24, element: 'fire' }],
    }]),
  def('mage_cataclysm', 'Cataclysm', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(29, 'fire')]),
  // Water
  def('mage_ice_shard', 'Ice Shard', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)]),
  def('mage_snap_freeze', 'Snap Freeze', 'water', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(12, 'water'), st('ap_drain', 1, 1)], { maxCastsPerTarget: 1 }),
  def('mage_frost_nova', 'Frost Nova', 'water', 4, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 2, 1)]),
  def('mage_glacier_push', 'Glacier Push', 'water', 9, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(18, 'water'), push(2)]),
  def('mage_absolute_zero', 'Absolute Zero', 'water', 15, 4, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(27, 'water'), st('mp_drain', 3, 1), resShred('water', 20, 2)]),
  // Dark
  def('mage_chain_spark', 'Chain Spark', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(18, 'dark'), st('vulnerable', 25, 1)], { maxCastsPerTarget: 1 }),
  def('mage_void_pulse', 'Void Pulse', 'dark', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'dark')]),
  def('mage_rift_pull', 'Rift Pull', 'dark', 4, 3, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(16, 'dark'), pull(2)]),
  def('mage_entropy_rune', 'Entropy Rune', 'dark', 9, 3, 2, 5, 'any', false, 'single', 1, 1, 'enemy', 'beam',
    [dmg(20, 'dark'), st('ap_drain', 2, 1)]),
  def('mage_singularity', 'Singularity', 'dark', 15, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'dark'), resShred('all_res', 15, 1)]),
  // Neutral
  def('mage_arcane_swap', 'Arcane Swap', 'neutral', 1, 2, 1, 5, 'any', true, 'single', 2, 1, 'unit', 'leap',
    [swp('unit')]),
  def('mage_mana_barrier', 'Mana Barrier', 'neutral', 2, 2, 0, 3, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(24, 'ally'), buff('all_elem', 20, 2, 'ally')]),
  def('mage_blink', 'Blink', 'neutral', 6, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('mage_leyline_surge', 'Leyline Surge', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'beam',
    [buff('ap', 2, 1, 'self'), buff('range', 1, 2, 'self')]),
  def('mage_prismatic_ward', 'Prismatic Ward', 'neutral', 18, 3, 0, 3, 'any', false, 'cross1', 3, 1, 'any', 'shield',
    [shd(22, 'ally'), buff('all_res', 15, 2, 'ally')]),

  // =========================================================================
  // 8. KAEL — Martial Artist (Wind / Light / Dark / Neutral)
  // =========================================================================
  // Wind
  def('martial_gale_palm', 'Gale Palm', 'wind', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'wind')]),
  def('martial_flying_kick', 'Flying Kick', 'wind', 1, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(19, 'wind')]),
  def('martial_dragon_push', 'Dragon Push', 'wind', 4, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(15, 'wind'), push(3)]),
  def('martial_whirlwind_kick', 'Whirlwind Kick', 'wind', 9, 3, 0, 0, 'any', false, 'ring1', 2, 1, 'self', 'shockwave',
    [dmg(18, 'wind'), push(1)]),
  def('martial_typhoon_strike', 'Typhoon Strike', 'wind', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(24, 'wind'), push(2)]),
  // Light
  def('martial_sun_palm', 'Sun Palm', 'light', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(14, 'light')]),
  def('martial_crescent_sweep', 'Crescent Sweep', 'light', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(17, 'light'), heal(10, 'light', 'self')]),
  def('martial_chakra_burst', 'Chakra Burst', 'light', 4, 3, 0, 2, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [dmg(17, 'light', 'enemy'), heal(14, 'light', 'self')]),
  def('martial_golden_bell', 'Golden Bell', 'light', 9, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(19, 'light'), shd(18, 'self')]),
  def('martial_ascendant_fist', 'Ascendant Fist', 'light', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(27, 'light'), heal(18, 'light', 'self')]),
  // Dark
  def('martial_shadow_jab', 'Shadow Jab', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'dark')]),
  def('martial_viper_fang', 'Viper Fang', 'dark', 1, 3, 1, 1, 'linear', true, 'line2', 0, 2, 'enemy', 'slash',
    [dmg(14, 'dark'), st('poison', 12, 2, 'enemy', 'dark')]),
  def('martial_pressure_point', 'Pressure Point', 'dark', 4, 3, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(15, 'dark'), st('ap_drain', 2, 1), st('vulnerable', 25, 1)]),
  def('martial_tendon_sweep', 'Tendon Sweep', 'dark', 9, 3, 1, 1, 'linear', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(17, 'dark'), st('mp_drain', 2, 1)]),
  def('martial_death_touch', 'Death Touch', 'dark', 15, 4, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(31, 'dark'), resShred('dark', 25, 2)]),
  // Neutral
  def('martial_chi_stance', 'Chi Stance', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('all_elem', 25, 2, 'self'), buff('mp', 1, 2, 'self')]),
  def('martial_step_through', 'Step Through', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('martial_submission', 'Submission', 'neutral', 6, 3, 1, 3, 'any', true, 'single', 4, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy', grappleDuration: 2 }]),
  def('martial_breath_of_focus', 'Breath of Focus', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'heal',
    [cln(1, 'self'), buff('guile', 20, 2, 'self'), buff('all_res', 15, 2, 'self')]),
  def('martial_flowing_counter', 'Flowing Counter', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 2, 1, 'self'), shd(25, 'self')]),

  // =========================================================================
  // ENEMY SPELLS (17 Elemental Spells — Task 3 Profiles)
  // =========================================================================
  def('enemy_headbutt', 'Woolly Bump', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'earth')]),
  def('enemy_slime_spit', 'Bramble Spit', 'water', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'water'), st('poison', 6, 2, 'enemy', 'water')]),
  def('enemy_slime_bounce', 'Sticky Bounce', 'wind', 1, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(12, 'wind'), push(1)]),
  def('enemy_shiv', 'Rusty Shiv', 'fire', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(17, 'fire')]),
  def('enemy_hamstring', 'Hamstring', 'earth', 1, 2, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(10, 'earth'), st('mp_drain', 1, 1)]),
  def('enemy_hex_bolt', 'Crippling Hex', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'dark'), st('ap_drain', 2, 1)], { maxCastsPerTarget: 1 }),
  def('enemy_gob_heal', 'Moss Chant', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(22, 'water', 'ally')]),
  def('enemy_hex_glyph', 'Hex Glyph', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Hex Glyph', color: '#9333ea', duration: 2,
      effects: [{ kind: 'damage', amount: 11, element: 'dark' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }]),
  def('enemy_boss_stomp', 'Royal Stomp', 'earth', 1, 4, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'shockwave',
    [dmg(20, 'earth'), push(1)]),
  def('enemy_boss_decree', 'Crown Decree', 'light', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(21, 'light')]),
  def('enemy_boss_glyph', 'Royal Decree', 'fire', 1, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Royal Decree', color: '#ef4444', duration: 2,
      effects: [{ kind: 'damage', amount: 16, element: 'fire' }, { kind: 'status', status: 'vulnerable', value: 25, duration: 1 }],
    }]),
  def('enemy_acid_lob', 'Acid Lob', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(14, 'water'), st('poison', 7, 2, 'enemy', 'water')]),
  def('enemy_mire_slam', 'Mire Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(18, 'earth'), st('mp_drain', 1, 1)]),
  def('enemy_sludge_pull', 'Sludge Tendril', 'water', 1, 3, 2, 5, 'linear', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(11, 'water'), pull(2)]),
  def('enemy_lethargy_spores', 'Lethargy Spores', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark'), st('mp_drain', 2, 1), st('ap_drain', 1, 1)], { maxCastsPerTarget: 1 }),
  def('enemy_spore_cloud', 'Spore Cloud', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Spore Cloud', color: '#9333ea', duration: 2,
      effects: [
        { kind: 'damage', amount: 11, element: 'dark' },
        { kind: 'status', status: 'poison', value: 7, duration: 2, element: 'dark' },
        { kind: 'status', status: 'ap_drain', value: 2, duration: 1 },
      ],
    }]),
  def('enemy_bog_mend', 'Bog Mend', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(24, 'water', 'ally')]),
  def('enemy_matriarch_lash', 'Matriarch Lash', 'dark', 1, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(22, 'dark'), pull(2), st('vulnerable', 25, 1)]),
  def('enemy_bog_deluge', 'Bog Deluge', 'water', 1, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Bog Deluge', color: '#0ea5e9', duration: 2,
      effects: [
        { kind: 'damage', amount: 16, element: 'water' },
        { kind: 'status', status: 'poison', value: 10, duration: 2, element: 'water' },
        { kind: 'status', status: 'mp_drain', value: 2, duration: 1 },
      ],
    }]),

  // =========================================================================
  // ADAPTIVE SUMMON SPELLS
  // =========================================================================
  def('summon_turret_shot', 'Rivet Shot', 'light', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(18, 'light')]),
  def('summon_beacon_pulse', 'Beacon Pulse', 'light', 1, 3, 0, 0, 'any', false, 'cross1', 0, 1, 'self', 'shield',
    [shd(16, 'ally'), cln(1, 'ally')]),
  // Water Summons
  def('summon_sprite_dewdrop', 'Dewdrop', 'water', 1, 3, 1, 5, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(15, 'water', 'ally')]),
  def('summon_sprite_dart', 'Water Dart', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'water')]),
  def('summon_naiad_bloomwave', 'Bloomwave', 'water', 1, 3, 1, 5, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [heal(13, 'water', 'ally'), dmg(11, 'water', 'enemy')]),
  def('summon_naiad_grace', 'Sylvan Grace', 'water', 1, 2, 1, 5, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [buff('mp', 1, 1, 'ally'), buff('flee', 15, 1, 'ally')]),
  // Earth Summons
  def('summon_golem_tug', 'Gravitational Tug', 'earth', 1, 2, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [pull(4), dmg(6, 'earth')]),
  def('summon_golem_slam', 'Heavy Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(16, 'earth'), st('mp_drain', 1, 1)]),
  def('summon_tree_grasp', 'Grasp of Roots', 'earth', 1, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'beam',
    [pull(2), dmg(8, 'earth')]),
  def('summon_tree_slam', 'Timber Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(15, 'earth'), st('mp_drain', 2, 1)]),
  // Dark Summons
  def('summon_imp_backlash', 'Backlash', 'dark', 1, 3, 1, 3, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy' }, { kind: 'damage', amount: 15, element: 'dark', target: 'enemy', bonusBackstabPct: 25 }]),
  def('summon_imp_coup', 'Coup de Grâce', 'dark', 1, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(17, 'dark')], { guaranteedCritIf: ['backstab'], critMultOnKill: 0.25 }),
  def('summon_dragon_breath', 'Cinder Breath', 'dark', 1, 3, 1, 4, 'any', false, 'circle1', 1, 1, 'any', 'shockwave',
    [dmg(13, 'dark')]),
  def('summon_dragon_fang', 'Venom Fang', 'dark', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(11, 'dark'), st('poison', 8, 2, 'enemy', 'dark')], { maxCastsPerTarget: 1 }),

  // =========================================================================
  // 9. NYX — Assassin (Dark / Earth / Wind / Neutral)
  // =========================================================================
  // Dark — Critical & Burst
  def('assassin_shadow_shiv', 'Shadow Shiv', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(17, 'dark')], { guaranteedCritIf: ['backstab', 'from_invisibility'], rank3Perk: '+20% crit mult' }),
  def('assassin_mark_prey', 'Mark for Death', 'dark', 1, 2, 2, 5, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(10, 'dark'), { kind: 'status', status: 'marked', value: 25, duration: 2, target: 'enemy' }], { rank3Perk: 'Shreds 15% Dark res' }),
  def('assassin_throat_slit', 'Throat Slit', 'dark', 4, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 26, element: 'dark', target: 'enemy', bonusDmgBelowHpPct: { pct: 0.4, bonusPct: 35 } }], { guaranteedCritIf: ['from_invisibility'], refundApOnKill: 1, rank3Perk: 'Refund 1 AP on kill' }),
  def('assassin_dusk_fang', 'Dusk Fang', 'dark', 9, 3, 1, 3, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy' }, dmg(20, 'dark')], { guaranteedCritIf: ['backstab'], rank3Perk: 'Applies 15% vulnerable' }),
  def('assassin_eclipse_execute', 'Eclipse Execute', 'dark', 15, 4, 1, 2, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 36, element: 'dark', target: 'enemy', bonusDmgPerDebuffPct: 15 }], { guaranteedCritIf: ['target_marked', 'from_invisibility'], cdReduceOnCritKill: 1, rank3Perk: '-1 CD on crit kill' }),
  // Earth — Trap Network (breaksInvisibility: false)
  def('assassin_snare_trap', 'Snare Trap', 'earth', 1, 2, 1, 4, 'any', false, 'single', 0, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Snare Trap', color: '#b45309', duration: 3, chainBonusPct: 0.1,
      effects: [{ kind: 'damage', amount: 16, element: 'earth' }, { kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], { breaksInvisibility: false, rank3Perk: 'Triggers cross1 splash' }),
  def('assassin_repel_trap', 'Repel Trap', 'earth', 1, 2, 1, 4, 'any', false, 'single', 0, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Repel Trap', color: '#a16207', duration: 3, chainBonusPct: 0.1,
      effects: [{ kind: 'damage', amount: 12, element: 'earth' }, { kind: 'push', tiles: 2, pushFromCenter: true }],
    }], { breaksInvisibility: false, rank3Perk: 'Push distance becomes 3' }),
  def('assassin_drag_trap', 'Dragline Trap', 'earth', 4, 3, 1, 5, 'any', false, 'single', 1, 2, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Dragline Trap', color: '#92400e', duration: 3, triggerAoe: 'cross1', chainBonusPct: 0.15,
      effects: [{ kind: 'damage', amount: 14, element: 'earth' }, { kind: 'pull', tiles: 2 }],
    }], { breaksInvisibility: false, rank3Perk: '+15% dmg if chained' }),
  def('assassin_quicksand_trap', 'Quicksand Trap', 'earth', 9, 3, 1, 5, 'any', false, 'cross1', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Quicksand Trap', color: '#78350f', duration: 3, triggerAoe: 'cross1', chainBonusPct: 0.1,
      effects: [
        { kind: 'damage', amount: 20, element: 'earth' },
        { kind: 'status', status: 'mp_drain', value: 2, duration: 1 },
        { kind: 'buff', stat: 'res_earth', amount: -15, duration: 2 },
      ],
    }], { breaksInvisibility: false, rank3Perk: 'Adds grappled 1t' }),
  def('assassin_cataclysm_trap', 'Cataclysm Mine', 'earth', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Cataclysm Mine', color: '#ea580c', duration: 4, triggerAoe: 'circle1', chainBonusPct: 0.2,
      effects: [{ kind: 'damage', amount: 32, element: 'earth' }, { kind: 'push', tiles: 2, pushFromCenter: true }],
    }], { breaksInvisibility: false, rank3Perk: '+20% chain escalation' }),
  // Wind — Escalating Poisons
  def('assassin_venom_dart', 'Venom Dart', 'wind', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [{ kind: 'status', status: 'poison', value: 12, duration: 3, element: 'wind', target: 'enemy', escalating: true }], { breaksInvisibility: false, rank3Perk: '+3 poison base dmg' }),
  def('assassin_corrosive_mist', 'Corrosive Mist', 'wind', 1, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'beam',
    [dmg(10, 'wind'), { kind: 'status', status: 'poison', value: 9, duration: 2, element: 'wind', target: 'enemy', escalating: true }], { rank3Aoe: 'circle1', rank3Perk: 'AoE upgrades to circle1' }),
  def('assassin_rupture_gale', 'Rupture Gale', 'wind', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(14, 'wind'), { kind: 'tick_poisons', consumeTurn: false }], { rank3Perk: "Doesn't consume turnsLeft" }),
  def('assassin_pandemic_lash', 'Pandemic Lash', 'wind', 9, 3, 1, 4, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [{ kind: 'spread_poisons', radius: 2, bonusDuration: 1 }], { breaksInvisibility: false, rank3Perk: 'Spread adds +1 turn' }),
  def('assassin_wither_tempest', 'Wither Tempest', 'wind', 15, 4, 1, 5, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [{ kind: 'status', status: 'poison', value: 20, duration: 3, element: 'wind', target: 'enemy', escalating: true, initialTurnsActive: 1 }], { breaksInvisibility: false, rank3Perk: 'Ticks -1 AP immediately' }),
  // Neutral — Stealth, Placement & Utility
  def('assassin_vanish', 'Vanish', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [{ kind: 'invisibility', duration: 2, target: 'self' }, buff('mp', 1, 1, 'self')], { breaksInvisibility: false, rank3Perk: 'Duration +1t (3t)' }),
  def('assassin_fear_shove', 'Dread Shove', 'neutral', 2, 2, 1, 2, 'linear', true, 'single', 1, 2, 'enemy', 'shockwave',
    [push(3)], { breaksInvisibility: false, rank3Perk: 'Works on diagonal' }),
  def('assassin_shadow_step', 'Shadow Step', 'neutral', 6, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], { breaksInvisibility: false, rank3Perk: 'Range +1' }),
  def('assassin_phantom_swap', 'Phantom Swap', 'neutral', 11, 2, 1, 4, 'any', false, 'single', 2, 1, 'unit', 'leap',
    [swp('unit'), buff('crit_chance', 15, 1, 'self')], { breaksInvisibility: false, rank3Perk: 'Grants 15% crit chance' }),
  def('assassin_trap_detonate', 'Master Detonator', 'neutral', 17, 2, 1, 6, 'any', false, 'single', 3, 1, 'any', 'shockwave',
    [{ kind: 'detonate_trap', bonusChainPct: 0.25 }], { breaksInvisibility: false, rank3Perk: '+25% bonus chain dmg' }),

  // =========================================================================
  // 10. ROA — Placer/Support (Water / Wind / Earth / Neutral)
  // =========================================================================
  // Water — Debuffs & Pulls
  def('placer_undertow', 'Undertow', 'water', 1, 2, 2, 5, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'water'), pull(2)], { rank3Perk: 'Pull distance becomes 3' }),
  def('placer_brine_splash', 'Brine Splash', 'water', 1, 3, 1, 4, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(15, 'water'), resShred('all_res', 15, 2)], { rank3Perk: 'Shred becomes -20%' }),
  def('placer_mire_bind', 'Mire Bind', 'water', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(18, 'water'), st('mp_drain', 2, 1), st('vulnerable', 15, 1)], { rank3Perk: 'Adds ap_drain 1' }),
  def('placer_vortex_draw', 'Vortex Draw', 'water', 9, 3, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), { kind: 'pull', tiles: 1, target: 'enemy', pullToCenter: true }], { rank3Perk: 'Hits center for +8' }),
  def('placer_abyssal_dread', 'Abyssal Verdict', 'water', 15, 4, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'water'), st('vulnerable', 25, 2), resShred('all_res', 20, 2)], { rank3Perk: 'Cleanse 1 buff from enemies' }),
  // Wind — High Mobility & Repositioning
  def('placer_gale_kick', 'Gale Kick', 'wind', 1, 2, 1, 1, 'linear', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'wind'), push(2)], { rank3Perk: 'Self gains +1 MP (1t)' }),
  def('placer_slipstream', 'Slipstream', 'wind', 1, 2, 1, 4, 'any', false, 'single', 1, 1, 'ally', 'leap',
    [swp('ally'), buff('mp', 1, 1, 'ally'), buff('mp', 1, 1, 'self')], { rank3Perk: 'Grants 14 shield to ally' }),
  def('placer_cyclone_leap', 'Cyclone Leap', 'wind', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'empty', 'leap',
    [tp, dmg(15, 'wind'), push(1, 'enemy', { pushFromCenter: true })], { rank3Perk: 'AoE upgrades to ring1' }),
  def('placer_tailwind_surge', 'Tailwind Surge', 'wind', 9, 3, 0, 3, 'any', false, 'cross1', 2, 1, 'any', 'shield',
    [buff('mp', 2, 1, 'ally'), buff('res_wind', 15, 2, 'ally')], { rank3Perk: 'Cleanses 1 debuff' }),
  def('placer_tempest_toss', 'Tempest Toss', 'wind', 15, 4, 1, 4, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(24, 'wind'), push(3, 'enemy', { pushFromCenter: true })], { rank3Perk: '+50% collision bonus dmg' }),
  // Earth — Resistance, Guard & Throw Synergy
  def('placer_stone_palm', 'Stone Palm', 'earth', 1, 2, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(16, 'earth'), buff('all_res', 10, 2, 'self')], { rank3Perk: '+15% res per stack' }),
  def('placer_quake_slam', 'Quake Slam', 'earth', 1, 3, 1, 2, 'linear', true, 'staff', 0, 2, 'enemy', 'shockwave',
    [dmg(19, 'earth'), st('mp_drain', 1, 1)], { rank3Perk: 'Self gains 16 shield' }),
  def('placer_bulwark_throw', 'Bulwark Impact', 'earth', 4, 3, 1, 3, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [{ kind: 'damage', amount: 22, element: 'earth', target: 'enemy', bonusDmgIfThrownThisTurn: 10 }], { rank3Perk: 'Applies taunt 1t' }),
  def('placer_granite_skin', 'Granite Skin', 'earth', 9, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [buff('all_res', 25, 2, 'self'), shd(28, 'self')], { rank3Perk: 'Reflects 10% dmg while active' }),
  def('placer_tectonic_drop', 'Tectonic Drop', 'earth', 15, 4, 1, 2, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [{ kind: 'damage', amount: 30, element: 'earth', target: 'enemy', bonusDmgIfCarrying: 12 }, resShred('earth', 15, 2), st('vulnerable', 15, 1)], { rank3Perk: '+12 bonus if holding target' }),
  // Neutral — Carry, Throw & Support
  def('placer_hoist', 'Hoist', 'neutral', 1, 1, 1, 1, 'any', true, 'single', 0, 2, 'unit', 'leap',
    [{ kind: 'carry', target: 'unit' }], { rank3Perk: 'Costs 0 AP once/turn' }),
  def('placer_hurl', 'Hurl', 'neutral', 2, 2, 1, 5, 'any', false, 'single', 0, 2, 'empty', 'leap',
    [{ kind: 'throw', range: 5, allyShield: 10 }], { rank3Perk: 'Range becomes 6' }),
  def('placer_anchor_ward', 'Anchor Ward', 'neutral', 6, 2, 0, 3, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(25, 'ally'), buff('all_res', 15, 2, 'ally')], { rank3Perk: 'Duration +1t' }),
  def('placer_rescue_pull', 'Rescue Pull', 'neutral', 11, 2, 2, 6, 'linear', false, 'single', 2, 1, 'ally', 'beam',
    [{ kind: 'pull', tiles: 5, target: 'any' }, cln(1, 'ally')], { rank3Perk: 'Grants +1 MP to ally' }),
  def('placer_colossus_pact', 'Colossus Pact', 'neutral', 17, 3, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 1, 2, 'self'), buff('mp', 1, 2, 'self'), buff('all_res', 20, 2, 'self'), { kind: 'status', status: 'push_immune', value: 1, duration: 2, target: 'self' }], { rank3Perk: 'Shields nearby allies 20' }),

  // =========================================================================
  // 11. SOREN — Spellsword (Light / Fire / Dark / Neutral)
  // =========================================================================
  // Light — Boosts, Wards & Empowered Cleave
  def('spellsword_sun_edge', 'Sun Edge', 'light', 1, 2, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'light'), { kind: 'arcane_charge', delta: 1 }, buff('all_elem', 10, 2, 'self')], { rank3Perk: '+1 shield per hit' }),
  def('spellsword_aegis_arc', 'Aegis Arc', 'light', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(24, 'light'), { kind: 'arcane_charge', delta: 1 }, shd(14, 'self')], { rank3Perk: 'Shield becomes 20' }),
  def('spellsword_prism_wave', 'Prism Wave', 'light', 4, 3, 2, 4, 'any', true, 'cross1', 1, 1, 'any', 'beam',
    [dmg(12, 'light'), shd(8, 'ally')], { chargeConsume: 2, chargeDmgPerStack: 11, chargeShieldPerStack: 6, rank3Aoe: 'circle1', rank3Perk: 'AoE becomes circle1' }),
  def('spellsword_radiant_lunge', 'Radiant Lunge', 'light', 9, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(24, 'light', 20), { kind: 'arcane_charge', delta: 1 }], { rank3Perk: 'Cleanse 1 debuff on self' }),
  def('spellsword_halo_nova', 'Halo Nova', 'light', 15, 4, 0, 3, 'any', false, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(16, 'light'), shd(15, 'ally')], { chargeConsume: 3, chargeDmgPerStack: 13, rank3Perk: 'Grants +15% all_res (1t)' }),
  // Fire — Mid-Range Large AoE Magic
  def('spellsword_ember_sigil', 'Ember Sigil', 'fire', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(11, 'fire')], { chargeConsume: 1, chargeDmgPerStack: 14, rank3Perk: 'Applies 5 Fire burn (2t)' }),
  def('spellsword_flame_sweep', 'Flame Sweep', 'fire', 1, 3, 1, 1, 'linear', true, 'cone', 0, 2, 'enemy', 'slash',
    [dmg(25, 'fire'), { kind: 'arcane_charge', delta: 1 }], { rank3Perk: '+1 MP (1t) on hit' }),
  def('spellsword_cinder_burst', 'Cinder Burst', 'fire', 4, 4, 2, 5, 'any', true, 'circle1', 1, 1, 'any', 'shockwave',
    [dmg(14, 'fire')], { chargeConsume: 2, chargeDmgPerStack: 14, rank3Perk: 'Self +15% all_elem (1t)' }),
  def('spellsword_pyre_step', 'Pyre Step', 'fire', 9, 3, 2, 4, 'any', false, 'ring1', 2, 1, 'empty', 'leap',
    [tp, dmg(22, 'fire'), { kind: 'arcane_charge', delta: 1 }], { rank3Perk: 'Leaves 5 Fire burn' }),
  def('spellsword_meteor_arcana', 'Meteor Arcana', 'fire', 15, 4, 2, 5, 'any', true, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(18, 'fire')], { chargeConsume: 3, chargeDmgPerStack: 16, rank3Perk: 'Adds vulnerable 15%' }),
  // Dark — Melee AoE & Siphon
  def('spellsword_void_slash', 'Void Slash', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [{ kind: 'damage', amount: 19, element: 'dark', target: 'enemy', lifestealPct: 0.3 }, { kind: 'arcane_charge', delta: 1 }], { rank3Perk: '+5% crit chance' }),
  def('spellsword_reaper_arc', 'Reaper Arc', 'dark', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(25, 'dark'), resShred('dark', 10, 2), { kind: 'arcane_charge', delta: 1 }], { rank3Perk: 'Res shred becomes -18%' }),
  def('spellsword_dusk_cleave', 'Dusk Cleave', 'dark', 4, 3, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'shockwave',
    [dmg(28, 'dark'), { kind: 'arcane_charge', delta: 1, perTwoTargets: true }], { rank3Perk: 'Heals 8 per target hit' }),
  def('spellsword_shadow_lance', 'Shadow Lance', 'dark', 9, 3, 2, 5, 'linear', true, 'line2', 1, 1, 'any', 'beam',
    [dmg(14, 'dark')], { chargeConsume: 2, chargeDmgPerStack: 12, chargeLifestealPerStack: 0.1, rank3Perk: 'Range +1' }),
  def('spellsword_umbral_storm', 'Umbral Storm', 'dark', 15, 4, 1, 2, 'linear', true, 'hammer', 2, 1, 'enemy', 'shockwave',
    [{ kind: 'damage', amount: 22, element: 'dark', target: 'enemy', lifestealPct: 0.25 }], { chargeConsume: 3, chargeDmgPerStack: 14, refundChargeOnKill: 1, rank3Perk: 'Refunds 1 Charge on kill' }),
  // Neutral — Weaving, Mobility & Protection
  def('spellsword_arcane_edge', 'Arcane Edge', 'neutral', 1, 1, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [{ kind: 'arcane_charge', delta: 2 }, buff('all_elem', 15, 2, 'self')], { rank3Perk: 'Grants +10% crit (1t)' }),
  def('spellsword_blink_strike', 'Blink Strike', 'neutral', 2, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp, buff('mp', 1, 1, 'self')], { rank3Perk: 'Range +1' }),
  def('spellsword_runic_ward', 'Runic Ward', 'neutral', 6, 2, 0, 2, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [{ kind: 'shield', amount: 22, target: 'ally', bonusPerCharge: 5, duration: 2 }], { rank3Perk: 'Cleanse 1 debuff' }),
  def('spellsword_spell_parry', 'Spell Parry', 'neutral', 11, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('all_res', 20, 2, 'self'), { kind: 'status', status: 'spell_parry', value: 1, duration: 2, target: 'self' }], { rank3Perk: 'Grants 20 shield' }),
  def('spellsword_convergence', 'Convergence', 'neutral', 17, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'beam',
    [{ kind: 'arcane_charge', delta: 0, fillToMax: true }, buff('ap', 1, 1, 'self')], { rank3Perk: '+15% crit_mult (1t)' }),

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
    }], { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_alembic_toss', 'Alembic Toss', 'fire', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(16, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Fire Puddle', color: '#ef4444', duration: 2, element: 'fire',
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 10, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 6, element: 'fire' }],
    }], { rank3Perk: '+3 puddle Fire dmg' }),
  def('alchemist_flash_burn', 'Flash Burn', 'fire', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(20, 'fire'), resShred('fire', 15, 2), { kind: 'ignite_puddles', bonusDmg: 10 }], { rank3Aoe: 'circle1', rank3Perk: 'AoE becomes circle1' }),
  def('alchemist_magma_vial', 'Magma Vial', 'fire', 9, 3, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(22, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Magma Puddle', color: '#dc2626', duration: 3, element: 'fire',
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 12, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 8, element: 'fire' }, { kind: 'status', status: 'vulnerable', value: 10, duration: 1 }],
    }], { rank3Perk: 'Allies gain +1 MP inside' }),
  def('alchemist_inferno_distill', 'Inferno Distillate', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(30, 'fire'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Scorched Puddle', color: '#b91c1c', duration: 3, element: 'fire', doubleReaction: true,
      effects: [],
      allyEffects: [{ kind: 'buff', stat: 'all_elem', amount: 15, duration: 1 }],
      enemyEffects: [{ kind: 'damage', amount: 10, element: 'fire' }],
    }], { rank3Perk: 'Leaves 3t scorched puddle' }),
  // Water — Elixir Puddles & Debuffs
  def('alchemist_tonic_flask', 'Tonic Flask', 'water', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'unit', 'arrow',
    [heal(16, 'water', 'ally'), dmg(13, 'water'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Water Puddle', color: '#0ea5e9', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 6, element: 'water' }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_mist_bomb', 'Mist Bomb', 'water', 1, 3, 2, 5, 'any', true, 'cross1', 0, 2, 'any', 'shockwave',
    [dmg(14, 'water'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Mist Puddle', color: '#0284c7', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 8, element: 'water' }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], { rank3Perk: 'Duration +1t' }),
  def('alchemist_frost_brine', 'Frost Brine', 'water', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(18, 'water'), st('mp_drain', 1, 1), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Brine Puddle', color: '#0369a1', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 6, element: 'water' }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], { rank3Perk: 'Adds ap_drain 1' }),
  def('alchemist_soothing_pool', 'Soothing Pool', 'water', 9, 3, 1, 5, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [heal(22, 'water', 'ally'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Soothing Pool', color: '#38bdf8', duration: 3, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 8, element: 'water' }, { kind: 'cleanse', count: 1 }],
      enemyEffects: [{ kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }], { rank3Perk: 'Allies gain 12 shield' }),
  def('alchemist_deluge_flask', 'Deluge Flask', 'water', 15, 4, 2, 5, 'any', false, 'circle2', 2, 1, 'any', 'shockwave',
    [dmg(22, 'water'), heal(22, 'water', 'ally'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Deluge Pool', color: '#0ea5e9', duration: 2, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 10, element: 'water' }],
      enemyEffects: [{ kind: 'damage', amount: 8, element: 'water' }],
    }], { rank3Perk: 'Triggers reactions twice' }),
  // Light — Radiant Catalysts & Buff Puddles
  def('alchemist_lumen_vial', 'Lumen Vial', 'light', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'any', 'arrow',
    [dmg(14, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Light Puddle', color: '#eab308', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'shield', amount: 10, duration: 2 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], { rank3Aoe: 'cross1', rank3Perk: 'Puddle becomes cross1' }),
  def('alchemist_sun_elixir', 'Sun Elixir', 'light', 1, 3, 1, 5, 'any', true, 'cross1', 0, 2, 'any', 'heal',
    [buff('all_elem', 15, 2, 'ally'), dmg(15, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Sun Puddle', color: '#facc15', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'shield', amount: 10, duration: 2 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], { rank3Perk: 'Duration +1t' }),
  def('alchemist_purify_spray', 'Purify Spray', 'light', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'heal',
    [cln(1, 'ally'), dmg(18, 'light'), {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Pure Puddle', color: '#fde047', duration: 2, element: 'light',
      effects: [],
      allyEffects: [{ kind: 'cleanse', count: 1 }, { kind: 'shield', amount: 8, duration: 2 }],
      enemyEffects: [{ kind: 'buff', stat: 'all_res', amount: -10, duration: 1 }],
    }], { rank3Perk: 'Cleanse becomes 2' }),
  def('alchemist_golden_catalyst', 'Golden Catalyst', 'light', 9, 3, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'beam',
    [dmg(20, 'light'), { kind: 'expand_puddles' }], { rank3Perk: 'Allies gain +1 AP (1t)' }),
  def('alchemist_panacea_flask', 'Panacea Flask', 'light', 15, 4, 1, 5, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [shd(26, 'ally'), buff('all_res', 15, 2, 'ally'), dmg(26, 'light'), st('vulnerable', 20, 2)], { rank3Perk: 'Leaves Light puddle (3t)' }),
  // Neutral — Mixing, Propulsion & Utility
  def('alchemist_splash_step', 'Splash Step', 'neutral', 1, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp, {
      kind: 'place_zone', zoneKind: 'puddle', name: 'Splash Puddle', color: '#0ea5e9', duration: 1, element: 'water',
      effects: [],
      allyEffects: [{ kind: 'heal', amount: 5, element: 'water' }],
      enemyEffects: [{ kind: 'damage', amount: 5, element: 'water' }],
    }], { rank3Perk: 'Range +1' }),
  def('alchemist_stir_draft', 'Stirring Draft', 'neutral', 2, 2, 1, 4, 'any', true, 'cross1', 1, 2, 'any', 'shockwave',
    [{ kind: 'push_to_puddle', tiles: 1 }], { rank3Perk: 'Push distance becomes 2' }),
  def('alchemist_distill', 'Distill', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 1, 2, 'self'), buff('guile', 20, 2, 'self')], { rank3Perk: 'Refreshes lowest CD' }),
  def('alchemist_volatile_mix', 'Volatile Mix', 'neutral', 11, 2, 1, 5, 'any', false, 'single', 2, 1, 'any', 'shockwave',
    [{ kind: 'trigger_puddle', bonusReactionPct: 0.3 }], { rank3Perk: '+30% reaction bonus' }),
  def('alchemist_magnum_opus', 'Magnum Opus', 'neutral', 17, 3, 2, 5, 'any', false, 'circle1', 4, 1, 'any', 'shockwave',
    [{ kind: 'all_reactions' }], { rank3Perk: 'Leaves 2t prismatic puddle' }),

  // =========================================================================
  // MODULAR ARCHETYPE ENEMY SPELLS (Re-skinned per Biome Element)
  // =========================================================================
  // Bruiser
  def('mod_bruiser_slam', 'Crushing Slam', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(17, 'earth'), push(1)]),
  def('mod_bruiser_charge', 'Battering Charge', 'earth', 1, 3, 2, 4, 'linear', true, 'single', 2, 1, 'enemy', 'leap',
    [{ kind: 'charge', target: 'enemy', damageAmount: 16, element: 'earth', shieldAmount: 10 }]),
  def('mod_bruiser_cleave', 'Wide Cleave', 'earth', 1, 4, 1, 1, 'any', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(18, 'earth')]),
  def('mod_bruiser_rage', 'Blood Frenzy', 'earth', 1, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shockwave',
    [buff('all_elem', 25, 2, 'self'), shd(14, 'self')]),

  // Skirmisher
  def('mod_skirm_rend', 'Flank Rend', 'wind', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(14, 'wind'), st('vulnerable', 20, 1)]),
  def('mod_skirm_venom', 'Venom Cut', 'water', 1, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(11, 'water'), st('poison', 7, 2, 'enemy', 'water')]),
  def('mod_skirm_vault', 'Skirmish Vault', 'wind', 1, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('mod_skirm_hamstring', 'Ankle Slice', 'wind', 1, 2, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(10, 'wind'), st('mp_drain', 1, 1)]),

  // Sniper
  def('mod_sniper_bolt', 'Piercing Shot', 'fire', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(15, 'fire')]),
  def('mod_sniper_volley', 'Scatter Volley', 'fire', 1, 4, 2, 5, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(13, 'fire')]),
  def('mod_sniper_pushshot', 'Repelling Shot', 'wind', 1, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'arrow',
    [dmg(11, 'wind'), push(2)]),
  def('mod_sniper_mark', 'Hunter’s Mark', 'dark', 1, 2, 2, 6, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [st('vulnerable', 25, 2)]),

  // Hexer
  def('mod_hex_curse', 'Withering Hex', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark'), st('ap_drain', 1, 1)], { maxCastsPerTarget: 1 }),
  def('mod_hex_mend', 'Dark Mend', 'water', 1, 3, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'heal',
    [heal(22, 'water', 'ally')]),
  def('mod_hex_ward', 'Rite of Shell', 'light', 1, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(22, 'ally')]),
  def('mod_hex_glyph', 'Curse Glyph', 'dark', 1, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Curse Glyph', color: '#9333ea', duration: 2,
      effects: [{ kind: 'damage', amount: 11, element: 'dark' }, { kind: 'status', status: 'mp_drain', value: 1, duration: 1 }],
    }]),
  def('mod_hex_shred', 'Frailty Pulse', 'dark', 1, 3, 1, 4, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(10, 'dark'), buff('all_res', -15, 2, 'enemy')]),

  // Locker
  def('mod_locker_pull', 'Iron Grasp', 'earth', 1, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(12, 'earth'), pull(2)]),
  def('mod_locker_taunt', 'Iron Challenge', 'earth', 1, 2, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shield',
    [st('taunt', 1, 1, 'enemy'), shd(18, 'self')]),
  def('mod_locker_bash', 'Shield Bash', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'shockwave',
    [dmg(15, 'earth'), st('mp_drain', 1, 1)]),
  def('mod_locker_fortify', 'Stone Aegis', 'earth', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(24, 'self'), buff('all_res', 15, 2, 'self')]),

  // Assassin
  def('mod_assn_strike', 'Shadow Fang', 'dark', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'dark')]),
  def('mod_assn_blink', 'Shadow Blink', 'dark', 1, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp]),
  def('mod_assn_expose', 'Lethal Mark', 'dark', 1, 2, 1, 2, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [st('vulnerable', 25, 2), dmg(9, 'dark')]),
  def('mod_assn_poison', 'Rupture Blade', 'dark', 1, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(13, 'dark'), st('poison', 8, 2, 'enemy', 'dark')]),

  // Summoner
  def('mod_sum_spawn', 'Raise Minion', 'dark', 1, 4, 1, 3, 'any', false, 'single', 3, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'sprite', name: 'Biome Thrall', maxHp: 28, ap: 6, mp: 3, baseElemPct: 10,
      spellIds: ['enemy_headbutt'], color: '#64748b', accentColor: '#cbd5e1', preferredRange: 'melee', maxActive: 2,
    }]),
  def('mod_sum_rally', 'War Chorus', 'light', 1, 3, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'heal',
    [buff('all_elem', 20, 2, 'ally'), shd(12, 'ally')]),
  def('mod_sum_bolt', 'Spirit Bolt', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark')]),
  def('mod_sum_totem', 'Warding Totem', 'light', 1, 3, 1, 3, 'any', false, 'single', 3, 1, 'empty', 'shield',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Rune Totem', maxHp: 24, ap: 4, mp: 0, baseElemPct: 5,
      spellIds: ['summon_beacon_pulse'], color: '#94a3b8', accentColor: '#facc15', immobile: true, preferredRange: 'support', maxActive: 1,
    }]),
];

export const SPELLS: Record<string, Spell> = Object.fromEntries(ALL_SPELLS.map((s) => [s.id, s]));

export const MAX_SPELL_RANK = 3;

export function getRank3PerkLabel(spell: Spell): string {
  if (spell.rank3Aoe) return 'AoE → Circle 2';
  if (spell.effects.some((e) => e.kind === 'summon')) return '+1 Summon AP';
  if (spell.cooldown >= 2) return '-1 CD';
  if (spell.maxRange >= 2 && spell.rangeModifiable !== false) return '+1 Range';
  if (spell.effects.some((e) => e.kind === 'push' || e.kind === 'pull')) return '+1 Push/Pull';
  if (spell.effects.some((e) => e.kind === 'status' || e.kind === 'buff')) return '+1 Turn';
  return '+15% Power';
}

function scalePlaceZoneEffect(
  eff: Extract<Spell['effects'][number], { kind: 'place_zone' }>,
  mult: number,
  perk: string | null,
): Extract<Spell['effects'][number], { kind: 'place_zone' }> {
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

export function getScaledSpell(spellId: string, rank = 1): Spell | undefined {
  const base = SPELLS[spellId];
  if (!base) return undefined;
  const clamped = Math.max(1, Math.min(MAX_SPELL_RANK, Math.floor(rank)));
  if (clamped <= 1) return base;

  const isRank3 = clamped === 3;
  const perk = isRank3 ? getRank3PerkLabel(base) : null;
  const mult = clamped === 2 ? 1.2 : perk === '+15% Power' ? 1.55 : 1.4;

  const effects = base.effects.map((eff) => {
    if (eff.kind === 'shield') {
      return {
        ...eff,
        amount: Math.round(eff.amount * mult),
        ...(eff.maxHpPct ? { maxHpPct: Math.round(eff.maxHpPct * mult) } : {}),
      };
    }
    if (eff.kind === 'damage' || eff.kind === 'heal') {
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
      return {
        ...eff,
        maxHp: Math.round(eff.maxHp * mult),
        ap: perk === '+1 Summon AP' ? eff.ap + 1 : eff.ap,
      };
    }
    if (eff.kind === 'buff') {
      return {
        ...eff,
        amount: Math.round(eff.amount * mult),
        ...(eff.missingHpBonus ? { missingHpBonus: Math.round(eff.missingHpBonus * mult) } : {}),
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
      return scalePlaceZoneEffect(eff, mult, perk);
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
