export type TileType = 'floor' | 'wall' | 'water' | 'mud' | 'void' | 'exit' | 'portal';

export type DungeonId = 'wooling_hollow' | 'bramble_bog';
export type DifficultyId = 'normal' | 'heroic' | 'nightmare';
export type MapArchetype = 'open_glade' | 'twin_bridges' | 'pillar_hall' | 'central_bastion' | 'bog_islands';

export interface GridPos {
  x: number;
  y: number;
}

export type DamageType = 'physical' | 'magical';
export type AoEShape = 'single' | 'cross1' | 'circle1' | 'circle2' | 'line2' | 'ring1';
export type RangeType = 'any' | 'linear' | 'diagonal' | 'star';
export type GearSlot = 'weapon' | 'hat' | 'cloak' | 'trinket';
export type Rarity = 'common' | 'rare' | 'epic';
export type MaterialId = 'wool_tuft' | 'slime_gel' | 'goblin_scrap' | 'hex_totem' | 'crown_shard' | 'forge_dust' | 'bog_sludge' | 'spore_cap' | 'matriarch_heart';
export type SetId = 'wooling' | 'slime' | 'goblin' | 'gobking' | 'bog';
export type HeroClassId = 'brawler' | 'archer' | 'healer' | 'tank' | 'artificer' | 'summoner' | 'mage' | 'martial';
export type SummonKind = 'turret' | 'sprite' | 'golem';
export type EnemyKind = 'wooling' | 'slime' | 'goblin' | 'shaman' | 'gobking' | 'acid_spitter' | 'mire_brute' | 'spore_weaver' | 'bog_matriarch';
export type StatusKind = 'poison' | 'vulnerable' | 'ap_drain' | 'mp_drain' | 'taunt' | 'grappled' | 'overclock_explode';
export type ZoneKind = 'glyph' | 'trap';

export interface StatusEffect {
  kind: StatusKind;
  value: number;
  turnsLeft: number;
  sourceUnitId?: string;
  linkedUnitId?: string;
  apHalved?: boolean;
}

export type ZoneEffect =
  | { kind: 'damage'; amount: number; damageType: DamageType }
  | { kind: 'heal'; amount: number }
  | { kind: 'cleanse'; count: number }
  | { kind: 'status'; status: StatusKind; value: number; duration: number }
  | { kind: 'push'; tiles: number };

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
}

export interface StatBlock {
  maxHp: number;
  ap: number;
  mp: number;
  physical: number;
  magical: number;
  armor: number;
  initiative: number;
}

export type SpellEffect =
  | { kind: 'damage'; amount: number; damageType: DamageType; target: 'enemy' | 'any'; armorRatio?: number }
  | { kind: 'heal'; amount: number; target: 'ally' | 'self' | 'any' | 'summon' }
  | { kind: 'shield'; amount: number; target: 'ally' | 'self' | 'any' | 'summon' }
  | { kind: 'push'; tiles: number; diagonalTiles?: number; target: 'enemy' | 'any'; pushFromCenter?: boolean }
  | { kind: 'pull'; tiles: number; target: 'enemy' | 'any' }
  | { kind: 'self_push'; tiles: number; diagonalTiles?: number }
  | { kind: 'charge'; target: 'enemy'; damageAmount: number; shieldAmount?: number }
  | { kind: 'swap'; target: 'unit' | 'ally' | 'enemy' | 'summon' }
  | { kind: 'jump_behind'; target: 'enemy'; grappleDuration: number }
  | {
      kind: 'summon';
      summonKind: SummonKind;
      name: string;
      maxHp: number;
      ap: number;
      mp: number;
      physical: number;
      magical: number;
      armor: number;
      spellIds: string[];
      color: string;
      accentColor: string;
      immobile?: boolean;
      heavyLocker?: boolean;
      preferredRange?: 'melee' | 'ranged' | 'support';
      maxActive: number;
    }
  | { kind: 'buff'; stat: 'ap' | 'mp' | 'physical' | 'magical' | 'armor'; amount: number; duration: number; target: 'ally' | 'self' | 'any' | 'summon' | 'non_summon_ally' }
  | { kind: 'status'; status: StatusKind; value: number; duration: number; target: 'enemy' | 'ally' | 'self' | 'any' | 'summon' }
  | { kind: 'place_zone'; zoneKind: ZoneKind; name: string; color: string; duration: number; triggerAoe?: AoEShape; effects: ZoneEffect[] }
  | { kind: 'teleport' };

