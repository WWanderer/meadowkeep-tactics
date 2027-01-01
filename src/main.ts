import { SoundEngine } from './audio.ts';
import { pickMysteryEvent } from './data/events.ts';
import { HUB_MAPS } from './data/hubMaps.ts';
import { CRAFTING_RECIPES, MATERIAL_ORDER, rollLootItem } from './data/items.ts';
import { getScaledSpell, getUnitSpell, SPELLS } from './data/spells.ts';
import { chooseNextAlliedSummonAction, chooseNextEnemyAction } from './engine/ai.ts';
import {
  castSpell,
  endTurn,
  getActiveUnit,
  getEnemyThreatCells,
  getReachableCellsForUnit,
  getUnitAt,
  isValidTransposeFirstTarget,
  isValidTransposeSecondTarget,
  moveUnit,
  placeOrSwapUnitInPrep,
  previewSpellEffect,
  startCombat,
} from './engine/combat.ts';
import {
  createTrainingCombat,
  DEFAULT_TRAINING_CONFIG,
  normalizeTrainingConfig,
} from './engine/training.ts';
import {
  calcRoomRewards,
  generateDungeonRoom,
  rollBlessingChoices,
  type DungeonRoomOptions,
} from './engine/dungeon.ts';
import {
  advanceToNode,
  applyPartyHpPctDelta,
  applyPostFightRecovery,
  generateExpeditionMap,
  initRunHeroHp,
  markCurrentNodeCleared,
  TOTAL_EXPEDITION_LAYERS,
} from './engine/expedition.ts';
import {
  findPath,
  getAoECells,
  getSpellRangeCells,
} from './engine/grid.ts';
import { facingFromDelta, gridToScreen, inBounds, posKey, samePos, screenToGrid } from './engine/iso.ts';
import { ALL_SILHOUETTES } from './engine/mapGen.ts';
import {
  addMaterials,
  buyShopItem,
  craftRecipeBatch,
  equipItem,
  grantRosterXp,
  investCharacteristic,
  recordDungeonClearForQuests,
  recordKillsForQuests,
  resetHeroSpellRanks,
  respecCharacteristics,
  salvageInventoryItem,
  sellInventoryItem,
  toggleRosterHero,
  turnInQuest,
  unequipItem,
  upgradeHeroSpell,
} from './engine/progression.ts';
import {
  clearSave,
  createInitialSave,
  grantAllMaterials,
  grantGold,
  loadSave,
  persistSave,
  resetAllMaterials,
  resetGold,
  setAllHeroesLevel,
} from './engine/save.ts';
import { PixiRenderer } from './render/pixiRenderer.ts';
import { getForgeDoorScreenBounds } from './render/pixiLandmarks.ts';
import type {
  DyingUnitVisual,
  FloatingText,
  Particle,
  SpellVfx,
} from './render/renderTypes.ts';
import { ATTACK_DURATION, SUPPORT_DURATION } from './render/rigAnimations.ts';
import { createDefaultAnim, type UnitAnimState } from './render/sprites.ts';
import {
  type ArenaSilhouette,
  type Blessing,
  type CombatEvent,
  type CombatLogCastPreview,
  type CombatState,
  type DifficultyId,
  type DungeonId,
  ELEMENTS,
  type ExpeditionMap,
  type GearItem,
  type GridPos,
  type MaterialId,
  type MysteryEvent,
  type SaveState,
  type HubMap,
  type TrainingConfig,
} from './types.ts';
import { getTileInspectInfo, HudView } from './ui/hud.ts';

class GameApp {
  private save: SaveState;
  private sound = new SoundEngine();
  private canvas: HTMLCanvasElement;
  private renderer: PixiRenderer;
  private hud: HudView;

  private mode: 'hub' | 'combat' = 'hub';
  private modalOpen = false;
  private hoverCell: GridPos | null = null;

  // Hub movement
  private hubVisualPos: GridPos;
  private hubWalkPath: GridPos[] = [];
  private hubWalkTimer = 0;
  private pendingNpcId: string | null = null;
  private pendingInteractableId: string | null = null;
  private hoveredInteractableId: string | null = null;
  private pendingPortal = false;

  // Run & Combat state
  private combat: CombatState | null = null;
  private expeditionMap: ExpeditionMap | null = null;
  private runDungeonId: DungeonId = 'wooling_hollow';
  private runDifficulty: DifficultyId = 'normal';
  private runHeroHp: Record<string, number> = {};
  private usedEventIds: string[] = [];
  private runUsedArenas: ArenaSilhouette[] = [];
  private activeEvent: MysteryEvent | null = null;
  private modalLocked = false;
  private pendingMapOpen = false;
  private runBlessings: Blessing[] = [];
  private runGold = 0;
  private runXp = 0;
  private runLoot: GearItem[] = [];
  private runMaterials: Partial<Record<MaterialId, number>> = {};
  private runKills = 0;
  private trainingConfig: TrainingConfig = { ...DEFAULT_TRAINING_CONFIG };

  private selectedSpellId: string | null = null;
  private transposeFirstPos: GridPos | null = null;
  private selectedPrepHeroId: string | null = null;
  private hoveredTimelineUnitId: string | null = null;
  private hoveredBoardUnitId: string | null = null;
  private hoveredLogPreview: CombatLogCastPreview | null = null;
  private enemyActing = false;
  private outcomeHandled = false;
  private runToken = 0;

  // Visual effects
  private hubPlayerAnim: UnitAnimState = createDefaultAnim('se');
  private unitVisualPos = new Map<string, GridPos>();
  private unitAnims = new Map<string, UnitAnimState>();
  private unitFlash = new Map<string, number>();
  private dyingUnits: DyingUnitVisual[] = [];
  private floatingTexts: FloatingText[] = [];
  private vfxList: SpellVfx[] = [];
  private particles: Particle[] = [];
  private ambientTimer = 0;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private panning = false;
  private panButton = -1;
  private panMoved = false;
  private panStartX = 0;
  private panStartY = 0;
  private panOrigX = 0;
  private panOrigY = 0;
  private lastTs = 0;
  private elapsed = 0;

