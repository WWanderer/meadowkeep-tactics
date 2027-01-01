/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { Application, BlurFilter, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { getPathMoveCost } from '../engine/grid.ts';
import { gridToScreen, samePos, type IsoConfig } from '../engine/iso.ts';
import type { CombatState, GridPos, HubMap, ObstacleVisualKind, TileSurfaceId, TileType } from '../types.ts';
import { buildSurroundingEnvironment } from './pixiEnvironment.ts';
import {
  drawForgeAnvil,
  drawForgeExterior,
  drawForgeFloorGrate,
  drawForgeInteriorWalls,
  drawForgePerimeterProp,
  drawForgeSmelter,
  drawMarketStallBack,
  drawMarketStallFront,
  type ForgePropKind,
} from './pixiLandmarks.ts';
import {
  createObstacleCanvas,
  createSurfaceTileCanvas,
  drawSurfaceTransitionDecals,
  tileVariantAt,
  type TileVariant,
} from './pixiTilesets.ts';
import {
  drawGroundZones,
  drawPushArrows,
  drawScreenParticles,
  drawTacticalOverlays,
  drawUnitHudAndStatuses,
  drawUnitRings,
  drawSpellVfx,
  LabelPool,
} from './pixiOverlays.ts';
import {
  createGlowCanvas,
  createIsoPillarCanvas,
  createIsoTileCanvas,
  pickTheme,
  SpriteTextureCache,
  type IsoTileKind,
  type RendererTheme,
} from './pixiTheme.ts';
import type { RenderContextData } from './renderTypes.ts';
import { HumanoidRig } from './humanoidRig.ts';
import { destroyAllRigSkins, getRigSkin } from './rigSkins.ts';
import { createDefaultAnim } from './sprites.ts';

interface ObstacleNode {
  pos: GridPos;
  variant: ObstacleVisualKind;
  isTall: boolean;
  tallNode: Sprite | null;
  flatNode: Sprite;
}

interface AmbientEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: number;
}

function hexNum(css: string): number {
  return Number.parseInt(css.replace('#', ''), 16);
}

function diamond(cx: number, cy: number, hw: number, hh: number): number[] {
  return [cx, cy - hh, cx + hw, cy, cx, cy + hh, cx - hw, cy];
}

function isOccludedByObstacle(obs: ObstacleNode, target: GridPos): boolean {
  if (!obs.isTall) return false;
  const dx = obs.pos.x - Math.round(target.x);
  const dy = obs.pos.y - Math.round(target.y);
  if (dx === 0 && dy === 0) return true;
  const maxReach = obs.variant === 'tree_round' ? 3 : 2;
  const spread = obs.variant === 'tree_round' ? 2 : 1;
  return dx >= 0 && dy >= 0 && dx <= maxReach && dy <= maxReach && Math.abs(dx - dy) <= spread;
}

function destroyDisplayTree(node: Container): void {
  for (const child of node.removeChildren()) {
    destroyDisplayTree(child);
  }
  if (node instanceof Graphics) {
    node.destroy({ context: true });
  } else {
    node.destroy();
  }
}

export class PixiRenderer {
  private canvas: HTMLCanvasElement;
  private app: Application | null = null;
  private ready = false;
  private width = 1024;
  private height = 768;
  public zoom = 1.5;
  public panX = 0;
  public panY = 0;
  public iso: IsoConfig = { originX: 512, originY: 160, tileW: 56, tileH: 28 };
  public tacticalMode = false;
  public creatureMode = false;

  private world = new Container();
  private envLayer = new Container();
  private groundLayer = new Container();
  private floorDecalGfx = new Graphics();
  private waterGfx = new Graphics();
  private gridGfx = new Graphics();
  private zoneLayer = new Container();
  private zoneGfx = new Graphics();
  private entityLayer = new Container();
  private entityHudGfx = new Graphics();
  private xrayLayer = new Container();
  private fxLayer = new Container();
  private vfxGfx = new Graphics();
  private emberGfx = new Graphics();
  private lightLayer = new Container();
  private screenFxLayer = new Container();
  private screenParticleGfx = new Graphics();
  private labelLayer = new Container();
  private labels: LabelPool;

