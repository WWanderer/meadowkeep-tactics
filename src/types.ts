export type TileType = 'floor' | 'wall' | 'water' | 'mud' | 'void' | 'exit' | 'portal' | 'hazard';

export type IsoFacing = 'se' | 'sw' | 'ne' | 'nw';
export type IsoView = 'front' | 'back';

export type DungeonId =
  | 'wooling_hollow'
  | 'bramble_bog'
  | 'ashen_foundry'
  | 'sunken_ossuary'
  | 'obsidian_spire'
  | 'moonlit_thicket'
  | 'blighted_sanctum';
export type DifficultyId = 'normal' | 'heroic' | 'nightmare';
export type ArenaSilhouette =
  | 'grand_courtyard'
  | 'colosseum_ring'
  | 'l_wing_ruins'
  | 'split_canyon'
  | 'staggered_terraces'
  | 'hourglass_causeway'
  | 'pillar_catacombs'
  | 'crossroads_plaza'
  | 'islet_archipelago';
export type MapArchetype =
  | ArenaSilhouette
  | 'open_glade'
  | 'twin_bridges'
  | 'pillar_hall'
  | 'central_bastion'
  | 'bog_islands';

export type BiomeHazardKind = 'briar' | 'acid' | 'slag' | 'chill' | 'fissure' | 'roots' | 'blight';
export type BiomeTraitId =
  | 'stampede'
  | 'venomblood'
  | 'tempered'
  | 'marrow_chill'
  | 'arcane_echo'
  | 'shadowstep'
  | 'zealot';
export type MonsterArchetypeId =
  | 'bruiser'
  | 'skirmisher'
  | 'sniper'
  | 'hexer'
  | 'locker'
  | 'assassin'
  | 'summoner';
export type EliteModifierId =
  | 'hasted'
  | 'vampiric'
  | 'enraging'
  | 'plaguebearer'
  | 'thorns'
  | 'bulwark'
  | 'juggernaut'
  | 'elemental_ward'
  | 'phase_step'
  | 'tethering'
  | 'volatile'
  | 'broodmother'
  | 'leeching_aura'
  | 'arcane_orbit';
export type BossMechanicId =
  | 'glyph_conduit'
  | 'sacrificial_link'
  | 'elemental_resonance'
  | 'range_ward'
  | 'collision_crack'
  | 'soul_totems'
  | 'crystalline_shell'
  | 'blood_tether';

export interface GridPos {
  x: number;
  y: number;
}

export type ElementId = 'earth' | 'wind' | 'fire' | 'water' | 'light' | 'dark';
export type SpellElement = ElementId | 'neutral';
export type ElementStats = Record<ElementId, number>;

export const ELEMENT_ORDER: ElementId[] = ['earth', 'wind', 'fire', 'water', 'light', 'dark'];

export interface ElementMeta {
  id: ElementId;
  name: string;
  icon: string;
  color: string;
}

export const ELEMENTS: Record<ElementId, ElementMeta> = {
  earth: { id: 'earth', name: 'Earth', icon: '🪨', color: '#b45309' },
  wind:  { id: 'wind',  name: 'Wind',  icon: '🌪️', color: '#10b981' },
  fire:  { id: 'fire',  name: 'Fire',  icon: '🔥', color: '#ef4444' },
  water: { id: 'water', name: 'Water', icon: '💧', color: '#0ea5e9' },
  light: { id: 'light', name: 'Light', icon: '☀️', color: '#eab308' },
  dark:  { id: 'dark',  name: 'Dark',  icon: '🌑', color: '#9333ea' },
};

export const NEUTRAL_META: { id: 'neutral'; name: string; icon: string; color: string } = {
  id: 'neutral',
  name: 'Neutral',
  icon: '⚪',
  color: '#64748b',
};

export function zeroElementStats(): ElementStats {
  return { earth: 0, wind: 0, fire: 0, water: 0, light: 0, dark: 0 };
}

export type StatRange = [number, number];