export interface Spell {
  id: string;
  name: string;
  description: string;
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
}

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  price: number;
  stats: Partial<StatBlock>;
  setId?: SetId;
}

export interface ItemSetBonus {
  stats?: Partial<StatBlock>;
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
  spellIds: string[];
  spellRanks?: Record<string, number>;
  equipment: Partial<Record<GearSlot, GearItem>>;
}

export interface BlessingModifier {
  stat?: keyof StatBlock;
  value?: number;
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

export interface EnemyTemplate {
  kind: EnemyKind;
  name: string;
  isBoss?: boolean;
  color: string;
  accentColor: string;
  baseStats: StatBlock;
  spellIds: string[];
  xpReward: number;
  goldReward: number;
  preferredRange: 'melee' | 'ranged' | 'support';
}

export interface Buff {
  stat: 'ap' | 'mp' | 'physical' | 'magical' | 'armor';
  amount: number;
  turnsLeft: number;
}

export interface CombatUnit {
  id: string;
  name: string;
  team: 'player' | 'enemy';
  heroId?: string;
  classId?: HeroClassId;
  enemyKind?: EnemyKind;
  ownerUnitId?: string;
  isSummon?: boolean;
  summonKind?: SummonKind;
  immobile?: boolean;
  heavyLocker?: boolean;
  isBoss?: boolean;
  bossPhase?: 1 | 2;
  color: string;
  accentColor: string;
  pos: GridPos;
  hp: number;
  maxHp: number;
  shield: number;
  ap: number;
  maxAp: number;
  mp: number;
  maxMp: number;
  physical: number;
  magical: number;
  armor: number;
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

export type CombatEvent =
  | { type: 'move'; unitId: string; path: GridPos[] }
  | { type: 'damage'; unitId: string; amount: number; shieldAbsorbed: number; damageType: DamageType | 'collision' | 'poison'; pos: GridPos }
  | { type: 'heal'; unitId: string; amount: number; pos: GridPos }
  | { type: 'shield'; unitId: string; amount: number; pos: GridPos }
  | { type: 'buff'; unitId: string; label: string; pos: GridPos }
  | { type: 'status'; unitId: string; label: string; color: string; pos: GridPos }
  | { type: 'zone_place'; zoneKind: ZoneKind; name: string; pos: GridPos }
  | { type: 'zone_trigger'; zoneKind: ZoneKind; name: string; pos: GridPos }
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
  dungeonId?: DungeonId;
  difficulty?: DifficultyId;
  archetype?: MapArchetype;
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

export interface HubNpc {
  id: string;
  name: string;
  role: 'quest' | 'merchant' | 'anvil' | 'warden';
  pos: GridPos;
  color: string;
  accentColor: string;
  greeting: string;
}

export interface HubMap {
  id: 'town_square' | 'dungeon_gate';
  name: string;
  width: number;
  height: number;
  tiles: TileType[][];
  npcs: HubNpc[];
  spawnPos: GridPos;
  exits: { pos: GridPos; targetMap: 'town_square' | 'dungeon_gate'; targetSpawn: GridPos; label: string }[];
  portal?: { pos: GridPos; label: string };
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
  currentHubMap: 'town_square' | 'dungeon_gate';
  hubPos: GridPos;
  muted: boolean;
  musicMuted: boolean;
  sfxVolume: number;
  musicVolume: number;
}
