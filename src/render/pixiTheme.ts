import { Texture } from 'pixi.js';
import type { CombatUnit, DungeonId, HubNpc } from '../types.ts';
import {
  createDefaultAnim,
  drawArticulatedEnemy,
  drawArticulatedHero,
  drawArticulatedSummon,
  drawDetailedNpc,
} from './sprites.ts';

export type EnvStyle = 'meadow' | 'forest' | 'bog' | 'ruins' | 'citadel';

export interface RendererTheme {
  id: string;
  envStyle: EnvStyle;
  bg: string;
  bgHex: number;
  outerGround: number;
  outerPatchA: number;
  outerPatchB: number;
  foliageDark: number;
  foliageMid: number;
  foliageLight: number;
  propAccent: number;
  floorBase: string;
  floorAlt: string;
  pathBase: string;
  pathAlt: string;
  exitBase: string;
  portalBase: string;
  wallTop: string;
  wallSide: string;
  wallSideDark: string;
  mudBase: string;
  mudSpeck: string;
  waterDeep: string;
  waterShallow: string;
  waterFoam: string;
  keyLight: number;
  torchColor: number;
  portalGlow: number;
  glyphGlow: number;
  emberColor: number;
}

const HUB_THEME: RendererTheme = {
  id: 'hub',
  envStyle: 'meadow',
  bg: '#4e6f4a',
  bgHex: 0x4e6f4a,
  outerGround: 0x4e6f4a,
  outerPatchA: 0x5c8052,
  outerPatchB: 0x6f754d,
  foliageDark: 0x2f5434,
  foliageMid: 0x497a47,
  foliageLight: 0x7fae5a,
  propAccent: 0xeab308,
  floorBase: '#63875b',
  floorAlt: '#597b52',
  pathBase: '#9b8d72',
  pathAlt: '#8d7f66',
  exitBase: '#c99c38',
  portalBase: '#7c4d9e',
  wallTop: '#7f8ea3',
  wallSide: '#556173',
  wallSideDark: '#3c4554',
  mudBase: '#5e4c3a',
  mudSpeck: '#7a634b',
  waterDeep: '#245878',
  waterShallow: '#3885ab',
  waterFoam: '#b0e0f5',
  keyLight: 0xe0f2fe,
  torchColor: 0xffb347,
  portalGlow: 0xc084fc,
  glyphGlow: 0x38bdf8,
  emberColor: 0xfef08a,
};

const WOOLING_THEME: RendererTheme = {
  id: 'wooling_hollow',
  envStyle: 'forest',
  bg: '#3f574b',
  bgHex: 0x3f574b,
  outerGround: 0x3f574b,
  outerPatchA: 0x4b6656,
  outerPatchB: 0x575947,
  foliageDark: 0x264236,
  foliageMid: 0x3b634f,
  foliageLight: 0x689162,
  propAccent: 0xc98a4b,
  floorBase: '#526b5d',
  floorAlt: '#4a6154',
  pathBase: '#64736c',
  pathAlt: '#596660',
  exitBase: '#b88c32',
  portalBase: '#6e458c',
  wallTop: '#737f91',
  wallSide: '#4d5766',
  wallSideDark: '#363e4a',
  mudBase: '#544638',
  mudSpeck: '#6e5c4a',
  waterDeep: '#23516e',
  waterShallow: '#35799e',
  waterFoam: '#a5dcf2',
  keyLight: 0xdbeafe,
  torchColor: 0xffa040,
  portalGlow: 0xc084fc,
  glyphGlow: 0x58c4ff,
  emberColor: 0xfde68a,
};

const OUTPOST_THEME: RendererTheme = {
  ...WOOLING_THEME,
  id: 'goblin_outpost',
  envStyle: 'ruins',
  bg: '#59483b',
  bgHex: 0x59483b,
  outerGround: 0x59483b,
  outerPatchA: 0x695545,
  outerPatchB: 0x78624b,
  foliageDark: 0x42362a,
  foliageMid: 0x634d36,
  foliageLight: 0x9c7444,
  propAccent: 0xf59e0b,
  floorBase: '#6e5c4d',
  floorAlt: '#635245',
  wallTop: '#87766a',
  wallSide: '#5e5046',
  wallSideDark: '#423830',
  keyLight: 0xfef3c7,
  torchColor: 0xff8c38,
};