// circle1 === cross1 (5 tiles, Manhattan <= 1); cross2 (9 tiles, 2-tile cardinal arms); circle2 (13 tiles, Manhattan <= 2, Paladin aura).
export type AoEShape =
  | 'single'
  | 'cross1'
  | 'cross2'
  | 'circle1'
  | 'circle2'
  | 'line2'
  | 'ring1'
  | 'staff'
  | 'hammer'
  | 'cone';

export type RangeType = 'any' | 'linear' | 'diagonal' | 'star';
export type GearSlot = 'weapon' | 'hat' | 'cloak' | 'trinket';
export type Rarity = 'common' | 'rare' | 'epic';
export type MaterialId =
  | 'wool_tuft'
  | 'slime_gel'
  | 'goblin_scrap'
  | 'hex_totem'
  | 'crown_shard'
  | 'forge_dust'
  | 'bog_sludge'
  | 'spore_cap'
  | 'matriarch_heart';
export type SetId = 'wooling' | 'slime' | 'goblin' | 'gobking' | 'bog';
export type HeroClassId =
  | 'berserker'
  | 'archer'
  | 'healer'
  | 'paladin'
  | 'artificer'
  | 'summoner'
  | 'mage'
  | 'martial'
  | 'assassin'
  | 'placer'
  | 'spellsword'
  | 'alchemist';
export type SummonKind = 'turret' | 'sprite' | 'naiad' | 'golem' | 'living_tree' | 'imp' | 'baby_dragon';
export type EnemyKind =
  | 'wooling'
  | 'slime'
  | 'goblin'
  | 'shaman'
  | 'gobking'
  | 'acid_spitter'
  | 'mire_brute'
  | 'spore_weaver'
  | 'bog_matriarch';
export type GuileTier = 'low' | 'boss' | 'specialist';
export type StatusKind =
  | 'poison'
  | 'vulnerable'
  | 'fortify'
  | 'leashed'
  | 'linked'
  | 'ap_drain'
  | 'mp_drain'
  | 'taunt'
  | 'grappled'
  | 'overclock_explode'
  | 'marked'
  | 'push_immune'
  | 'spell_parry'
  | 'undying';
export type ZoneKind = 'glyph' | 'trap' | 'puddle';

export type BuffStat =
  | 'ap'
  | 'mp'
  | 'guile'
  | 'tackle'
  | 'flee'
  | 'range'
  | 'all_elem'
  | 'all_res'
  | 'crit_chance'
  | 'crit_mult'
  | 'dmg_pct'
  | ElementId
  | 'res_earth'
  | 'res_wind'
  | 'res_fire'
  | 'res_water'
  | 'res_light'
  | 'res_dark';

export type AuraKind =
  | 'protection'
  | 'dread'
  | 'sanctuary'
  | 'overgrowth'
  | 'tidal_renewal'
  | 'draconic_fervor';

export type EffectSourceKind = 'spell' | 'passive' | 'hazard' | 'elite' | 'boss' | 'zone';

export interface CombatLogCastPreview {
  casterPos?: GridPos;
  targetPos: GridPos;
  area: GridPos[];
  color: string;
  spellId?: string;
  kind: 'cast' | 'trigger';
}

export interface UnitAura {
  kind: AuraKind;
  radius: number;
  value: number;
  turnsLeft: number;
  passive?: boolean;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
}

export interface StatusEffect {
  kind: StatusKind;
  value: number;
  turnsLeft: number;
  element?: ElementId;
  sourceUnitId?: string;
  linkedUnitId?: string;
  apHalved?: boolean;
  escalating?: boolean;
  turnsActive?: number;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
}

export type ZoneEffect =
  | { kind: 'damage'; amount: number; element: ElementId }
  | { kind: 'heal'; amount: number; element?: ElementId }
  | { kind: 'shield'; amount: number; duration?: number }
  | { kind: 'cleanse'; count: number }
  | { kind: 'buff'; stat: BuffStat; amount: number; duration: number }
  | { kind: 'status'; status: StatusKind; value: number; duration: number; element?: ElementId }
  | { kind: 'push'; tiles: number; pushFromCenter?: boolean }
  | { kind: 'pull'; tiles: number };

