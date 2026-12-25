export type TileType = 'floor' | 'wall' | 'water' | 'void' | 'exit' | 'portal';

export interface GridPos {
  x: number;
  y: number;
}

export type DamageType = 'physical' | 'magical';
export type AoEShape = 'single' | 'cross1' | 'circle1' | 'line2' | 'ring1';
export type RangeType = 'any' | 'linear' | 'diagonal';
export type GearSlot = 'weapon' | 'hat' | 'cloak' | 'trinket';
export type Rarity = 'common' | 'rare' | 'epic';
export type HeroClassId = 'brawler' | 'archer' | 'healer' | 'tank';
export type EnemyKind = 'wooling' | 'slime' | 'goblin' | 'shaman' | 'gobking';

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
  | { kind: 'damage'; amount: number; damageType: DamageType; target: 'enemy' | 'any' }
  | { kind: 'heal'; amount: number; target: 'ally' | 'self' | 'any' }
  | { kind: 'shield'; amount: number; target: 'ally' | 'self' | 'any' }
  | { kind: 'push'; tiles: number; target: 'enemy' | 'any' }
  | { kind: 'pull'; tiles: number; target: 'enemy' | 'any' }
  | { kind: 'buff'; stat: 'ap' | 'mp' | 'physical' | 'magical' | 'armor'; amount: number; duration: number; target: 'ally' | 'self' | 'any' }
  | { kind: 'teleport' };

export interface Spell {
  id: string;
  name: string;
  description: string;
  apCost: number;
  minRange: number;
  maxRange: number;
  rangeType: RangeType;
  requiresLoS: boolean;
  aoe: AoEShape;
  cooldown: number;
  maxCastsPerTurn: number;
  targetKind: 'any' | 'empty' | 'unit' | 'enemy' | 'ally' | 'self';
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
}

export interface Blessing {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  icon: string;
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
  isBoss?: boolean;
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
  spellIds: string[];
  cooldowns: Record<string, number>;
  castsThisTurn: Record<string, number>;
  buffs: Buff[];
  alive: boolean;
  xpReward?: number;
  goldReward?: number;
  preferredRange?: 'melee' | 'ranged' | 'support';
}

export type CombatEvent =
  | { type: 'move'; unitId: string; path: GridPos[] }
  | { type: 'damage'; unitId: string; amount: number; shieldAbsorbed: number; damageType: DamageType | 'collision'; pos: GridPos }
  | { type: 'heal'; unitId: string; amount: number; pos: GridPos }
  | { type: 'shield'; unitId: string; amount: number; pos: GridPos }
  | { type: 'buff'; unitId: string; label: string; pos: GridPos }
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
  inventory: GearItem[];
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