const SHAMAN_THEME: RendererTheme = {
  ...WOOLING_THEME,
  id: 'shaman_hollow',
  envStyle: 'ruins',
  bg: '#433b5c',
  bgHex: 0x433b5c,
  outerGround: 0x433b5c,
  outerPatchA: 0x524870,
  outerPatchB: 0x424d66,
  foliageDark: 0x312a4a,
  foliageMid: 0x4d4075,
  foliageLight: 0x7e64ad,
  propAccent: 0xc084fc,
  floorBase: '#574e75',
  floorAlt: '#4f466b',
  wallTop: '#7d729c',
  wallSide: '#534b6b',
  wallSideDark: '#3b354d',
  torchColor: 0xd8b4fe,
  glyphGlow: 0xc084fc,
  emberColor: 0xe9d5ff,
};

const BOSS_THEME: RendererTheme = {
  ...WOOLING_THEME,
  id: 'boss_throne',
  envStyle: 'citadel',
  bg: '#593b3f',
  bgHex: 0x593b3f,
  outerGround: 0x593b3f,
  outerPatchA: 0x6b474b,
  outerPatchB: 0x7a5042,
  foliageDark: 0x3d272a,
  foliageMid: 0x5c3638,
  foliageLight: 0x9c533c,
  propAccent: 0xfb923c,
  floorBase: '#6e4c50',
  floorAlt: '#634347',
  wallTop: '#8c6b70',
  wallSide: '#5e4448',
  wallSideDark: '#422e31',
  keyLight: 0xfecaca,
  torchColor: 0xff7b45,
  emberColor: 0xfed7aa,
};

const BOG_THEME: RendererTheme = {
  ...WOOLING_THEME,
  id: 'bramble_bog',
  envStyle: 'bog',
  bg: '#385245',
  bgHex: 0x385245,
  outerGround: 0x385245,
  outerPatchA: 0x436350,
  outerPatchB: 0x52543a,
  foliageDark: 0x223d30,
  foliageMid: 0x366148,
  foliageLight: 0x6a9954,
  propAccent: 0xbef264,
  floorBase: '#496654',
  floorAlt: '#415c4b',
  wallTop: '#687d6b',
  wallSide: '#455447',
  wallSideDark: '#303b31',
  mudBase: '#524632',
  mudSpeck: '#705f43',
  waterDeep: '#205248',
  waterShallow: '#317a6c',
  waterFoam: '#9be3c8',
  keyLight: 0xd1fae5,
  torchColor: 0xffa640,
  glyphGlow: 0xc084fc,
  emberColor: 0xd9f99d,
};