export interface GroundZone {
  id: string;
  kind: ZoneKind;
  name: string;
  ownerId: string;
  ownerTeam: 'player' | 'enemy';
  color: string;
  cells: GridPos[];
  triggerAoe?: AoEShape;
  turnsLeft: number;
  effects: ZoneEffect[];
  element?: ElementId;
  sourceSpellId?: string;
  allyEffects?: ZoneEffect[];
  enemyEffects?: ZoneEffect[];
  chainBonusPct?: number;
}

export interface StatBlock {
  maxHp: number;
  ap: number;
  mp: number;
  range: number;
  initiative: number;
  guile: number;
  tackle?: number;
  flee?: number;
  critChance?: number;
  critMult?: number;
  elem: ElementStats;
  res: ElementStats;
}

export interface ItemStats {
  maxHp?: number;
  ap?: number;
  mp?: number;
  initiative?: number;
  guile?: number;
  tackle?: number;
  flee?: number;
  rangeBonus?: number;
  critChance?: number;
  critMult?: number;
  allElem?: number;
  allRes?: number;
  elem?: Partial<ElementStats>;
  res?: Partial<ElementStats>;
}

export interface ItemStatRanges {
  maxHp?: StatRange;
  ap?: number;
  mp?: number;
  initiative?: StatRange;
  guile?: StatRange;
  tackle?: StatRange;
  flee?: StatRange;
  rangeBonus?: number;
  critChance?: StatRange;
  critMult?: StatRange;
  allElem?: StatRange;
  allRes?: StatRange;
  elem?: Partial<Record<ElementId, StatRange>>;
  res?: Partial<Record<ElementId, StatRange>>;
}

export interface GearItemTemplate {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  price: number;
  statRanges: ItemStatRanges;
  setId?: SetId;
}

export interface GearItem {
  instanceId: string;
  templateId: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  price: number;
  stats: ItemStats;
  setId?: SetId;
}

export interface CharacteristicAlloc {
  vit: number;
  guile: number;
  tackle: number;
  flee: number;
  elem: ElementStats;
}

export function emptyCharacteristicAlloc(): CharacteristicAlloc {
  return { vit: 0, guile: 0, tackle: 0, flee: 0, elem: zeroElementStats() };
}

