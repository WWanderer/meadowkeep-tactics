import { gridToScreen, posKey, samePos, type IsoConfig } from '../engine/iso.ts';
import { getPathMoveCost, type RangeCellInfo } from '../engine/grid.ts';
import type { LockPenalty, SpellPreviewItem } from '../engine/combat.ts';
import type { CombatState, CombatUnit, GridPos, HubMap, HubNpc, Quest, Spell, TileType } from '../types.ts';
import {
  createDefaultAnim,
  drawArticulatedEnemy,
  drawArticulatedHero,
  drawArticulatedSummon,
  drawDetailedNpc,
  type UnitAnimState,
} from './sprites.ts';

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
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
  facing: 1 | -1;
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

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1024;
  private height = 768;
  public zoom = 0.9;
  public panX = 0;
  public panY = 0;
  public iso: IsoConfig = { originX: 512, originY: 160, tileW: 56, tileH: 28 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    this.ctx = ctx;
    this.resize();
  }

  public setZoom(nextZoom: number): number {
    this.zoom = Math.max(0.6, Math.min(1.5, Number(nextZoom.toFixed(2))));
    return this.zoom;
  }

  public resetCamera(): void {
    this.zoom = 0.9;
    this.panX = 0;
    this.panY = 0;
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public updateIsoLayout(gridW: number, gridH: number, shakeX = 0, shakeY = 0): void {
    const availW = Math.max(320, this.width - 120);
    const availH = Math.max(240, this.height - 260);
    const span = (gridW + gridH) / 2;
    const baseTileW = Math.max(30, Math.min(64, Math.floor(Math.min(availW / span, (availH / span) * 2))));
    const tileW = Math.round(baseTileW * this.zoom);
    const tileH = Math.round(tileW / 2);
    const totalH = (gridW + gridH) * (tileH / 2);
    this.iso = {
      originX: this.width / 2 + ((gridH - gridW) * tileW) / 4 + this.panX + shakeX,
      originY: Math.max(82, (this.height - totalH) / 2 - 22) + this.panY + shakeY,
      tileW,
      tileH,
    };
  }

  public render(data: RenderContextData): void {
    const ctx = this.ctx;
    const sx = data.shakeX ?? 0;
    const sy = data.shakeY ?? 0;
    ctx.clearRect(0, 0, this.width, this.height);
    const roomIdx = data.mode === 'combat' && data.combat ? data.combat.roomIndex : -1;
    this.drawBackdrop(data.time, roomIdx);

    if (data.mode === 'hub' && data.hubMap) {
      this.updateIsoLayout(data.hubMap.width, data.hubMap.height, sx, sy);
      this.drawHub(data);
    } else if (data.mode === 'combat' && data.combat) {
      this.updateIsoLayout(data.combat.width, data.combat.height, sx, sy);
      this.drawCombat(data);
    }
  }

  private drawBackdrop(time: number, roomIndex: number): void {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    if (roomIndex === 4) {
      // Gobking throne warm sunset
      grad.addColorStop(0, '#e8b998');
      grad.addColorStop(0.5, '#f4e1c4');
      grad.addColorStop(1, '#d1d5b8');
    } else if (roomIndex === 3) {
      // Shaman hollow lavender twilight
      grad.addColorStop(0, '#c6bce3');
      grad.addColorStop(0.5, '#e2dff0');
      grad.addColorStop(1, '#d8e2cc');
    } else if (roomIndex === 2) {
      // Goblin outpost warm afternoon
      grad.addColorStop(0, '#b3d7ea');
      grad.addColorStop(0.55, '#ecead6');
      grad.addColorStop(1, '#d7dfbe');
    } else {
      grad.addColorStop(0, '#9ad6fb');
      grad.addColorStop(0.48, '#d9f2f7');
      grad.addColorStop(0.78, '#edf5df');
      grad.addColorStop(1, '#dce8c3');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Sunlit glow
    const sunX = this.width * 0.78;
    const sunY = this.height * 0.14;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
    sunGrad.addColorStop(0, roomIndex === 4 ? 'rgba(255, 200, 120, 0.55)' : 'rgba(255, 252, 220, 0.65)');
    sunGrad.addColorStop(1, 'rgba(255, 252, 220, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);

    // Distant sky islands
    this.drawDistantIsland(this.width * 0.12, this.height * 0.28 + Math.sin(time * 0.5) * 4, 0.85, roomIndex === 4);
    this.drawDistantIsland(this.width * 0.88, this.height * 0.34 + Math.sin(time * 0.45 + 1.5) * 5, 1.0, roomIndex === 4);
    this.drawDistantIsland(this.width * 0.22, this.height * 0.68 + Math.sin(time * 0.4 + 2.4) * 3, 0.6, roomIndex === 4);

    // Smooth clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    for (let i = 0; i < 4; i++) {
      const cx = ((time * (7 + i * 2) + i * 360) % (this.width + 300)) - 150;
      const cy = 62 + (i % 2) * 56;
      for (const [ox, oy, rx, ry] of [
        [0, 0, 52, 16],
        [26, -10, 34, 15],
        [-24, -6, 30, 13],
        [5, -14, 24, 12],
      ]) {
        ctx.beginPath();
        ctx.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawDistantIsland(x: number, y: number, scale: number, warm: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = warm ? '#9b8579' : '#8ea8b0';
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(48, 0);
    ctx.lineTo(26, 28);
    ctx.lineTo(0, 42);
    ctx.lineTo(-28, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = warm ? '#b8b082' : '#94c486';
    ctx.beginPath();
    ctx.ellipse(0, 0, 52, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = warm ? '#7f8c66' : '#70a868';
    ctx.beginPath();
    ctx.arc(-18, -14, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(16, -10, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawDiamond(cx: number, cy: number, fill: string, stroke?: string, lineW = 1): void {
    const ctx = this.ctx;
    const hw = this.iso.tileW / 2;
    const hh = this.iso.tileH / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  }

  private drawIslandUnderside(width: number, height: number): void {
    const ctx = this.ctx;
    const hw = this.iso.tileW / 2;
    const hh = this.iso.tileH / 2;

    const center = gridToScreen({ x: (width - 1) / 2, y: (height - 1) / 2 }, this.iso);
    ctx.fillStyle = 'rgba(42, 62, 48, 0.16)';
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 44, (width + height) * hw * 0.42, (width + height) * hh * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let y = 0; y < height; y++) {
      const p = gridToScreen({ x: 0, y }, this.iso);
      ctx.beginPath();
      ctx.moveTo(p.x - hw, p.y);
      ctx.lineTo(p.x, p.y + hh);
      ctx.lineTo(p.x, p.y + hh + 24);
      ctx.lineTo(p.x - hw, p.y + 24);
      ctx.closePath();
      ctx.fillStyle = y % 2 === 0 ? '#8c6d46' : '#7f623d';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x - hw, p.y + 14);
      ctx.lineTo(p.x, p.y + hh + 14);
      ctx.lineTo(p.x, p.y + hh + 30);
      ctx.lineTo(p.x - hw, p.y + 28);
      ctx.closePath();
      ctx.fillStyle = '#6c5a46';
      ctx.fill();
    }

    for (let x = 0; x < width; x++) {
      const p = gridToScreen({ x, y: height - 1 }, this.iso);
      ctx.beginPath();
      ctx.moveTo(p.x - hw, p.y);
      ctx.lineTo(p.x, p.y + hh);
      ctx.lineTo(p.x, p.y + hh + 24);
      ctx.lineTo(p.x - hw, p.y + 24);
      ctx.closePath();
      ctx.fillStyle = x % 2 === 0 ? '#96764d' : '#896a44';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x - hw, p.y + 14);
      ctx.lineTo(p.x, p.y + hh + 14);
      ctx.lineTo(p.x, p.y + hh + 30);
      ctx.lineTo(p.x - hw, p.y + 28);
      ctx.closePath();
      ctx.fillStyle = '#73604a';
      ctx.fill();
    }

    for (let y = 0; y < height; y++) {
      const p = gridToScreen({ x: width - 1, y }, this.iso);
      ctx.beginPath();
      ctx.moveTo(p.x + hw, p.y);
      ctx.lineTo(p.x, p.y + hh);
      ctx.lineTo(p.x, p.y + hh + 24);
      ctx.lineTo(p.x + hw, p.y + 24);
      ctx.closePath();
      ctx.fillStyle = y % 2 === 0 ? '#705535' : '#654c2e';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x + hw, p.y + 14);
      ctx.lineTo(p.x, p.y + hh + 14);
      ctx.lineTo(p.x, p.y + hh + 30);
      ctx.lineTo(p.x + hw, p.y + 28);
      ctx.closePath();
      ctx.fillStyle = '#534535';
      ctx.fill();
    }
  }

  private drawGroundTile(
    x: number,
    y: number,
    tile: TileType,
    time: number,
    isHub: boolean,
    roomIndex: number,
    isPathHint = false,
    isBog = false,
  ): void {
    const { x: cx, y: cy } = gridToScreen({ x, y }, this.iso);
    const hw = this.iso.tileW / 2;
    const hh = this.iso.tileH / 2;
    const ctx = this.ctx;
    const checker = (x + y) % 2 === 0;
    const n = hash2d(x, y);

    if (tile === 'void') return;

    const isBoss = roomIndex === 4;
    const isShaman = roomIndex === 3;
    const isOutpost = roomIndex === 2;
    const isCarpet = isBoss && !isBog && y >= 4 && y <= 6 && x >= 2 && x <= 8;

    let topFill: string;
    if (tile === 'water') {
      topFill = isBog ? (checker ? '#584478' : '#4a3868') : (checker ? '#3a95cc' : '#3184b8');
    } else if (tile === 'mud') {
      topFill = checker ? '#6b5b36' : '#5e4f2e';
    } else if (tile === 'exit') {
      topFill = '#f4d35e';
    } else if (tile === 'portal') {
      topFill = '#6c3483';
    } else if (isCarpet) {
      topFill = checker ? '#a93226' : '#922b21';
    } else if (isPathHint) {
      topFill = checker ? '#dfd2b5' : '#d2c29d';
    } else if (isBog) {
      topFill = isBoss
        ? (checker ? '#556e5e' : '#4a6152')
        : (checker ? '#5d7c63' : '#527058');
    } else if (isBoss) {
      topFill = checker ? '#d8c8a2' : '#cbb992';
    } else if (isShaman) {
      topFill = checker ? '#b8b6c7' : '#aba8bc';
    } else if (isOutpost) {
      topFill = checker ? '#c8d18b' : '#b8c37c';
    } else if (isHub) {
      topFill = checker ? '#a9d46e' : '#9ac660';
    } else {
      topFill = checker ? '#b8d97c' : '#aacb6e';
    }

    this.drawDiamond(cx, cy, topFill, isCarpet ? '#d4ac0d' : tile === 'mud' ? 'rgba(42, 34, 18, 0.45)' : 'rgba(54, 48, 32, 0.2)', isCarpet ? 1.4 : 1);

    if (tile === 'mud') {
      const bubble = Math.sin(time * 2.4 + x * 1.9 + y * 2.3) * 0.6;
      ctx.fillStyle = 'rgba(132, 204, 22, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx - 5, cy + 1, 5.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(38, 30, 14, 0.35)';
      ctx.beginPath();
      ctx.arc(cx + 6, cy - 1 + bubble, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 242, 100, 0.45)';
      ctx.beginPath();
      ctx.arc(cx + 5.2, cy - 1.8 + bubble, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Town cobblestone plaza detail
    if (isPathHint && isHub && tile === 'floor') {
      ctx.strokeStyle = 'rgba(110, 88, 56, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx - 5, cy - 1, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 6, cy + 2, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Room-specific floor details
    if (tile === 'floor' && !isPathHint && !isCarpet) {
      if (isShaman && n > 0.88) {
        // Purple rune circle
        ctx.strokeStyle = 'rgba(142, 68, 173, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, hw * 0.42, hh * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (n < 0.22 && !isBoss) {
        ctx.strokeStyle = isShaman ? '#7d6e96' : '#739e3f';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - hw * 0.16, cy + 2);
        ctx.lineTo(cx - hw * 0.22, cy - 4);
        ctx.moveTo(cx - hw * 0.14, cy + 2);
        ctx.lineTo(cx - hw * 0.08, cy - 3);
        ctx.stroke();
      } else if (n > 0.85 && (isHub || roomIndex === 0 || roomIndex === 1)) {
        ctx.fillStyle = n > 0.93 ? '#fff3a1' : '#ffd1dc';
        ctx.beginPath();
        ctx.arc(cx + hw * 0.18, cy - hh * 0.1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if ((isBoss || isOutpost) && n > 0.65) {
        ctx.strokeStyle = 'rgba(90, 74, 52, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 2);
        ctx.lineTo(cx + 4, cy + 3);
        ctx.stroke();
      }
    }

    if (tile === 'water') {
      ctx.strokeStyle = '#1b4f72';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh + 2);
      ctx.lineTo(cx + hw - 2, cy);
      ctx.lineTo(cx, cy + hh - 2);
      ctx.lineTo(cx - hw + 2, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 1.4;
      const offset = Math.sin(time * 2.5 + x * 1.3 + y) * 3;
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.35 + offset, cy - 2);
      ctx.lineTo(cx + hw * 0.12 + offset, cy - 2);
      ctx.stroke();
      if (n > 0.52) {
        ctx.fillStyle = '#4e9a45';
        ctx.beginPath();
        ctx.ellipse(cx + hw * 0.18, cy + 2, 5.5, 3, 0, 0.3, Math.PI * 2);
        ctx.fill();
      }
    }

    if (tile === 'exit') {
      const pulse = 0.7 + Math.sin(time * 3.5) * 0.25;
      ctx.save();
      ctx.globalAlpha = pulse;
      this.drawDiamond(cx, cy, '#fff3b0', '#b7791f', 1.8);
      ctx.restore();
    }

    if (tile === 'portal') {
      const pulse = 0.72 + Math.sin(time * 4) * 0.25;
      ctx.save();
      ctx.globalAlpha = pulse;
      this.drawDiamond(cx, cy, '#c39bd3', '#f4ecf7', 2);
      ctx.restore();
    }
  }

  private drawAmbientOcclusion(tiles: TileType[][], width: number, height: number): void {
    const ctx = this.ctx;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (tiles[y][x] === 'wall' || tiles[y][x] === 'void') continue;
        const nearWall =
          (y > 0 && tiles[y - 1][x] === 'wall') ||
          (x > 0 && tiles[y][x - 1] === 'wall');
        if (!nearWall) continue;
        const sc = gridToScreen({ x, y }, this.iso);
        ctx.save();
        ctx.fillStyle = 'rgba(30, 24, 16, 0.11)';
        this.drawDiamond(sc.x, sc.y, 'rgba(30, 24, 16, 0.1)');
        ctx.restore();
      }
    }
  }

  private drawLanternPost(x: number, y: number, time: number): void {
    const sc = gridToScreen({ x, y }, this.iso);
    const ctx = this.ctx;
    const s = this.iso.tileW / 56;
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#4e3620';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.lineTo(8, -34);
    ctx.stroke();

    const glow = 0.7 + Math.sin(time * 5 + x) * 0.2;
    ctx.fillStyle = `rgba(255, 224, 110, ${glow * 0.35})`;
    ctx.beginPath();
    ctx.arc(8, -28, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe082';
    ctx.strokeStyle = '#5c4028';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(4.5, -32, 7, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawBrazier(x: number, y: number, time: number, purple = false): void {
    const sc = gridToScreen({ x, y }, this.iso);
    const ctx = this.ctx;
    const s = this.iso.tileW / 56;
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.scale(s, s);
    ctx.fillStyle = '#4a4e54';
    ctx.strokeStyle = '#24272b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(8, -10);
    ctx.lineTo(5, 0);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const flicker = Math.sin(time * 9 + x * 2) * 2.5;
    ctx.fillStyle = purple ? 'rgba(155, 89, 182, 0.35)' : 'rgba(255, 160, 60, 0.35)';
    ctx.beginPath();
    ctx.arc(0, -18, 13 + flicker * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = purple ? '#af7ac5' : '#f39c12';
    ctx.beginPath();
    ctx.moveTo(-6, -10);
    ctx.quadraticCurveTo(0, -28 - flicker, 6, -10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = purple ? '#f5eef8' : '#fef9e7';
    ctx.beginPath();
    ctx.moveTo(-3, -10);
    ctx.quadraticCurveTo(0, -20 - flicker * 0.5, 3, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawObstacleProp(x: number, y: number, isHub: boolean, isBoss: boolean): void {
    const { x: cx, y: cy } = gridToScreen({ x, y }, this.iso);
    const hw = this.iso.tileW * 0.42;
    const hh = this.iso.tileH * 0.42;
    const n = hash2d(x * 3, y * 5);

    if (isHub && n > 0.35) {
      this.drawTree(cx, cy, n > 0.7 ? 1.1 : 0.92);
    } else if (isBoss || n < 0.5) {
      this.drawRuinedPillar(cx, cy, hw, hh, isBoss ? 34 : 26, isBoss);
    } else {
      this.drawBoulder(cx, cy, hw, hh);
    }
  }

  private drawTree(cx: number, cy: number, scale: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale * (this.iso.tileW / 56), scale * (this.iso.tileW / 56));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c5533';
    ctx.strokeStyle = '#3b2817';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-5, -24, 10, 26, 3);
    ctx.fill();
    ctx.stroke();
    for (const [bx, by, r, col] of [
      [-10, -28, 12, '#4f8f3b'],
      [10, -28, 12, '#4f8f3b'],
      [0, -36, 15, '#68b04a'],
      [-5, -40, 8, '#87cc63'],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      if (col !== '#87cc63') {
        ctx.strokeStyle = '#2d5721';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBoulder(cx: number, cy: number, hw: number, hh: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, hw * 0.95, hh * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b9499';
    ctx.strokeStyle = '#474f54';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.85, cy + 2);
    ctx.quadraticCurveTo(cx - hw * 0.9, cy - 22, cx - hw * 0.1, cy - 25);
    ctx.quadraticCurveTo(cx + hw * 0.85, cy - 20, cx + hw * 0.85, cy + 2);
    ctx.quadraticCurveTo(cx, cy + hh * 0.7, cx - hw * 0.85, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b4bcc0';
    ctx.beginPath();
    ctx.ellipse(cx - hw * 0.22, cy - 13, hw * 0.34, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawRuinedPillar(cx: number, cy: number, hw: number, hh: number, h: number, isBoss: boolean): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 5, hw, hh * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh - h);
    ctx.lineTo(cx - hw, cy - h);
    ctx.closePath();
    ctx.fillStyle = isBoss ? '#b8aa90' : '#a4aab0';
    ctx.fill();
    ctx.strokeStyle = '#4e555b';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh - h);
    ctx.lineTo(cx + hw, cy - h);
    ctx.closePath();
    ctx.fillStyle = isBoss ? '#94866d' : '#7f878f';
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(50, 44, 38, 0.35)';
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy - h * 0.5);
    ctx.lineTo(cx, cy + hh - h * 0.5);
    ctx.lineTo(cx + hw, cy - h * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh - h);
    ctx.lineTo(cx + hw, cy - h);
    ctx.lineTo(cx, cy + hh - h);
    ctx.lineTo(cx - hw, cy - h);
    ctx.closePath();
    ctx.fillStyle = isBoss ? '#d6c8ac' : '#c6ccd0';
    ctx.fill();
    ctx.stroke();
    if (isBoss) {
      ctx.fillStyle = '#d4ac0d';
      ctx.beginPath();
      ctx.arc(cx, cy - h, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#6da34d';
      ctx.beginPath();
      ctx.ellipse(cx - hw * 0.3, cy - h - 1, hw * 0.35, hh * 0.28, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHub(data: RenderContextData): void {
    const map = data.hubMap!;
    this.drawIslandUnderside(map.width, map.height);

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const isPlaza = map.id === 'town_square' && x >= 4 && x <= 7 && y >= 4 && y <= 7;
        const isPath = ((y === 5 || y === 6) && x >= 1 && x <= 10) || isPlaza;
        this.drawGroundTile(x, y, map.tiles[y][x], data.time, true, -1, isPath);
      }
    }
    this.drawAmbientOcclusion(map.tiles, map.width, map.height);

    if (
      data.hoverCell &&
      data.hoverCell.x >= 0 &&
      data.hoverCell.y >= 0 &&
      data.hoverCell.x < map.width &&
      data.hoverCell.y < map.height &&
      map.tiles[data.hoverCell.y][data.hoverCell.x] !== 'wall'
    ) {
      const p = gridToScreen(data.hoverCell, this.iso);
      this.drawDiamond(p.x, p.y, 'rgba(255, 255, 255, 0.26)', '#ffffff', 2);
    }

    const drawables: { depth: number; draw: () => void }[] = [];

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.tiles[y][x] === 'wall') {
          drawables.push({
            depth: x + y,
            draw: () => this.drawObstacleProp(x, y, true, false),
          });
        }
      }
    }

    // Hub lanterns
    const lanternSpots =
      map.id === 'town_square'
        ? [{ x: 5, y: 4 }, { x: 10, y: 4 }]
        : [{ x: 1, y: 4 }, { x: 8, y: 4 }];
    for (const lp of lanternSpots) {
      drawables.push({
        depth: lp.x + lp.y - 0.1,
        draw: () => this.drawLanternPost(lp.x, lp.y, data.time),
      });
    }

    if (map.portal) {
      const portal = map.portal;
      drawables.push({
        depth: portal.pos.x + portal.pos.y - 0.05,
        draw: () => {
          const p = gridToScreen(portal.pos, this.iso);
          const ctx = this.ctx;
          const bob = Math.sin(data.time * 3) * 4;
          const s = this.iso.tileW / 56;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(s, s);
          ctx.strokeStyle = '#5d6d7e';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(0, -18, 22, Math.PI, 0);
          ctx.lineTo(22, 0);
          ctx.moveTo(-22, -18);
          ctx.lineTo(-22, 0);
          ctx.stroke();
          const grad = ctx.createRadialGradient(0, -20 + bob, 2, 0, -20 + bob, 22);
          grad.addColorStop(0, 'rgba(255,255,255,0.95)');
          grad.addColorStop(0.5, 'rgba(187,143,206,0.82)');
          grad.addColorStop(1, 'rgba(142,68,173,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(0, -20 + bob, 16, 22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          this.drawLabel(p.x, p.y - 54 * s, portal.label, '#4a235a', '#f4ecf7');
        },
      });
    }

    for (const ex of map.exits) {
      if (ex.pos.y === 5) {
        drawables.push({
          depth: ex.pos.x + ex.pos.y + 0.05,
          draw: () => {
            const p = gridToScreen(ex.pos, this.iso);
            const yOff = ex.label === 'Back to Town' ? 34 : 18;
            this.drawLabel(p.x, p.y - yOff, ex.label, '#7d5b00', '#fff4c7');
          },
        });
      }
    }

    for (const npc of map.npcs) {
      drawables.push({
        depth: npc.pos.x + npc.pos.y,
        draw: () => this.drawNpc(npc, data.time, data.quests ?? []),
      });
    }

    const playerPos = data.hubPlayerVisual ?? data.hubPlayerPos ?? map.spawnPos;
    const playerAnim = data.hubPlayerAnim ?? createDefaultAnim(1);
    drawables.push({
      depth: playerPos.x + playerPos.y,
      draw: () => {
        const sc = gridToScreen(playerPos, this.iso);
        drawArticulatedHero(
          this.ctx,
          sc.x,
          sc.y,
          this.iso.tileW / 56,
          'brawler',
          '#e67e22',
          '#fce5b8',
          data.time,
          false,
          playerAnim,
        );
      },
    });

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    // Ambient floating pollen particles
    for (const p of data.particles) {
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }
  }

  private drawNpc(npc: HubNpc, time: number, quests: Quest[]): void {
    const sc = gridToScreen(npc.pos, this.iso);
    const ctx = this.ctx;
    const s = this.iso.tileW / 56;
    const bob = Math.sin(time * 2.5 + npc.pos.x) * 2;

    drawDetailedNpc(ctx, sc.x, sc.y, s, npc, time);

    this.drawLabel(sc.x, sc.y - (npc.role === 'merchant' ? 70 : 56) * s, npc.name, '#2c2419', '#fffdf6');

    if (npc.role === 'quest') {
      const hasTurnIn = quests.some((q) => q.completed && !q.turnedIn);
      const hasAvailable = quests.some((q) => !q.accepted && !q.turnedIn);
      if (hasTurnIn || hasAvailable) {
        const badge = hasTurnIn ? '?' : '!';
        const col = hasTurnIn ? '#f1c40f' : '#e67e22';
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y - 76 * s + bob * 1.4, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c2419';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#2c2419';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, sc.x, sc.y - 76 * s + bob * 1.4);
      }
    }
  }

  private drawCombat(data: RenderContextData): void {
    const state = data.combat!;
    this.drawIslandUnderside(state.width, state.height);

    const rangeMap = new Map<string, boolean>();
    if (data.rangeCells) {
      for (const rc of data.rangeCells) rangeMap.set(posKey(rc.pos), rc.inLoS);
    }
    const aoeSet = new Set((data.hoverAoE ?? []).map(posKey));
    const pathSet = new Set((data.hoverPath ?? []).map(posKey));
    const prepSet = new Set(state.prepTiles.map(posKey));
    const threatMoveSet = new Set((data.enemyThreat?.moveCells ?? []).map(posKey));
    const threatAtkSet = new Set((data.enemyThreat?.attackCells ?? []).map(posKey));

    const isBog = state.dungeonId === 'bramble_bog';
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile = state.tiles[y][x];
        this.drawGroundTile(x, y, tile, data.time, false, state.roomIndex, false, isBog);
      }
    }
    this.drawAmbientOcclusion(state.tiles, state.width, state.height);

    // Ground zones: Glyphs (translucent double diamond) & Traps (dashed hazard marker)
    for (const z of state.zones) {
      for (const cell of z.cells) {
        const tile = state.tiles[cell.y]?.[cell.x];
        if (!tile || tile === 'wall' || tile === 'void') continue;
        const sc = gridToScreen(cell, this.iso);
        const hw = this.iso.tileW / 2;
        const hh = this.iso.tileH / 2;
        const ctx = this.ctx;
        ctx.save();
        if (z.kind === 'glyph') {
          const pulse = 0.24 + Math.sin(data.time * 3.8 + cell.x + cell.y) * 0.08;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(sc.x, sc.y - hh + 2);
          ctx.lineTo(sc.x + hw - 2, sc.y);
          ctx.lineTo(sc.x, sc.y + hh - 2);
          ctx.lineTo(sc.x - hw + 2, sc.y);
          ctx.closePath();
          ctx.fillStyle = z.color;
          ctx.globalAlpha = pulse;
          ctx.fill();
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = z.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(sc.x, sc.y - hh * 0.56);
          ctx.lineTo(sc.x + hw * 0.56, sc.y);
          ctx.lineTo(sc.x, sc.y + hh * 0.56);
          ctx.lineTo(sc.x - hw * 0.56, sc.y);
          ctx.closePath();
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(sc.x, sc.y - hh + 3);
          ctx.lineTo(sc.x + hw - 3, sc.y);
          ctx.lineTo(sc.x, sc.y + hh - 3);
          ctx.lineTo(sc.x - hw + 3, sc.y);
          ctx.closePath();
          ctx.fillStyle = z.color;
          ctx.globalAlpha = 0.22;
          ctx.fill();
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = z.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#1e160d';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(sc.x - 5, sc.y - 3);
          ctx.lineTo(sc.x + 5, sc.y + 3);
          ctx.moveTo(sc.x + 5, sc.y - 3);
          ctx.lineTo(sc.x - 5, sc.y + 3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Tactical overlays strictly on walkable/non-wall tiles
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile = state.tiles[y][x];
        if (tile === 'wall' || tile === 'void') continue;
        const key = `${x},${y}`;
        const sc = gridToScreen({ x, y }, this.iso);

        if (state.phase === 'prep' && prepSet.has(key)) {
          this.drawDiamond(sc.x, sc.y, 'rgba(59, 130, 246, 0.36)', '#1d4ed8', 1.6);
        }

        // Enemy threat overlay (when hovering an enemy with no spell selected)
        if (!data.selectedSpell && threatAtkSet.has(key)) {
          this.drawDiamond(sc.x, sc.y, 'rgba(220, 38, 38, 0.24)', 'rgba(185, 28, 28, 0.65)', 1.2);
        } else if (!data.selectedSpell && threatMoveSet.has(key)) {
          this.drawDiamond(sc.x, sc.y, 'rgba(220, 38, 38, 0.14)', 'rgba(220, 38, 38, 0.45)', 1.1);
        }

        if (data.selectedSpell && rangeMap.has(key)) {
          const inLoS = rangeMap.get(key)!;
          if (inLoS) {
            this.drawDiamond(sc.x, sc.y, 'rgba(79, 70, 229, 0.34)', '#3730a3', 1.5);
          } else {
            this.drawHatchedBlockedDiamond(sc.x, sc.y);
          }
        } else if (data.reachableCells && data.reachableCells.has(key)) {
          // Bright mint-teal so movement pops cleanly off green grass
          this.drawDiamond(sc.x, sc.y, 'rgba(20, 184, 166, 0.34)', '#0f766e', 1.5);
        }
        if (pathSet.has(key)) {
          this.drawDiamond(sc.x, sc.y, 'rgba(20, 184, 166, 0.56)', '#ffffff', 1.8);
        }
        if (aoeSet.has(key)) {
          this.drawDiamond(sc.x, sc.y, 'rgba(245, 158, 11, 0.54)', '#b45309', 2);
        }
        if (data.hoverCell && samePos(data.hoverCell, { x, y })) {
          this.drawDiamond(sc.x, sc.y, 'rgba(255,255,255,0.22)', '#ffffff', 2);
        }
      }
    }

    // Hover path line (drawn under units; cost/tackle badge drawn above units)
    let hoverPathBadge: { x: number; y: number; text: string; fg: string; bg: string } | null = null;
    if (data.hoverPath && data.hoverPath.length > 0 && data.activeUnitId) {
      const activeU = state.units.find((u) => u.id === data.activeUnitId && u.alive);
      if (activeU) {
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        const startSc = gridToScreen(activeU.pos, this.iso);
        ctx.moveTo(startSc.x, startSc.y);
        for (const p of data.hoverPath) {
          const ps = gridToScreen(p, this.iso);
          ctx.lineTo(ps.x, ps.y);
        }
        ctx.stroke();
        ctx.restore();

        const endPos = data.hoverPath[data.hoverPath.length - 1];
        const endSc = gridToScreen(endPos, this.iso);
        const pathCost = getPathMoveCost(data.hoverPath, state.tiles);
        const hasMud = data.hoverPath.some((p) => state.tiles[p.y]?.[p.x] === 'mud');
        const mudTag = hasMud ? ' (Mud)' : '';
        const lock = data.hoverLock;
        if (lock && (lock.mpTax > 0 || lock.apTax > 0)) {
          hoverPathBadge = {
            x: endSc.x,
            y: endSc.y - 22,
            text: `${pathCost + lock.mpTax} MP${mudTag} · 🔒 -${lock.apTax} AP`,
            fg: '#2c1408',
            bg: '#fde68a',
          };
        } else {
          hoverPathBadge = {
            x: endSc.x,
            y: endSc.y - 20,
            text: `${pathCost} MP${mudTag}`,
            fg: '#0f4c45',
            bg: '#ccfbf1',
          };
        }
      }
    }

    // Subtle team-colored oval ground rings under every living unit (+ pulsing aura for Boss Phase 2)
    for (const u of state.units) {
      if (!u.alive) continue;
      const vp = data.unitVisualPos.get(u.id) ?? u.pos;
      const sc = gridToScreen(vp, this.iso);
      if (u.isBoss && u.bossPhase === 2) {
        const pulse = 0.55 + Math.sin(data.time * 6) * 0.35;
        const grow = 1 + Math.sin(data.time * 6) * 0.08;
        this.ctx.save();
        this.ctx.strokeStyle = `rgba(220, 38, 38, ${pulse * 0.7})`;
        this.ctx.lineWidth = 4.5;
        this.ctx.beginPath();
        this.ctx.ellipse(sc.x, sc.y + 1, this.iso.tileW * 0.44 * grow, this.iso.tileH * 0.44 * grow, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.strokeStyle = `rgba(245, 158, 11, ${pulse})`;
        this.ctx.lineWidth = 2.4;
        this.ctx.beginPath();
        this.ctx.ellipse(sc.x, sc.y + 1, this.iso.tileW * 0.37 * grow, this.iso.tileH * 0.37 * grow, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.restore();
      }
      this.ctx.save();
      this.ctx.strokeStyle = u.team === 'player' ? 'rgba(14, 116, 144, 0.72)' : 'rgba(185, 28, 28, 0.72)';
      this.ctx.lineWidth = 2.2;
      this.ctx.beginPath();
      this.ctx.ellipse(sc.x, sc.y + 1, this.iso.tileW * 0.3, this.iso.tileH * 0.3, 0, 0, Math.PI * 2);
      this.ctx.stroke();
      this.ctx.restore();
    }

    // Highlighted unit ring (timeline <-> board hover link)
    if (data.highlightedUnitId) {
      const hu = state.units.find((u) => u.id === data.highlightedUnitId && u.alive);
      if (hu) {
        const vp = data.unitVisualPos.get(hu.id) ?? hu.pos;
        const sc = gridToScreen(vp, this.iso);
        this.ctx.save();
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 4;
        this.ctx.beginPath();
        this.ctx.ellipse(sc.x, sc.y, this.iso.tileW * 0.4, this.iso.tileH * 0.4, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.strokeStyle = '#06b6d4';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.ellipse(sc.x, sc.y, this.iso.tileW * 0.44, this.iso.tileH * 0.44, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.restore();
      }
    }

    const activeUnit = state.units.find((u) => u.id === data.activeUnitId && u.alive);
    if (activeUnit) {
      const vp = data.unitVisualPos.get(activeUnit.id) ?? activeUnit.pos;
      const sc = gridToScreen(vp, this.iso);
      const pulse = 0.72 + Math.sin(data.time * 5) * 0.24;
      this.ctx.save();
      this.ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      this.ctx.lineWidth = 3.5;
      this.ctx.beginPath();
      this.ctx.ellipse(sc.x, sc.y, this.iso.tileW * 0.35, this.iso.tileH * 0.35, 0, 0, Math.PI * 2);
      this.ctx.stroke();
      this.ctx.restore();
    }

    const drawables: { depth: number; draw: () => void }[] = [];

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        if (state.tiles[y][x] === 'wall') {
          drawables.push({
            depth: x + y,
            draw: () => this.drawObstacleProp(x, y, false, state.isBossRoom),
          });
        }
      }
    }

    // Corner braziers in outpost / shaman / boss rooms
    if (state.roomIndex >= 2) {
      const purple = state.roomIndex === 3;
      for (const bp of [
        { x: 0, y: 0 },
        { x: state.width - 1, y: 0 },
      ]) {
        if (state.tiles[bp.y][bp.x] === 'floor') {
          drawables.push({
            depth: bp.x + bp.y - 0.1,
            draw: () => this.drawBrazier(bp.x, bp.y, data.time, purple),
          });
        }
      }
    }

    for (const u of state.units) {
      if (!u.alive) continue;
      const vp = data.unitVisualPos.get(u.id) ?? u.pos;
      const sc = gridToScreen(vp, this.iso);
      const flashing = (data.unitFlash.get(u.id) ?? 0) > 0;
      const isSelectedPrep = state.phase === 'prep' && data.selectedPrepHeroId === u.id;
      const anim = data.unitAnims.get(u.id) ?? createDefaultAnim(u.team === 'player' ? 1 : -1);
      drawables.push({
        depth: vp.x + vp.y + 0.01,
        draw: () => this.drawCombatUnit(u, sc.x, sc.y, data.time, flashing, isSelectedPrep, anim),
      });
    }

    for (const dy of data.dyingUnits) {
      const sc = gridToScreen(dy.pos, this.iso);
      const anim = { ...createDefaultAnim(dy.facing), deathProgress: dy.progress };
      drawables.push({
        depth: dy.pos.x + dy.pos.y,
        draw: () => this.drawCombatUnit(dy.unit, sc.x, sc.y, data.time, dy.progress < 0.25, false, anim),
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    for (const vfx of data.vfxList) {
      this.drawVfx(vfx);
    }
    for (const p of data.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      this.ctx.save();
      this.ctx.globalAlpha = a;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }

    if (hoverPathBadge) {
      this.drawLabel(hoverPathBadge.x, hoverPathBadge.y, hoverPathBadge.text, hoverPathBadge.fg, hoverPathBadge.bg);
    }

    // Push/Pull landing arrows & wall-slam damage badges + spell hover preview pills
    if (data.spellPreviews && data.spellPreviews.length > 0) {
      const s = this.iso.tileW / 56;
      for (const prev of data.spellPreviews) {
        if (prev.push) {
          const fromSc = gridToScreen(prev.push.from, this.iso);
          const toSc = gridToScreen(prev.push.to, this.iso);
          const moved = !samePos(prev.push.from, prev.push.to);
          if (moved) {
            const ctx = this.ctx;
            ctx.save();
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(fromSc.x, fromSc.y - 6);
            ctx.lineTo(toSc.x, toSc.y - 6);
            ctx.stroke();
            const ang = Math.atan2(toSc.y - fromSc.y, toSc.x - fromSc.x);
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.moveTo(toSc.x, toSc.y - 6);
            ctx.lineTo(toSc.x - Math.cos(ang - 0.5) * 11, toSc.y - 6 - Math.sin(ang - 0.5) * 11);
            ctx.lineTo(toSc.x - Math.cos(ang + 0.5) * 11, toSc.y - 6 - Math.sin(ang + 0.5) * 11);
            ctx.closePath();
            ctx.fill();
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(toSc.x, toSc.y, this.iso.tileW * 0.28, this.iso.tileH * 0.28, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          if (prev.push.collided && prev.push.collisionDamage > 0) {
            this.drawLabel(toSc.x, toSc.y - 34 * s, `💥 +${prev.push.collisionDamage}`, '#2c1408', '#fcd34d');
          }
          if (prev.push.trapName) {
            this.drawLabel(toSc.x, toSc.y - 18 * s, `⚠️ ${prev.push.trapName}`, '#ffffff', '#b45309');
          }
        }
        const sc = gridToScreen(prev.pos, this.iso);
        this.drawLabel(sc.x, sc.y - 68 * s, prev.label, prev.isLethal ? '#ffffff' : '#1e160d', prev.color);
      }
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px sans-serif';
    for (const ft of data.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#1e160d';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawCombatUnit(
    u: CombatUnit,
    x: number,
    y: number,
    time: number,
    flashing: boolean,
    selectedPrep: boolean,
    anim: UnitAnimState,
  ): void {
    const ctx = this.ctx;
    const s = this.iso.tileW / 56;
    if (selectedPrep) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, this.iso.tileW * 0.36, this.iso.tileH * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const vis = {
      hpRatio: u.hp / Math.max(1, u.maxHp),
      shield: u.shield,
      hasBuff: u.buffs.length > 0,
    };
    if (u.isSummon) {
      drawArticulatedSummon(ctx, x, y, s, u.summonKind ?? 'turret', u.color, u.accentColor, time, flashing, anim, vis);
    } else if (u.team === 'player' && u.classId) {
      drawArticulatedHero(ctx, x, y, s, u.classId, u.color, u.accentColor, time, flashing, anim, vis);
    } else {
      drawArticulatedEnemy(ctx, x, y, s, u.enemyKind ?? 'wooling', u.color, u.accentColor, time, flashing, Boolean(u.isBoss), anim, vis);
    }

    if ((anim.deathProgress ?? 0) > 0) return;

    // Subtle geometric status pips beside the ground oval
    if (u.statuses.length > 0) {
      const pipBaseX = x + this.iso.tileW * 0.34;
      const pipBaseY = y - 2;
      u.statuses.slice(0, 4).forEach((st, idx) => {
        const px = pipBaseX + idx * 8.5;
        ctx.save();
        ctx.strokeStyle = '#1e160d';
        ctx.lineWidth = 1.2;
        if (st.kind === 'poison') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(px, pipBaseY, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (st.kind === 'vulnerable') {
          ctx.fillStyle = '#a855f7';
          ctx.beginPath();
          ctx.moveTo(px, pipBaseY - 4.2);
          ctx.lineTo(px + 4, pipBaseY);
          ctx.lineTo(px, pipBaseY + 4.2);
          ctx.lineTo(px - 4, pipBaseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (st.kind === 'ap_drain') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(px - 3.3, pipBaseY - 3.3, 6.6, 6.6);
          ctx.strokeRect(px - 3.3, pipBaseY - 3.3, 6.6, 6.6);
        } else if (st.kind === 'taunt') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(px, pipBaseY, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (st.kind === 'grappled') {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(px - 3.5, pipBaseY - 3.5, 7, 7);
          ctx.strokeRect(px - 3.5, pipBaseY - 3.5, 7, 7);
        } else if (st.kind === 'overclock_explode') {
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(px, pipBaseY - 4.4);
          ctx.lineTo(px + 4.2, pipBaseY);
          ctx.lineTo(px, pipBaseY + 4.4);
          ctx.lineTo(px - 4.2, pipBaseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#06b6d4';
          ctx.beginPath();
          ctx.moveTo(px, pipBaseY - 4);
          ctx.lineTo(px + 3.8, pipBaseY + 3.4);
          ctx.lineTo(px - 3.8, pipBaseY + 3.4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    const barW = (u.isBoss ? 56 : 38) * Math.max(0.8, s);
    const barH = 5;
    const topY = y - (u.isBoss ? 74 : 55) * s;
    ctx.fillStyle = 'rgba(28, 22, 14, 0.85)';
    ctx.fillRect(x - barW / 2 - 1, topY - 1, barW + 2, barH + 2);
    const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = u.team === 'player' ? '#22c55e' : '#ef4444';
    ctx.fillRect(x - barW / 2, topY, barW * ratio, barH);
    if (u.shield > 0) {
      const shRatio = Math.max(0, Math.min(1, u.shield / u.maxHp));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - barW / 2, topY - 4, barW * shRatio, 3);
    }
  }

  private drawVfx(vfx: SpellVfx): void {
    const ctx = this.ctx;
    const progress = 1 - vfx.life / vfx.maxLife;
    const from = gridToScreen(vfx.from, this.iso);
    const to = gridToScreen(vfx.to, this.iso);

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.9);

    if (vfx.kind === 'arrow') {
      const px = from.x + (to.x - from.x) * progress;
      const py = from.y - 24 + (to.y - from.y) * progress - Math.sin(progress * Math.PI) * 26;
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(from.x + (to.x - from.x) * Math.max(0, progress - 0.35), from.y - 24 + (to.y - from.y) * Math.max(0, progress - 0.35));
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = '#6e4f28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.fillStyle = vfx.color;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(5, -4);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
    } else if (vfx.kind === 'beam') {
      const px = from.x + (to.x - from.x) * Math.min(1, progress * 1.4);
      const py = from.y - 24 + (to.y - from.y) * Math.min(1, progress * 1.4);
      ctx.strokeStyle = vfx.color;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y - 24);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y - 24);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (vfx.kind === 'shockwave' || vfx.kind === 'heal' || vfx.kind === 'shield') {
      for (const cell of vfx.area) {
        const p = gridToScreen(cell, this.iso);
        ctx.strokeStyle = vfx.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 2, 10 + progress * 26, 5 + progress * 13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 2, 4 + progress * 16, 2 + progress * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.translate(to.x, to.y - 20);
      ctx.rotate(ang);
      ctx.strokeStyle = vfx.color;
      ctx.lineWidth = 6 * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, 12 + progress * 20, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + progress * 20, -0.8, 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHatchedBlockedDiamond(cx: number, cy: number): void {
    const ctx = this.ctx;
    const hw = this.iso.tileW / 2;
    const hh = this.iso.tileH / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(153, 27, 27, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(127, 29, 29, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.clip();
    ctx.strokeStyle = 'rgba(127, 29, 29, 0.38)';
    ctx.lineWidth = 1.2;
    for (let i = -hw; i <= hw; i += 8) {
      ctx.beginPath();
      ctx.moveTo(cx + i - 10, cy - hh);
      ctx.lineTo(cx + i + 10, cy + hh);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLabel(x: number, y: number, text: string, fg: string, bg: string): void {
    const ctx = this.ctx;
    ctx.font = 'bold 11px sans-serif';
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#6e5534';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 9, w, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}
