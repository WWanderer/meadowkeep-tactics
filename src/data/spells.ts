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
  extra?: Partial<Pick<Spell, 'rangeModifiable' | 'maxCastsPerTarget' | 'rank3Aoe' | 'color'>>,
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
    rangeModifiable: extra?.rangeModifiable,
    maxCastsPerTarget: extra?.maxCastsPerTarget,
    rank3Aoe: extra?.rank3Aoe,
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
  // 1. BRAM — Brawler (Earth / Fire / Wind / Neutral)
  // =========================================================================
  // Earth
  def('bram_haymaker', 'Haymaker', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(24, 'earth')], 'Bone-rattling close-quarters uppercut.'),
  def('bram_rock_throw', 'Rock Throw', 'earth', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(11, 'earth'), st('mp_drain', 1, 1)], 'Hurls a stone that slows a distant foe.', { rangeModifiable: false, maxCastsPerTarget: 1 }),
  def('bram_sunder', 'Sunder Strike', 'earth', 4, 3, 1, 1, 'linear', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(16, 'earth'), resShred('earth', 20, 2)], 'Wide staff-arc blow that cracks Earth resistance.'),
  def('bram_tremor', 'Tremor Stomp', 'earth', 9, 4, 0, 0, 'any', false, 'ring1', 2, 1, 'self', 'shockwave',
    [dmg(20, 'earth'), st('mp_drain', 1, 1)], 'Shakes the earth around Bram.'),
  def('bram_earthshatter', 'Earthshatter', 'earth', 15, 4, 1, 1, 'linear', true, 'hammer', 2, 1, 'enemy', 'shockwave',
    [dmg(28, 'earth'), st('vulnerable', 25, 1)], 'Crushing hammer-zone slam that exposes enemies.'),
  // Fire
  def('bram_cinder_jab', 'Cinder Jab', 'fire', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'fire')], 'Snappy scorched jab.'),
  def('bram_burning_thrust', 'Burning Thrust', 'fire', 1, 3, 1, 1, 'linear', true, 'cone', 0, 2, 'enemy', 'slash',
    [dmg(18, 'fire'), st('poison', 5, 2, 'enemy', 'fire')], 'Cone burst of flame that sears a tight formation.'),
  def('bram_whirlwind', 'Whirlwind', 'fire', 4, 4, 0, 0, 'any', false, 'ring1', 2, 1, 'self', 'shockwave',
    [dmg(22, 'fire'), buff('all_res', 12, 2, 'self')], 'Spinning sweep that braces your guard.'),
  def('bram_blazing_rush', 'Blazing Rush', 'fire', 9, 3, 2, 3, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(19, 'fire')], 'Dashes forward into a blazing tackle.'),
  def('bram_inferno_slam', 'Inferno Slam', 'fire', 15, 4, 1, 1, 'linear', true, 'hammer', 2, 1, 'enemy', 'shockwave',
    [dmg(27, 'fire'), st('poison', 8, 2, 'enemy', 'fire')], 'Hammer-zone meteor punch that leaves targets burning.'),
  // Wind
  def('bram_gust_shove', 'Gust Shove', 'wind', 1, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(16, 'wind'), push(2)], 'Forceful palm strike that hurls foes back.'),
  def('bram_gale_hook', 'Gale Hook', 'wind', 1, 2, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(12, 'wind'), pull(1)], 'Pulls a target into brawling range.'),
  def('bram_gale_sweep', 'Gale Sweep', 'wind', 4, 3, 1, 1, 'linear', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(17, 'wind'), buff('mp', 1, 1, 'self')], 'Sweeping gust kick granting momentum.'),
  def('bram_vacuum_clap', 'Vacuum Clap', 'wind', 9, 3, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [dmg(16, 'wind'), pull(1)], 'Claps air outward to yank surrounding foes in.'),
  def('bram_tempest_haymaker', 'Tempest Haymaker', 'wind', 15, 4, 1, 1, 'linear', true, 'single', 2, 1, 'enemy', 'shockwave',
    [dmg(26, 'wind'), push(3)], 'Cyclonic finisher for massive wall slams.'),
  // Neutral
  def('bram_vault_leap', 'Vault Leap', 'neutral', 1, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Bounds across the arena, ignoring Lock.'),
  def('bram_iron_guard', 'Iron Guard', 'neutral', 2, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(22, 'self'), buff('all_res', 15, 2, 'self')], 'Braces with shield and elemental poise.'),
  def('bram_battle_cry', 'Battle Cry', 'neutral', 6, 2, 0, 0, 'any', false, 'cross1', 3, 1, 'self', 'shockwave',
    [buff('all_elem', 25, 2, 'ally')], 'Rallies nearby allies for bonus elemental power.'),
  def('bram_shoulder_swap', 'Shoulder Swap', 'neutral', 12, 2, 1, 1, 'any', true, 'single', 1, 1, 'unit', 'leap',
    [swp('unit')], 'Trades places with an adjacent unit.'),
  def('bram_unstoppable', 'Unstoppable', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [cln(2, 'self'), buff('mp', 2, 2, 'self'), buff('guile', 20, 2, 'self')], 'Shrugs off debuffs and surges forward.'),

  // =========================================================================
  // 2. LINA — Archer (Wind / Fire / Water / Neutral)
  // =========================================================================
  // Wind
  def('lina_feather_shot', 'Feather Shot', 'wind', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(22, 'wind')], 'Reliable long-range fletched arrow.'),
  def('lina_retreat_shot', 'Retreat Shot', 'wind', 1, 2, 1, 4, 'star', true, 'single', 1, 1, 'unit', 'arrow',
    [dmg(10, 'wind'), { kind: 'self_push', tiles: 2, diagonalTiles: 1 }], 'Fires and kicks Lina backward along lines or diagonals.'),
  def('lina_gale_arrow', 'Gale Arrow', 'wind', 4, 3, 1, 5, 'star', true, 'single', 1, 1, 'enemy', 'arrow',
    [dmg(16, 'wind'), push(2, 'enemy', { diagonalTiles: 1 })], 'Repelling shot along cardinal lines or diagonals.'),
  def('lina_tailwind_volley', 'Tailwind Volley', 'wind', 9, 3, 3, 6, 'any', false, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(16, 'wind')], 'High-arc wind arrow that ignores Line of Sight.', { maxCastsPerTarget: 1 }),
  def('lina_hurricane_shaft', 'Hurricane Shaft', 'wind', 15, 4, 2, 7, 'linear', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(23, 'wind'), push(1, 'enemy', { pushFromCenter: true })], 'Explodes outward on impact.'),
  // Fire
  def('lina_spark_arrow', 'Spark Arrow', 'fire', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')], 'Ignited arrowhead.'),
  def('lina_flare_bolt', 'Flare Bolt', 'fire', 1, 2, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), resShred('fire', 15, 2)], 'Exposes target Fire resistance.', { maxCastsPerTarget: 1 }),
  def('lina_sun_volley', 'Sun Volley', 'fire', 4, 4, 2, 5, 'any', true, 'cross1', 2, 1, 'any', 'arrow',
    [dmg(19, 'fire')], 'Rains burning arrows across a cross.'),
  def('lina_blaze_trap', 'Blaze Trap', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blaze Trap', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 18, element: 'fire' }, { kind: 'status', status: 'poison', value: 6, duration: 2, element: 'fire' }],
    }], 'Hidden incendiary snare with cross-blast.'),
  def('lina_supernova_arrow', 'Supernova Arrow', 'fire', 15, 4, 3, 6, 'any', true, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(28, 'fire')], 'Detonates a scorching solar burst.'),
  // Water
  def('lina_frost_arrow', 'Frost Arrow', 'water', 1, 3, 2, 6, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)], 'Chilling bolt that slows prey.'),
  def('lina_pin_down', 'Pin Down', 'water', 1, 3, 2, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(15, 'water'), st('mp_drain', 2, 1)], 'Pins a target’s movement.', { maxCastsPerTarget: 1 }),
  def('lina_icicle_pierce', 'Icicle Pierce', 'water', 4, 3, 2, 6, 'linear', true, 'line2', 1, 1, 'any', 'arrow',
    [dmg(18, 'water')], 'Pierces two tiles in a straight line.'),
  def('lina_rime_snare', 'Rime Snare', 'water', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Rime Snare', color: '#0ea5e9', duration: 3,
      effects: [{ kind: 'damage', amount: 15, element: 'water' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Hidden frost trap that steals MP.'),
  def('lina_glacial_skewer', 'Glacial Skewer', 'water', 15, 4, 3, 7, 'linear', true, 'single', 2, 1, 'enemy', 'arrow',
    [dmg(26, 'water'), st('ap_drain', 2, 1)], 'Long-range ice lance that numbs action points.'),
  // Neutral
  def('lina_eagle_eye', 'Eagle Eye', 'neutral', 1, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('range', 2, 2, 'ally'), buff('all_elem', 20, 2, 'ally')], 'Sharpens aim and elemental damage.'),
  def('lina_tumble', 'Tumble', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Quick evasive roll to an empty tile.'),
  def('lina_camouflage', 'Camouflage', 'neutral', 6, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('mp', 1, 2, 'self')], 'Blends into cover for shield and speed.'),
  def('lina_grappling_hook', 'Grappling Hook', 'neutral', 12, 2, 2, 4, 'linear', true, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Zips along a straight line to an empty cell.'),
  def('lina_sharpshooter', 'Sharpshooter Stance', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [buff('ap', 2, 1, 'self'), buff('guile', 20, 2, 'self')], 'Readies an extra burst of arrows.'),

  // =========================================================================
  // 3. MILA — Healer (Light / Water / Wind / Neutral)
  // =========================================================================
  // Light
  def('mila_radiant_word', 'Radiant Word', 'light', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'ally', 'heal',
    [heal(26, 'light', 'ally')], 'Warm hymn restoring an ally’s health.'),
  def('mila_sunbeam', 'Sunbeam', 'light', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(19, 'light'), resShred('light', 15, 2)], 'Searing shaft of daylight.'),
  def('mila_bloom_pulse', 'Bloom Pulse', 'light', 4, 4, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(18, 'light', 'ally'), dmg(15, 'light', 'enemy')], 'Heals allies and sears foes in a cross.'),
  def('mila_sanctuary_glyph', 'Sanctuary Glyph', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'heal',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Sanctuary Glyph', color: '#eab308', duration: 2,
      effects: [{ kind: 'heal', amount: 18, element: 'light' }, { kind: 'cleanse', count: 1 }],
    }], 'Soothing light glyph that heals and cleanses.', { rank3Aoe: 'circle2' }),
  def('mila_dawn_chorus', 'Dawn Chorus', 'light', 15, 4, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'heal',
    [heal(26, 'light', 'ally'), cln(1, 'ally')], 'Radiant wave mending and purifying allies.'),
  // Water
  def('mila_dew_bolt', 'Dew Bolt', 'water', 1, 3, 0, 5, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(23, 'water', 'ally'), dmg(19, 'water', 'enemy')], 'Dual-purpose bolt: heals allies or harms foes.'),
  def('mila_soothing_mist', 'Soothing Mist', 'water', 1, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'heal',
    [heal(15, 'water', 'ally')], 'Gentle restorative mist ignoring LoS.', { maxCastsPerTarget: 1 }),
  def('mila_time_sap', 'Time Sap', 'water', 4, 3, 1, 5, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(15, 'water'), st('ap_drain', 2, 1)], 'Slows an enemy’s tempo and steals AP.'),
  def('mila_tidal_font', 'Tidal Font', 'water', 9, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 1, 1)], 'Surging splash slowing foes in a cross.'),
  def('mila_deluge_renewal', 'Deluge Renewal', 'water', 15, 4, 0, 5, 'any', true, 'single', 2, 1, 'unit', 'beam',
    [heal(32, 'water', 'ally'), dmg(27, 'water', 'enemy'), st('ap_drain', 2, 1)], 'Powerful dual-tide cast.'),
  // Wind
  def('mila_zephyr_dart', 'Zephyr Dart', 'wind', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(14, 'wind')], 'Brisk air dart.'),
  def('mila_refreshing_breeze', 'Refreshing Breeze', 'wind', 1, 3, 0, 4, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), dmg(15, 'wind', 'enemy'), push(1, 'enemy')], 'Mends allies or nudges enemies back.'),
  def('mila_gale_ward', 'Gale Ward', 'wind', 4, 3, 1, 4, 'linear', true, 'single', 1, 1, 'unit', 'beam',
    [heal(18, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(16, 'wind', 'enemy'), push(2, 'enemy')], 'Boosts an ally’s stride or shoves an enemy.'),
  def('mila_cyclone_bell', 'Cyclone Bell', 'wind', 9, 3, 1, 4, 'any', false, 'ring1', 2, 1, 'any', 'shockwave',
    [dmg(15, 'wind'), push(1, 'enemy', { pushFromCenter: true })], 'Chimes outward to scatter adjacent foes.'),
  def('mila_tempest_blessing', 'Tempest Blessing', 'wind', 15, 4, 0, 4, 'any', false, 'cross1', 2, 1, 'any', 'heal',
    [heal(20, 'wind', 'ally'), buff('mp', 1, 1, 'ally'), dmg(20, 'wind', 'enemy')], 'Blesses allies with speed while blasting foes.'),
  // Neutral
  def('mila_gust_of_wind', 'Gust of Wind', 'neutral', 1, 2, 1, 4, 'any', false, 'ring1', 1, 1, 'any', 'shockwave',
    [push(1, 'any', { pushFromCenter: true })], 'Pushes every unit adjacent to target tile outward.'),
  def('mila_breeze_tonic', 'Breeze Tonic', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'heal',
    [buff('ap', 2, 2, 'ally')], 'Invigorates an ally with extra AP.'),
  def('mila_aegis_veil', 'Aegis Veil', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 1, 1, 'ally', 'shield',
    [shd(22, 'ally'), cln(1, 'ally')], 'Shields an ally and clears one debuff.'),
  def('mila_rescue_swap', 'Rescue Swap', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'ally', 'leap',
    [swp('ally')], 'Trades places with an ally in danger.'),
  def('mila_guardian_angel', 'Guardian Angel', 'neutral', 18, 3, 0, 4, 'any', false, 'single', 3, 1, 'ally', 'shield',
    [shd(35, 'ally'), buff('all_res', 20, 2, 'ally')], 'Heavy ward granting shield and elemental resistance.'),

  // =========================================================================
  // 4. ORIN — Tank (Earth / Light / Dark / Neutral)
  // =========================================================================
  // Earth
  def('orin_shield_bash', 'Shield Bash', 'earth', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'earth'), shd(12, 'self')], 'Sturdy slam that bolsters Orin’s shield.'),
  def('orin_tremor_hook', 'Tremor Hook', 'earth', 1, 2, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(11, 'earth'), pull(3)], 'Reaches out to yank distant foes into lock.'),
  def('orin_rattle_smash', 'Rattle Smash', 'earth', 4, 3, 1, 1, 'linear', true, 'hammer', 2, 1, 'enemy', 'shockwave',
    [dmg(16, 'earth'), st('ap_drain', 1, 1), st('vulnerable', 25, 1)], 'Hammer-zone blow draining AP and exposing foes.'),
  def('orin_gravity_glyph', 'Gravity Glyph', 'earth', 9, 3, 0, 3, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Gravity Glyph', color: '#b45309', duration: 2,
      effects: [{ kind: 'damage', amount: 14, element: 'earth' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Heavy zone pinning foes inside.', { rank3Aoe: 'circle2' }),
  def('orin_tectonic_crash', 'Tectonic Crash', 'earth', 15, 4, 2, 4, 'linear', true, 'single', 2, 1, 'enemy', 'leap',
    [chg(24, 'earth', 20)], 'Charges down a line for massive impact and shield.'),
  // Light
  def('orin_crusader_strike', 'Crusader Strike', 'light', 1, 3, 1, 1, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(18, 'light'), heal(12, 'light', 'self')], 'Sacred blow restoring Orin’s health.'),
  def('orin_radiant_lance', 'Radiant Lance', 'light', 1, 3, 1, 1, 'linear', true, 'cone', 0, 2, 'enemy', 'beam',
    [dmg(16, 'light'), shd(12, 'self')], 'Cone of sunlight shielding the vanguard.'),
  def('orin_consecrate', 'Consecrate', 'light', 4, 3, 0, 0, 'any', false, 'ring1', 1, 1, 'self', 'heal',
    [dmg(16, 'light'), heal(14, 'light', 'ally')], 'Sanctified ring burning foes and mending allies.'),
  def('orin_judgment_brand', 'Judgment Brand', 'light', 9, 3, 1, 3, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(18, 'light'), resShred('light', 20, 2), st('taunt', 1, 1)], 'Brands a foe to focus on Orin.'),
  def('orin_solar_bastion', 'Solar Bastion', 'light', 15, 4, 0, 2, 'any', false, 'cross1', 2, 1, 'any', 'shield',
    [dmg(24, 'light', 'enemy'), shd(24, 'ally')], 'Radiant blast protecting allies inside the cross.'),
  // Dark
  def('orin_reaver_cleave', 'Reaver Cleave', 'dark', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(19, 'dark')], 'Wide staff-arc slash of shadow steel.'),
  def('orin_dread_chain', 'Dread Chain', 'dark', 1, 2, 1, 3, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(13, 'dark'), st('mp_drain', 1, 1)], 'Snags a fleeing enemy.', { maxCastsPerTarget: 1 }),
  def('orin_blood_siphon', 'Blood Siphon', 'dark', 4, 3, 1, 1, 'linear', true, 'cone', 1, 1, 'enemy', 'slash',
    [dmg(17, 'dark'), heal(14, 'dark', 'self')], 'Drains life from foes in a cone.'),
  def('orin_abyssal_roar', 'Abyssal Roar', 'dark', 9, 3, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [dmg(17, 'dark'), st('ap_drain', 1, 1)], 'Dark pulse draining surrounding enemies’ AP.'),
  def('orin_doom_guillotine', 'Doom Guillotine', 'dark', 15, 4, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(30, 'dark'), st('vulnerable', 25, 2)], 'Execution cleave leaving the foe exposed.'),
  // Neutral
  def('orin_shield_charge', 'Shield Charge', 'neutral', 1, 2, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(0, 'earth', 18)], 'Closes distance instantly and raises Orin’s shield.'),
  def('orin_challenging_roar', 'Challenging Roar', 'neutral', 2, 2, 0, 0, 'any', false, 'circle2', 2, 1, 'self', 'shockwave',
    [st('taunt', 1, 2, 'enemy'), buff('all_res', 15, 2, 'self')], 'Taunts nearby enemies and hardens defenses.'),
  def('orin_aegis_dome', 'Aegis Dome', 'neutral', 6, 3, 0, 2, 'any', false, 'cross1', 2, 1, 'any', 'shield',
    [shd(24, 'ally')], 'Projects a protective dome over allies.'),
  def('orin_bodyguard_swap', 'Bodyguard Swap', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'ally', 'leap',
    [swp('ally'), shd(16, 'self')], 'Takes an ally’s place and braces.'),
  def('orin_iron_citadel', 'Iron Citadel', 'neutral', 18, 3, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [shd(40, 'self'), buff('all_res', 25, 2, 'self')], 'Becomes an immovable fortress.'),

  // =========================================================================
  // 5. TINK — Artificer (Fire / Earth / Light / Neutral)
  // =========================================================================
  // Fire
  def('tink_slag_shot', 'Slag Shot', 'fire', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(20, 'fire')], 'Molten slug fired from a brass pistol.'),
  def('tink_incendiary_bolt', 'Incendiary Bolt', 'fire', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'fire'), st('poison', 7, 2, 'enemy', 'fire')], 'Ignites targets for Fire burn damage.', { maxCastsPerTarget: 1 }),
  def('tink_shrapnel_mortar', 'Shrapnel Mortar', 'fire', 4, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(20, 'fire'), st('vulnerable', 25, 1)], 'Indirect artillery leaving foes exposed.'),
  def('tink_blast_mine', 'Blast Mine', 'fire', 9, 2, 1, 4, 'any', false, 'single', 2, 1, 'empty', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'trap', name: 'Blast Mine', color: '#ef4444', duration: 3, triggerAoe: 'cross1',
      effects: [{ kind: 'damage', amount: 20, element: 'fire' }, { kind: 'push', tiles: 1 }],
    }], 'Explosive cross-blast proximity mine.'),
  def('tink_hellfire_barrage', 'Hellfire Barrage', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(27, 'fire'), resShred('fire', 15, 2)], 'Heavy bombardment shredding Fire resistance.'),
  // Earth
  def('tink_rivet_slug', 'Rivet Slug', 'earth', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(21, 'earth')], 'Dense steel rivet punch.'),
  def('tink_caltrop_toss', 'Caltrop Toss', 'earth', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(12, 'earth'), st('mp_drain', 1, 1)], 'Scatters sharp spikes underfoot.', { maxCastsPerTarget: 1 }),
  def('tink_drill_ram', 'Drill Ram', 'earth', 4, 3, 1, 1, 'linear', true, 'cone', 1, 1, 'enemy', 'slash',
    [dmg(19, 'earth'), push(1)], 'Steam-powered cone drill pushing enemies back.'),
  def('tink_tremor_charge', 'Tremor Charge', 'earth', 9, 3, 1, 4, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(18, 'earth'), st('mp_drain', 2, 1)], 'Seismic canister crippling movement.'),
  def('tink_siege_breaker', 'Siege Breaker', 'earth', 15, 4, 1, 5, 'linear', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(29, 'earth'), resShred('earth', 25, 2)], 'Armor-piercing rail shot.'),
  // Light
  def('tink_bolt_wrench', 'Bolt Wrench', 'light', 1, 3, 0, 3, 'any', true, 'single', 0, 2, 'unit', 'beam',
    [dmg(18, 'light', 'enemy'), heal(22, 'light', 'summon'), buff('all_elem', 20, 2, 'ally')], 'Zaps foes, repairs turrets, and tunes allies.'),
  def('tink_arc_beam', 'Arc Beam', 'light', 1, 2, 1, 5, 'linear', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'light')], 'Focused voltaic lance.'),
  def('tink_magnetic_pull', 'Magnetic Pull', 'light', 4, 2, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(14, 'light'), pull(2)], 'Magnetized tether pulling a foe closer.'),
  def('tink_tesla_coil', 'Tesla Coil', 'light', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'beam',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Tesla Coil', color: '#eab308', duration: 2,
      effects: [{ kind: 'damage', amount: 16, element: 'light' }, { kind: 'status', status: 'ap_drain', value: 1, duration: 1 }],
    }], 'Shocking glyph that saps AP each turn.'),
  def('tink_ion_cannon', 'Ion Cannon', 'light', 15, 4, 2, 6, 'linear', true, 'line2', 2, 1, 'any', 'beam',
    [dmg(28, 'light'), st('ap_drain', 2, 1)], 'Piercing beam overloading targets.'),
  // Neutral
  def('tink_deploy_turret', 'Deploy Turret', 'neutral', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Clockwork Turret', maxHp: 72, ap: 4, mp: 0, baseElemPct: 10,
      spellIds: ['summon_turret_shot'], color: '#0d9488', accentColor: '#fef08a', immobile: true, preferredRange: 'ranged', maxActive: 2,
    }], 'Deploys an adaptive sentry matching Tink’s highest element.'),
  def('tink_barricade', 'Barricade', 'neutral', 2, 2, 0, 4, 'any', false, 'single', 0, 2, 'ally', 'shield',
    [shd(22, 'ally')], 'Rivets plating onto an ally or turret.', { maxCastsPerTarget: 1 }),
  def('tink_overclock', 'Overclock', 'neutral', 6, 2, 0, 4, 'any', false, 'single', 2, 1, 'ally', 'beam',
    [buff('ap', 2, 1, 'ally'), buff('all_elem', 25, 1, 'ally'), st('overclock_explode', 26, 2, 'summon')], 'Boosts an ally; turrets explode after their turn.'),
  def('tink_spring_pad', 'Spring Pad', 'neutral', 12, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Launches Tink to an open tile.'),
  def('tink_deploy_beacon', 'Deploy Beacon', 'neutral', 18, 3, 1, 3, 'any', false, 'single', 5, 1, 'empty', 'shield',
    [{
      kind: 'summon', summonKind: 'turret', name: 'Shield Beacon', maxHp: 90, ap: 4, mp: 0, baseElemPct: 0,
      spellIds: ['summon_beacon_pulse'], color: '#38bdf8', accentColor: '#fef08a', immobile: true, preferredRange: 'support', maxActive: 2,
    }], 'Deploys a beacon that shields and cleanses nearby allies.'),

  // =========================================================================
  // 6. VESPER — Summoner (Water / Earth / Dark / Neutral)
  // =========================================================================
  // Water
  def('vesper_dew_dart', 'Dew Dart', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(19, 'water')], 'Pure droplet lance.'),
  def('vesper_spirit_link', 'Spirit Link', 'water', 1, 2, 0, 4, 'any', false, 'single', 1, 1, 'ally', 'heal',
    [heal(20, 'water', 'ally'), shd(10, 'ally')], 'Heals and shields an ally or summon.'),
  def('vesper_mist_ripple', 'Mist Ripple', 'water', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [heal(16, 'water', 'ally'), dmg(15, 'water', 'enemy')], 'Soothing for allies, biting for foes.'),
  def('vesper_tidal_tether', 'Tidal Tether', 'water', 9, 3, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(18, 'water'), st('ap_drain', 2, 1)], 'Binds a foe’s actions in swirling water.'),
  def('vesper_fae_monsoon', 'Fae Monsoon', 'water', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'heal',
    [heal(24, 'water', 'ally'), dmg(24, 'water', 'enemy')], 'Tempest of spirit rain.'),
  // Earth
  def('vesper_thorn_lash', 'Thorn Lash', 'earth', 1, 3, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'slash',
    [dmg(20, 'earth')], 'Snap of briar vines.'),
  def('vesper_grasping_roots', 'Grasping Roots', 'earth', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(12, 'earth'), st('mp_drain', 2, 1)], 'Entangles a target’s feet.', { maxCastsPerTarget: 1 }),
  def('vesper_bramble_patch', 'Bramble Patch', 'earth', 4, 3, 1, 4, 'any', false, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(17, 'earth')], 'Erupts thorns across a cross.'),
  def('vesper_briar_snare', 'Briar Snare', 'earth', 9, 3, 1, 4, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Briar Snare', color: '#b45309', duration: 2,
      effects: [{ kind: 'damage', amount: 15, element: 'earth' }, { kind: 'status', status: 'mp_drain', value: 2, duration: 1 }],
    }], 'Thorn glyph draining MP on turn start.'),
  def('vesper_worldtree_wrath', 'Worldtree Wrath', 'earth', 15, 4, 1, 4, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(27, 'earth'), st('vulnerable', 25, 1)], 'Massive root upheaval exposing foes.'),
  // Dark
  def('vesper_spirit_bolt', 'Spirit Bolt', 'dark', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(21, 'dark')], 'Luminous mote from the spirit veil.'),
  def('vesper_hex_whisper', 'Hex Whisper', 'dark', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(11, 'dark'), st('poison', 7, 2, 'enemy', 'dark')], 'Curses a foe with Dark poison.', { maxCastsPerTarget: 1 }),
  def('vesper_soul_siphon', 'Soul Siphon', 'dark', 4, 3, 1, 4, 'any', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(17, 'dark'), heal(12, 'dark', 'self')], 'Steals vitality from the target.'),
  def('vesper_wailing_curse', 'Wailing Curse', 'dark', 9, 3, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(18, 'dark'), resShred('dark', 20, 2)], 'Shreds target Dark resistance.'),
  def('vesper_phantom_requiem', 'Phantom Requiem', 'dark', 15, 4, 1, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'dark'), st('ap_drain', 1, 1)], 'Spectral chorus weakening foes in a cross.'),
  // Neutral
  def('vesper_summon_sprite', 'Summon Sprite', 'neutral', 1, 3, 1, 3, 'any', false, 'single', 4, 1, 'empty', 'heal',
    [{
      kind: 'summon', summonKind: 'sprite', name: 'Meadow Sprite', maxHp: 60, ap: 6, mp: 4, baseElemPct: 10,
      spellIds: ['summon_sprite_bolt', 'summon_sprite_heal'], color: '#34d399', accentColor: '#a7f3d0', preferredRange: 'support', maxActive: 2,
    }], 'Calls an adaptive spirit that attacks or heals.'),
  def('vesper_wild_whip', 'Wild Whip', 'neutral', 2, 2, 1, 5, 'any', true, 'single', 1, 1, 'ally', 'beam',
    [buff('all_elem', 30, 2, 'summon'), buff('mp', 2, 2, 'summon'), buff('all_elem', 15, 2, 'non_summon_ally')], 'Spurs summons or empowers allies.'),
  def('vesper_summon_golem', 'Summon Golem', 'neutral', 6, 4, 1, 2, 'any', false, 'single', 5, 1, 'empty', 'shockwave',
    [{
      kind: 'summon', summonKind: 'golem', name: 'Bramble Golem', maxHp: 108, ap: 6, mp: 3, baseElemPct: 10,
      spellIds: ['summon_golem_bash'], color: '#6d28d9', accentColor: '#a7f3d0', heavyLocker: true, preferredRange: 'melee', maxActive: 2,
    }], 'Calls a heavy-locking adaptive golem.'),
  def('vesper_spirit_shift', 'Spirit Shift', 'neutral', 12, 2, 1, 4, 'any', false, 'single', 2, 1, 'summon', 'leap',
    [swp('summon')], 'Swaps places with an allied summon.'),
  def('vesper_pack_call', 'Pack Call', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
    [shd(20, 'self'), buff('ap', 1, 1, 'self'), shd(20, 'summon')], 'Fortifies Vesper and grants a burst of AP.'),

  // =========================================================================
  // 7. LYRA — Elementalist Mage (Fire / Water / Dark / Neutral)
  // =========================================================================
  // Fire
  def('lyra_ember_lance', 'Ember Lance', 'fire', 1, 3, 1, 5, 'linear', true, 'line2', 0, 2, 'any', 'beam',
    [dmg(21, 'fire')], 'Piercing lance scorching two tiles.'),
  def('lyra_cinder_bolt', 'Cinder Bolt', 'fire', 1, 2, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'fire')], 'Fast ember projectile.'),
  def('lyra_flame_wave', 'Flame Wave', 'fire', 4, 3, 1, 4, 'any', true, 'cross1', 1, 1, 'any', 'shockwave',
    [dmg(18, 'fire')], 'Cross-shaped wave of fire.'),
  def('lyra_meteor_glyph', 'Meteor Glyph', 'fire', 9, 4, 2, 5, 'any', false, 'cross1', 3, 1, 'any', 'shockwave',
    [{
      kind: 'place_zone', zoneKind: 'glyph', name: 'Meteor Glyph', color: '#ef4444', duration: 2,
      effects: [{ kind: 'damage', amount: 24, element: 'fire' }],
    }], 'Volatile Fire glyph (friendly fire ON).'),
  def('lyra_cataclysm', 'Cataclysm', 'fire', 15, 4, 2, 5, 'any', false, 'circle1', 2, 1, 'any', 'shockwave',
    [dmg(29, 'fire')], 'Incinerates a broad circular zone.'),
  // Water
  def('lyra_ice_shard', 'Ice Shard', 'water', 1, 3, 1, 5, 'any', true, 'single', 0, 2, 'enemy', 'arrow',
    [dmg(19, 'water'), st('mp_drain', 1, 1)], 'Piercing shard slowing target movement.'),
  def('lyra_snap_freeze', 'Snap Freeze', 'water', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(12, 'water'), st('ap_drain', 1, 1)], 'Quick chill sapping AP.', { maxCastsPerTarget: 1 }),
  def('lyra_frost_nova', 'Frost Nova', 'water', 4, 3, 1, 4, 'any', true, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(16, 'water'), st('mp_drain', 2, 1)], 'Freezes enemies in a cross.'),
  def('lyra_glacier_push', 'Glacier Push', 'water', 9, 3, 1, 4, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(18, 'water'), push(2)], 'Surges frost to shove foes away.'),
  def('lyra_absolute_zero', 'Absolute Zero', 'water', 15, 4, 1, 5, 'any', true, 'single', 2, 1, 'enemy', 'beam',
    [dmg(27, 'water'), st('mp_drain', 3, 1), resShred('water', 20, 2)], 'Deep freeze immobilizing and shredding Water res.'),
  // Dark
  def('lyra_chain_spark', 'Chain Spark', 'dark', 1, 3, 2, 5, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(18, 'dark'), st('vulnerable', 25, 1)], 'Cracks defenses with void lightning.', { maxCastsPerTarget: 1 }),
  def('lyra_void_pulse', 'Void Pulse', 'dark', 1, 2, 1, 4, 'any', true, 'single', 0, 2, 'enemy', 'beam',
    [dmg(14, 'dark')], 'Compact bolt of dark energy.'),
  def('lyra_rift_pull', 'Rift Pull', 'dark', 4, 3, 2, 5, 'linear', true, 'single', 1, 1, 'enemy', 'beam',
    [dmg(16, 'dark'), pull(2)], 'Pulls a target through a miniature rift.'),
  def('lyra_entropy_rune', 'Entropy Rune', 'dark', 9, 3, 2, 5, 'any', false, 'single', 1, 1, 'enemy', 'beam',
    [dmg(20, 'dark'), st('ap_drain', 2, 1)], 'Indirect curse stealing AP.'),
  def('lyra_singularity', 'Singularity', 'dark', 15, 4, 2, 5, 'any', false, 'cross1', 2, 1, 'any', 'shockwave',
    [dmg(26, 'dark'), resShred('all_res', 15, 1)], 'Shreds all resistances across a cross.'),
  // Neutral
  def('lyra_arcane_swap', 'Arcane Swap', 'neutral', 1, 2, 1, 5, 'any', true, 'single', 2, 1, 'unit', 'leap',
    [swp('unit')], 'Swaps positions with any unit in LoS.'),
  def('lyra_mana_barrier', 'Mana Barrier', 'neutral', 2, 2, 0, 3, 'any', false, 'single', 2, 1, 'ally', 'shield',
    [shd(24, 'ally'), buff('all_elem', 20, 2, 'ally')], 'Shields and surges elemental power.'),
  def('lyra_blink', 'Blink', 'neutral', 6, 2, 1, 3, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Instant arcane step.'),
  def('lyra_leyline_surge', 'Leyline Surge', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'beam',
    [buff('ap', 2, 1, 'self'), buff('range', 1, 2, 'self')], 'Channels bonus AP and spell range.'),
  def('lyra_prismatic_ward', 'Prismatic Ward', 'neutral', 18, 3, 0, 3, 'any', false, 'cross1', 3, 1, 'any', 'shield',
    [shd(22, 'ally'), buff('all_res', 15, 2, 'ally')], 'Shields and fortifies allies in a cross.'),

  // =========================================================================
  // 8. KAEL — Martial Artist (Wind / Light / Dark / Neutral)
  // =========================================================================
  // Wind
  def('kael_gale_palm', 'Gale Palm', 'wind', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'wind')], 'Rapid wind-charged palm strike.'),
  def('kael_flying_kick', 'Flying Kick', 'wind', 1, 3, 2, 4, 'linear', true, 'single', 1, 1, 'enemy', 'leap',
    [chg(19, 'wind')], 'Leaps down a line into a soaring kick.'),
  def('kael_dragon_push', 'Dragon Push', 'wind', 4, 3, 1, 1, 'linear', true, 'single', 1, 1, 'enemy', 'shockwave',
    [dmg(15, 'wind'), push(3)], 'Massive 3-tile knockback finisher.'),
  def('kael_whirlwind_kick', 'Whirlwind Kick', 'wind', 9, 3, 0, 0, 'any', false, 'ring1', 2, 1, 'self', 'shockwave',
    [dmg(18, 'wind'), push(1)], 'Spinning kick pushing adjacent foes back.'),
  def('kael_typhoon_strike', 'Typhoon Strike', 'wind', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(24, 'wind'), push(2)], 'Cone blast scattering enemies backward.'),
  // Light
  def('kael_sun_palm', 'Sun Palm', 'light', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(14, 'light')], 'Crisp radiant strike.'),
  def('kael_crescent_sweep', 'Crescent Sweep', 'light', 1, 3, 1, 1, 'linear', true, 'staff', 0, 2, 'enemy', 'slash',
    [dmg(17, 'light'), heal(10, 'light', 'self')], 'Wide staff-arc kick restoring chi.'),
  def('kael_chakra_burst', 'Chakra Burst', 'light', 4, 3, 0, 2, 'any', false, 'cross1', 1, 1, 'any', 'heal',
    [dmg(17, 'light', 'enemy'), heal(14, 'light', 'self')], 'Radiant pulse mending Kael.'),
  def('kael_golden_bell', 'Golden Bell', 'light', 9, 3, 1, 1, 'any', true, 'single', 1, 1, 'enemy', 'slash',
    [dmg(19, 'light'), shd(18, 'self')], 'Striking palm that hardens Kael’s guard.'),
  def('kael_ascendant_fist', 'Ascendant Fist', 'light', 15, 4, 1, 1, 'linear', true, 'cone', 2, 1, 'enemy', 'shockwave',
    [dmg(27, 'light'), heal(18, 'light', 'self')], 'Cone of golden chi smashing foes.'),
  // Dark
  def('kael_shadow_jab', 'Shadow Jab', 'dark', 1, 2, 1, 1, 'any', true, 'single', 0, 3, 'enemy', 'slash',
    [dmg(15, 'dark')], 'Low-cost venomous strike.'),
  def('kael_viper_fang', 'Viper Fang', 'dark', 1, 3, 1, 1, 'linear', true, 'line2', 0, 2, 'enemy', 'slash',
    [dmg(14, 'dark'), st('poison', 8, 2, 'enemy', 'dark')], 'Pierces two foes with nerve toxin.'),
  def('kael_pressure_point', 'Pressure Point', 'dark', 4, 3, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(15, 'dark'), st('ap_drain', 2, 1), st('vulnerable', 25, 1)], 'Paralyzes nerves for AP drain and vulnerability.'),
  def('kael_tendon_sweep', 'Tendon Sweep', 'dark', 9, 3, 1, 1, 'linear', true, 'staff', 1, 1, 'enemy', 'slash',
    [dmg(17, 'dark'), st('mp_drain', 2, 1)], 'Wide sweep crippling enemy mobility.'),
  def('kael_death_touch', 'Death Touch', 'dark', 15, 4, 1, 1, 'any', true, 'single', 2, 1, 'enemy', 'slash',
    [dmg(31, 'dark'), resShred('dark', 25, 2)], 'Lethal dim-mak strike shredding Dark resistance.'),
  // Neutral
  def('kael_chi_stance', 'Chi Stance', 'neutral', 1, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'shield',
    [shd(20, 'self'), buff('all_elem', 25, 2, 'self'), buff('mp', 1, 2, 'self')], 'Enters a focused stance.'),
  def('kael_step_through', 'Step Through', 'neutral', 2, 2, 1, 2, 'any', false, 'single', 2, 1, 'empty', 'leap',
    [tp], 'Flits to an open nearby cell.'),
  def('kael_submission', 'Submission', 'neutral', 6, 3, 1, 3, 'any', true, 'single', 4, 1, 'enemy', 'leap',
    [{ kind: 'jump_behind', target: 'enemy', grappleDuration: 2 }], 'Jumps behind an enemy and locks both in a Grapple (caster AP halved).'),
  def('kael_breath_of_focus', 'Breath of Focus', 'neutral', 12, 2, 0, 0, 'any', false, 'single', 2, 1, 'self', 'heal',
    [cln(1, 'self'), buff('guile', 20, 2, 'self'), buff('all_res', 15, 2, 'self')], 'Centers breathing to shed debuffs and sharpen Guile.'),
  def('kael_flowing_counter', 'Flowing Counter', 'neutral', 18, 2, 0, 0, 'any', false, 'single', 3, 1, 'self', 'shield',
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
      return {
        ...eff,
        effects: eff.effects.map((ze) => {
          if (ze.kind === 'damage' || ze.kind === 'heal') {
            return { ...ze, amount: Math.round(ze.amount * mult) };
          }
          if (ze.kind === 'push' && perk === '+1 Push/Pull') {
            return { ...ze, tiles: ze.tiles + 1 };
          }
          if (ze.kind === 'status' && perk === '+1 Turn') {
            return { ...ze, duration: ze.duration + 1 };
          }
          return ze;
        }),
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