export type SpellEffect =
  | {
      kind: 'damage';
      amount: number;
      element: ElementId;
      target: 'enemy' | 'any';
      lifestealPct?: number;
      bonusDmgBelowHpPct?: { pct: number; bonusPct: number };
      bonusDmgPerDebuffPct?: number;
      bonusDmgIfThrownThisTurn?: number;
      bonusDmgIfCarrying?: number;
      bonusDmgIfTaunted?: number;
      bonusBackstabPct?: number;
      bonusDmgPerBuffSource?: { sourceId: string; amount: number };
    }
  | { kind: 'heal'; amount: number; element?: ElementId; target: 'ally' | 'self' | 'any' | 'summon' }
  | {
      kind: 'shield';
      amount: number;
      target: 'ally' | 'self' | 'any' | 'summon';
      duration?: number;
      excludeSelf?: boolean;
      bonusPerCharge?: number;
      bonusPerMissingHpPct?: number;
      bonusPerEnemyHit?: number;
      maxHpPct?: number;
      requireEnemyHit?: boolean;
      perEnemyHit?: boolean;
    }
  | { kind: 'activate_aura'; auraKind: AuraKind; radius: number; value: number; duration: number }
  | { kind: 'cleanse'; count: number; target: 'ally' | 'self' | 'any' | 'summon' }
  | { kind: 'push'; tiles: number; diagonalTiles?: number; target: 'enemy' | 'any'; pushFromCenter?: boolean; excludeSelf?: boolean }
  | { kind: 'pull'; tiles: number; target: 'enemy' | 'any'; pullToCenter?: boolean }
  | { kind: 'self_push'; tiles: number; diagonalTiles?: number }
  | { kind: 'charge'; target: 'enemy'; damageAmount: number; element: ElementId; shieldAmount?: number }
  | { kind: 'swap'; target: 'unit' | 'ally' | 'enemy' | 'summon' }
  | { kind: 'symmetrical_swap'; target: 'unit' }
  | { kind: 'transpose' }
  | { kind: 'recall' }
  | { kind: 'leash'; duration: number }
  | { kind: 'link'; duration: number }
  | { kind: 'jump_behind'; target: 'enemy'; grappleDuration?: number }
  | { kind: 'invisibility'; duration: number; target: 'self' | 'ally' }
  | { kind: 'carry'; target: 'ally' | 'enemy' | 'unit' }
  | { kind: 'throw'; range: number; allyShield?: number }
  | { kind: 'arcane_charge'; delta: number; fillToMax?: boolean; perTwoTargets?: boolean }
  | { kind: 'detonate_trap'; bonusChainPct?: number }
  | { kind: 'tick_poisons'; consumeTurn?: boolean }
  | { kind: 'spread_poisons'; radius: number; bonusDuration?: number }
  | { kind: 'trigger_puddle'; bonusReactionPct?: number }
  | { kind: 'expand_puddles' }
  | { kind: 'ignite_puddles'; bonusDmg: number }
  | { kind: 'all_reactions' }
  | { kind: 'push_to_puddle'; tiles: number }
  | {
      kind: 'summon';
      summonKind: SummonKind;
      name: string;
      maxHp: number;
      ap: number;
      mp: number;
      baseElemPct: number;
      baseTackle?: number;
      baseFlee?: number;
      critChance?: number;
      critMult?: number;
      baseRes?: Partial<ElementStats>;
      spellIds: string[];
      color: string;
      accentColor: string;
      immobile?: boolean;
      heavyLocker?: boolean;
      preferredRange?: 'melee' | 'ranged' | 'support';
      passiveAura?: { kind: AuraKind; radius: number; value: number };
      maxActive: number;
    }
  | {
      kind: 'buff';
      stat: BuffStat;
      amount: number;
      duration: number;
      target: 'ally' | 'self' | 'any' | 'summon' | 'non_summon_ally' | 'enemy';
      excludeSelf?: boolean;
      sourceId?: string;
      maxStacks?: number;
      replaceBySource?: boolean;
      stealPerEnemyHit?: boolean;
      missingHpBonus?: number;
    }
  | {
      kind: 'status';
      status: StatusKind;
      value: number;
      duration: number;
      element?: ElementId;
      target: 'enemy' | 'ally' | 'self' | 'any' | 'summon' | 'non_summon_ally';
      excludeSelf?: boolean;
      escalating?: boolean;
      initialTurnsActive?: number;
    }
  | {
      kind: 'place_zone';
      zoneKind: ZoneKind;
      name: string;
      color: string;
      duration: number;
      triggerAoe?: AoEShape;
      effects: ZoneEffect[];
      element?: ElementId;
      allyEffects?: ZoneEffect[];
      enemyEffects?: ZoneEffect[];
      chainBonusPct?: number;
      doubleReaction?: boolean;
    }
  | { kind: 'teleport' };

export type CritCondition = 'backstab' | 'from_invisibility' | 'target_marked' | 'target_below_hp_pct';

export interface Spell {
  id: string;
  name: string;
  element: SpellElement;
  unlockLevel: number;
  apCost: number;
  minRange: number;
  maxRange: number;
  rangeModifiable?: boolean;
  rangeType: RangeType;
  requiresLoS: boolean;
  aoe: AoEShape;
  rank3Aoe?: AoEShape;
  cooldown: number;
  maxCastsPerTurn: number;
  maxCastsPerTarget?: number;
  targetKind: 'any' | 'empty' | 'unit' | 'enemy' | 'ally' | 'self' | 'summon';
  color: string;
  vfx: 'slash' | 'arrow' | 'beam' | 'shockwave' | 'shield' | 'heal' | 'leap';
  effects: SpellEffect[];
  rank3Perk?: string;
  guaranteedCritIf?: CritCondition[];
  critBonusMult?: number;
  breaksInvisibility?: boolean;
  chargeConsume?: number;
  chargeDmgPerStack?: number;
  chargeShieldPerStack?: number;
  chargeLifestealPerStack?: number;
  refundApOnKill?: number;
  cdReduceOnCritKill?: number;
  refundChargeOnKill?: number;
  critMultOnKill?: number;
  selfHpCostPct?: number;
}

