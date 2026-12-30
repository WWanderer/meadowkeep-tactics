/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { Application, BlurFilter, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { getPathMoveCost } from '../engine/grid.ts';
import { gridToScreen, samePos, type IsoConfig } from '../engine/iso.ts';
import type { CombatState, GridPos, HubMap, TileType } from '../types.ts';
import { buildSurroundingEnvironment } from './pixiEnvironment.ts';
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

interface PillarNode {
  pos: GridPos;
  tallNode: Sprite;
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

function isOccludedByPillar(pillar: GridPos, target: GridPos): boolean {
  const dx = pillar.x - Math.round(target.x);
  const dy = pillar.y - Math.round(target.y);
  return dx >= 0 && dy >= 0 && (dx > 0 || dy > 0) && dx <= 2 && dy <= 2 && Math.abs(dx - dy) <= 1;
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
  private glowTex: Texture | null = null;
  private pillars: PillarNode[] = [];
  private lightPositions: Array<{ pos: GridPos; color: number; scale: number; isPortal?: boolean }> = [];
  private lightSprites: Sprite[] = [];
  private spellLightSprite: Sprite | null = null;
  private embers: AmbientEmber[] = [];
  private lastMapKey = '';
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
    const baseTileW = Math.max(24, Math.min(64, Math.floor(Math.min(availW / span, (availH / span) * 2))));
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

  public render(data: RenderContextData): void {
    if (!this.app || !this.ready) return;
    const sx = data.shakeX ?? 0;
    const sy = data.shakeY ?? 0;
    const gridW = data.mode === 'hub' ? (data.hubMap?.width ?? 12) : (data.combat?.width ?? 14);
    const gridH = data.mode === 'hub' ? (data.hubMap?.height ?? 12) : (data.combat?.height ?? 14);
    this.updateIsoLayout(gridW, gridH, sx, sy);

    const localIso: IsoConfig = { originX: 0, originY: 0, tileW: this.iso.tileW, tileH: this.iso.tileH };
    this.world.position.set(this.iso.originX, this.iso.originY);

    const roomIdx = data.mode === 'combat' && data.combat ? data.combat.roomIndex : -1;
    const dungeonId = data.mode === 'combat' ? data.combat?.dungeonId : undefined;
    const theme = pickTheme(data.mode, roomIdx, dungeonId);
    const mapId = data.mode === 'hub'
      ? (data.hubMap?.id ?? 'hub')
      : `c:${data.combat?.isTraining ? 'training' : ''}:${dungeonId ?? ''}:${data.combat?.archetype ?? ''}:${roomIdx}:${data.combat?.isBossRoom ? 1 : 0}`;
    const mapKey = `${mapId}:${gridW}x${gridH}:${this.iso.tileW}`;

    if (mapKey !== this.lastMapKey) {
      this.currentTheme = theme;
      this.app.renderer.background.color = theme.bgHex;
      const tiles = data.mode === 'hub' ? data.hubMap?.tiles : data.combat?.tiles;
      if (tiles) {
        this.rebuildStaticScene(data, tiles, localIso, theme);
        this.lastMapKey = mapKey;
      }
    }

    this.labels.beginFrame();
    this.envLayer.alpha = this.tacticalMode ? 0.55 : 1.0;
    this.zoneGfx.clear();
    this.entityHudGfx.clear();
    this.vfxGfx.clear();
    this.screenParticleGfx.clear();
    this.entityLayer.removeChildren();
    this.xrayLayer.removeChildren();

    this.updateWaterAndLights(data, localIso, theme);
    this.updateEmbers(data.time, theme);

    if (data.mode === 'hub' && data.hubMap) {
      this.renderHubDynamic(data, data.hubMap, localIso);
    } else if (data.mode === 'combat' && data.combat) {
      this.renderCombatDynamic(data, data.combat, localIso);
    }

    drawScreenParticles(this.screenParticleGfx, data.particles);
    for (const ft of data.floatingTexts) {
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
        x: ft.x,
        y: ft.y,
        text: ft.text,
        color: ft.color,
        alpha,
        fontSize: ft.fontSize,
        scale,
        badgeBg: ft.badgeBg,
        badgeBorder: ft.badgeBorder,
      });
    }
    this.labels.endFrame();
    this.app.renderer.render(this.app.stage);
  }

  public destroy(): void {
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

  private clearStaticTextures(): void {
    for (const t of this.staticTextures) t.destroy(true);
    this.staticTextures = [];
  }

  private rebuildStaticScene(data: RenderContextData, tiles: TileType[][], iso: IsoConfig, theme: RendererTheme): void {
    this.envLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.groundLayer.removeChildren().forEach((c) => {
      if (c !== this.waterGfx && c !== this.gridGfx) c.destroy({ children: true });
    });
    this.lightLayer.removeChildren().forEach((c) => c.destroy());
    this.clearStaticTextures();
    this.pillars = [];
    this.lightPositions = [];
    this.lightSprites = [];

    const h = tiles.length;
    const w = tiles[0]?.length ?? 0;
    const hw = iso.tileW / 2;
    const hh = iso.tileH / 2;

    const envSeed = (data.mode === 'hub' ? 9103 : 3001 + (data.combat?.roomIndex ?? 0) * 197 + (data.combat?.dungeonId === 'bramble_bog' ? 701 : 0));
    buildSurroundingEnvironment(this.envLayer, { theme, gridW: w, gridH: h, iso, seed: envSeed });

    const kinds: IsoTileKind[] = ['stoneA', 'stoneB', 'pathA', 'pathB', 'mud', 'hazard', 'exit', 'portal'];
    const texMap = new Map<IsoTileKind, Texture>();
    for (const k of kinds) {
      const t = Texture.from(createIsoTileCanvas(theme, k, iso.tileW, iso.tileH));
      texMap.set(k, t);
      this.staticTextures.push(t);
    }

    const skirtGfx = new Graphics();
    const tileSprites = new Container();
    this.gridGfx.clear();

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const type = tiles[y][x];
        const c = gridToScreen({ x, y }, iso);
        if (type === 'void') {
          // Render interior chasm/fissure voids as unmistakable dark abyss pits
          let nonVoidNeighbors = 0;
          if (y > 0 && tiles[y - 1][x] !== 'void') nonVoidNeighbors++;
          if (y < h - 1 && tiles[y + 1][x] !== 'void') nonVoidNeighbors++;
          if (x > 0 && tiles[y][x - 1] !== 'void') nonVoidNeighbors++;
          if (x < w - 1 && tiles[y][x + 1] !== 'void') nonVoidNeighbors++;
          if (nonVoidNeighbors >= 2) {
            const lipH = Math.round(hh * 0.34);
            const [tx, ty, rx, ry, , , lx, ly] = diamond(c.x, c.y, hw, hh);
            skirtGfx.poly([tx, ty, rx, ry, rx, ry + lipH, tx, ty + lipH]).fill({ color: 0x1b1524 });
            skirtGfx.poly([tx, ty, lx, ly, lx, ly + lipH, tx, ty + lipH]).fill({ color: 0x110d18 });
            skirtGfx
              .poly(diamond(c.x, c.y + lipH, hw, hh))
              .fill({ color: 0x09070f })
              .stroke({ color: theme.propAccent, alpha: 0.28, width: 1.2 });
          }
          continue;
        }

        if (type === 'wall') {
          skirtGfx.poly(diamond(c.x, c.y + 1, hw * 0.98, hh * 0.98)).fill({ color: 0x000000, alpha: 0.38 });
        }

        if (type === 'water') {
          // Recessed water basin lip sitting flush inside the flat terrain
          const lipH = Math.round(hh * 0.24);
          const topPts = diamond(c.x, c.y, hw, hh);
          const [tx, ty, rx, ry, , , lx, ly] = topPts;
          skirtGfx.poly([tx, ty, rx, ry, rx, ry + lipH, tx, ty + lipH]).fill({ color: 0x0b151c });
          skirtGfx.poly([tx, ty, lx, ly, lx, ly + lipH, tx, ty + lipH]).fill({ color: 0x071017 });
          const waterPts = diamond(c.x, c.y + lipH, hw, hh);
          skirtGfx.poly(waterPts).fill({ color: hexNum(theme.waterDeep) });
        } else {
          const isHub = data.mode === 'hub' && data.hubMap;
          const isPlaza = isHub && data.hubMap?.id === 'town_square' && x >= 4 && x <= 7 && y >= 4 && y <= 7;
          const isPath = isHub && (((y === 5 || y === 6) && x >= 1 && x <= 10) || isPlaza);
          const kind: IsoTileKind =
            type === 'hazard' ? 'hazard' : type === 'mud' ? 'mud' : type === 'exit' ? 'exit' : type === 'portal' ? 'portal' : isPath ? ((x + y) % 2 === 0 ? 'pathA' : 'pathB') : (x + y) % 2 === 0 ? 'stoneA' : 'stoneB';
          const sp = new Sprite(texMap.get(kind));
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
    }

    this.groundLayer.addChild(skirtGfx, tileSprites, this.waterGfx, this.gridGfx);

    const pillW = iso.tileW * 0.88;
    const pillTileH = iso.tileH * 0.88;
    const pillH = Math.round(iso.tileW * 0.88);
    const flatH = Math.round(iso.tileW * 0.16);
    const tallTex = Texture.from(createIsoPillarCanvas(theme, pillW, pillTileH, pillH));
    const flatTex = Texture.from(createIsoPillarCanvas(theme, pillW, pillTileH, flatH));
    this.staticTextures.push(tallTex, flatTex);

    const tallLogH = pillTileH + pillH + 2;
    const flatLogH = pillTileH + flatH + 2;
    const tallAnchorY = (tallLogH - pillTileH / 2 - 1) / tallLogH;
    const flatAnchorY = (flatLogH - pillTileH / 2 - 1) / flatLogH;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (tiles[y][x] !== 'wall') continue;
        const c = gridToScreen({ x, y }, iso);
        const tallNode = new Sprite(tallTex);
        tallNode.anchor.set(0.5, tallAnchorY);
        tallNode.position.set(c.x, c.y);
        tallNode.width = pillW + 2;
        tallNode.height = tallLogH;

        const flatNode = new Sprite(flatTex);
        flatNode.anchor.set(0.5, flatAnchorY);
        flatNode.position.set(c.x, c.y);
        flatNode.width = pillW + 2;
        flatNode.height = flatLogH;
        flatNode.alpha = 0.55;
        this.pillars.push({ pos: { x, y }, tallNode, flatNode });
      }
    }

    if (data.mode === 'hub' && data.hubMap) {
      const spots = data.hubMap.id === 'town_square' ? [{ x: 5, y: 4 }, { x: 10, y: 4 }] : [{ x: 1, y: 4 }, { x: 8, y: 4 }];
      for (const p of spots) this.lightPositions.push({ pos: p, color: theme.torchColor, scale: 2.5 });
      if (data.hubMap.portal) this.lightPositions.push({ pos: data.hubMap.portal.pos, color: theme.portalGlow, scale: 2.4, isPortal: true });
    } else if (data.combat && data.combat.roomIndex >= 2) {
      for (const p of [{ x: 0, y: 0 }, { x: w - 1, y: 0 }]) {
        if (tiles[p.y]?.[p.x] === 'floor') this.lightPositions.push({ pos: p, color: theme.torchColor, scale: 2.6 });
      }
    }

    if (this.glowTex) {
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
  }

  private updateWaterAndLights(data: RenderContextData, iso: IsoConfig, theme: RendererTheme): void {
    const tiles = data.mode === 'hub' ? data.hubMap?.tiles : data.combat?.tiles;
    this.waterGfx.clear();
    if (tiles) {
      const hw = iso.tileW / 2;
      const hh = iso.tileH / 2;
      const shallow = hexNum(theme.waterShallow);
      const foam = hexNum(theme.waterFoam);
      for (let y = 0; y < tiles.length; y++) {
        for (let x = 0; x < tiles[y].length; x++) {
          if (tiles[y][x] !== 'water') continue;
          const c = gridToScreen({ x, y }, iso);
          const cy = c.y + hh * 0.24;
          const wave = Math.sin(data.time * 2.4 + x * 0.8 + y * 0.6);
          this.waterGfx.poly(diamond(c.x, cy, hw * 0.94, hh * 0.94)).fill({ color: shallow, alpha: 0.28 + wave * 0.08 });
          const rx = Math.sin(data.time * 1.9 + x + y) * hw * 0.16;
          this.waterGfx.moveTo(c.x - hw * 0.28 + rx, cy - hh * 0.1).lineTo(c.x + hw * 0.18 + rx, cy + hh * 0.06)
            .stroke({ color: foam, alpha: 0.24 + wave * 0.12, width: 1.4 });
        }
      }
    }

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

  private renderHubDynamic(data: RenderContextData, map: HubMap, iso: IsoConfig): void {
    const hw = iso.tileW / 2;
    const hh = iso.tileH / 2;
    if (data.hoverCell && map.tiles[data.hoverCell.y]?.[data.hoverCell.x] && map.tiles[data.hoverCell.y][data.hoverCell.x] !== 'wall') {
      const sc = gridToScreen(data.hoverCell, iso);
      this.zoneGfx.poly(diamond(sc.x, sc.y, hw - 1, hh - 0.5))
        .fill({ color: 0xffffff, alpha: 0.22 })
        .stroke({ color: 0xfde68a, alpha: 0.9, width: 2 });
    }

    const sortable: Array<{ depth: number; node: Container }> = [];
    for (const p of this.pillars) {
      const node = this.tacticalMode ? p.flatNode : p.tallNode;
      node.alpha = this.tacticalMode ? 0.55 : data.hoverCell && isOccludedByPillar(p.pos, data.hoverCell) ? 0.78 : 1;
      sortable.push({ depth: p.pos.x + p.pos.y, node });
    }

    if (map.portal) {
      const sc = gridToScreen(map.portal.pos, iso);
      const bob = Math.sin(data.time * 3) * 3;
      const g = new Graphics();
      g.ellipse(sc.x, sc.y - 20 + bob, 14, 20).fill({ color: 0xc084fc, alpha: 0.72 }).stroke({ color: 0xffffff, alpha: 0.8, width: 2 });
      sortable.push({ depth: map.portal.pos.x + map.portal.pos.y - 0.05, node: g });
      this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 52, map.portal.label, '#4a235a', '#f4ecf7');
    }

    for (const ex of map.exits) {
      if (ex.pos.y === 5) {
        const sc = gridToScreen(ex.pos, iso);
        this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 22, ex.label, '#7d5b00', '#fff4c7');
      }
    }

    const unitScale = (iso.tileW / 56) * 0.68;
    for (const npc of map.npcs) {
      const sc = gridToScreen(npc.pos, iso);
      const sp = new Sprite(this.spriteCache.getNpcTexture(npc));
      sp.anchor.set(0.5, 0.84);
      sp.position.set(sc.x, sc.y + Math.sin(data.time * 2.5 + npc.pos.x) * 1.5);
      sp.scale.set(unitScale);
      sortable.push({ depth: npc.pos.x + npc.pos.y + 0.05, node: sp });
      this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - (npc.role === 'merchant' ? 66 : 54) * (iso.tileW / 56), npc.name, '#2c2419', '#fffdf6');
      if (npc.role === 'quest' && (data.quests ?? []).some((q) => (q.completed && !q.turnedIn) || (!q.accepted && !q.turnedIn))) {
        const hasTurnIn = (data.quests ?? []).some((q) => q.completed && !q.turnedIn);
        this.labels.addPill(this.iso.originX + sc.x, this.iso.originY + sc.y - 72 * (iso.tileW / 56), hasTurnIn ? '?' : '!', '#2c2419', hasTurnIn ? '#f1c40f' : '#e67e22');
      }
    }

    const pPos = data.hubPlayerVisual ?? data.hubPlayerPos ?? map.spawnPos;
    const pAnim = data.hubPlayerAnim ?? createDefaultAnim('se');
    const pSc = gridToScreen(pPos, iso);
    const berserkerSkin = getRigSkin('berserker');
    if (berserkerSkin) {
      if (!this.hubRig) this.hubRig = new HumanoidRig(berserkerSkin, 0);
      this.hubRig.update(pAnim, data.time, false);
      this.hubRig.position.set(pSc.x, pSc.y);
      this.hubRig.scale.set(unitScale * 0.78);
      sortable.push({ depth: pPos.x + pPos.y + 0.06, node: this.hubRig });
    } else {
      const pSp = new Sprite(this.spriteCache.getHeroTexture('berserker', '#dc2626', '#fecaca', pAnim.facing));
      pSp.anchor.set(0.5, 0.84);
      pSp.position.set(pSc.x, pSc.y + (pAnim.moving ? -Math.abs(Math.sin(pAnim.walkPhase * 2)) * 3 : Math.sin(data.time * 3) * 1.5));
      pSp.scale.set(unitScale);
      sortable.push({ depth: pPos.x + pPos.y + 0.06, node: pSp });
    }

    sortable.sort((a, b) => a.depth - b.depth);
    for (const item of sortable) this.entityLayer.addChild(item.node);
  }

  private renderCombatDynamic(data: RenderContextData, state: CombatState, iso: IsoConfig): void {
    drawGroundZones(this.zoneGfx, state, iso, data.time);
    drawTacticalOverlays(this.zoneGfx, data, iso);
    drawUnitRings(this.zoneGfx, state, data, iso);

    const sortable: Array<{ depth: number; node: Container }> = [];
    for (const p of this.pillars) {
      const node = this.tacticalMode ? p.flatNode : p.tallNode;
      node.alpha = this.tacticalMode ? 0.55 : data.hoverCell && isOccludedByPillar(p.pos, data.hoverCell) ? 0.78 : 1;
      sortable.push({ depth: p.pos.x + p.pos.y, node });
    }

    const activeRigIds = new Set<string>();
    const unitScale = (iso.tileW / 56) * 0.68;
    for (const u of state.units) {
      if (!u.alive) continue;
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

        if (!this.tacticalMode) {
          for (const pill of this.pillars) {
            if (isOccludedByPillar(pill.pos, u.pos)) {
              pill.tallNode.alpha = Math.min(pill.tallNode.alpha, 0.38);
            }
          }
        }
        continue;
      }

      const tex = this.spriteCache.getUnitTexture(u, anim.facing, flashing, this.creatureMode);
      const bob = anim.moving ? -Math.abs(Math.sin(anim.walkPhase * 2)) * 3 : Math.sin(data.time * 3.1 + vp.x) * 1.6;
      const ux = sc.x + anim.lungeX + anim.recoilX;
      const uy = sc.y + anim.lungeY + anim.recoilY + bob;
      const drawScale = !this.creatureMode && u.isSummon ? unitScale * 0.78 : unitScale;

      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.84);
      sp.position.set(ux, uy);
      sp.scale.set(drawScale);
      if ((u.invisibleTurns ?? 0) > 0) sp.alpha = 0.42;
      sortable.push({ depth: vp.x + vp.y + 0.05, node: sp });

      drawUnitHudAndStatuses(this.entityHudGfx, u, ux, uy, iso, this.creatureMode);

      if (!this.tacticalMode && this.pillars.some((pill) => isOccludedByPillar(pill.pos, u.pos))) {
        const ghost = new Sprite(tex);
        ghost.anchor.set(0.5, 0.84);
        ghost.position.set(ux, uy);
        ghost.scale.set(drawScale);
        ghost.alpha = 0.45;
        this.xrayLayer.addChild(ghost);
      }
    }

    for (const dy of data.dyingUnits) {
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
        rig.update(dieAnim, data.time, dy.progress < 0.2);
        rig.position.set(sc.x, sc.y);
        rig.scale.set(unitScale * 0.78 * (1 - dy.progress * 0.15));
        rig.alpha = Math.max(0, 1 - dy.progress);
        sortable.push({ depth: dy.pos.x + dy.pos.y + 0.02, node: rig });
        continue;
      }
      const sp = new Sprite(this.spriteCache.getUnitTexture(dy.unit, dy.facing, dy.progress < 0.25, this.creatureMode));
      sp.anchor.set(0.5, 0.84);
      sp.position.set(sc.x, sc.y);
      sp.scale.set(unitScale * (1 - dy.progress * 0.2));
      sp.alpha = Math.max(0, 1 - dy.progress);
      sortable.push({ depth: dy.pos.x + dy.pos.y + 0.02, node: sp });
    }

    // Prune rigs no longer active in this combat frame
    for (const [id, rig] of this.rigPool) {
      if (!activeRigIds.has(id)) {
        rig.destroy({ children: true });
        this.rigPool.delete(id);
      }
    }

    sortable.sort((a, b) => a.depth - b.depth);
    for (const item of sortable) this.entityLayer.addChild(item.node);

    drawSpellVfx(this.vfxGfx, data.vfxList, iso);
    drawPushArrows(this.vfxGfx, data.spellPreviews, iso);

    // Path MP / tackle cost pill
    if (data.hoverPath && data.hoverPath.length > 0 && data.activeUnitId) {
      const endSc = gridToScreen(data.hoverPath[data.hoverPath.length - 1], iso);
      const pathCost = getPathMoveCost(data.hoverPath, state.tiles, state.biomeHazardKind);
      const hasMud = data.hoverPath.some((pt) => state.tiles[pt.y]?.[pt.x] === 'mud');
      const hasBriar =
        state.biomeHazardKind === 'briar' &&
        data.hoverPath.some((pt) => state.tiles[pt.y]?.[pt.x] === 'hazard');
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

    // Spell preview pills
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
    for (const e of this.embers) {
      const px = e.x + Math.sin(time * 0.6 + e.life) * 26;
      const py = ((e.y + e.vy * time) % 360 + 360) % 360;
      const a = 0.28 + Math.sin(time * 1.8 + e.life * 2) * 0.22;
      this.emberGfx.circle(px, py, 1.8).fill({ color: theme.emberColor, alpha: a });
    }
  }
}
