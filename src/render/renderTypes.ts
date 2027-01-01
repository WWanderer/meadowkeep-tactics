import type { LockPenalty, SpellPreviewItem } from '../engine/combat.ts';
import type { RangeCellInfo } from '../engine/grid.ts';
import type { CombatLogCastPreview, CombatState, CombatUnit, GridPos, HubMap, IsoFacing, Quest, Spell } from '../types.ts';
import type { UnitAnimState } from './sprites.ts';

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  holdTime: number;
  unitId?: string;
  fontSize?: number;
  isCrit?: boolean;
  delay?: number;
  badgeBg?: string;
  badgeBorder?: string;
}

export interface SpellVfx {
  from: GridPos;
  to: GridPos;
  area: GridPos[];
  color: string;
  kind: Spell['vfx'];
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
}

export interface DyingUnitVisual {
  unit: CombatUnit;
  pos: GridPos;
  facing: IsoFacing;
  progress: number;
}

export interface RenderContextData {
  mode: 'hub' | 'combat';
  time: number;
  hoverCell: GridPos | null;
  // Hub
  hubMap?: HubMap;
  hubPlayerPos?: GridPos;
  hubPlayerVisual?: GridPos;
  hubPlayerAnim?: UnitAnimState;
  hoveredInteractableId?: string | null;
  quests?: Quest[];
  // Combat
  combat?: CombatState;
  activeUnitId?: string;
  highlightedUnitId?: string | null;
  enemyThreat?: { moveCells: GridPos[]; attackCells: GridPos[] } | null;
  selectedPrepHeroId?: string | null;
  reachableCells?: Map<string, GridPos[]>;
  hoverLock?: LockPenalty | null;
  hoverPath?: GridPos[];
  rangeCells?: RangeCellInfo[];
  hoverAoE?: GridPos[];
  spellPreviews?: SpellPreviewItem[];
  logCastPreview?: CombatLogCastPreview | null;
  selectedSpell?: Spell | null;
  unitVisualPos: Map<string, GridPos>;
  unitAnims: Map<string, UnitAnimState>;
  unitFlash: Map<string, number>;
  dyingUnits: DyingUnitVisual[];
  floatingTexts: FloatingText[];
  vfxList: SpellVfx[];
  particles: Particle[];
  shakeX?: number;
  shakeY?: number;
}