export interface ItemSetBonus {
  stats?: ItemStats;
  healBonusPct?: number;
  damageBonusPct?: number;
  startShield?: number;
  label: string;
}

export interface ItemSetDef {
  id: SetId;
  name: string;
  color: string;
  bonus2: ItemSetBonus;
  bonus4: ItemSetBonus;
}

export interface CraftingRecipe {
  itemId: string;
  goldCost: number;
  materials: Partial<Record<MaterialId, number>>;
}

export interface Hero {
  id: string;
  name: string;
  classId: HeroClassId;
  color: string;
  accentColor: string;
  level: number;
  xp: number;
  baseStats: StatBlock;
  charPointsAlloc?: CharacteristicAlloc;
  spellIds: string[];
  spellRanks?: Record<string, number>;
  spellBarOrder?: string[];
  equipment: Partial<Record<GearSlot, GearItem>>;
}

export interface BlessingModifier {
  stat?: 'maxHp' | 'ap' | 'mp' | 'initiative' | 'guile' | 'range';
  value?: number;
  allElem?: number;
  allRes?: number;
  startShield?: number;
  pushDamageMult?: number;
  rangeBonus?: number;
  lifestealPct?: number;
  healBonusPct?: number;
  damageBonusPct?: number;
  roundStartHeal?: number;
  apOnKill?: number;
  poisonMult?: number;
  poisonDurationBonus?: number;
  trapDamageMult?: number;
  trapPushBonus?: number;
  glyphDurationBonus?: number;
  glyphEffectMult?: number;
  vulnerableExtraPct?: number;
  lockTaxReduction?: number;
  collisionVulnerable?: boolean;
}

export interface Blessing {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  icon: string;
  synergy?: boolean;
  modifier: BlessingModifier;
}

export interface BiomeThemeDef {
  id: DungeonId;
  name: string;
  subtitle: string;
  icon: string;
  palette: {
    ambient: string;
    floorA: string;
    floorB: string;
    wall: string;
    water: string;
    hazard: string;
    accent: string;
    fog: string;
  };
  dominantElements: [ElementId, ElementId];
  weakElement: ElementId;
  hazardKind: BiomeHazardKind;
  biomeTraitId: BiomeTraitId;
  preferredArenas: ArenaSilhouette[];
  archetypeWeights: Record<MonsterArchetypeId, number>;
  namePrefixes: string[];
  nameRoots: Record<MonsterArchetypeId, string[]>;
  bossNames: string[];
  dropMaterials: MaterialId[];
}

export interface MonsterArchetypeDef {
  id: MonsterArchetypeId;
  role: 'melee' | 'ranged' | 'support';
  guileTier: GuileTier;
  baseHp: number;
  baseAp: number;
  baseMp: number;
  baseInitiative: number;
  baseGuile: number;
  baseTackle?: number;
  baseFlee?: number;
  baseElemPct: number;
  baseXp: number;
  baseGold: number;
  mobile?: boolean;
  heavyLocker?: boolean;
  signatureSpellId: string;
  modularSpellPool: string[];
}

export interface GeneratedEnemyDef extends EnemyTemplate {
  biomeId: DungeonId;
  archetypeId: MonsterArchetypeId;
  element: ElementId;
  biomeTraitId: BiomeTraitId;
  isElite?: boolean;
  eliteModifiers?: EliteModifierId[];
  bossMechanicId?: BossMechanicId;
}