  constructor() {
    this.save = loadSave();
    this.sound.muted = this.save.muted;
    this.sound.musicMuted = this.save.musicMuted;
    this.sound.sfxVolume = this.save.sfxVolume;
    this.sound.musicVolume = this.save.musicVolume;
    this.sound.setTrack('town');
    this.hubVisualPos = { ...this.save.hubPos };

    const canvasEl = document.getElementById('game-canvas');
    if (!(canvasEl instanceof HTMLCanvasElement)) {
      throw new Error('Missing #game-canvas element');
    }
    this.canvas = canvasEl;
    this.renderer = new PixiRenderer(this.canvas);
    void this.renderer.init();
    this.hud = new HudView({
      onOpenParty: () => this.openModal(() => this.hud.openPartyModal(this.save, undefined, this.mode === 'combat')),
      onOpenQuests: () => this.openModal(() => this.hud.openQuestModal(this.save)),
      onToggleMute: () => {
        this.save.muted = !this.save.muted;
        this.sound.muted = this.save.muted;
        this.sound.syncGains();
        persistSave(this.save);
        this.refreshHud();
      },
      onToggleMusicMute: () => {
        this.save.musicMuted = !this.save.musicMuted;
        this.sound.musicMuted = this.save.musicMuted;
        this.sound.syncGains();
        persistSave(this.save);
        this.refreshHud();
      },
      onSetSfxVolume: (v) => {
        this.save.sfxVolume = v;
        this.sound.sfxVolume = v;
        this.sound.syncGains();
        persistSave(this.save);
      },
      onSetMusicVolume: (v) => {
        this.save.musicVolume = v;
        this.sound.musicVolume = v;
        this.sound.syncGains();
        persistSave(this.save);
      },
      onResetSave: () => {
        clearSave();
        this.save = createInitialSave();
        this.sound.muted = this.save.muted;
        this.sound.musicMuted = this.save.musicMuted;
        this.sound.sfxVolume = this.save.sfxVolume;
        this.sound.musicVolume = this.save.musicVolume;
        this.sound.syncGains();
        this.exitToHub(false);
        this.hud.showToast('Save reset.');
      },
      onOpenDevSave: () => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        this.openModal(() => this.hud.openDevSaveModal(this.save));
      },
      onDevSetAllHeroesLevel: (level) => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        setAllHeroesLevel(this.save, level);
        persistSave(this.save);
        this.refreshHud();
        this.hud.openDevSaveModal(this.save);
        this.hud.showToast(`All heroes set to Lv. ${this.save.party[0]?.level ?? level}.`);
      },
      onDevGrantAllMaterials: () => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        grantAllMaterials(this.save, 99);
        persistSave(this.save);
        this.refreshHud();
        this.hud.showToast('Added +99 to all crafting materials.');
      },
      onDevResetAllMaterials: () => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        resetAllMaterials(this.save);
        persistSave(this.save);
        this.refreshHud();
        this.hud.showToast('All crafting materials reset to 0.');
      },
      onDevGrantGold: () => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        grantGold(this.save, 9999);
        persistSave(this.save);
        this.refreshHud();
        this.hud.showToast('Added +9999g.');
      },
      onDevResetGold: () => {
        if (!import.meta.env.DEV || this.mode !== 'hub') return;
        resetGold(this.save);
        persistSave(this.save);
        this.refreshHud();
        this.hud.showToast('Gold reset to 0.');
      },
      onZoomChange: (delta) => {
        this.renderer.setZoom(this.renderer.zoom + delta);
        this.refreshHud();
      },
      onZoomReset: () => {
        this.renderer.resetCamera();
        this.refreshHud();
      },
      onToggleCreatureMode: () => {
        const on = this.renderer.toggleCreatureMode();
        this.hud.showToast(on ? 'Creature Mode: On' : 'Creature Mode: Off');
        this.refreshHud();
      },
      onEnterDungeon: (dungeonId, difficulty) => {
        if (this.save.party.length !== 4) {
          this.hud.showToast('Pick 4 active heroes in Party → Roster first.');
          return;
        }
        if (dungeonId && difficulty) this.startNewRun(dungeonId, difficulty);
        else this.openModal(() => this.hud.openExpeditionLauncher());
      },
      onSelectSpell: (spellId) => {
        this.sound.play('click');
        this.selectedSpellId = spellId;
        this.transposeFirstPos = null;
        this.refreshHud();
      },
      onHoverTimelineUnit: (unitId) => {
        this.hoveredTimelineUnitId = unitId;
        this.updateInspectPillForUnit(unitId ?? this.hoveredBoardUnitId);
      },
      onTogglePinUnit: (unitId) => {
        const u = this.combat?.units.find((x) => x.id === unitId && x.alive);
        if (u) this.hud.togglePinUnit(u);
      },
      onLogPreviewHover: (preview) => {
        this.hoveredLogPreview = preview;
      },
      onReadyCombat: () => this.beginCombatPhase(),
      onEndTurn: () => this.handleEndTurn(),
      onRetreatDungeon: () => {
        if (window.confirm('Retreat to Town? You will keep gold/XP from cleared rooms only.')) {
          this.exitToHub(true);
        }
      },
      onCloseModal: () => this.closeModal(),
      onAcceptQuest: (questId) => {
        const q = this.save.quests.find((x) => x.id === questId);
        if (q) {
          q.accepted = true;
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Accepted: ${q.title}`);
        }
      },
      onTurnInQuest: (questId) => {
        const res = turnInQuest(this.save, questId);
        if (res) {
          persistSave(this.save);
          this.sound.play('victory');
          this.hud.showToast(`Quest Complete: +${res.quest.goldReward}g, +${res.quest.xpReward} XP!`);
          this.refreshHud();
        }
      },
      onBuyItem: (templateId, price) => {
        const bought = buyShopItem(this.save, templateId, price);
        if (bought) {
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Bought ${bought.name}`);
          this.refreshHud();
        }
      },
      onSellItem: (idx) => {
        const value = sellInventoryItem(this.save, idx);
        if (value > 0) {
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Sold for +${value}g`);
          this.refreshHud();
        }
      },
      onEquipItem: (heroId, idx) => {
        if (equipItem(this.save, heroId, idx)) {
          persistSave(this.save);
          this.sound.play('click');
          this.refreshHud();
        }
      },
      onUnequipItem: (heroId, slot) => {
        if (unequipItem(this.save, heroId, slot)) {
          persistSave(this.save);
          this.sound.play('click');
          this.refreshHud();
        }
      },
      onSalvageItem: (idx) => {
        const res = salvageInventoryItem(this.save, idx);
        if (res) {
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Salvaged ${res.itemName} (+${res.dust} Forge Dust)`);
          this.refreshHud();
        }
      },
      onCraftRecipe: (itemId, qty = 1) => {
        const recipe = CRAFTING_RECIPES.find((r) => r.itemId === itemId);
        if (!recipe) return;
        const items = craftRecipeBatch(this.save, recipe, qty);
        if (items.length > 0) {
          persistSave(this.save);
          this.sound.play('victory');
          this.hud.showToast(
            items.length > 1
              ? `Forged ${items.length}× ${items[0].name}!`
              : `Forged ${items[0].name}!`,
          );
          this.refreshHud();
        }
      },
      onUpgradeSpell: (heroId, spellId) => {
        const hero = (this.save.roster ?? this.save.party).find((h) => h.id === heroId);
        if (hero && upgradeHeroSpell(hero, spellId)) {
          persistSave(this.save);
          this.sound.play('heal');
          this.hud.showToast(`${hero.name} upgraded spell to Rank ${hero.spellRanks?.[spellId] ?? 2}!`);
          this.refreshHud();
        }
      },
      onRespecSpells: (heroId) => {
        if (this.mode === 'combat') return;
        const hero = (this.save.roster ?? this.save.party).find((h) => h.id === heroId);
        if (hero) {
          resetHeroSpellRanks(hero);
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Reset ${hero.name}'s spell ranks.`);
          this.refreshHud();
        }
      },
      onInvestChar: (heroId, stat, amount) => {
        if (this.mode === 'combat') return;
        const hero = (this.save.roster ?? this.save.party).find((h) => h.id === heroId);
        if (hero && investCharacteristic(hero, stat, amount) > 0) {
          persistSave(this.save);
          this.sound.play('click');
          this.refreshHud();
        }
      },
      onRespecChars: (heroId) => {
        if (this.mode === 'combat') return;
        const hero = (this.save.roster ?? this.save.party).find((h) => h.id === heroId);
        if (hero) {
          respecCharacteristics(hero);
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Reset ${hero.name}'s characteristics.`);
          this.refreshHud();
        }
      },
      onReorderSpellBar: (heroId, newOrder) => {
        const hero = (this.save.roster ?? this.save.party).find((h) => h.id === heroId);
        if (hero) {
          hero.spellBarOrder = newOrder;
          persistSave(this.save);
          this.refreshHud();
        }
      },
      onToggleRosterHero: (heroId) => {
        if (this.mode === 'combat') return;
        if (toggleRosterHero(this.save, heroId)) {
          persistSave(this.save);
          this.sound.play('click');
          this.refreshHud();
        }
      },
      onPickBlessing: (blessing) => {
        this.runBlessings.push(blessing);
        this.sound.play('heal');
        this.hud.showToast(`Blessing gained: ${blessing.name}`);
        if (this.pendingMapOpen && this.expeditionMap) {
          this.pendingMapOpen = false;
          this.openExpeditionMapView(false);
        } else {
          this.closeModal();
        }
      },
      onReturnToHub: () => this.exitToHub(false),
      onNextRoom: () => {
        if (this.expeditionMap) this.openExpeditionMapView(false);
      },
      onRestartDungeon: () => this.startNewRun(),
      onOpenExpeditionMap: () => {
        if (this.expeditionMap) this.openExpeditionMapView(true);
      },
      onSelectMapNode: (nodeId) => this.handleSelectMapNode(nodeId),
      onCampfireRest: () => this.handleCampfireRest(),
      onCampfireSharpen: () => this.handleCampfireSharpen(),
      onSelectEventChoice: (idx) => this.handleSelectEventChoice(idx),
      onStartTraining: (config) => this.startTraining(config),
      onResetTraining: () => this.startTraining(this.trainingConfig),
      onLeaveTraining: () => this.exitToHub(false),
    });

    if (import.meta.env.DEV) {
      // oxlint-disable-next-line no-underscore-dangle -- documented dev-mode global hook
      (window as Window & { __startTraining?: (cfg?: Partial<TrainingConfig>) => void }).__startTraining = (cfg) => {
        this.startTraining(cfg ?? {});
      };
    }

    this.bindEvents();
    this.refreshHud();
    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('pointerdown', () => this.sound.unlock(), { once: true });
    window.addEventListener('keydown', () => this.sound.unlock(), { once: true });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      if (this.modalOpen) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      this.renderer.setZoom(this.renderer.zoom + delta);
      this.refreshHud();
    }, { passive: false });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1 || e.button === 2) {
        e.preventDefault();
        this.panning = true;
        this.panButton = e.button;
        this.panMoved = false;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panOrigX = this.renderer.panX;
        this.panOrigY = this.renderer.panY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.panning && this.panButton === 2 && !this.panMoved && this.mode === 'combat' && this.combat && !this.modalOpen) {
        const rect = this.canvas.getBoundingClientRect();
        const cell = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, this.renderer.iso);
        if (inBounds(cell, this.combat.width, this.combat.height)) {
          const u = getUnitAt(this.combat, cell);
          if (u?.alive) this.hud.togglePinUnit(u);
        }
      }
      this.panning = false;
      this.panButton = -1;
      this.panMoved = false;
    });

    this.canvas.addEventListener('mousemove', (e) => this.handleCanvasMouseMove(e));

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverCell = null;
      this.hoveredInteractableId = null;
      this.hoveredBoardUnitId = null;
      this.canvas.style.cursor = 'default';
      this.hud.setHoveredTimelineBadge(null);
      this.hud.setInspectUnit(null);
    });

    this.canvas.addEventListener('click', (e) => {
      if (this.modalOpen || this.enemyActing) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cell = screenToGrid(sx, sy, this.renderer.iso);
      if (this.mode === 'hub') {
        this.handleHubClick(cell, sx, sy);
      } else {
        this.handleCombatClick(cell);
      }
    });

    window.addEventListener('keydown', (e) => this.handleWindowKeyDown(e));
  }

  private handleCanvasMouseMove(e: MouseEvent): void {
    if (this.panning) {
      if (Math.hypot(e.clientX - this.panStartX, e.clientY - this.panStartY) > 5) {
        this.panMoved = true;
      }
      this.renderer.panX = this.panOrigX + (e.clientX - this.panStartX);
      this.renderer.panY = this.panOrigY + (e.clientY - this.panStartY);
      return;
    }
    if (this.modalOpen) {
      this.hoverCell = null;
      this.hud.setInspectUnit(null);
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cell = screenToGrid(sx, sy, this.renderer.iso);
    const grid = this.mode === 'hub' ? HUB_MAPS[this.save.currentHubMap] : this.combat;
    this.hoverCell = grid && inBounds(cell, grid.width, grid.height) ? cell : null;

    if (this.mode === 'hub') {
      this.updateHubHover(sx, sy);
    } else {
      this.hoveredInteractableId = null;
      this.canvas.style.cursor = 'default';
    }
    this.updateCombatHover();
  }

  private updateHubHover(sx: number, sy: number): void {
    const map = HUB_MAPS[this.save.currentHubMap];
    const anvil = map.npcs.find((n) => n.role === 'anvil');
    if (anvil) {
      const ac = gridToScreen(anvil.pos, this.renderer.iso);
      const s = this.renderer.iso.tileW / 56;
      if (Math.abs(sx - ac.x) <= 22 * s && sy >= ac.y - 36 * s && sy <= ac.y + 8 * s) {
        this.hoverCell = { ...anvil.pos };
      }
    }
    const hit = this.resolveHubInteractable(map, this.hoverCell, sx, sy);
    this.hoveredInteractableId = hit?.id ?? null;
    const hc = this.hoverCell;
    const overTarget = Boolean(
      hit ||
        (hc && map.npcs.some((n) => samePos(n.pos, hc))) ||
        (hc && map.exits.some((ex) => samePos(ex.pos, hc))) ||
        (hc && map.portal && samePos(map.portal.pos, hc)),
    );
    this.canvas.style.cursor = overTarget ? 'pointer' : 'default';
  }

  private updateCombatHover(): void {
    if (this.mode === 'combat' && this.combat && this.hoverCell) {
      const u = getUnitAt(this.combat, this.hoverCell);
      this.hoveredBoardUnitId = u?.id ?? null;
      this.hud.setHoveredTimelineBadge(this.hoveredBoardUnitId);
      this.updateInspectPillForUnit(this.hoveredBoardUnitId ?? this.hoveredTimelineUnitId);
      return;
    }
    this.hoveredBoardUnitId = null;
    this.hud.setHoveredTimelineBadge(null);
    this.hud.setInspectUnit(null);
  }

  private handleWindowKeyDown(e: KeyboardEvent): void {
    if (this.modalOpen) {
      if (e.key === 'Escape' && !this.modalLocked) this.closeModal();
      return;
    }
    if (e.code === 'KeyT') {
      this.hud.showToast(this.renderer.toggleTacticalMode() ? 'Tactical Mode: On' : 'Tactical Mode: Off');
      return;
    }
    if (e.code === 'KeyC') {
      this.hud.showToast(this.renderer.toggleCreatureMode() ? 'Creature Mode: On' : 'Creature Mode: Off');
      this.refreshHud();
      return;
    }
    if (this.mode !== 'combat' || !this.combat || this.enemyActing) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.combat.phase === 'prep') this.beginCombatPhase();
      else this.handleEndTurn();
      return;
    }
    if (e.key === 'Escape') {
      this.selectedSpellId = null;
      this.transposeFirstPos = null;
      this.refreshHud();
      return;
    }
    this.handleSpellShortcutKey(e);
  }

  private resolveActiveSpellOrder(active: CombatState['units'][number]): string[] {
    const heroRef = active.heroId ? this.save.party.find((h) => h.id === active.heroId) : undefined;
    const unlocked = active.spellIds.filter((sid) => {
      const sp = SPELLS[sid];
      return sp ? active.level >= sp.unlockLevel : false;
    });
    const custom = heroRef?.spellBarOrder ?? [];
    if (!custom.length) return unlocked;
    return [...custom.filter((id) => unlocked.includes(id)), ...unlocked.filter((id) => !custom.includes(id))];
  }

  private handleSpellShortcutKey(e: KeyboardEvent): void {
    if (!this.combat || this.combat.phase !== 'active' || this.enemyActing) return;
    const digitMatch = /^Digit([0-9])$/.exec(e.code);
    const active = digitMatch ? getActiveUnit(this.combat) : undefined;
    if (!digitMatch || !active || active.team !== 'player') return;
    const d = Number(digitMatch[1]);
    const idx = (d === 0 ? 9 : d - 1) + (e.shiftKey ? 10 : 0);
    const sid = this.resolveActiveSpellOrder(active)[idx];
    if (!sid) return;
    const s = getScaledSpell(sid, active.spellRanks?.[sid] ?? 1);
    if (!s || active.ap < s.apCost || (active.cooldowns[sid] ?? 0) > 0 || (active.castsThisTurn[sid] ?? 0) >= s.maxCastsPerTurn) return;
    this.selectedSpellId = this.selectedSpellId === sid ? null : sid;
    this.transposeFirstPos = null;
    this.sound.play('click');
    this.refreshHud();
  }

  private updateInspectPillForUnit(unitId: string | null): void {
    if (!this.combat) {
      this.hud.setInspectUnit(null);
      return;
    }
    const tileInfo = this.hoverCell ? getTileInspectInfo(this.combat, this.hoverCell) : null;
    const u = unitId ? this.combat.units.find((x) => x.id === unitId && x.alive) : undefined;
    this.hud.setInspectUnit(u ?? null, tileInfo);
  }

  private openModal(fn: () => void, locked = false): void {
    this.modalOpen = true;
    this.modalLocked = locked;
    this.hoverCell = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.selectedSpellId = null;
    this.hoveredLogPreview = null;
    this.hud.setInspectUnit(null);
    fn();
  }

  private closeModal(): void {
    this.modalOpen = false;
    this.modalLocked = false;
    this.hud.closeModal();
    this.refreshHud();
  }

  private refreshHud(): void {
    const hubMap = HUB_MAPS[this.save.currentHubMap];
    this.hud.renderTop(
      this.mode,
      this.save,
      hubMap,
      this.combat,
      this.runBlessings,
      this.renderer.zoom,
      this.renderer.creatureMode,
    );
    if (this.mode === 'hub') {
      this.hud.renderHubBottom(hubMap);
      this.hud.renderCombatLog(null);
      this.hud.syncPinnedUnits(null);
    } else if (this.combat) {
      const active = getActiveUnit(this.combat);
      const heroRef = active?.heroId ? this.save.party.find((h) => h.id === active.heroId) : undefined;
      this.hud.renderCombatBottom(this.combat, this.selectedSpellId, this.enemyActing, heroRef);
      this.hud.renderCombatLog(this.combat.phase === 'active' ? (this.combat.logGroups ?? []) : null);
      this.hud.syncPinnedUnits(this.combat);
    }
  }

  private resolveHubInteractable(
    map: (typeof HUB_MAPS)[keyof typeof HUB_MAPS],
    cell: GridPos | null,
    sx: number,
    sy: number,
  ) {
    if (!map.interactables?.length) return null;
    if (cell) {
      const byCell = map.interactables.find((it) => it.triggerCells.some((tc) => samePos(tc, cell)));
      if (byCell) return byCell;
    }
    if (map.id === 'town_square') {
      const door = map.interactables.find((it) => it.id === 'forge_door');
      if (door) {
        const b = getForgeDoorScreenBounds(this.renderer.iso);
        if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
          return door;
        }
      }
    }
    return null;
  }

  private triggerHubInteractable(
    map: (typeof HUB_MAPS)[keyof typeof HUB_MAPS],
    interactable: NonNullable<ReturnType<GameApp['resolveHubInteractable']>>,
  ): void {
    if (interactable.arriveFacing) this.hubPlayerAnim.facing = interactable.arriveFacing;
    if (interactable.kind === 'door' && interactable.targetMap && interactable.targetSpawn) {
      this.hubWalkPath = [];
      this.pendingNpcId = null;
      this.pendingInteractableId = null;
      this.pendingPortal = false;
      this.hoveredInteractableId = null;
      this.save.currentHubMap = interactable.targetMap;
      this.save.hubPos = { ...interactable.targetSpawn };
      this.hubVisualPos = { ...interactable.targetSpawn };
      this.hoverCell = null;
      this.particles = [];
      this.renderer.panX = 0;
      this.renderer.panY = 0;
      persistSave(this.save);
      this.sound.play('turn');
      this.refreshHud();
      return;
    }
    if (interactable.kind === 'npc_proxy' && interactable.npcId) {
      const npc = map.npcs.find((n) => n.id === interactable.npcId);
      if (npc) {
        this.sound.play('click');
        this.openModal(() => this.hud.openNpcModal(npc, this.save));
      }
    }
  }

  private findShortestHubPath(map: HubMap, candidates: GridPos[], blocked: Set<string>): GridPos[] {
    let bestPath: GridPos[] = [];
    for (const a of candidates) {
      const p = findPath(this.save.hubPos, a, map.tiles, blocked);
      if (p.length > 0 && (bestPath.length === 0 || p.length < bestPath.length)) bestPath = p;
    }
    return bestPath;
  }

  private tryWalkToHubNpc(map: HubMap, targetCell: GridPos): boolean {
    const npc = map.npcs.find((n) => samePos(n.pos, targetCell));
    if (!npc) return false;
    const approachCandidates: GridPos[] = npc.interactCells ?? [
      { x: npc.pos.x + 1, y: npc.pos.y },
      { x: npc.pos.x - 1, y: npc.pos.y },
      { x: npc.pos.x, y: npc.pos.y + 1 },
      { x: npc.pos.x, y: npc.pos.y - 1 },
    ];
    const alreadyClose = npc.interactCells
      ? npc.interactCells.some((ac) => samePos(this.save.hubPos, ac))
      : Math.abs(this.save.hubPos.x - npc.pos.x) + Math.abs(this.save.hubPos.y - npc.pos.y) <= 2;
    if (alreadyClose) {
      this.sound.play('click');
      this.openModal(() => this.hud.openNpcModal(npc, this.save));
      return true;
    }
    const blocked = new Set(map.npcs.filter((n) => n.id !== npc.id).map((n) => posKey(n.pos)));
    const bestPath = this.findShortestHubPath(map, approachCandidates, blocked);
    if (bestPath.length > 0) {
      this.hubWalkPath = bestPath;
      this.pendingNpcId = npc.id;
      this.sound.play('step');
    }
    return true;
  }

  private handleHubClick(cell: GridPos, sx: number, sy: number): void {
    const map = HUB_MAPS[this.save.currentHubMap];
    let targetCell = cell;
    const anvil = map.npcs.find((n) => n.role === 'anvil');
    if (anvil) {
      const ac = gridToScreen(anvil.pos, this.renderer.iso);
      const s = this.renderer.iso.tileW / 56;
      if (Math.abs(sx - ac.x) <= 22 * s && sy >= ac.y - 36 * s && sy <= ac.y + 8 * s) {
        targetCell = { ...anvil.pos };
      }
    }
    const inMap = inBounds(targetCell, map.width, map.height);

    this.pendingNpcId = null;
    this.pendingInteractableId = null;
    this.pendingPortal = false;

    const interactable = this.resolveHubInteractable(map, inMap ? targetCell : null, sx, sy);
    if (interactable) {
      if (interactable.approachCells.some((ac) => samePos(this.save.hubPos, ac))) {
        this.triggerHubInteractable(map, interactable);
        return;
      }
      const blocked = new Set(map.npcs.map((n) => posKey(n.pos)));
      const bestPath = this.findShortestHubPath(map, interactable.approachCells, blocked);
      if (bestPath.length > 0) {
        this.hubWalkPath = bestPath;
        this.pendingInteractableId = interactable.id;
        this.sound.play('step');
      }
      return;
    }

    if (!inMap) return;
    if (this.tryWalkToHubNpc(map, targetCell)) return;

    if (map.portal && samePos(map.portal.pos, cell)) {
      if (Math.abs(this.save.hubPos.x - cell.x) + Math.abs(this.save.hubPos.y - cell.y) <= 1) {
        this.openModal(() => this.hud.openExpeditionLauncher());
        return;
      }
      const blocked = new Set(map.npcs.map((n) => posKey(n.pos)));
      const p = findPath(this.save.hubPos, cell, map.tiles, blocked);
      if (p.length > 0) {
        this.hubWalkPath = p;
        this.pendingPortal = true;
      }
      return;
    }

    const blocked = new Set(map.npcs.map((n) => posKey(n.pos)));
    const path = findPath(this.save.hubPos, cell, map.tiles, blocked);
    if (path.length > 0) {
      this.hubWalkPath = path;
      this.sound.play('step');
    }
  }

  private startNewRun(dungeonId: DungeonId = this.runDungeonId, difficulty: DifficultyId = this.runDifficulty): void {
    this.runToken += 1;
    this.runDungeonId = dungeonId;
    this.runDifficulty = difficulty;
    this.enemyActing = false;
    this.combat = null;
    this.mode = 'hub';
    this.runBlessings = [];
    this.runUsedArenas = [];
    this.runGold = 0;
    this.runXp = 0;
    this.runLoot = [];
    this.runMaterials = {};
    this.runKills = 0;
    this.usedEventIds = [];
    this.runUsedArenas = [];
    this.activeEvent = null;
    this.pendingMapOpen = false;
    this.expeditionMap = generateExpeditionMap(dungeonId, difficulty);
    this.runHeroHp = initRunHeroHp(this.save.party, this.runBlessings);
    this.sound.play('turn');
    this.openExpeditionMapView(false);
  }

  private openExpeditionMapView(readOnly: boolean): void {
    if (!this.expeditionMap) return;
    const map = this.expeditionMap;
    this.openModal(
      () => this.hud.openExpeditionMap(map, this.save.party, this.runBlessings, this.runHeroHp, readOnly),
      !readOnly,
    );
  }

  private handleSelectMapNode(nodeId: string): void {
    if (!this.expeditionMap) return;
    const node = advanceToNode(this.expeditionMap, nodeId);
    if (!node) return;
    this.sound.play('click');

    if (node.kind === 'skirmish' || node.kind === 'elite' || node.kind === 'boss') {
      this.closeModal();
      this.startRoom(node.layer, {
        isElite: node.kind === 'elite',
        isBoss: node.kind === 'boss',
        heroHp: this.runHeroHp,
        roomName: node.title,
        totalRooms: TOTAL_EXPEDITION_LAYERS,
        dungeonId: this.runDungeonId,
        difficulty: this.runDifficulty,
        excludeSilhouettes: this.runUsedArenas,
      });
    } else if (node.kind === 'campfire') {
      this.openModal(
        () => this.hud.openCampfireModal(this.save.party, this.runBlessings, this.runHeroHp),
        true,
      );
    } else if (node.kind === 'event') {
      const ev = pickMysteryEvent(this.usedEventIds);
      this.usedEventIds.push(ev.id);
      this.activeEvent = ev;
      this.openModal(() => this.hud.openEventModal(ev, this.save.gold), true);
    }
  }

  private handleCampfireRest(): void {
    if (!this.expeditionMap) return;
    this.runHeroHp = applyPartyHpPctDelta(this.runHeroHp, this.save.party, this.runBlessings, 0.45);
    markCurrentNodeCleared(this.expeditionMap);
    this.sound.play('heal');
    this.hud.showToast('Party rested (+45% HP).');
    this.openExpeditionMapView(false);
  }

  private handleCampfireSharpen(): void {
    if (!this.expeditionMap) return;
    markCurrentNodeCleared(this.expeditionMap);
    this.pendingMapOpen = true;
    const choices = rollBlessingChoices(this.runBlessings.map((b) => b.id));
    this.openModal(
      () =>
        this.hud.openBlessingDraft(
          0,
          TOTAL_EXPEDITION_LAYERS,
          choices,
          0,
          0,
          null,
          [],
          '🔥 Campfire — Choose a Blessing',
        ),
      true,
    );
  }

  private handleSelectEventChoice(choiceIdx: number): void {
    if (!this.expeditionMap || !this.activeEvent) return;
    const choice = this.activeEvent.choices[choiceIdx];
    if (!choice) return;
    if (choice.goldDelta && choice.goldDelta < 0 && this.save.gold < -choice.goldDelta) return;

    if (choice.goldDelta) {
      this.save.gold = Math.max(0, this.save.gold + choice.goldDelta);
      if (choice.goldDelta > 0) this.runGold += choice.goldDelta;
    }
    if (choice.hpPctDelta) {
      this.runHeroHp = applyPartyHpPctDelta(
        this.runHeroHp,
        this.save.party,
        this.runBlessings,
        choice.hpPctDelta,
      );
    }
    let lootMsg = '';
    if (choice.grantLoot) {
      const currentNodeId = this.expeditionMap.currentNodeId;
      const layer = this.expeditionMap.nodes.find((n) => n.id === currentNodeId)?.layer ?? 1;
      const item = rollLootItem(layer, true);
      this.save.inventory.push(item);
      this.runLoot.push(item);
      lootMsg = ` (+${item.name})`;
    }
    markCurrentNodeCleared(this.expeditionMap);
    persistSave(this.save);
    this.sound.play(choice.hpPctDelta && choice.hpPctDelta < 0 ? 'hit' : 'click');
    this.hud.showToast(`${choice.label}${lootMsg}`);
    this.activeEvent = null;

    if (choice.grantBlessing) {
      this.pendingMapOpen = true;
      const choices = rollBlessingChoices(this.runBlessings.map((b) => b.id));
      this.openModal(
        () =>
          this.hud.openBlessingDraft(
            0,
            TOTAL_EXPEDITION_LAYERS,
            choices,
            0,
            0,
            null,
            [],
            '✨ Event Reward — Choose a Blessing',
          ),
        true,
      );
    } else {
      this.openExpeditionMapView(false);
    }
  }

  private startRoom(roomIndex: number, opts?: DungeonRoomOptions): void {
    this.mode = 'combat';
    this.enemyActing = false;
    this.outcomeHandled = false;
    this.selectedSpellId = null;
    this.selectedPrepHeroId = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.hoverCell = null;
    this.floatingTexts = [];
    this.vfxList = [];
    this.particles = [];
    this.dyingUnits = [];
    this.hitStopTimer = 0;
    this.renderer.panX = 0;
    this.renderer.panY = 0;

    this.combat = generateDungeonRoom(roomIndex, this.save.party, this.runBlessings, opts);
    if (this.combat.archetype) {
      const sil = ALL_SILHOUETTES.find((s) => s === this.combat?.archetype);
      if (sil) this.runUsedArenas.push(sil);
    }
    this.sound.setTrack(this.combat.isBossRoom ? 'boss' : 'dungeon');
    this.unitVisualPos.clear();
    this.unitAnims.clear();
    this.unitFlash.clear();
    for (const u of this.combat.units) {
      this.unitVisualPos.set(u.id, { ...u.pos });
      this.unitAnims.set(u.id, createDefaultAnim(u.team === 'player' ? 'se' : 'nw'));
    }
    this.sound.play('turn');
    this.refreshHud();
    if (this.combat.isBossRoom) {
      const bossUnit = this.combat.units.find((u) => u.isBoss);
      this.hud.showTurnBanner(`Boss Fight: ${bossUnit?.name ?? 'Boss'}!`, true);
    }
  }

  private startTraining(config: Partial<TrainingConfig>): void {
    if (this.save.party.length === 0) {
      this.hud.showToast('Pick at least 1 active hero in Party → Roster first.');
      return;
    }
    this.trainingConfig = normalizeTrainingConfig(config);
    this.mode = 'combat';
    this.enemyActing = false;
    this.outcomeHandled = false;
    this.selectedSpellId = null;
    this.selectedPrepHeroId = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.hoverCell = null;
    this.floatingTexts = [];
    this.vfxList = [];
    this.particles = [];
    this.dyingUnits = [];
    this.hitStopTimer = 0;
    this.renderer.panX = 0;
    this.renderer.panY = 0;

    this.combat = createTrainingCombat(this.save.party, this.trainingConfig);
    this.sound.setTrack('dungeon');
    this.unitVisualPos.clear();
    this.unitAnims.clear();
    this.unitFlash.clear();
    for (const u of this.combat.units) {
      this.unitVisualPos.set(u.id, { ...u.pos });
      this.unitAnims.set(u.id, createDefaultAnim(u.team === 'player' ? 'se' : 'nw'));
    }
    this.closeModal();
    this.sound.play('turn');
    this.refreshHud();
  }

  private exitToHub(showRetreatToast: boolean): void {
    this.runToken += 1;
    this.combat = null;
    this.expeditionMap = null;
    this.runHeroHp = {};
    this.activeEvent = null;
    this.pendingMapOpen = false;
    this.enemyActing = false;
    this.outcomeHandled = false;
    this.mode = 'hub';
    this.runBlessings = [];
    this.runUsedArenas = [];
    this.selectedSpellId = null;
    this.selectedPrepHeroId = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.hoverCell = null;
    this.hubWalkPath = [];
    this.hubVisualPos = { ...this.save.hubPos };
    this.dyingUnits = [];
    this.renderer.panX = 0;
    this.renderer.panY = 0;
    this.hoveredLogPreview = null;
    this.hud.setInspectUnit(null);
    this.hud.renderCombatLog(null);
    this.hud.syncPinnedUnits(null);
    this.sound.setTrack('town');
    this.closeModal();
    persistSave(this.save);
    if (showRetreatToast) {
      this.hud.showToast('Returned to Town.');
    }
    this.refreshHud();
  }

  private beginCombatPhase(): void {
    if (!this.combat || this.combat.phase !== 'prep') return;
    const events = startCombat(this.combat);
    this.selectedPrepHeroId = null;
    this.selectedSpellId = null;
    this.sound.play('turn');
    this.processCombatEvents(events);
    const active = getActiveUnit(this.combat);
    if (active) {
      this.hud.showTurnBanner(`Round ${this.combat.round} — ${active.name}'s Turn`, Boolean(active.isBoss));
    }
    this.refreshHud();
    if (this.checkPostActionOutcome()) return;
    this.maybeTriggerEnemyTurn();
  }

  private handlePrepClick(state: CombatState, cell: GridPos): void {
    const clickedUnit = getUnitAt(state, cell);
    const isSelectable = (u: typeof clickedUnit): u is NonNullable<typeof clickedUnit> =>
      Boolean(u && (state.isTraining || u.team === 'player'));
    if (!this.selectedPrepHeroId) {
      if (isSelectable(clickedUnit)) {
        this.selectedPrepHeroId = clickedUnit.id;
        this.sound.play('click');
      }
      return;
    }
    if (clickedUnit?.id === this.selectedPrepHeroId) {
      this.selectedPrepHeroId = null;
      return;
    }
    if (!placeOrSwapUnitInPrep(state, this.selectedPrepHeroId, cell)) {
      if (isSelectable(clickedUnit)) this.selectedPrepHeroId = clickedUnit.id;
      return;
    }
    for (const u of state.units) {
      if (state.isTraining || u.team === 'player') this.unitVisualPos.set(u.id, { ...u.pos });
    }
    this.sound.play('step');
    this.selectedPrepHeroId = null;
  }

  private handleTransposeClick(state: CombatState, active: CombatState['units'][number], spellId: string, cell: GridPos): void {
    const clickedUnit = getUnitAt(state, cell);
    if (!this.transposeFirstPos) {
      if (isValidTransposeFirstTarget(active, clickedUnit)) {
        this.transposeFirstPos = { ...cell };
        this.sound.play('click');
        this.hud.showToast('Select second unit to swap');
      } else {
        this.hud.showToast('Select your summon or self');
      }
      return;
    }
    if (samePos(this.transposeFirstPos, cell)) {
      this.transposeFirstPos = null;
      this.refreshHud();
      return;
    }
    const firstUnit = getUnitAt(state, this.transposeFirstPos);
    if (!firstUnit || !isValidTransposeSecondTarget(active, firstUnit, clickedUnit)) {
      this.hud.showToast('Select another owned summon or self');
      return;
    }
    const res = castSpell(state, active.id, spellId, this.transposeFirstPos, cell);
    if (res.ok) {
      this.processCombatEvents(res.events);
      this.selectedSpellId = null;
      this.transposeFirstPos = null;
      this.handleAfterPlayerAction();
    } else if (res.reason) {
      this.hud.showToast(res.reason);
    }
  }

  private handleCombatClick(cell: GridPos): void {
    const state = this.combat;
    if (!state) return;
    if (!inBounds(cell, state.width, state.height)) {
      if (this.selectedSpellId) {
        this.selectedSpellId = null;
        this.refreshHud();
      }
      return;
    }
    if (state.phase === 'prep') {
      this.handlePrepClick(state, cell);
      return;
    }
    if (state.phase !== 'active') return;
    const active = getActiveUnit(state);
    if (!active || active.team !== 'player') return;

    if (this.selectedSpellId) {
      const selSpell = getUnitSpell(active, this.selectedSpellId);
      if (selSpell?.effects.some((e) => e.kind === 'transpose')) {
        this.handleTransposeClick(state, active, this.selectedSpellId, cell);
        return;
      }
      const res = castSpell(state, active.id, this.selectedSpellId, cell);
      if (res.ok) {
        this.processCombatEvents(res.events);
        this.selectedSpellId = null;
        this.transposeFirstPos = null;
        this.handleAfterPlayerAction();
      } else if (res.reason === 'Out of range') {
        this.selectedSpellId = null;
        this.transposeFirstPos = null;
        this.refreshHud();
      } else if (res.reason) {
        this.hud.showToast(res.reason);
      }
      return;
    }

    // Move
    const moveRes = moveUnit(state, active.id, cell);
    if (moveRes.ok) {
      this.sound.play('step');
      this.processCombatEvents(moveRes.events);
      this.handleAfterPlayerAction();
    }
  }

  private handleAfterPlayerAction(): void {
    this.refreshHud();
    if (this.checkPostActionOutcome()) return;
    if (this.combat && this.combat.phase === 'active' && !getActiveUnit(this.combat)) {
      const events = endTurn(this.combat);
      this.processCombatEvents(events);
      this.refreshHud();
      if (this.checkPostActionOutcome()) return;
      this.maybeTriggerEnemyTurn();
    }
  }

  private handleEndTurn(): void {
    if (!this.combat || this.combat.phase !== 'active' || this.enemyActing) return;
    const active = getActiveUnit(this.combat);
    if (!active || active.team !== 'player') return;
    this.selectedSpellId = null;
    const events = endTurn(this.combat);
    this.sound.play('turn');
    this.processCombatEvents(events);
    this.refreshHud();
    if (this.checkPostActionOutcome()) return;
    const next = getActiveUnit(this.combat);
    if (next) {
      this.hud.showTurnBanner(`Round ${this.combat.round} — ${next.name}'s Turn`, Boolean(next.isBoss));
    }
    this.maybeTriggerEnemyTurn();
  }

  private maybeTriggerEnemyTurn(): void {
    if (!this.combat || this.combat.phase !== 'active') return;
    const active = getActiveUnit(this.combat);
    if (!active) return;
    if (active.team !== 'enemy' && !active.isSummon) return;
    this.enemyActing = true;
    this.refreshHud();
    const token = this.runToken;
    void this.runEnemyTurnLoop(token);
  }

  private executeSingleAiStep(): boolean {
    if (!this.combat) return false;
    const active = getActiveUnit(this.combat);
    if (!active || (active.team !== 'enemy' && !active.isSummon)) return false;
    const action = active.isSummon
      ? chooseNextAlliedSummonAction(this.combat)
      : chooseNextEnemyAction(this.combat);
    if (!action) return false;
    const res = action.kind === 'move'
      ? moveUnit(this.combat, active.id, action.target)
      : castSpell(this.combat, active.id, action.spellId, action.target);
    if (res.ok) {
      if (action.kind === 'move') this.sound.play('step');
      this.processCombatEvents(res.events);
    }
    return true;
  }

  private async runEnemyTurnLoop(token: number): Promise<void> {
    if (!(this.combat ? getActiveUnit(this.combat) : undefined)?.isTrainingDummy) await sleep(360);
    while (token === this.runToken && this.combat?.phase === 'active') {
      if (!this.executeSingleAiStep()) break;
      this.refreshHud();
      if (this.checkPostActionOutcome()) { this.enemyActing = false; return; }
      // oxlint-disable-next-line no-await-in-loop -- intentional sequential AI turn animation
      await sleep(420);
    }

    this.enemyActing = false;
    if (token !== this.runToken || !this.combat) return;
    if (this.combat.phase !== 'active') {
      this.refreshHud();
      this.checkPostActionOutcome();
      return;
    }
    this.processCombatEvents(endTurn(this.combat));
    this.refreshHud();
    if (this.checkPostActionOutcome()) return;
    const next = getActiveUnit(this.combat);
    if (next && (next.team === 'enemy' || next.isSummon) && this.combat.phase === 'active') this.maybeTriggerEnemyTurn();
    else if (next?.team === 'player') this.sound.play('turn');
  }

  private checkPostActionOutcome(): boolean {
    if (!this.combat) return false;
    if (this.outcomeHandled) return true;
    if (this.combat.isTraining && (this.combat.phase === 'victory' || this.combat.phase === 'defeat')) {
      this.outcomeHandled = true;
      this.enemyActing = false;
      this.sound.play(this.combat.phase === 'victory' ? 'victory' : 'defeat');
      this.openModal(() => this.hud.openTrainingSummary(this.trainingConfig), true);
      return true;
    }
    if (this.combat.phase === 'victory') {
      this.outcomeHandled = true;
      this.enemyActing = false;
      this.sound.play('victory');
      const state = this.combat;
      let gold = 0;
      let xp = 0;
      let loot: GearItem | null = null;
      let materials: Partial<Record<MaterialId, number>> = {};
      let levelUps: string[] = [];
      try {
        const rewards = calcRoomRewards(state);
        gold = rewards.gold;
        xp = rewards.xp;
        loot = rewards.loot;
        materials = rewards.materials;
        this.save.gold += gold;
        this.runGold += gold;
        this.runXp += xp;
        levelUps = grantRosterXp(this.save, xp).map((l) => `${l.name} Lv.${l.newLevel}`);
        if (loot) {
          this.save.inventory.push(loot);
          this.runLoot.push(loot);
        }
        addMaterials(this.save, materials);
        for (const [k, v] of Object.entries(materials)) {
          const id = MATERIAL_ORDER.find((m) => m === k);
          if (id && typeof v === 'number' && v > 0) {
            this.runMaterials[id] = (this.runMaterials[id] ?? 0) + v;
          }
        }
        recordKillsForQuests(this.save, state.defeatedEnemies);
        this.runKills += state.defeatedEnemies.length;
        this.runHeroHp = applyPostFightRecovery(this.runHeroHp, this.save.party, this.runBlessings, state);
        if (this.expeditionMap) {
          markCurrentNodeCleared(this.expeditionMap);
        }
        if (state.isBossRoom) {
          recordDungeonClearForQuests(this.save);
        }
        persistSave(this.save);
      } catch {
        // Always open the end-of-fight modal even if reward/save persistence fails
      }

      if (state.isBossRoom) {
        this.openModal(
          () =>
            this.hud.openRunSummary(
              true,
              TOTAL_EXPEDITION_LAYERS,
              TOTAL_EXPEDITION_LAYERS,
              this.runGold,
              this.runXp,
              this.runLoot,
              this.runKills,
              this.runMaterials,
            ),
          true,
        );
      } else {
        this.pendingMapOpen = true;
        const choices = rollBlessingChoices(this.runBlessings.map((b) => b.id));
        this.openModal(
          () =>
            this.hud.openBlessingDraft(
              state.roomIndex + 1,
              state.totalRooms,
              choices,
              gold,
              xp,
              loot,
              levelUps,
              undefined,
              materials,
            ),
          true,
        );
      }
      return true;
    }

    if (this.combat.phase === 'defeat') {
      this.outcomeHandled = true;
      this.enemyActing = false;
      this.sound.play('defeat');
      const state = this.combat;
      try {
        // Record kills from enemies defeated before wipe
        recordKillsForQuests(this.save, state.defeatedEnemies);
        this.runKills += state.defeatedEnemies.length;
        persistSave(this.save);
      } catch {
        // Always open the defeat summary modal even if save persistence fails
      }
      this.openModal(
        () =>
          this.hud.openRunSummary(
            false,
            state.roomIndex + 1,
            state.totalRooms,
            this.runGold,
            this.runXp,
            this.runLoot,
            this.runKills,
            this.runMaterials,
          ),
        true,
      );
      return true;
    }
    return false;
  }

  private handleSpellVisualEvent(ev: Extract<CombatEvent, { type: 'spell' }>): void {
    const spell = getScaledSpell(ev.spellId);
    const casterAnim = this.unitAnims.get(ev.casterId);
    if (casterAnim) {
      const fromSc = gridToScreen(ev.from, this.renderer.iso);
      const toSc = gridToScreen(ev.to, this.renderer.iso);
      const dx = toSc.x - fromSc.x;
      const dy = toSc.y - fromSc.y;
      const len = Math.hypot(dx, dy) || 1;
      const isSupport = Boolean(
        spell && (spell.targetKind === 'self' || spell.targetKind === 'ally' || spell.vfx === 'heal' || spell.vfx === 'shield' || !spell.effects.some((e) => e.kind === 'damage')),
      );
      casterAnim.facing = facingFromDelta(ev.to.x - ev.from.x, ev.to.y - ev.from.y, casterAnim.facing);
      casterAnim.attackKind = isSupport ? 'support' : 'attack';
      casterAnim.attackTimer = isSupport ? SUPPORT_DURATION : ATTACK_DURATION;
      if (!isSupport) {
        casterAnim.lungeX = (dx / len) * 14;
        casterAnim.lungeY = (dy / len) * 10;
      }
    }
    if (!spell) return;
    this.vfxList.push({ from: ev.from, to: ev.to, area: ev.area, color: spell.color, kind: spell.vfx, life: 0.42, maxLife: 0.42 });
    const sfx = spell.vfx === 'heal' ? 'heal' : spell.vfx === 'shield' ? 'shield' : spell.vfx === 'beam' ? 'magic' : spell.vfx === 'shockwave' ? 'slam' : 'hit';
    this.sound.play(sfx);
  }

  private formatDamageVisual(ev: Extract<CombatEvent, { type: 'damage' }>): { text: string; color: string; total: number; isCollision: boolean } {
    const total = ev.amount + ev.shieldAbsorbed;
    const isCollision = ev.damageType === 'collision';
    const el = ev.element ?? (ev.damageType !== 'collision' && ev.damageType !== 'poison' ? ev.damageType : undefined);
    const elMeta = el ? ELEMENTS[el] : undefined;
    const color = isCollision ? '#f39c12' : elMeta ? elMeta.color : '#22c55e';
    const icon = isCollision ? ' 💥' : elMeta ? ` ${elMeta.icon}` : ' ☠️';
    const critPrefix = ev.isCrit ? 'CRIT! ' : '';
    const text = total === 0 ? `IMMUNE${icon}` : ev.shieldAbsorbed > 0 ? `${critPrefix}-${total}${icon} (${ev.shieldAbsorbed}🛡)` : `${critPrefix}-${ev.amount}${icon}`;
    return { text, color, total, isCollision };
  }

  private handleDamageVisualEvent(
    ev: Extract<CombatEvent, { type: 'damage' }>,
    nextStack: (unitId: string) => { yOffset: number; delay: number },
  ): void {
    this.unitFlash.set(ev.unitId, 0.16);
    const targetAnim = this.unitAnims.get(ev.unitId);
    if (targetAnim) {
      targetAnim.hitTimer = 0.32;
      targetAnim.recoilX = (Math.random() > 0.5 ? 1 : -1) * 7;
      targetAnim.recoilY = -3;
    }
    const sc = gridToScreen(ev.pos, this.renderer.iso);
    const { text, color, total, isCollision } = this.formatDamageVisual(ev);
    const st = nextStack(ev.unitId);
    const life = ev.isCrit ? 1.85 : 1.7;
    this.floatingTexts.push({
      unitId: ev.unitId, x: sc.x, y: sc.y - 54 - st.yOffset, text, color,
      life, maxLife: life, holdTime: ev.isCrit ? 1.2 : 1.1,
      fontSize: ev.isCrit ? 28 : 22, isCrit: ev.isCrit, delay: st.delay,
    });
    if (isCollision || total >= 24 || ev.isCrit) {
      this.hitStopTimer = 0.055;
      this.shakeTimer = 0.18;
      this.shakeIntensity = isCollision ? 6.5 : 3.8;
    }
    this.spawnParticles(sc.x, sc.y - 24, color, 9);
  }

  private pushStatusFloatingText(
    ev: Extract<CombatEvent, { type: 'status' }>,
    nextStack: (unitId: string) => { yOffset: number; delay: number },
  ): void {
    const sc = gridToScreen(ev.pos, this.renderer.iso);
    const st = nextStack(ev.unitId);
    const stat = ev.drainResult?.stat;
    const isDrain = stat === 'ap' || stat === 'mp';
    const text = stat === 'ap' ? `${ev.label} ★` : stat === 'mp' ? `${ev.label} 🥾` : ev.label;
    const color = stat === 'ap' ? '#38bdf8' : stat === 'mp' ? '#2dd4bf' : ev.color;
    const life = isDrain ? 1.8 : 1.65;
    this.floatingTexts.push({
      unitId: ev.unitId, x: sc.x, y: sc.y - 54 - st.yOffset,
      text, color, life, maxLife: life,
      holdTime: isDrain ? 1.15 : 1.05, fontSize: isDrain ? 21 : 18, delay: st.delay,
    });
  }

  private handleStatusOrZoneVisualEvent(
    ev: CombatEvent,
    nextStack: (unitId: string) => { yOffset: number; delay: number },
  ): void {
    if (ev.type === 'status') {
      this.pushStatusFloatingText(ev, nextStack);
      return;
    }
    if (ev.type === 'zone_place' || ev.type === 'zone_trigger') {
      const sc = gridToScreen(ev.pos, this.renderer.iso);
      const isTrig = ev.type === 'zone_trigger';
      const color = isTrig ? '#fde047' : ev.zoneKind === 'trap' ? '#f59e0b' : '#c084fc';
      this.floatingTexts.push({
        x: sc.x, y: sc.y - (isTrig ? 46 : 42),
        text: isTrig ? `⚡ ${ev.name}` : ev.name, color,
        life: 1.65, maxLife: 1.65, holdTime: 1.05, fontSize: 18,
      });
      this.sound.play(isTrig ? (ev.zoneKind === 'trap' ? 'slam' : 'magic') : 'shield');
      return;
    }
    if (ev.type === 'boss_phase') {
      const sc = gridToScreen(ev.pos, this.renderer.iso);
      this.floatingTexts.push({ unitId: ev.unitId, x: sc.x, y: sc.y - 76, text: ev.label, color: '#f59e0b', life: 1.9, maxLife: 1.9, holdTime: 1.25, fontSize: 24, isCrit: true });
      this.hud.showTurnBanner('👑 Royal Gobking enters Phase 2!', true);
      this.sound.play('slam');
      this.shakeTimer = 0.35; this.shakeIntensity = 7;
      this.spawnParticles(sc.x, sc.y - 26, '#f59e0b', 18);
    }
  }

  private pushBadgeEvent(
    ev: Extract<CombatEvent, { type: 'shield' | 'buff' | 'tackle' }>,
    nextStack: (unitId: string) => { yOffset: number; delay: number },
  ): void {
    const sc = gridToScreen(ev.pos, this.renderer.iso);
    const st = nextStack(ev.unitId);
    const meta =
      ev.type === 'shield'
        ? { text: `+${ev.amount} 🛡`, color: '#5dade2', fontSize: 22 }
        : ev.type === 'buff'
          ? { text: ev.label, color: '#f9e79f', fontSize: 18 }
          : { text: `🔒 -${ev.mpTax}MP -${ev.apTax}AP`, color: '#fbbf24', fontSize: 20 };
    this.floatingTexts.push({
      unitId: ev.unitId, x: sc.x, y: sc.y - 54 - st.yOffset,
      ...meta, life: 1.7, maxLife: 1.7, holdTime: 1.1, delay: st.delay,
    });
  }

  private processSingleCombatEvent(
    ev: CombatEvent,
    nextStack: (unitId: string) => { yOffset: number; delay: number },
  ): void {
    if (ev.type === 'spell') { this.handleSpellVisualEvent(ev); return; }
    if (ev.type === 'damage') { this.handleDamageVisualEvent(ev, nextStack); return; }
    if (ev.type === 'heal' && ev.amount > 0) {
      const sc = gridToScreen(ev.pos, this.renderer.iso);
      const color = ev.element ? ELEMENTS[ev.element].color : '#2ecc71';
      const st = nextStack(ev.unitId);
      this.floatingTexts.push({ unitId: ev.unitId, x: sc.x, y: sc.y - 54 - st.yOffset, text: `+${ev.amount}${ev.element ? ` ${ELEMENTS[ev.element].icon}` : ''}`, color, life: 1.7, maxLife: 1.7, holdTime: 1.1, fontSize: 22, delay: st.delay });
      this.spawnParticles(sc.x, sc.y - 22, color, 6);
      return;
    }
    if (ev.type === 'shield' || ev.type === 'buff' || ev.type === 'tackle') {
      this.pushBadgeEvent(ev, nextStack);
      return;
    }
    if (ev.type === 'death') {
      const u = this.combat?.units.find((x) => x.id === ev.unitId);
      if (u) this.dyingUnits.push({ unit: u, pos: { ...ev.pos }, facing: this.unitAnims.get(u.id)?.facing ?? 'se', progress: 0 });
      return;
    }
    this.handleStatusOrZoneVisualEvent(ev, nextStack);
  }

  private processCombatEvents(events: CombatEvent[]): void {
    const affectedUnitIds = new Set<string>();
    for (const ev of events) {
      if (ev.type === 'damage' || (ev.type === 'heal' && ev.amount > 0) || ev.type === 'shield' || ev.type === 'buff' || ev.type === 'status' || ev.type === 'tackle') {
        affectedUnitIds.add(ev.unitId);
      }
    }
    if (affectedUnitIds.size > 0) {
      this.floatingTexts = this.floatingTexts.filter((ft) => !ft.unitId || !affectedUnitIds.has(ft.unitId));
    }
    const unitStack = new Map<string, number>();
    const nextStack = (unitId: string): { yOffset: number; delay: number } => {
      const idx = unitStack.get(unitId) ?? 0;
      unitStack.set(unitId, idx + 1);
      return { yOffset: idx * 28, delay: idx * 0.06 };
    };
    for (const ev of events) this.processSingleCombatEvent(ev, nextStack);
  }

  private loop(ts: number): void {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.elapsed += dt;

    this.update(dt);
    this.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  private stepHubWalk(dt: number): boolean {
    if (this.mode !== 'hub' || this.hubWalkPath.length === 0) return false;
    this.hubWalkTimer += dt;
    if (this.hubWalkTimer < 0.14) return false;
    this.hubWalkTimer = 0;
    const next = this.hubWalkPath.shift();
    if (!next) return true;
    this.hubPlayerAnim.facing = facingFromDelta(next.x - this.save.hubPos.x, next.y - this.save.hubPos.y, this.hubPlayerAnim.facing);
    this.save.hubPos = { ...next };
    const map = HUB_MAPS[this.save.currentHubMap];
    const exit = map.exits.find((e) => samePos(e.pos, next));
    if (exit) {
      this.hubWalkPath = [];
      this.pendingNpcId = null; this.pendingInteractableId = null; this.pendingPortal = false;
      this.hoveredInteractableId = null;
      this.save.currentHubMap = exit.targetMap;
      this.save.hubPos = { ...exit.targetSpawn };
      this.hubVisualPos = { ...exit.targetSpawn };
      this.hoverCell = null; this.particles = [];
      this.renderer.panX = 0; this.renderer.panY = 0;
      persistSave(this.save);
      this.sound.play('turn');
      this.refreshHud();
      return true;
    }
    if (this.hubWalkPath.length > 0) return false;
    persistSave(this.save);
    this.resolvePendingHubArrival(map);
    return false;
  }

  private resolvePendingHubArrival(map: (typeof HUB_MAPS)[keyof typeof HUB_MAPS]): void {
    if (this.pendingInteractableId) {
      const it = map.interactables?.find((x) => x.id === this.pendingInteractableId);
      this.pendingInteractableId = null;
      if (it) this.triggerHubInteractable(map, it);
      return;
    }
    if (this.pendingNpcId) {
      const npc = map.npcs.find((n) => n.id === this.pendingNpcId);
      this.pendingNpcId = null;
      if (npc) this.openModal(() => this.hud.openNpcModal(npc, this.save));
      return;
    }
    if (this.pendingPortal) {
      this.pendingPortal = false;
      this.startNewRun();
    }
  }

  private stepCombatUnitAnims(dt: number): void {
    if (!this.combat) return;
    for (const u of this.combat.units) {
      const cur = this.unitVisualPos.get(u.id);
      let anim = this.unitAnims.get(u.id);
      if (!anim) {
        anim = createDefaultAnim(u.team === 'player' ? 'se' : 'nw');
        this.unitAnims.set(u.id, anim);
      }
      if (!cur) {
        this.unitVisualPos.set(u.id, { ...u.pos });
      } else {
        const dx = u.pos.x - cur.x;
        const dy = u.pos.y - cur.y;
        const moving = Math.hypot(dx, dy) > 0.04;
        anim.moving = moving;
        if (moving) {
          anim.walkPhase += dt * 7.5;
          anim.facing = facingFromDelta(dx, dy, anim.facing);
        }
        cur.x += dx * Math.min(1, dt * 14);
        cur.y += dy * Math.min(1, dt * 14);
      }
      anim.attackTimer = Math.max(0, anim.attackTimer - dt);
      anim.hitTimer = Math.max(0, anim.hitTimer - dt);
      anim.lungeX *= Math.max(0, 1 - dt * 12);
      anim.lungeY *= Math.max(0, 1 - dt * 12);
      anim.recoilX *= Math.max(0, 1 - dt * 14);
      anim.recoilY *= Math.max(0, 1 - dt * 14);
    }
  }

  private stepTransientEffects(dt: number): void {
    for (const dy of this.dyingUnits) dy.progress += dt * 1.9;
    this.dyingUnits = this.dyingUnits.filter((dy) => dy.progress < 1);

    for (const [id, t] of this.unitFlash) {
      const next = t - dt;
      if (next <= 0) this.unitFlash.delete(id);
      else this.unitFlash.set(id, next);
    }

    for (const ft of this.floatingTexts) {
      if ((ft.delay ?? 0) > 0) {
        ft.delay = Math.max(0, (ft.delay ?? 0) - dt);
        continue;
      }
      const elapsed = ft.maxLife - ft.life;
      ft.y -= (elapsed < ft.holdTime ? 14 : 26) * dt;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    for (const v of this.vfxList) v.life -= dt;
    this.vfxList = this.vfxList.filter((v) => v.life > 0);

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity ?? 120) * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
  }

  private update(dt: number): void {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }
    if (this.stepHubWalk(dt)) return;
    const hdx = this.save.hubPos.x - this.hubVisualPos.x;
    const hdy = this.save.hubPos.y - this.hubVisualPos.y;
    const hMoving = Math.hypot(hdx, hdy) > 0.04;
    this.hubPlayerAnim.moving = hMoving;
    if (hMoving) this.hubPlayerAnim.walkPhase += dt * 7;
    this.hubPlayerAnim.attackTimer = Math.max(0, this.hubPlayerAnim.attackTimer - dt);
    this.hubPlayerAnim.hitTimer = Math.max(0, this.hubPlayerAnim.hitTimer - dt);
    this.hubVisualPos.x += hdx * Math.min(1, dt * 14);
    this.hubVisualPos.y += hdy * Math.min(1, dt * 14);
    this.stepCombatUnitAnims(dt);

    const isVoidHub = this.mode === 'hub' && HUB_MAPS[this.save.currentHubMap].backdropMode === 'void';
    this.ambientTimer += dt;
    if (!isVoidHub && this.ambientTimer >= 0.35 && this.particles.length < 48) {
      this.ambientTimer = 0;
      const roomIdx = this.mode === 'combat' && this.combat ? this.combat.roomIndex : -1;
      const col = roomIdx === 4 ? '#f39c12' : roomIdx === 3 ? '#d2b4de' : '#fff9c4';
      this.particles.push({
        x: Math.random() * window.innerWidth,
        y: window.innerHeight * (0.2 + Math.random() * 0.65),
        vx: 8 + Math.random() * 14,
        vy: -10 - Math.random() * 12,
        size: 1.8 + Math.random() * 1.8,
        color: col,
        life: 3.2,
        maxLife: 3.2,
        gravity: 0,
      });
    }
    this.stepTransientEffects(dt);
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 80;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 2.5 + Math.random() * 2.5,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  private computeCombatOverlays(state: CombatState, active: CombatState['units'][number] | undefined, spell: ReturnType<typeof getScaledSpell> | null, highlightedUnitId: string | null) {
    const isPlayerActive = Boolean(active && active.team === 'player' && !this.enemyActing);
    let reachableCells: Map<string, GridPos[]> | undefined;
    let hoverLock = null;
    let hoverPath: GridPos[] | undefined;
    let rangeCells = undefined;
    let hoverAoE: GridPos[] | undefined;
    let spellPreviews = undefined;
    let enemyThreat: { moveCells: GridPos[]; attackCells: GridPos[] } | null = null;

    if (!spell && highlightedUnitId) {
      const hu = state.units.find((u) => u.id === highlightedUnitId && u.alive && u.team === 'enemy');
      if (hu) enemyThreat = getEnemyThreatCells(state, hu);
    }
    if (isPlayerActive && active) {
      if (spell) {
        rangeCells = getSpellRangeCells(active, spell, state.tiles, state.units);
        const hc = this.hoverCell;
        const hit = hc ? rangeCells.find((c) => samePos(c.pos, hc) && c.inLoS) : undefined;
        if (hit) {
          hoverAoE = getAoECells(active.pos, hit.pos, spell.aoe, state.width, state.height);
          spellPreviews = previewSpellEffect(state, active, spell, hit.pos);
        }
      } else if (active.mp > 0) {
        const res = getReachableCellsForUnit(state, active);
        reachableCells = res.cells;
        hoverLock = res.lock;
        if (this.hoverCell) hoverPath = reachableCells.get(posKey(this.hoverCell));
      }
    }
    return { reachableCells, hoverLock, hoverPath, rangeCells, hoverAoE, spellPreviews, enemyThreat };
  }

  private render(): void {
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    if (this.mode === 'hub') {
      const map = HUB_MAPS[this.save.currentHubMap];
      this.renderer.render({
        mode: 'hub', time: this.elapsed, hoverCell: this.hoverCell, hubMap: map,
        hubPlayerPos: this.save.hubPos, hubPlayerVisual: this.hubVisualPos, hubPlayerAnim: this.hubPlayerAnim,
        hoveredInteractableId: this.hoveredInteractableId, quests: this.save.quests,
        unitVisualPos: this.unitVisualPos, unitAnims: this.unitAnims, unitFlash: this.unitFlash,
        dyingUnits: this.dyingUnits, floatingTexts: this.floatingTexts, vfxList: this.vfxList, particles: this.particles,
        shakeX, shakeY,
      });
      return;
    }

    const state = this.combat;
    if (!state) return;
    const active = state.phase === 'active' ? getActiveUnit(state) : undefined;
    const isPlayerActive = Boolean(active && active.team === 'player' && !this.enemyActing);
    const spell = isPlayerActive && active && this.selectedSpellId ? getScaledSpell(this.selectedSpellId, active.spellRanks?.[this.selectedSpellId] ?? 1) ?? null : null;
    const highlightedUnitId = this.hoveredTimelineUnitId ?? this.hoveredBoardUnitId;
    const { reachableCells, hoverLock, hoverPath, rangeCells, hoverAoE, spellPreviews, enemyThreat } =
      this.computeCombatOverlays(state, active, spell, highlightedUnitId);

    this.renderer.render({
      mode: 'combat', time: this.elapsed, hoverCell: this.hoverCell, combat: state,
      activeUnitId: active?.id, highlightedUnitId, enemyThreat, selectedPrepHeroId: this.selectedPrepHeroId,
      reachableCells,
      hoverLock,
      hoverPath,
      rangeCells,
      hoverAoE,
      spellPreviews,
      logCastPreview: this.hoveredLogPreview,
      selectedSpell: spell,
      unitVisualPos: this.unitVisualPos,
      unitAnims: this.unitAnims,
      unitFlash: this.unitFlash,
      dyingUnits: this.dyingUnits,
      floatingTexts: this.floatingTexts,
      vfxList: this.vfxList,
      particles: this.particles,
      shakeX,
      shakeY,
    });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// oxlint-disable-next-line no-new -- app self-mounts to the DOM
new GameApp();