export function pickTheme(mode: 'hub' | 'combat', roomIndex: number, dungeonId?: DungeonId): RendererTheme {
  if (mode === 'hub') return HUB_THEME;
  if (dungeonId === 'bramble_bog') return BOG_THEME;
  if (roomIndex === 4) return BOSS_THEME;
  if (roomIndex === 3) return SHAMAN_THEME;
  if (roomIndex === 2) return OUTPOST_THEME;
  return WOOLING_THEME;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export type IsoTileKind = 'stoneA' | 'stoneB' | 'pathA' | 'pathB' | 'mud' | 'exit' | 'portal';

export function createIsoTileCanvas(
  theme: RendererTheme,
  kind: IsoTileKind,
  tileW: number,
  tileH: number,
): HTMLCanvasElement {
  const scale = 2;
  const w = Math.max(2, Math.round(tileW * scale));
  const h = Math.max(2, Math.round(tileH * scale));
  const hw = w / 2;
  const hh = h / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const seed = kind === 'stoneA' ? 1013 : kind === 'stoneB' ? 2029 : kind === 'mud' ? 4099 : 3037;
  const rand = seededRand(seed);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hw, 0);
  ctx.lineTo(w, hh);
  ctx.lineTo(hw, h);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.clip();

  const fillMap: Record<IsoTileKind, string> = {
    stoneA: theme.floorBase,
    stoneB: theme.floorAlt,
    pathA: theme.pathBase,
    pathB: theme.pathAlt,
    mud: theme.mudBase,
    exit: theme.exitBase,
    portal: theme.portalBase,
  };
  ctx.fillStyle = fillMap[kind];
  ctx.fillRect(0, 0, w, h);

  if (kind === 'mud') {
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rand() > 0.45 ? theme.mudSpeck : 'rgba(0,0,0,0.24)';
      ctx.globalAlpha = 0.28 + rand() * 0.35;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, (2 + rand() * 5) * scale, (1 + rand() * 2.5) * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
      const r = (0.7 + rand() * 1.3) * scale;
      ctx.fillRect(rand() * w, rand() * h, r, r * 0.7);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = scale * 1.0;
    ctx.beginPath();
    ctx.moveTo(scale, hh);
    ctx.lineTo(hw, scale);
    ctx.lineTo(w - scale, hh);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = scale;
  ctx.beginPath();
  ctx.moveTo(hw, 0);
  ctx.lineTo(w, hh);
  ctx.lineTo(hw, h);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  return canvas;
}

export function createIsoPillarCanvas(
  theme: RendererTheme,
  tileW: number,
  tileH: number,
  pillH: number,
): HTMLCanvasElement {
  const scale = 2;
  const w = Math.max(4, Math.round(tileW * scale) + 4);
  const h = Math.max(4, Math.round((tileH + pillH) * scale) + 4);
  const hw = (tileW * scale) / 2;
  const hh = (tileH * scale) / 2;
  const ph = pillH * scale;
  const cx = w / 2;
  const topY = 2 + hh;
  const botY = topY + ph;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = theme.wallSide;
  ctx.beginPath();
  ctx.moveTo(cx - hw, topY);
  ctx.lineTo(cx, topY + hh);
  ctx.lineTo(cx, botY + hh);
  ctx.lineTo(cx - hw, botY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.wallSideDark;
  ctx.beginPath();
  ctx.moveTo(cx, topY + hh);
  ctx.lineTo(cx + hw, topY);
  ctx.lineTo(cx + hw, botY);
  ctx.lineTo(cx, botY + hh);
  ctx.closePath();
  ctx.fill();

  if (pillH > 18) {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = scale * 0.8;
    for (let dy = 13 * scale; dy < ph - 2; dy += 13 * scale) {
      ctx.beginPath();
      ctx.moveTo(cx - hw, topY + dy);
      ctx.lineTo(cx, topY + hh + dy);
      ctx.lineTo(cx + hw, topY + dy);
      ctx.stroke();
    }
  }

  ctx.fillStyle = theme.wallTop;
  ctx.beginPath();
  ctx.moveTo(cx, topY - hh);
  ctx.lineTo(cx + hw, topY);
  ctx.lineTo(cx, topY + hh);
  ctx.lineTo(cx - hw, topY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(210, 225, 255, 0.24)';
  ctx.lineWidth = scale * 0.85;
  ctx.stroke();
  return canvas;
}

export function createGlowCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/**
 * Lazily bakes and caches articulated unit/NPC sprites from src/render/sprites.ts
 * so WebGL renders them at high speed without re-rasterizing Canvas2D paths every frame.
 */
export class SpriteTextureCache {
  private cache = new Map<string, Texture>();

  public getUnitTexture(u: CombatUnit, facing: 1 | -1, flashing: boolean): Texture {
    const hasShield = u.shield > 0;
    const hasBuff = u.buffs.length > 0;
    const kind = u.isSummon ? (u.summonKind ?? 'turret') : u.team === 'player' ? (u.classId ?? 'berserker') : (u.enemyKind ?? 'wooling');
    const key = `u:${u.isSummon ? 's' : u.team}:${kind}:${u.color}:${u.accentColor}:${u.isBoss ? 1 : 0}:${facing}:${flashing ? 1 : 0}:${hasShield ? 1 : 0}:${hasBuff ? 1 : 0}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const w = u.isBoss ? 180 : 128;
    const h = u.isBoss ? 220 : 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const anim = createDefaultAnim(facing);
      const vis = { hpRatio: 1, shield: u.shield, hasBuff };
      const scale = u.isBoss ? 1.55 : 1.5;
      if (u.isSummon) {
        drawArticulatedSummon(ctx, w / 2, h * 0.84, scale, kind, u.color, u.accentColor, 0.8, flashing, anim, vis);
      } else if (u.team === 'player' && u.classId) {
        drawArticulatedHero(ctx, w / 2, h * 0.84, scale, kind, u.color, u.accentColor, 0.8, flashing, anim, vis);
      } else {
        drawArticulatedEnemy(ctx, w / 2, h * 0.84, scale, kind, u.color, u.accentColor, 0.8, flashing, Boolean(u.isBoss), anim, vis);
      }
    }
    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }

  public getHeroTexture(classId: string, color: string, accent: string, facing: 1 | -1): Texture {
    const key = `h:${classId}:${color}:${accent}:${facing}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const w = 128;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawArticulatedHero(ctx, w / 2, h * 0.84, 1.5, classId, color, accent, 0.8, false, createDefaultAnim(facing));
    }
    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }

  public getNpcTexture(npc: HubNpc): Texture {
    const key = `n:${npc.id}:${npc.role}:${npc.color}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const w = 128;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawDetailedNpc(ctx, w / 2, h * 0.84, 1.5, npc, 0.5);
    }
    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }

  public destroy(): void {
    for (const tex of this.cache.values()) {
      tex.destroy(true);
    }
    this.cache.clear();
  }
}