export interface BossMechanicState {
  id: BossMechanicId;
  kind: 'puzzle' | 'threshold';
  invulnerable: boolean;
  vulnerableTurnsLeft: number;
  triggeredThresholds: number[];
  // Puzzle-specific state
  conduitPos?: GridPos;
  unstableRunePos?: GridPos;
  elementsHitThisRound?: string[];
  rangeWardPhase?: 'close' | 'far';
  crackCount?: number;
  // Threshold-specific state
  shellHitsLeft?: number;
  shellHitsMax?: number;
}

export interface PendingExplosion {
  id: string;
  pos: GridPos;
  cells: GridPos[];
  damage: number;
  element: ElementId;
  turnsLeft: number;
  sourceName: string;
}

export interface EnemyTemplate {
  kind: EnemyKind;
  name: string;
  isBoss?: boolean;
  color: string;
  accentColor: string;
  guileTier: GuileTier;
  baseStats: {
    maxHp: number;
    ap: number;
    mp: number;
    initiative: number;
    guile: number;
    tackle?: number;
    flee?: number;
  };
  baseElemPct: number;
  baseRes: ElementStats;
  spellIds: string[];
  xpReward: number;
  goldReward: number;
  preferredRange: 'melee' | 'ranged' | 'support';
}

export interface Buff {
  stat: BuffStat;
  amount: number;
  turnsLeft: number;
  sourceId?: string;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
}

export interface ShieldEntry {
  sourceId: string;
  label: string;
  amount: number;
  /** Undefined means permanent (never expires at end of turn). */
  turnsLeft?: number;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
}

export interface CombatUnit {
  id: string;
  name: string;
  team: 'player' | 'enemy';
  level: number;
  grade?: number;
  heroId?: string;
  classId?: HeroClassId;
  enemyKind?: EnemyKind;
  ownerUnitId?: string;
  sourceSpellId?: string;
  isSummon?: boolean;
  isTrainingDummy?: boolean;
  summonKind?: SummonKind;
  immobile?: boolean;
  heavyLocker?: boolean;
  isBoss?: boolean;
  bossPhase?: 1 | 2;
  biomeId?: DungeonId;
  archetypeId?: MonsterArchetypeId;
  element?: ElementId;
  biomeTraitId?: BiomeTraitId;
  isElite?: boolean;
  eliteModifiers?: EliteModifierId[];
  bossMechanic?: BossMechanicState;
  bossAddKind?: 'link_minion' | 'soul_totem' | 'blood_tether';
  customSpells?: Record<string, Spell>;
  phaseStepUsedRound?: number;
  thornsTriggeredBy?: Record<string, number>;
  shadowstepUsedRound?: number;
  color: string;
  accentColor: string;
  pos: GridPos;
  hp: number;
  maxHp: number;
  shield: number;
  shieldTimers?: ShieldEntry[];
  ap: number;
  maxAp: number;
  mp: number;
  maxMp: number;
  elem: ElementStats;
  res: ElementStats;
  guile: number;
  tackle?: number;
  flee?: number;
  critChance?: number;
  critMult?: number;
  facing?: GridPos;
  invisibleTurns?: number;
  lastSeenPos?: GridPos;
  carriedUnitId?: string;
  carriedById?: string;
  thrownThisTurn?: boolean;
  arcaneCharge?: number;
  activeAura?: UnitAura;
  bestElement?: ElementId;
  initiative: number;
  rangeBonus: number;
  lifestealPct: number;
  healBonusPct: number;
  damageBonusPct: number;
  pushDamageMult: number;
  roundStartHeal: number;
  apOnKill: number;
  poisonMult?: number;
  poisonDurationBonus?: number;
  trapDamageMult?: number;
  trapPushBonus?: number;
  glyphDurationBonus?: number;
  glyphEffectMult?: number;
  vulnerableExtraPct?: number;
  lockTaxReduction?: number;
  collisionVulnerable?: boolean;
  spellIds: string[];
  spellRanks?: Record<string, number>;
  cooldowns: Record<string, number>;
  castsThisTurn: Record<string, number>;
  castsPerTargetThisTurn?: Record<string, Record<string, number>>;
  buffs: Buff[];
  statuses: StatusEffect[];
  alive: boolean;
  xpReward?: number;
  goldReward?: number;
  preferredRange?: 'melee' | 'ranged' | 'support';
}

