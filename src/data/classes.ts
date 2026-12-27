import { type ElementId, emptyCharacteristicAlloc, type Hero, type HeroClassId, zeroElementStats } from '../types.ts';
import { rollItemInstance } from './items.ts';

export const CLASS_ELEMENTS: Record<HeroClassId, [ElementId, ElementId, ElementId]> = {
  brawler:   ['earth', 'fire',  'wind'],
  archer:    ['wind',  'fire',  'water'],
  healer:    ['light', 'water', 'wind'],
  tank:      ['earth', 'light', 'dark'],
  artificer: ['fire',  'earth', 'light'],
  summoner:  ['water', 'earth', 'dark'],
  mage:      ['fire',  'water', 'dark'],
  martial:   ['wind',  'light', 'dark'],
};

export function createAllHeroes(): Hero[] {
  return [
    {
      id: 'hero_brawler',
      name: 'Bram',
      classId: 'brawler',
      color: '#e67e22',
      accentColor: '#fce5b8',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 115,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 95,
        guile: 10,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Earth
        'bram_haymaker', 'bram_rock_throw', 'bram_sunder', 'bram_tremor', 'bram_earthshatter',
        // Fire
        'bram_cinder_jab', 'bram_burning_thrust', 'bram_whirlwind', 'bram_blazing_rush', 'bram_inferno_slam',
        // Wind
        'bram_gust_shove', 'bram_gale_hook', 'bram_gale_sweep', 'bram_vacuum_clap', 'bram_tempest_haymaker',
        // Neutral
        'bram_vault_leap', 'bram_iron_guard', 'bram_battle_cry', 'bram_shoulder_swap', 'bram_unstoppable',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Wind
        'lina_feather_shot', 'lina_retreat_shot', 'lina_gale_arrow', 'lina_tailwind_volley', 'lina_hurricane_shaft',
        // Fire
        'lina_spark_arrow', 'lina_flare_bolt', 'lina_sun_volley', 'lina_blaze_trap', 'lina_supernova_arrow',
        // Water
        'lina_frost_arrow', 'lina_pin_down', 'lina_icicle_pierce', 'lina_rime_snare', 'lina_glacial_skewer',
        // Neutral
        'lina_eagle_eye', 'lina_tumble', 'lina_camouflage', 'lina_grappling_hook', 'lina_sharpshooter',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Light
        'mila_radiant_word', 'mila_sunbeam', 'mila_bloom_pulse', 'mila_sanctuary_glyph', 'mila_dawn_chorus',
        // Water
        'mila_dew_bolt', 'mila_soothing_mist', 'mila_time_sap', 'mila_tidal_font', 'mila_deluge_renewal',
        // Wind
        'mila_zephyr_dart', 'mila_refreshing_breeze', 'mila_gale_ward', 'mila_cyclone_bell', 'mila_tempest_blessing',
        // Neutral
        'mila_gust_of_wind', 'mila_breeze_tonic', 'mila_aegis_veil', 'mila_rescue_swap', 'mila_guardian_angel',
      ],
      equipment: {
        weapon: rollItemInstance('w_clover_wand', 'midpoint'),
      },
    },
    {
      id: 'hero_tank',
      name: 'Orin',
      classId: 'tank',
      color: '#2e86de',
      accentColor: '#d6ecff',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 140,
        ap: 6,
        mp: 4,
        range: 0,
        initiative: 85,
        guile: 12,
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Earth
        'orin_shield_bash', 'orin_tremor_hook', 'orin_rattle_smash', 'orin_gravity_glyph', 'orin_tectonic_crash',
        // Light
        'orin_crusader_strike', 'orin_radiant_lance', 'orin_consecrate', 'orin_judgment_brand', 'orin_solar_bastion',
        // Dark
        'orin_reaver_cleave', 'orin_dread_chain', 'orin_blood_siphon', 'orin_abyssal_roar', 'orin_doom_guillotine',
        // Neutral
        'orin_shield_charge', 'orin_challenging_roar', 'orin_aegis_dome', 'orin_bodyguard_swap', 'orin_iron_citadel',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'tink_slag_shot', 'tink_incendiary_bolt', 'tink_shrapnel_mortar', 'tink_blast_mine', 'tink_hellfire_barrage',
        // Earth
        'tink_rivet_slug', 'tink_caltrop_toss', 'tink_drill_ram', 'tink_tremor_charge', 'tink_siege_breaker',
        // Light
        'tink_bolt_wrench', 'tink_arc_beam', 'tink_magnetic_pull', 'tink_tesla_coil', 'tink_ion_cannon',
        // Neutral
        'tink_deploy_turret', 'tink_barricade', 'tink_overclock', 'tink_spring_pad', 'tink_deploy_beacon',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Water
        'vesper_dew_dart', 'vesper_spirit_link', 'vesper_mist_ripple', 'vesper_tidal_tether', 'vesper_fae_monsoon',
        // Earth
        'vesper_thorn_lash', 'vesper_grasping_roots', 'vesper_bramble_patch', 'vesper_briar_snare', 'vesper_worldtree_wrath',
        // Dark
        'vesper_spirit_bolt', 'vesper_hex_whisper', 'vesper_soul_siphon', 'vesper_wailing_curse', 'vesper_phantom_requiem',
        // Neutral
        'vesper_summon_sprite', 'vesper_wild_whip', 'vesper_summon_golem', 'vesper_spirit_shift', 'vesper_pack_call',
      ],
      equipment: {
        weapon: rollItemInstance('w_brook_blade', 'midpoint'),
      },
    },
    {
      id: 'hero_mage',
      name: 'Lyra',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Fire
        'lyra_ember_lance', 'lyra_cinder_bolt', 'lyra_flame_wave', 'lyra_meteor_glyph', 'lyra_cataclysm',
        // Water
        'lyra_ice_shard', 'lyra_snap_freeze', 'lyra_frost_nova', 'lyra_glacier_push', 'lyra_absolute_zero',
        // Dark
        'lyra_chain_spark', 'lyra_void_pulse', 'lyra_rift_pull', 'lyra_entropy_rune', 'lyra_singularity',
        // Neutral
        'lyra_arcane_swap', 'lyra_mana_barrier', 'lyra_blink', 'lyra_leyline_surge', 'lyra_prismatic_ward',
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
        elem: zeroElementStats(),
        res: zeroElementStats(),
      },
      charPointsAlloc: emptyCharacteristicAlloc(),
      spellIds: [
        // Wind
        'kael_gale_palm', 'kael_flying_kick', 'kael_dragon_push', 'kael_whirlwind_kick', 'kael_typhoon_strike',
        // Light
        'kael_sun_palm', 'kael_crescent_sweep', 'kael_chakra_burst', 'kael_golden_bell', 'kael_ascendant_fist',
        // Dark
        'kael_shadow_jab', 'kael_viper_fang', 'kael_pressure_point', 'kael_tendon_sweep', 'kael_death_touch',
        // Neutral
        'kael_chi_stance', 'kael_step_through', 'kael_submission', 'kael_breath_of_focus', 'kael_flowing_counter',
      ],
      equipment: {
        weapon: rollItemInstance('w_dusk_dagger', 'midpoint'),
      },
    },
  ];
}

export function createStarterParty(): Hero[] {
  return createAllHeroes().slice(0, 4);
}
