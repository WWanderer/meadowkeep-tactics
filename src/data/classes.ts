import { type ElementId, emptyCharacteristicAlloc, type Hero, type HeroClassId, zeroElementStats } from '../types.ts';
import { rollItemInstance } from './items.ts';

export const CLASS_ELEMENTS: Record<HeroClassId, [ElementId, ElementId, ElementId]> = {
  berserker:  ['fire',  'earth', 'wind'],
  archer:     ['wind',  'fire',  'water'],
  healer:     ['light', 'water', 'wind'],
  paladin:    ['light', 'earth', 'water'],
  artificer:  ['fire',  'earth', 'light'],
  summoner:   ['water', 'earth', 'dark'],
  mage:       ['fire',  'water', 'dark'],
  martial:    ['wind',  'light', 'dark'],
  assassin:   ['dark',  'earth', 'wind'],
  placer:     ['water', 'wind',  'earth'],
  spellsword: ['light', 'fire',  'dark'],
  alchemist:  ['fire',  'water', 'light'],
};

export const CLASS_INFO: Record<HeroClassId, { title: string; role: string; passive: string }> = {
  berserker:  { title: 'Berserker', role: 'Bruiser / Life-Drain', passive: 'Scales up to +33% final damage dealt and -33% final damage taken at 25% HP; self-damage stops at 25% HP.' },
  archer:     { title: 'Archer', role: 'Long-Range DPS / Control', passive: 'Kites at long range with line/diagonal pushback, traps, and MP drain.' },
  healer:     { title: 'Healer', role: 'Support / Sustain', passive: 'Mends and cleanses allies with dual-purpose Light/Water/Wind spells and glyphs.' },
  paladin:    { title: 'Paladin', role: 'Tank / Aura Support', passive: 'Locks foes with Taunt and projects moving Protection, Dread, or Sanctuary auras.' },
  artificer:  { title: 'Artificer', role: 'Turrets / Artillery', passive: 'Deploys adaptive Clockwork Turrets and Shield Beacons with traps and AP drain.' },
  summoner:   { title: 'Summoner', role: 'Pets / Utility Control', passive: 'Commands 6 elemental summons (max 2 active, 1 per species) while buffing, hexing, and repositioning.' },
  mage:       { title: 'Elementalist Mage', role: 'AoE Burst / Utility', passive: 'Controls the board with wide AoEs, teleports, swaps, and resistance shreds.' },
  martial:    { title: 'Martial Artist', role: 'Melee Combo / Lock', passive: 'Rapid low-AP melee combos, knockbacks, self-sustain, and Grapple lockdowns.' },
  assassin:   { title: 'Assassin', role: 'Stealth / Traps / Crits', passive: 'Guaranteed crits from stealth, backstab, or Mark; stealth-safe traps and escalating poisons.' },
  placer:     { title: 'Placer', role: 'Reposition / Tank', passive: 'Hoists and hurls allies or enemies into zones, with high resistances and displacement.' },
  spellsword: { title: 'Spellsword', role: 'Melee-Caster Hybrid', passive: 'Builds Arcane Charges with melee strikes and spends them to empower ranged AoE spells.' },
  alchemist:  { title: 'Alchemist', role: 'Zones / Reactions', passive: 'Throws dual-effect Fire/Water/Light puddles that trigger elemental reactions on overlap.' },
};