  private spriteCache = new SpriteTextureCache();
  private rigPool = new Map<string, HumanoidRig>();
  private hubRig: HumanoidRig | null = null;
  private staticTextures: Texture[] = [];
  private frameGfxPool: Graphics[] = [];
  private frameGfxUsed = 0;
  private frameSprites: Sprite[] = [];
  private glowTex: Texture | null = null;
  private pillars: ObstacleNode[] = [];
  private cutawayWallGfx: Graphics | null = null;
  private lightPositions: Array<{ pos: GridPos; color: number; scale: number; isPortal?: boolean }> = [];
  private lightSprites: Sprite[] = [];
  private spellLightSprite: Sprite | null = null;
  private embers: AmbientEmber[] = [];
  private lastMapKey = '';
  private currentBackdropMode: 'blended' | 'void' = 'blended';
  private currentTheme: RendererTheme = pickTheme('hub', -1);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.labels = new LabelPool(this.labelLayer);
    this.resize();
  }

  public async init(): Promise<void> {
    if (this.app) return;
    const app = new Application();
    await app.init({
      canvas: this.canvas,
      width: this.width,
      height: this.height,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 1.5),
      background: this.currentTheme.bg,
      autoStart: false,
    });
    this.app = app;

    this.lightLayer.blendMode = 'add';
    this.lightLayer.filters = [new BlurFilter({ strength: 10 })];

    this.zoneLayer.addChild(this.zoneGfx);
    this.fxLayer.addChild(this.vfxGfx, this.emberGfx);
    this.world.addChild(
      this.envLayer,
      this.groundLayer,
      this.zoneLayer,
      this.entityLayer,
      this.entityHudGfx,
      this.xrayLayer,
      this.fxLayer,
      this.lightLayer,
    );
    this.screenFxLayer.addChild(this.screenParticleGfx, this.labelLayer);
    app.stage.addChild(this.world, this.screenFxLayer);

    this.glowTex = Texture.from(createGlowCanvas(256));
    this.seedEmbers();
    this.ready = true;
  }

  public setZoom(nextZoom: number): number {
    this.zoom = Math.max(0.6, Math.min(2.4, Number(nextZoom.toFixed(2))));
    return this.zoom;
  }

  public resetCamera(): void {
    this.zoom = 1.5;
    this.panX = 0;
    this.panY = 0;
  }

  public toggleTacticalMode(): boolean {
    this.tacticalMode = !this.tacticalMode;
    return this.tacticalMode;
  }

  public toggleCreatureMode(): boolean {
    this.creatureMode = !this.creatureMode;
    return this.creatureMode;
  }

  public resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    if (this.app && this.ready) {
      this.app.renderer.resize(this.width, this.height);
    }
  }

  public updateIsoLayout(gridW: number, gridH: number, shakeX = 0, shakeY = 0): void {
    const availW = Math.max(320, this.width - 120);
    const availH = Math.max(240, this.height - 260);
    const span = (gridW + gridH) / 2;
    const maxBase = span <= 9 ? 76 : 64;
    const baseTileW = Math.max(24, Math.min(maxBase, Math.floor(Math.min(availW / span, (availH / span) * 2))));
    const tileW = Math.round(baseTileW * this.zoom);
    const tileH = Math.round(tileW / 2);
    const totalH = (gridW + gridH) * (tileH / 2);
    this.iso = {
      originX: this.width / 2 + ((gridH - gridW) * tileW) / 4 + this.panX + shakeX,
      originY: Math.max(76, (this.height - totalH) / 2 - 22) + this.panY + shakeY,
      tileW,
      tileH,
    };
  }

  private emitFloatingTexts(floatingTexts: RenderContextData['floatingTexts']): void {
    for (const ft of floatingTexts) {
      if ((ft.delay ?? 0) > 0) continue;
      const elapsed = Math.max(0, ft.maxLife - ft.life);
      let scale = 1;
      if (elapsed < 0.14) {
        const peak = ft.isCrit ? 1.32 : 1.16;
        const p = elapsed / 0.14;
        scale = p < 0.5 ? 0.7 + (peak - 0.7) * (p / 0.5) : peak - (peak - 1) * ((p - 0.5) / 0.5);
      }
      const fadeDur = Math.max(0.01, ft.maxLife - ft.holdTime);
      const alpha = elapsed <= ft.holdTime ? 1 : Math.max(0, Math.min(1, ft.life / fadeDur));
      this.labels.addFloatingText({
        x: ft.x, y: ft.y, text: ft.text, color: ft.color,
        alpha, fontSize: ft.fontSize, scale, badgeBg: ft.badgeBg, badgeBorder: ft.badgeBorder,
      });
    }
  }

  private resolveMapKey(data: RenderContextData, gridW: number, gridH: number): { mapKey: string; theme: RendererTheme } {
    const isHub = data.mode === 'hub';
    const roomIdx = !isHub && data.combat ? data.combat.roomIndex : -1;
    const dungeonId = isHub ? undefined : data.combat?.dungeonId;
    const hubMapId = isHub ? data.hubMap?.id : undefined;
    const theme = pickTheme(data.mode, roomIdx, dungeonId, hubMapId);
    const mapId = isHub
      ? (data.hubMap?.id ?? 'hub')
      : `c:${data.combat?.isTraining ? 'training' : ''}:${dungeonId ?? ''}:${data.combat?.archetype ?? ''}:${roomIdx}:${data.combat?.isBossRoom ? 1 : 0}`;
    return { mapKey: `${mapId}:${gridW}x${gridH}:${this.iso.tileW}`, theme };
  }

  private refreshMapIfNeeded(data: RenderContextData, isHub: boolean, gridW: number, gridH: number, localIso: IsoConfig): void {
    if (!this.app) return;
    const { mapKey, theme } = this.resolveMapKey(data, gridW, gridH);
    if (mapKey === this.lastMapKey) return;
    this.currentTheme = theme;
    this.app.renderer.background.color = theme.bgHex;
    const tiles = isHub ? data.hubMap?.tiles : data.combat?.tiles;
    if (!tiles) return;
    this.rebuildStaticScene(data, tiles, localIso, theme);
    this.lastMapKey = mapKey;
  }

  public render(data: RenderContextData): void {
    if (!this.app || !this.ready) return;
    const isHub = data.mode === 'hub';
    const gridW = isHub ? (data.hubMap?.width ?? 12) : (data.combat?.width ?? 14);
    const gridH = isHub ? (data.hubMap?.height ?? 12) : (data.combat?.height ?? 14);
    this.updateIsoLayout(gridW, gridH, data.shakeX ?? 0, data.shakeY ?? 0);

    const localIso: IsoConfig = { originX: 0, originY: 0, tileW: this.iso.tileW, tileH: this.iso.tileH };
    this.world.position.set(this.iso.originX, this.iso.originY);
    this.refreshMapIfNeeded(data, isHub, gridW, gridH, localIso);

    this.labels.beginFrame();
    this.envLayer.alpha = this.tacticalMode ? 0.45 : 1.0;
    this.floorDecalGfx.visible = !this.tacticalMode;
    this.zoneGfx.clear();
    this.entityHudGfx.clear();
    this.vfxGfx.clear();
    this.screenParticleGfx.clear();
    this.clearFrameObjects();

    this.updateWaterAndLights(data, localIso, this.currentTheme);
    this.updateEmbers(data.time, this.currentTheme);

    if (isHub && data.hubMap) this.renderHubDynamic(data, data.hubMap, localIso);
    else if (!isHub && data.combat) this.renderCombatDynamic(data, data.combat, localIso);

    drawScreenParticles(this.screenParticleGfx, data.particles);
    this.emitFloatingTexts(data.floatingTexts);
    this.labels.endFrame();
    this.app.renderer.render(this.app.stage);
  }

  public destroy(): void {
    this.clearFrameObjects();
    for (const g of this.frameGfxPool) g.destroy({ context: true });
    this.frameGfxPool = [];
    for (const p of this.pillars) {
      p.tallNode?.destroy();
      p.flatNode.destroy();
    }
    this.pillars = [];
    this.envLayer.removeChildren().forEach((c) => destroyDisplayTree(c));
    this.groundLayer.removeChildren().forEach((c) => {
      if (c !== this.floorDecalGfx && c !== this.waterGfx && c !== this.gridGfx) destroyDisplayTree(c);
    });
    this.lightLayer.removeChildren().forEach((c) => c.destroy());
    this.clearStaticTextures();
    this.spriteCache.destroy();
    for (const rig of this.rigPool.values()) rig.destroy({ children: true });
    this.rigPool.clear();
    if (this.hubRig) {
      this.hubRig.destroy({ children: true });
      this.hubRig = null;
    }
    destroyAllRigSkins();
    this.labels.destroy();
    this.glowTex?.destroy(true);
    this.glowTex = null;
    if (this.app) {
      this.app.destroy({ removeView: false });
      this.app = null;
    }
    this.ready = false;
  }

  private acquireFrameGfx(): Graphics {
    if (this.frameGfxUsed >= this.frameGfxPool.length) {
      this.frameGfxPool.push(new Graphics());
    }
    const g = this.frameGfxPool[this.frameGfxUsed++];
    g.clear();
    g.alpha = 1;
    g.position.set(0, 0);
    return g;
  }

  private trackFrameSprite(sp: Sprite): Sprite {
    this.frameSprites.push(sp);
    return sp;
  }

  private clearFrameObjects(): void {
    this.entityLayer.removeChildren();
    this.xrayLayer.removeChildren();
    for (const sp of this.frameSprites) sp.destroy();
    this.frameSprites.length = 0;
    this.frameGfxUsed = 0;
  }

  private clearStaticTextures(): void {
    for (const t of this.staticTextures) t.destroy(true);
    this.staticTextures = [];
  }

  private buildVoidAbyssPit(skirtGfx: Graphics, tiles: TileType[][], x: number, y: number, w: number, h: number, c: { x: number; y: number }, hw: number, hh: number, theme: RendererTheme): void {
    let nonVoid = 0;
    if (y > 0 && tiles[y - 1][x] !== 'void') nonVoid++;
    if (y < h - 1 && tiles[y + 1][x] !== 'void') nonVoid++;
    if (x > 0 && tiles[y][x - 1] !== 'void') nonVoid++;
    if (x < w - 1 && tiles[y][x + 1] !== 'void') nonVoid++;
    if (nonVoid < 2) return;
    const lipH = Math.round(hh * 0.34);
    const [tx, ty, rx, ry, , , lx, ly] = diamond(c.x, c.y, hw, hh);
    skirtGfx.poly([tx, ty, rx, ry, rx, ry + lipH, tx, ty + lipH]).fill({ color: 0x1b1524 });
    skirtGfx.poly([tx, ty, lx, ly, lx, ly + lipH, tx, ty + lipH]).fill({ color: 0x110d18 });
    skirtGfx.poly(diamond(c.x, c.y + lipH, hw, hh)).fill({ color: 0x09070f }).stroke({ color: theme.propAccent, alpha: 0.28, width: 1.2 });
  }

  private resolveTileTexture(
    type: TileType,
    x: number,
    y: number,
    texMap: Map<IsoTileKind, Texture>,
    hubMap: HubMap | undefined,
    defaultSurface: TileSurfaceId,
    getSurfaceTex: (surface: TileSurfaceId, parity: 0 | 1, variant: TileVariant) => Texture,
  ): Texture | undefined {
    if (type === 'hazard' || type === 'mud' || type === 'exit' || type === 'portal') return texMap.get(type);
    if (hubMap && (hubMap.surfaceMap || hubMap.defaultSurface)) {
      const surface = hubMap.surfaceMap?.[y]?.[x] ?? defaultSurface;
      const parity: 0 | 1 = ((x + y) & 1) === 0 ? 0 : 1;
      return getSurfaceTex(surface, parity, tileVariantAt(x, y));
    }
    const isPath = hubMap && ((y === 5 || y === 6) && x >= 1 && x <= 10);
    const kind: IsoTileKind = isPath
      ? ((x + y) % 2 === 0 ? 'pathA' : 'pathB')
      : ((x + y) % 2 === 0 ? 'stoneA' : 'stoneB');
    return texMap.get(kind);
  }

  private populateSceneLights(data: RenderContextData, tiles: TileType[][], w: number, iso: IsoConfig, theme: RendererTheme, hubMap?: HubMap): void {
    if (hubMap) {
      if (hubMap.id === 'town_square') {
        this.lightPositions.push({ pos: { x: 2, y: 2 }, color: theme.torchColor, scale: 2.2 }, { pos: { x: 10, y: 2 }, color: theme.torchColor, scale: 1.9 });
      } else if (hubMap.id === 'forge') {
        this.lightPositions.push({ pos: { x: 1, y: 1 }, color: theme.torchColor, scale: 3.2 }, { pos: { x: 3.5, y: 3.5 }, color: 0xffb347, scale: 2.8 });
      } else {
        for (const p of [{ x: 1, y: 4 }, { x: 8, y: 4 }]) this.lightPositions.push({ pos: p, color: theme.torchColor, scale: 2.5 });
      }
      if (hubMap.portal) this.lightPositions.push({ pos: hubMap.portal.pos, color: theme.portalGlow, scale: 2.4, isPortal: true });
    } else if (data.combat && data.combat.roomIndex >= 2) {
      for (const p of [{ x: 0, y: 0 }, { x: w - 1, y: 0 }]) {
        if (tiles[p.y]?.[p.x] === 'floor') this.lightPositions.push({ pos: p, color: theme.torchColor, scale: 2.6 });
      }
    }
    if (!this.glowTex) return;
    for (const lp of this.lightPositions) {
      const sp = new Sprite(this.glowTex);
      const c = gridToScreen(lp.pos, iso);
      sp.anchor.set(0.5);
      sp.position.set(c.x, c.y - 24);
      sp.tint = lp.color;
      sp.scale.set((iso.tileW * lp.scale) / 256);
      sp.alpha = 0.44;
      this.lightLayer.addChild(sp);
      this.lightSprites.push(sp);
    }
    this.spellLightSprite = new Sprite(this.glowTex);
    this.spellLightSprite.anchor.set(0.5);
    this.spellLightSprite.alpha = 0;
    this.lightLayer.addChild(this.spellLightSprite);
  }

  private buildScenePillars(tiles: TileType[][], w: number, h: number, iso: IsoConfig, theme: RendererTheme, hubMap?: HubMap): void {
    const pillW = iso.tileW * 0.88;
    const pillTileH = iso.tileH * 0.88;
    const pillH = Math.round(iso.tileW * 0.88);
    const flatH = Math.round(iso.tileW * 0.16);
    const tallTex = Texture.from(createIsoPillarCanvas(theme, pillW, pillTileH, pillH));
    const flatTex = Texture.from(createIsoPillarCanvas(theme, pillW, pillTileH, flatH));
    this.staticTextures.push(tallTex, flatTex);

    const obsSpecCache = new Map<string, { tex: Texture; w: number; h: number; anchorY: number; isTall: boolean }>();
    const getObsSpec = (kind: 'tree_round' | 'tree_tall' | 'rock_cluster') => {
      const existing = obsSpecCache.get(kind);
      if (existing) return existing;
      const spec = createObstacleCanvas(theme, kind, iso.tileW, iso.tileH);
      const tex = Texture.from(spec.canvas);
      this.staticTextures.push(tex);
      const entry = { tex, w: spec.logicalW, h: spec.logicalH, anchorY: spec.anchorY, isTall: spec.isTall };
      obsSpecCache.set(kind, entry);
      return entry;
    };
    const tallLogH = pillTileH + pillH + 2;
    const flatLogH = pillTileH + flatH + 2;
    const tallAnchorY = (tallLogH - pillTileH / 2 - 1) / tallLogH;
    const flatAnchorY = (flatLogH - pillTileH / 2 - 1) / flatLogH;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (tiles[y][x] !== 'wall') continue;
        const c = gridToScreen({ x, y }, iso);
        const variant: ObstacleVisualKind = hubMap?.obstacleVariants?.[`${x},${y}`] ?? 'pillar';
        let tallNode: Sprite | null = null;
        let isTall = false;
        if (variant === 'pillar') {
          tallNode = new Sprite(tallTex);
          tallNode.anchor.set(0.5, tallAnchorY);
          tallNode.position.set(c.x, c.y);
          tallNode.width = pillW + 2;
          tallNode.height = tallLogH;
          isTall = true;
        } else if (variant === 'tree_round' || variant === 'tree_tall' || variant === 'rock_cluster') {
          const spec = getObsSpec(variant);
          tallNode = new Sprite(spec.tex);
          tallNode.anchor.set(0.5, spec.anchorY);
          tallNode.position.set(c.x, c.y);
          tallNode.width = spec.w;
          tallNode.height = spec.h;
          isTall = spec.isTall;
        }
        const flatNode = new Sprite(flatTex);
        flatNode.anchor.set(0.5, flatAnchorY);
        flatNode.position.set(c.x, c.y);
        flatNode.width = pillW + 2;
        flatNode.height = flatLogH;
        flatNode.alpha = 0.55;
        this.pillars.push({ pos: { x, y }, variant, isTall, tallNode, flatNode });
      }
    }
  }

  private resetStaticContainers(): void {
    this.envLayer.removeChildren().forEach((c) => destroyDisplayTree(c));
    this.groundLayer.removeChildren().forEach((c) => {
      if (c !== this.floorDecalGfx && c !== this.waterGfx && c !== this.gridGfx) destroyDisplayTree(c);
    });
    this.lightLayer.removeChildren().forEach((c) => c.destroy());
    this.clearStaticTextures();
    for (const p of this.pillars) {
      p.tallNode?.destroy();
      p.flatNode.destroy();
    }
    this.pillars = [];
    this.cutawayWallGfx = null;
    this.lightPositions = [];
    this.lightSprites = [];
  }

  private buildStaticTileLayer(
    tiles: TileType[][],
    iso: IsoConfig,
    theme: RendererTheme,
    hubMap: HubMap | undefined,
    defaultSurface: TileSurfaceId,
  ): { skirtGfx: Graphics; tileSprites: Container } {
    const h = tiles.length;
    const w = tiles[0]?.length ?? 0;
    const hw = iso.tileW / 2;
    const hh = iso.tileH / 2;
    const kinds: IsoTileKind[] = ['stoneA', 'stoneB', 'pathA', 'pathB', 'mud', 'hazard', 'exit', 'portal'];
    const texMap = new Map<IsoTileKind, Texture>();
    for (const k of kinds) {
      const t = Texture.from(createIsoTileCanvas(theme, k, iso.tileW, iso.tileH));
      texMap.set(k, t);
      this.staticTextures.push(t);
    }
    const surfaceTexCache = new Map<string, Texture>();
    const getSurfaceTex = (surface: TileSurfaceId, parity: 0 | 1, variant: TileVariant): Texture => {
      const key = `${surface}:${parity}:${variant}`;
      const existing = surfaceTexCache.get(key);
      if (existing) return existing;
      const tex = Texture.from(createSurfaceTileCanvas(theme, surface, parity, variant, iso.tileW, iso.tileH));
      surfaceTexCache.set(key, tex);
      this.staticTextures.push(tex);
      return tex;
    };

    const skirtGfx = new Graphics();
    const tileSprites = new Container();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        this.buildStaticTileCell(skirtGfx, tileSprites, tiles, x, y, w, h, iso, hw, hh, theme, texMap, hubMap, defaultSurface, getSurfaceTex);
      }
    }
    return { skirtGfx, tileSprites };
  }

  private buildStaticTileCell(
    skirtGfx: Graphics,
    tileSprites: Container,
    tiles: TileType[][],
    x: number,
    y: number,
    w: number,
    h: number,
    iso: IsoConfig,
    hw: number,
    hh: number,
    theme: RendererTheme,
    texMap: Map<IsoTileKind, Texture>,
    hubMap: HubMap | undefined,
    defaultSurface: TileSurfaceId,
    getSurfaceTex: (surface: TileSurfaceId, parity: 0 | 1, variant: TileVariant) => Texture,
  ): void {
    const type = tiles[y][x];
    const c = gridToScreen({ x, y }, iso);
    if (type === 'void') {
      this.buildVoidAbyssPit(skirtGfx, tiles, x, y, w, h, c, hw, hh, theme);
      return;
    }
    if (type === 'wall') skirtGfx.poly(diamond(c.x, c.y + 1, hw * 0.98, hh * 0.98)).fill({ color: 0x000000, alpha: 0.22 });
    if (type === 'water') {
      const lipH = Math.round(hh * 0.24);
      const topPts = diamond(c.x, c.y, hw, hh);
      const [tx, ty, rx, ry, , , lx, ly] = topPts;
      if (tiles[y - 1]?.[x] !== 'water') skirtGfx.poly([tx, ty, rx, ry, rx, ry + lipH, tx, ty + lipH]).fill({ color: 0x0b151c });
      if (tiles[y]?.[x - 1] !== 'water') skirtGfx.poly([tx, ty, lx, ly, lx, ly + lipH, tx, ty + lipH]).fill({ color: 0x071017 });
      skirtGfx.poly(diamond(c.x, c.y + lipH, hw, hh)).fill({ color: hexNum(theme.waterDeep) });
    } else {
      const sp = new Sprite(this.resolveTileTexture(type, x, y, texMap, hubMap, defaultSurface, getSurfaceTex));
      sp.anchor.set(0.5);
      sp.position.set(c.x, c.y);
      sp.width = iso.tileW;
      sp.height = iso.tileH;
      tileSprites.addChild(sp);
    }
    if (type !== 'wall') {
      const gy = c.y + (type === 'water' ? hh * 0.24 : 0);
      this.gridGfx.poly(diamond(c.x, gy, hw - 1.5, hh - 0.75)).stroke({ color: 0xffffff, alpha: 0.085, width: 1, join: 'bevel' });
    }
  }

  private buildStaticBackdrop(
    data: RenderContextData,
    hubMap: HubMap | undefined,
    w: number,
    h: number,
    iso: IsoConfig,
    theme: RendererTheme,
  ): void {
    const backdropMode = hubMap?.backdropMode ?? 'blended';
    this.currentBackdropMode = backdropMode;
    if (backdropMode === 'blended') {
      const envSeed = data.mode === 'hub' ? 9103 : 3001 + (data.combat?.roomIndex ?? 0) * 197 + (data.combat?.dungeonId === 'bramble_bog' ? 701 : 0);
      const excludeRect = hubMap?.id === 'town_square' ? { minX: -4.5, maxX: 3.2, minY: -4.5, maxY: 3.2 } : undefined;
      buildSurroundingEnvironment(this.envLayer, { theme, gridW: w, gridH: h, iso, seed: envSeed, excludeRect, hubMapId: hubMap?.id });
    }
    if (hubMap?.landmarks?.some((l) => l.kind === 'forge_cutaway_walls')) {
      const wallGfx = new Graphics();
      drawForgeInteriorWalls(wallGfx, w, h, iso, theme);
      this.envLayer.addChild(wallGfx);
      this.cutawayWallGfx = wallGfx;
    }
  }

  private rebuildStaticScene(data: RenderContextData, tiles: TileType[][], iso: IsoConfig, theme: RendererTheme): void {
    this.resetStaticContainers();
    const h = tiles.length;
    const w = tiles[0]?.length ?? 0;
    const hubMap = data.mode === 'hub' ? data.hubMap : undefined;
    this.buildStaticBackdrop(data, hubMap, w, h, iso, theme);

    const defaultSurface: TileSurfaceId = hubMap?.defaultSurface ?? (data.mode === 'hub' ? 'grass' : 'cobble');
    this.floorDecalGfx.clear();
    this.gridGfx.clear();
    const { skirtGfx, tileSprites } = this.buildStaticTileLayer(tiles, iso, theme, hubMap, defaultSurface);
    if (hubMap && (hubMap.surfaceMap || hubMap.defaultSurface === 'grass')) {
      drawSurfaceTransitionDecals(this.floorDecalGfx, tiles, hubMap.surfaceMap, defaultSurface, theme, iso);
    }
    if (hubMap?.id === 'forge') drawForgeFloorGrate(this.floorDecalGfx, iso);
    this.groundLayer.addChild(skirtGfx, tileSprites, this.floorDecalGfx, this.waterGfx, this.gridGfx);
    this.buildScenePillars(tiles, w, h, iso, theme, hubMap);
    this.populateSceneLights(data, tiles, w, iso, theme, hubMap);
  }

  private drawLilyPadsForTile(
    x: number,
    y: number,
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    s: number,
    time: number,
    waterDeep: number,
  ): void {
    const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
    if (hash % 5 < 2) return;
    const padCount = (hash >> 3) % 3 === 0 ? 2 : 1;
    for (let i = 0; i < padCount; i++) {
      const pHash = ((hash >> (i * 5 + 1)) ^ (i * 97)) >>> 0;
      const px = cx + (((pHash % 100) / 100) - 0.5) * hw * 0.68 + Math.sin(time * 1.15 + x * 1.7 + y * 1.3 + i * 2.4) * 1.4 * s;
      const py = cy + ((((pHash >> 7) % 100) / 100) - 0.5) * hh * 0.56 + Math.cos(time * 0.95 + x + y * 1.9 + i * 1.8) * 0.7 * s;
      const prx = (i === 0 ? 7.4 : 5.4) * s;
      const pry = prx * 0.5;
      this.waterGfx.ellipse(px + 0.8 * s, py + 1.2 * s, prx, pry).fill({ color: 0x0b1f29, alpha: 0.28 });
      this.waterGfx.ellipse(px, py, prx, pry).fill({ color: 0x4d8249 }).stroke({ color: 0x1f361f, width: 1.2 * s });
      this.waterGfx.ellipse(px - prx * 0.16, py - pry * 0.16, prx * 0.6, pry * 0.54).fill({ color: 0x7ab068, alpha: 0.78 });
      const notchDir = pHash % 2 === 0 ? 1 : -1;
      this.waterGfx.poly([px, py, px + notchDir * prx * 1.05, py - pry * 0.26, px + notchDir * prx * 0.92, py + pry * 0.36]).fill({ color: waterDeep });
      if (i === 0 && (pHash % 4) === 0) {
        this.waterGfx.circle(px - notchDir * prx * 0.18, py - pry * 0.28, 2.7 * s).fill({ color: 0xfbcfe8 }).stroke({ color: 0x6b2144, width: 0.9 * s });
        this.waterGfx.circle(px - notchDir * prx * 0.18, py - pry * 0.28, 1.15 * s).fill({ color: 0xfef08a });
      }
    }
  }

  private drawWaterLayer(tiles: TileType[][], iso: IsoConfig, theme: RendererTheme, time: number): void {
    const hw = iso.tileW / 2;
    const hh = iso.tileH / 2;
    const shallow = hexNum(theme.waterShallow);
    const waterDeep = hexNum(theme.waterDeep);
    const foam = hexNum(theme.waterFoam);
    const s = iso.tileW / 56;
    const showLilyPads = theme.envStyle === 'meadow' || theme.envStyle === 'forest' || theme.envStyle === 'bog';
    for (let y = 0; y < tiles.length; y++) {
      for (let x = 0; x < tiles[y].length; x++) {
        if (tiles[y][x] !== 'water') continue;
        const c = gridToScreen({ x, y }, iso);
        const cy = c.y + hh * 0.24;
        const wave = Math.sin(time * 2.4 + x * 0.8 + y * 0.6);
        this.waterGfx.poly(diamond(c.x, cy, hw * 0.94, hh * 0.94)).fill({ color: shallow, alpha: 0.28 + wave * 0.08 });
        const rx = Math.sin(time * 1.9 + x + y) * hw * 0.16;
        this.waterGfx.moveTo(c.x - hw * 0.28 + rx, cy - hh * 0.1).lineTo(c.x + hw * 0.18 + rx, cy + hh * 0.06)
          .stroke({ color: foam, alpha: 0.24 + wave * 0.12, width: 1.4 });
        if (showLilyPads) this.drawLilyPadsForTile(x, y, c.x, cy, hw, hh, s, time, waterDeep);
      }
    }
  }

  private updateWaterAndLights(data: RenderContextData, iso: IsoConfig, theme: RendererTheme): void {
    const tiles = data.mode === 'hub' ? data.hubMap?.tiles : data.combat?.tiles;
    this.waterGfx.clear();
    if (tiles) this.drawWaterLayer(tiles, iso, theme, data.time);

    for (let i = 0; i < this.lightSprites.length; i++) {
      const flicker = 0.86 + Math.sin(data.time * 10 + i * 2.4) * 0.14;
      this.lightSprites[i].alpha = (this.lightPositions[i]?.isPortal ? 0.42 : 0.34) * flicker;
    }
    if (this.spellLightSprite) {
      const vfx = data.vfxList[0];
      if (vfx) {
        const sc = gridToScreen(vfx.to, iso);
        const k = Math.max(0, vfx.life / Math.max(0.01, vfx.maxLife));
        this.spellLightSprite.position.set(sc.x, sc.y - 14);
        this.spellLightSprite.tint = Number.parseInt(vfx.color.replace('#', ''), 16) || theme.glyphGlow;
        this.spellLightSprite.scale.set((iso.tileW * 2.8) / 256);
        this.spellLightSprite.alpha = k * 0.85;
      } else {
        this.spellLightSprite.alpha = 0;
      }
    }
  }

  private pushHubLandmarks(data: RenderContextData, map: HubMap, iso: IsoConfig, sortable: Array<{ depth: number; node: Container }>): void {
    if (this.tacticalMode || !map.landmarks) return;
    const hoveredInteractable = data.hoveredInteractableId ?? null;
    const hoverCell = data.hoverCell;
    for (const lm of map.landmarks) {
      if (lm.kind === 'forge_exterior') {
        const isDoorHovered = hoveredInteractable === lm.interactableId;
        const g = this.acquireFrameGfx();
        drawForgeExterior(g, iso, isDoorHovered, data.time);
        sortable.push({ depth: -10, node: g });
        if (isDoorHovered) {
          const dc = gridToScreen({ x: 2.3, y: 1.2 }, iso);
          this.labels.addPill(this.iso.originX + dc.x, this.iso.originY + dc.y - 58 * (iso.tileW / 56), 'Enter Forge', '#2c1808', '#fde68a');
        }
      } else if (lm.kind === 'market_stall') {
        const isStallHovered =
          hoveredInteractable === lm.interactableId ||
          Boolean(hoverCell && map.npcs.some((n) => n.role === 'merchant' && samePos(n.pos, hoverCell)));
        const backG = this.acquireFrameGfx();
        drawMarketStallBack(backG, iso);
        sortable.push({ depth: 11 + 1 + 0.02, node: backG });
        const frontG = this.acquireFrameGfx();
        drawMarketStallFront(frontG, iso, isStallHovered);
        sortable.push({ depth: 11.5, node: frontG });
      } else if (lm.kind === 'forge_smelter') {
        const g = this.acquireFrameGfx();
        drawForgeSmelter(g, iso, data.time);
        sortable.push({ depth: -10, node: g });
        const props: Array<{ kind: ForgePropKind; pos: { x: number; y: number } }> = [
          { kind: 'brazier', pos: { x: 4, y: 0 } },
          { kind: 'ingot_table', pos: { x: 6, y: 0 } },
          { kind: 'weapon_rack', pos: { x: 0, y: 2 } },
          { kind: 'workbench', pos: { x: 0, y: 4 } },
          { kind: 'quench_barrel', pos: { x: 0, y: 6 } },
        ];
        for (const pr of props) {
          const pg = this.acquireFrameGfx();
          drawForgePerimeterProp(pg, pr.kind, pr.pos, iso, data.time);
          sortable.push({ depth: pr.pos.x + pr.pos.y, node: pg });
        }
      }
    }
  }

  private pushHubNpcs(data: RenderContextData, map: HubMap, iso: IsoConfig, unitScale: number, sortable: Array<{ depth: number; node: Container }>): void {
    const quests = data.quests ?? [];
    for (const npc of map.npcs) {
      const sc = gridToScreen(npc.pos, iso);
      const isAnvilHovered = npc.role === 'anvil' && Boolean(data.hoverCell && samePos(npc.pos, data.hoverCell));
      if (npc.role === 'anvil') {
        const g = this.acquireFrameGfx();
        drawForgeAnvil(g, npc.pos, iso, isAnvilHovered);
        sortable.push({ depth: npc.pos.x + npc.pos.y + 0.05, node: g });
        if (isAnvilHovered) {
          this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 46 * (iso.tileW / 56), npc.name, '#2c1808', '#fde68a');
        }
        continue;
      }
      const sp = this.trackFrameSprite(new Sprite(this.spriteCache.getNpcTexture(npc, false)));
      sp.anchor.set(0.5, 0.84);
      sp.position.set(sc.x, sc.y + Math.sin(data.time * 2.5 + npc.pos.x) * 1.5);
      sp.scale.set(unitScale);
      sortable.push({ depth: npc.pos.x + npc.pos.y + 0.05, node: sp });
      const labelLift = npc.hideBuiltInStall ? 76 : npc.role === 'merchant' ? 66 : 54;
      this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - labelLift * (iso.tileW / 56), npc.name, '#2c2419', '#fffdf6');
      if (npc.role === 'quest' && quests.some((q) => (q.completed && !q.turnedIn) || (!q.accepted && !q.turnedIn))) {
        const hasTurnIn = quests.some((q) => q.completed && !q.turnedIn);
        this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 72 * (iso.tileW / 56), hasTurnIn ? '?' : '!', '#2c2419', hasTurnIn ? '#f1c40f' : '#e67e22');
      }
    }
  }

  private pushHubPlayer(
    data: RenderContextData,
    pPos: { x: number; y: number },
    iso: IsoConfig,
    unitScale: number,
    sortable: Array<{ depth: number; node: Container }>,
  ): void {
    const pAnim = data.hubPlayerAnim ?? createDefaultAnim('se');
    const pSc = gridToScreen(pPos, iso);
    const berserkerSkin = getRigSkin('berserker');
    if (berserkerSkin) {
      if (!this.hubRig) this.hubRig = new HumanoidRig(berserkerSkin, 0);
      this.hubRig.update(pAnim, data.time, false);
      this.hubRig.position.set(pSc.x, pSc.y);
      this.hubRig.scale.set(unitScale * 0.78);
      sortable.push({ depth: pPos.x + pPos.y + 0.06, node: this.hubRig });
      return;
    }
    const pSp = this.trackFrameSprite(new Sprite(this.spriteCache.getHeroTexture('berserker', '#dc2626', '#fecaca', pAnim.facing)));
    pSp.anchor.set(0.5, 0.84);
    pSp.position.set(pSc.x, pSc.y + (pAnim.moving ? -Math.abs(Math.sin(pAnim.walkPhase * 2)) * 3 : Math.sin(data.time * 3) * 1.5));
    pSp.scale.set(unitScale);
    sortable.push({ depth: pPos.x + pPos.y + 0.06, node: pSp });
  }

  private renderHubDynamic(data: RenderContextData, map: HubMap, iso: IsoConfig): void {
    const hw = iso.tileW / 2;
    const hh = iso.tileH / 2;
    const pPos = data.hubPlayerVisual ?? data.hubPlayerPos ?? map.spawnPos;
    if (this.cutawayWallGfx) this.cutawayWallGfx.alpha = this.tacticalMode ? 0.35 : 1;

    const hoverCell = data.hoverCell;
    const overAnvil = Boolean(hoverCell && map.npcs.some((n) => n.role === 'anvil' && samePos(n.pos, hoverCell)));
    if (hoverCell && !overAnvil && map.tiles[hoverCell.y]?.[hoverCell.x] && map.tiles[hoverCell.y][hoverCell.x] !== 'wall') {
      const sc = gridToScreen(hoverCell, iso);
      this.zoneGfx.poly(diamond(sc.x, sc.y, hw - 1, hh - 0.5)).fill({ color: 0xffffff, alpha: 0.22 }).stroke({ color: 0xfde68a, alpha: 0.9, width: 2 });
    }

    const sortable: Array<{ depth: number; node: Container }> = [];
    for (const p of this.pillars) {
      if (this.tacticalMode) {
        p.flatNode.alpha = 0.55;
        sortable.push({ depth: p.pos.x + p.pos.y, node: p.flatNode });
        continue;
      }
      if (!p.tallNode) continue;
      const occluded =
        Boolean(hoverCell && isOccludedByObstacle(p, hoverCell)) ||
        isOccludedByObstacle(p, pPos) ||
        map.npcs.some((n) => isOccludedByObstacle(p, n.pos));
      p.tallNode.alpha = occluded ? 0.38 : 1;
      sortable.push({ depth: p.pos.x + p.pos.y, node: p.tallNode });
    }

    this.pushHubLandmarks(data, map, iso, sortable);
    if (map.portal) {
      const sc = gridToScreen(map.portal.pos, iso);
      const bob = Math.sin(data.time * 3) * 3;
      const g = this.acquireFrameGfx();
      g.ellipse(sc.x, sc.y - 20 + bob, 14, 20).fill({ color: 0xc084fc, alpha: 0.72 }).stroke({ color: 0xffffff, alpha: 0.8, width: 2 });
      sortable.push({ depth: map.portal.pos.x + map.portal.pos.y - 0.05, node: g });
      this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 52, map.portal.label, '#4a235a', '#f4ecf7');
    }

    const unitScale = (iso.tileW / 56) * 0.68;
    this.pushHubNpcs(data, map, iso, unitScale, sortable);
    this.pushHubPlayer(data, pPos, iso, unitScale, sortable);
    sortable.sort((a, b) => a.depth - b.depth);
    for (const item of sortable) this.entityLayer.addChild(item.node);
  }

  private fadePillarsOccluding(pos: { x: number; y: number }): void {
    if (this.tacticalMode) return;
    for (const pill of this.pillars) {
      if (pill.tallNode && isOccludedByObstacle(pill, pos)) {
        pill.tallNode.alpha = Math.min(pill.tallNode.alpha, 0.38);
      }
    }
  }

  private pushCombatUnit(
    u: CombatState['units'][number],
    data: RenderContextData,
    iso: IsoConfig,
    unitScale: number,
    activeRigIds: Set<string>,
    sortable: Array<{ depth: number; node: Container }>,
  ): void {
    const vp = data.unitVisualPos.get(u.id) ?? u.pos;
    const sc = gridToScreen(vp, iso);
    const flashing = (data.unitFlash.get(u.id) ?? 0) > 0;
    const anim = data.unitAnims.get(u.id) ?? createDefaultAnim(u.team === 'player' ? 'se' : 'nw');
    const rigSkin = !this.creatureMode && u.team === 'player' && u.classId ? getRigSkin(u.classId) : null;

    if (rigSkin) {
      activeRigIds.add(u.id);
      let rig = this.rigPool.get(u.id);
      if (!rig) {
        rig = new HumanoidRig(rigSkin, (vp.x * 0.37 + vp.y * 0.53) % 1);
        this.rigPool.set(u.id, rig);
      }
      rig.update(anim, data.time, flashing);
      const ux = sc.x + anim.lungeX + anim.recoilX;
      const uy = sc.y + anim.lungeY + anim.recoilY;
      rig.position.set(ux, uy);
      rig.scale.set(unitScale * 0.78);
      rig.alpha = (u.invisibleTurns ?? 0) > 0 ? 0.42 : 1;
      sortable.push({ depth: vp.x + vp.y + 0.05, node: rig });
      drawUnitHudAndStatuses(this.entityHudGfx, u, ux, uy, iso, this.creatureMode);
      this.fadePillarsOccluding(u.pos);
      return;
    }

    const tex = this.spriteCache.getUnitTexture(u, anim.facing, flashing, this.creatureMode);
    const bob = anim.moving ? -Math.abs(Math.sin(anim.walkPhase * 2)) * 3 : Math.sin(data.time * 3.1 + vp.x) * 1.6;
    const ux = sc.x + anim.lungeX + anim.recoilX;
    const uy = sc.y + anim.lungeY + anim.recoilY + bob;
    const drawScale = !this.creatureMode && u.isSummon ? unitScale * 0.78 : unitScale;

    const sp = this.trackFrameSprite(new Sprite(tex));
    sp.anchor.set(0.5, 0.84);
    sp.position.set(ux, uy);
    sp.scale.set(drawScale);
    if ((u.invisibleTurns ?? 0) > 0) sp.alpha = 0.42;
    sortable.push({ depth: vp.x + vp.y + 0.05, node: sp });
    drawUnitHudAndStatuses(this.entityHudGfx, u, ux, uy, iso, this.creatureMode);

    if (!this.tacticalMode && this.pillars.some((pill) => isOccludedByObstacle(pill, u.pos))) {
      const ghost = this.trackFrameSprite(new Sprite(tex));
      ghost.anchor.set(0.5, 0.84);
      ghost.position.set(ux, uy);
      ghost.scale.set(drawScale);
      ghost.alpha = 0.45;
      this.xrayLayer.addChild(ghost);
      this.fadePillarsOccluding(u.pos);
    }
  }

  private pushDyingUnit(
    dy: RenderContextData['dyingUnits'][number],
    time: number,
    iso: IsoConfig,
    unitScale: number,
    activeRigIds: Set<string>,
    sortable: Array<{ depth: number; node: Container }>,
  ): void {
    const sc = gridToScreen(dy.pos, iso);
    const rigSkin = !this.creatureMode && dy.unit.team === 'player' && dy.unit.classId ? getRigSkin(dy.unit.classId) : null;
    if (rigSkin) {
      const dieId = `die:${dy.unit.id}`;
      activeRigIds.add(dieId);
      let rig = this.rigPool.get(dieId);
      if (!rig) {
        rig = new HumanoidRig(rigSkin, 0);
        this.rigPool.set(dieId, rig);
      }
      const dieAnim = createDefaultAnim(dy.facing);
      dieAnim.deathProgress = dy.progress;
      rig.update(dieAnim, time, dy.progress < 0.2);
      rig.position.set(sc.x, sc.y);
      rig.scale.set(unitScale * 0.78 * (1 - dy.progress * 0.15));
      rig.alpha = Math.max(0, 1 - dy.progress);
      sortable.push({ depth: dy.pos.x + dy.pos.y + 0.02, node: rig });
      return;
    }
    const sp = this.trackFrameSprite(new Sprite(this.spriteCache.getUnitTexture(dy.unit, dy.facing, dy.progress < 0.25, this.creatureMode)));
    sp.anchor.set(0.5, 0.84);
    sp.position.set(sc.x, sc.y);
    sp.scale.set(unitScale * (1 - dy.progress * 0.2));
    sp.alpha = Math.max(0, 1 - dy.progress);
    sortable.push({ depth: dy.pos.x + dy.pos.y + 0.02, node: sp });
  }

  private emitCombatPathAndPreviewPills(data: RenderContextData, state: CombatState, iso: IsoConfig): void {
    if (data.hoverPath && data.hoverPath.length > 0 && data.activeUnitId) {
      const endSc = gridToScreen(data.hoverPath[data.hoverPath.length - 1], iso);
      const pathCost = getPathMoveCost(data.hoverPath, state.tiles, state.biomeHazardKind);
      const hasMud = data.hoverPath.some((pt) => state.tiles[pt.y]?.[pt.x] === 'mud');
      const hasBriar = state.biomeHazardKind === 'briar' && data.hoverPath.some((pt) => state.tiles[pt.y]?.[pt.x] === 'hazard');
      const terrainTag = hasMud && hasBriar ? ' (Mud/Briar)' : hasMud ? ' (Mud)' : hasBriar ? ' (Briar)' : '';
      const lock = data.hoverLock;
      const sx = this.iso.originX + endSc.x;
      const sy = this.iso.originY + endSc.y - 22;
      if (lock && (lock.mpTax > 0 || lock.apTax > 0)) {
        this.labels.addPill(sx, sy, `${pathCost + lock.mpTax} MP${terrainTag} · -${lock.apTax} AP`, '#2c1408', '#fde68a');
      } else {
        this.labels.addPill(sx, sy, `${pathCost} MP${terrainTag}`, '#0f4c45', '#ccfbf1');
      }
    }

    const s = iso.tileW / 56;
    for (const prev of data.spellPreviews ?? []) {
      if (prev.push && !samePos(prev.push.from, prev.push.to)) {
        const toSc = gridToScreen(prev.push.to, iso);
        if (prev.push.collided && prev.push.collisionDamage > 0) {
          this.labels.addPill(this.iso.originX + toSc.x, this.iso.originY + toSc.y - 34 * s, `+${prev.push.collisionDamage}`, '#2c1408', '#fcd34d');
        }
        if (prev.push.trapName) {
          this.labels.addPill(this.iso.originX + toSc.x, this.iso.originY + toSc.y - 18 * s, prev.push.trapName, '#ffffff', '#b45309');
        }
      }
      const sc = gridToScreen(prev.pos, iso);
      this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 66 * s, prev.label, prev.isLethal ? '#ffffff' : '#1e160d', prev.color);
    }
  }

  private renderCombatDynamic(data: RenderContextData, state: CombatState, iso: IsoConfig): void {
    drawGroundZones(this.zoneGfx, state, iso, data.time);
    drawTacticalOverlays(this.zoneGfx, data, iso);
    drawUnitRings(this.zoneGfx, state, data, iso);

    const sortable: Array<{ depth: number; node: Container }> = [];
    for (const p of this.pillars) {
      if (this.tacticalMode) {
        p.flatNode.alpha = 0.55;
        sortable.push({ depth: p.pos.x + p.pos.y, node: p.flatNode });
        continue;
      }
      if (!p.tallNode) continue;
      p.tallNode.alpha = data.hoverCell && isOccludedByObstacle(p, data.hoverCell) ? 0.38 : 1;
      sortable.push({ depth: p.pos.x + p.pos.y, node: p.tallNode });
    }

    const activeRigIds = new Set<string>();
    const unitScale = (iso.tileW / 56) * 0.68;
    for (const u of state.units) {
      if (u.alive) this.pushCombatUnit(u, data, iso, unitScale, activeRigIds, sortable);
    }
    for (const dy of data.dyingUnits) {
      this.pushDyingUnit(dy, data.time, iso, unitScale, activeRigIds, sortable);
    }
    for (const [id, rig] of this.rigPool) {
      if (!activeRigIds.has(id)) {
        rig.destroy({ children: true });
        this.rigPool.delete(id);
      }
    }

    sortable.sort((a, b) => a.depth - b.depth);
    for (const item of sortable) this.entityLayer.addChild(item.node);
    drawSpellVfx(this.vfxGfx, data.vfxList, iso);
    if (!data.logCastPreview) {
      drawPushArrows(this.vfxGfx, data.spellPreviews, iso);
      this.emitCombatPathAndPreviewPills(data, state, iso);
    }
  }

  private seedEmbers(): void {
    this.embers = [];
    for (let i = 0; i < 28; i++) {
      this.embers.push({
        x: (Math.random() - 0.5) * 620,
        y: Math.random() * 340,
        vx: (Math.random() - 0.5) * 14,
        vy: -10 - Math.random() * 18,
        life: Math.random() * 4,
        maxLife: 3 + Math.random() * 3,
        color: this.currentTheme.emberColor,
      });
    }
  }

  private updateEmbers(time: number, theme: RendererTheme): void {
    this.emberGfx.clear();
    if (this.currentBackdropMode === 'void') {
      // Localized sparks strictly above the smelter & central floor grate (zero in black void)
      const localIso: IsoConfig = { originX: 0, originY: 0, tileW: this.iso.tileW, tileH: this.iso.tileH };
      const s = this.iso.tileW / 56;
      const sources = [
        gridToScreen({ x: 1, y: 0.8 }, localIso),
        gridToScreen({ x: 3.5, y: 3.5 }, localIso),
      ];
      for (let i = 0; i < 10; i++) {
        const src = sources[i % 2];
        const phase = (time * (0.45 + (i % 3) * 0.14) + i * 0.37) % 1;
        const px = src.x + Math.sin(time * 2.1 + i * 1.9) * (10 + (i % 4) * 3) * s;
        const py = src.y - phase * 38 * s - (i % 2 === 0 ? 18 * s : 2 * s);
        const a = Math.sin(phase * Math.PI) * 0.72;
        this.emberGfx.circle(px, py, (1.4 + (i % 2) * 0.5) * s).fill({ color: theme.emberColor, alpha: a });
      }
      return;
    }
    for (const e of this.embers) {
      const px = e.x + Math.sin(time * 0.6 + e.life) * 26;
      const py = ((e.y + e.vy * time) % 360 + 360) % 360;
      const a = 0.28 + Math.sin(time * 1.8 + e.life * 2) * 0.22;
      this.emberGfx.circle(px, py, 1.8).fill({ color: theme.emberColor, alpha: a });
    }
  }
}