export interface CombatLogEntry {
  text: string;
  color?: string;
  icon?: string;
  kind?: 'damage' | 'heal' | 'shield' | 'buff' | 'status' | 'drain' | 'death' | 'info' | 'system';
}

export interface CombatLogGroup {
  id: number;
  header: string;
  headerKind: 'cast' | 'turn' | 'trigger' | 'phase' | 'system';
  headerColor?: string;
  lines: CombatLogEntry[];
  collapsed?: boolean;
  castPreview?: CombatLogCastPreview;
}

export type CombatEvent =
  | { type: 'move'; unitId: string; path: GridPos[] }
  | {
      type: 'damage';
      unitId: string;
      amount: number;
      shieldAbsorbed: number;
      damageType: ElementId | 'collision' | 'poison';
      element?: ElementId;
      pos: GridPos;
      isCrit?: boolean;
    }
  | { type: 'heal'; unitId: string; amount: number; element?: ElementId; pos: GridPos }
  | { type: 'shield'; unitId: string; amount: number; pos: GridPos; duration?: number }
  | { type: 'buff'; unitId: string; label: string; pos: GridPos; duration?: number }
  | {
      type: 'status';
      unitId: string;
      label: string;
      color: string;
      pos: GridPos;
      duration?: number;
      drainResult?: { stat: 'ap' | 'mp'; removed: number };
    }
  | { type: 'zone_place'; zoneKind: ZoneKind; name: string; pos: GridPos }
  | { type: 'zone_trigger'; zoneKind: ZoneKind; name: string; pos: GridPos; area?: GridPos[] }
  | { type: 'tackle'; unitId: string; mpTax: number; apTax: number; pos: GridPos }
  | { type: 'boss_phase'; unitId: string; label: string; pos: GridPos }
  | { type: 'push'; unitId: string; from: GridPos; to: GridPos; collided: boolean }
  | { type: 'teleport'; unitId: string; from: GridPos; to: GridPos }
  | { type: 'death'; unitId: string; pos: GridPos }
  | { type: 'spell'; casterId: string; spellId: string; from: GridPos; to: GridPos; area: GridPos[] }
  | { type: 'log'; text: string };

export interface CombatState {
  roomIndex: number;
  totalRooms: number;
  roomName: string;
  isBossRoom: boolean;
  width: number;
  height: number;
  tiles: TileType[][];
  prepTiles: GridPos[];
  units: CombatUnit[];
  turnOrder: string[];
  activeIndex: number;
  round: number;
  phase: 'prep' | 'active' | 'victory' | 'defeat';
  defeatedEnemies: EnemyKind[];
  zones: GroundZone[];
  isElite?: boolean;
  isTraining?: boolean;
  dungeonId?: DungeonId;
  difficulty?: DifficultyId;
  archetype?: MapArchetype;
  biomeHazardKind?: BiomeHazardKind;
  pendingExplosions?: PendingExplosion[];
  logGroups?: CombatLogGroup[];
}

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  hpMult: number;
  powerMult: number;
  extraEnemies: number;
  eliteBossBonusAp: number;
  rewardMult: number;
  description: string;
}

export interface DungeonDef {
  id: DungeonId;
  name: string;
  subtitle: string;
  icon: string;
  archetypes: MapArchetype[];
  bossKind: EnemyKind;
  bossTitle: string;
  skirmishNames: string[];
  eliteNames: string[];
  roomPools: EnemyKind[][];
}

export type MapNodeKind = 'skirmish' | 'elite' | 'campfire' | 'event' | 'boss';

export interface ExpeditionNode {
  id: string;
  layer: number;
  col: number;
  xPct: number;
  yPct: number;
  kind: MapNodeKind;
  title: string;
  nextIds: string[];
  cleared: boolean;
}