export function createAllHeroes(): Hero[] {
  return [
    {
      id: 'hero_berserker',
      name: 'Bram',
      classId: 'berserker',
      color: '#dc2626',
      accentColor: '#fecaca',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 130,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 98,
        guile: 10,
        tackle: 14,
        flee: 8,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'berserker_cinder_leech', 'berserker_searing_sweep', 'berserker_crimson_nova', 'berserker_thermal_sunder', 'berserker_infernal_pyre',
        // Earth
        'berserker_granite_bite', 'berserker_quake_hook', 'berserker_dust_cloud', 'berserker_ironclad_strike', 'berserker_tectonic_bastion',
        // Wind
        'berserker_gale_reaver', 'berserker_mirror_flank', 'berserker_tempest_switch', 'berserker_vortex_leap', 'berserker_cyclone_draw',
        // Neutral
        'berserker_blood_pull', 'berserker_transposition', 'berserker_coagulation', 'berserker_blood_rage', 'berserker_undying_grit',
      ],
      equipment: {
        weapon: rollItemInstance('w_wood_gauntlet', 'midpoint'),
      },
    },
    {
      id: 'hero_archer',
      name: 'Lina',
      classId: 'archer',
      color: '#27ae60',
      accentColor: '#d4f5df',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 90,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 120,
        guile: 12,
        tackle: 6,
        flee: 18,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Wind
        'archer_feather_shot', 'archer_retreat_shot', 'archer_gale_arrow', 'archer_tailwind_volley', 'archer_hurricane_shaft',
        // Fire
        'archer_spark_arrow', 'archer_flare_bolt', 'archer_sun_volley', 'archer_blaze_trap', 'archer_supernova_arrow',
        // Water
        'archer_frost_arrow', 'archer_pin_down', 'archer_icicle_pierce', 'archer_rime_snare', 'archer_glacial_skewer',
        // Neutral
        'archer_eagle_eye', 'archer_tumble', 'archer_camouflage', 'archer_grappling_hook', 'archer_sharpshooter',
      ],
      equipment: {
        weapon: rollItemInstance('w_ash_bow', 'midpoint'),
      },
    },
    {
      id: 'hero_healer',
      name: 'Mila',
      classId: 'healer',
      color: '#e86f9e',
      accentColor: '#ffe3ef',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 95,
        ap: 6,
        mp: 3,
        range: 0,
        initiative: 105,
        guile: 14,
        tackle: 6,
        flee: 14,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Light
        'healer_radiant_word', 'healer_sunbeam', 'healer_bloom_pulse', 'healer_sanctuary_glyph', 'healer_dawn_chorus',
        // Water
        'healer_dew_bolt', 'healer_soothing_mist', 'healer_time_sap', 'healer_tidal_font', 'healer_deluge_renewal',
        // Wind
        'healer_zephyr_dart', 'healer_refreshing_breeze', 'healer_gale_ward', 'healer_cyclone_bell', 'healer_tempest_blessing',
        // Neutral
        'healer_gust_of_wind', 'healer_breeze_tonic', 'healer_aegis_veil', 'healer_rescue_swap', 'healer_guardian_angel',
      ],
      equipment: {
        weapon: rollItemInstance('w_clover_wand', 'midpoint'),
      },
    },
    {
      id: 'hero_paladin',
      name: 'Orin',
      classId: 'paladin',
      color: '#1d4ed8',
      accentColor: '#fde047',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 140,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 88,
        guile: 12,
        tackle: 18,
        flee: 6,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Light
        'paladin_radiant_smite', 'paladin_zeal_strike', 'paladin_judgment_smite', 'paladin_sunbreaker', 'paladin_divine_execution',
        // Earth
        'paladin_bastion_smite', 'paladin_oath_chain', 'paladin_shield_slam', 'paladin_crushing_vow', 'paladin_cataclysm_smite',
        // Water
        'paladin_mending_smite', 'paladin_lay_on_hands', 'paladin_purifying_smite', 'paladin_blessing_of_grace', 'paladin_martyr_smite',
        // Neutral
        'paladin_aura_protection', 'paladin_aura_dread', 'paladin_challenging_roar', 'paladin_righteous_charge', 'paladin_aura_sanctuary',
      ],
      equipment: {
        weapon: rollItemInstance('w_wood_gauntlet', 'midpoint'),
      },
    },
    {
      id: 'hero_artificer',
      name: 'Tink',
      classId: 'artificer',
      color: '#0d9488',
      accentColor: '#fef08a',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 100,
        ap: 6,
        mp: 3,
        range: 0,
        initiative: 102,
        guile: 12,
        tackle: 10,
        flee: 10,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'artificer_slag_shot', 'artificer_incendiary_bolt', 'artificer_shrapnel_mortar', 'artificer_blast_mine', 'artificer_hellfire_barrage',
        // Earth
        'artificer_rivet_slug', 'artificer_caltrop_toss', 'artificer_drill_ram', 'artificer_tremor_charge', 'artificer_siege_breaker',
        // Light
        'artificer_bolt_wrench', 'artificer_arc_beam', 'artificer_magnetic_pull', 'artificer_tesla_coil', 'artificer_ion_cannon',
        // Neutral
        'artificer_deploy_turret', 'artificer_barricade', 'artificer_overclock', 'artificer_spring_pad', 'artificer_deploy_beacon',
      ],
      equipment: {
        weapon: rollItemInstance('w_ember_rod', 'midpoint'),
      },
    },
    {
      id: 'hero_summoner',
      name: 'Vesper',
      classId: 'summoner',
      color: '#7c3aed',
      accentColor: '#a7f3d0',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 95,
        ap: 6,
        mp: 3,
        range: 0,
        initiative: 108,
        guile: 14,
        tackle: 6,
        flee: 16,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Water
        'summoner_summon_sprite', 'summoner_tidal_pulse', 'summoner_flow_state', 'summoner_riptide', 'summoner_summon_naiad',
        // Earth
        'summoner_summon_golem', 'summoner_earthen_ward', 'summoner_fortify', 'summoner_seismic_crush', 'summoner_summon_tree',
        // Dark
        'summoner_summon_imp', 'summoner_hex', 'summoner_malevolence', 'summoner_blight_nova', 'summoner_summon_dragon',
        // Neutral
        'summoner_leash', 'summoner_transpose', 'summoner_recall', 'summoner_tailwind', 'summoner_link',
      ],
      equipment: {
        weapon: rollItemInstance('w_brook_blade', 'midpoint'),
      },
    },
    {
      id: 'hero_mage',
      name: 'Elara',
      classId: 'mage',
      color: '#2563eb',
      accentColor: '#f97316',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 88,
        ap: 6,
        mp: 3,
        range: 0,
        initiative: 114,
        guile: 16,
        tackle: 6,
        flee: 14,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'mage_ember_lance', 'mage_cinder_bolt', 'mage_flame_wave', 'mage_meteor_glyph', 'mage_cataclysm',
        // Water
        'mage_ice_shard', 'mage_snap_freeze', 'mage_frost_nova', 'mage_glacier_push', 'mage_absolute_zero',
        // Dark
        'mage_chain_spark', 'mage_void_pulse', 'mage_rift_pull', 'mage_entropy_rune', 'mage_singularity',
        // Neutral
        'mage_arcane_swap', 'mage_mana_barrier', 'mage_blink', 'mage_leyline_surge', 'mage_prismatic_ward',
      ],
      equipment: {
        weapon: rollItemInstance('w_ember_rod', 'midpoint'),
      },
    },
    {
      id: 'hero_martial',
      name: 'Kael',
      classId: 'martial',
      color: '#e11d48',
      accentColor: '#fde68a',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 110,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 118,
        guile: 14,
        tackle: 14,
        flee: 12,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Wind
        'martial_gale_palm', 'martial_flying_kick', 'martial_dragon_push', 'martial_whirlwind_kick', 'martial_typhoon_strike',
        // Light
        'martial_sun_palm', 'martial_crescent_sweep', 'martial_chakra_burst', 'martial_golden_bell', 'martial_ascendant_fist',
        // Dark
        'martial_shadow_jab', 'martial_viper_fang', 'martial_pressure_point', 'martial_tendon_sweep', 'martial_death_touch',
        // Neutral
        'martial_chi_stance', 'martial_step_through', 'martial_submission', 'martial_breath_of_focus', 'martial_flowing_counter',
      ],
      equipment: {
        weapon: rollItemInstance('w_dusk_dagger', 'midpoint'),
      },
    },
    {
      id: 'hero_assassin',
      name: 'Nyx',
      classId: 'assassin',
      color: '#4c1d95',
      accentColor: '#e879f9',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 88,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 130,
        guile: 14,
        tackle: 8,
        flee: 18,
        critChance: 15,
        critMult: 1.6,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Dark
        'assassin_shadow_shiv', 'assassin_mark_prey', 'assassin_throat_slit', 'assassin_dusk_fang', 'assassin_eclipse_execute',
        // Earth
        'assassin_snare_trap', 'assassin_repel_trap', 'assassin_drag_trap', 'assassin_quicksand_trap', 'assassin_cataclysm_trap',
        // Wind
        'assassin_venom_dart', 'assassin_corrosive_mist', 'assassin_rupture_gale', 'assassin_pandemic_lash', 'assassin_wither_tempest',
        // Neutral
        'assassin_vanish', 'assassin_fear_shove', 'assassin_shadow_step', 'assassin_phantom_swap', 'assassin_trap_detonate',
      ],
      equipment: {
        weapon: rollItemInstance('w_dusk_dagger', 'midpoint'),
      },
    },
    {
      id: 'hero_placer',
      name: 'Roa',
      classId: 'placer',
      color: '#0284c7',
      accentColor: '#67e8f9',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 118,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 112,
        guile: 14,
        tackle: 16,
        flee: 8,
        critChance: 8,
        critMult: 1.5,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Water
        'placer_undertow', 'placer_brine_splash', 'placer_mire_bind', 'placer_vortex_draw', 'placer_abyssal_dread',
        // Wind
        'placer_gale_kick', 'placer_slipstream', 'placer_cyclone_leap', 'placer_tailwind_surge', 'placer_tempest_toss',
        // Earth
        'placer_stone_palm', 'placer_quake_slam', 'placer_bulwark_throw', 'placer_granite_skin', 'placer_tectonic_drop',
        // Neutral
        'placer_hoist', 'placer_hurl', 'placer_anchor_ward', 'placer_rescue_pull', 'placer_colossus_pact',
      ],
      equipment: {
        weapon: rollItemInstance('w_wood_gauntlet', 'midpoint'),
      },
    },
    {
      id: 'hero_spellsword',
      name: 'Soren',
      classId: 'spellsword',
      color: '#b45309',
      accentColor: '#fef08a',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 106,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 115,
        guile: 12,
        tackle: 12,
        flee: 12,
        critChance: 10,
        critMult: 1.5,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Light
        'spellsword_sun_edge', 'spellsword_aegis_arc', 'spellsword_prism_wave', 'spellsword_radiant_lunge', 'spellsword_halo_nova',
        // Fire
        'spellsword_ember_sigil', 'spellsword_flame_sweep', 'spellsword_cinder_burst', 'spellsword_pyre_step', 'spellsword_meteor_arcana',
        // Dark
        'spellsword_void_slash', 'spellsword_reaper_arc', 'spellsword_dusk_cleave', 'spellsword_shadow_lance', 'spellsword_umbral_storm',
        // Neutral
        'spellsword_arcane_edge', 'spellsword_blink_strike', 'spellsword_runic_ward', 'spellsword_spell_parry', 'spellsword_convergence',
      ],
      equipment: {
        weapon: rollItemInstance('w_brook_blade', 'midpoint'),
      },
    },
    {
      id: 'hero_alchemist',
      name: 'Lyra',
      classId: 'alchemist',
      color: '#059669',
      accentColor: '#fde047',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 92,
        ap: 6,
        mp: 3,
        range: 0,
        initiative: 110,
        guile: 16,
        tackle: 8,
        flee: 14,
        critChance: 8,
        critMult: 1.5,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'alchemist_ember_flask', 'alchemist_alembic_toss', 'alchemist_flash_burn', 'alchemist_magma_vial', 'alchemist_inferno_distill',
        // Water
        'alchemist_tonic_flask', 'alchemist_mist_bomb', 'alchemist_frost_brine', 'alchemist_soothing_pool', 'alchemist_deluge_flask',
        // Light
        'alchemist_lumen_vial', 'alchemist_sun_elixir', 'alchemist_purify_spray', 'alchemist_golden_catalyst', 'alchemist_panacea_flask',
        // Neutral
        'alchemist_splash_step', 'alchemist_stir_draft', 'alchemist_distill', 'alchemist_volatile_mix', 'alchemist_magnum_opus',
      ],
      equipment: {
        weapon: rollItemInstance('w_clover_wand', 'midpoint'),
      },
    },
  ];
}

export function createStarterParty(): Hero[] {
  return createAllHeroes().slice(0, 4);
}