export interface ExpeditionMap {
  layers: number;
  nodes: ExpeditionNode[];
  currentNodeId: string | null;
  completedNodeIds: string[];
  dungeonId?: DungeonId;
  difficulty?: DifficultyId;
}

export interface EventChoice {
  label: string;
  detail: string;
  goldDelta?: number;
  hpPctDelta?: number;
  grantBlessing?: boolean;
  grantLoot?: boolean;
}

export interface MysteryEvent {
  id: string;
  title: string;
  icon: string;
  description: string;
  choices: EventChoice[];
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  targetType: 'kill_any' | 'kill_boss' | 'clear_dungeon';
  targetCount: number;
  progress: number;
  goldReward: number;
  xpReward: number;
  itemRewardId?: string;
  accepted: boolean;
  completed: boolean;
  turnedIn: boolean;
}

export type HubMapId = 'town_square' | 'forge' | 'dungeon_gate' | 'training_gym';

export type TileSurfaceId = 'grass' | 'gravel' | 'cobble' | 'forge_stone' | 'dirt';
export type ObstacleVisualKind =
  | 'pillar'
  | 'tree_round'
  | 'tree_tall'
  | 'rock_cluster'
  | 'hidden';

export interface HubInteractable {
  id: string;
  kind: 'door' | 'npc_proxy';
  label: string;
  /** Grid cells that trigger hover highlight & click (e.g. door wall cells or stall counter cells). */
  triggerCells: GridPos[];
  /** Candidate walkable tiles the player walks to when interacting. */
  approachCells: GridPos[];
  /** Facing applied when player arrives. */
  arriveFacing?: IsoFacing;
  /** For kind === 'door': target map transition on arrival. */
  targetMap?: HubMapId;
  targetSpawn?: GridPos;
  /** For kind === 'npc_proxy': opens this NPC's modal on arrival (e.g. Barnaby behind his stall). */
  npcId?: string;
}

export interface HubLandmark {
  id: string;
  kind: 'forge_exterior' | 'market_stall' | 'forge_cutaway_walls' | 'forge_smelter';
  /** Anchor grid position used for screen positioning and depth sorting. */
  anchor: GridPos;
  depthOffset?: number;
  interactableId?: string;
}

export interface TrainingConfig {
  bagCount: 1 | 2 | 3 | 4;
  bagHp: 100 | 1000 | 5000 | 10000;
  bagResPct: 0 | 25 | 50;
}

export interface HubNpc {
  id: string;
  name: string;
  role: 'quest' | 'merchant' | 'anvil' | 'warden' | 'trainer';
  pos: GridPos;
  color: string;
  accentColor: string;
  greeting: string;
  facing?: IsoFacing;
  interactCells?: GridPos[];
  hideBuiltInStall?: boolean;
}

export interface HubMap {
  id: HubMapId;
  name: string;
  width: number;
  height: number;
  tiles: TileType[][];
  npcs: HubNpc[];
  spawnPos: GridPos;
  exits: { pos: GridPos; targetMap: HubMapId; targetSpawn: GridPos; label: string }[];
  portal?: { pos: GridPos; label: string };
  backdropMode?: 'blended' | 'void';
  defaultSurface?: TileSurfaceId;
  surfaceMap?: TileSurfaceId[][];
  obstacleVariants?: Record<string, ObstacleVisualKind>;
  interactables?: HubInteractable[];
  landmarks?: HubLandmark[];
}

export interface SaveState {
  version: number;
  gold: number;
  party: Hero[];
  roster?: Hero[];
  activePartyIds?: string[];
  inventory: GearItem[];
  materials: Record<MaterialId, number>;
  quests: Quest[];
  dungeonsCleared: number;
  totalKills: number;
  currentHubMap: HubMapId;
  hubPos: GridPos;
  muted: boolean;
  musicMuted: boolean;
  sfxVolume: number;
  musicVolume: number;
}
