import { SoundEngine } from './audio.ts';
import { HUB_MAPS } from './data/hubMaps.ts';
import { SPELLS } from './data/spells.ts';
import { chooseNextEnemyAction } from './engine/ai.ts';
import {
  calcArmorMitigationPct,
  castSpell,
  endTurn,
  getActiveUnit,
  getEnemyThreatCells,
  getUnitAt,
  moveUnit,
  placeOrSwapHeroInPrep,
  previewSpellEffect,
  startCombat,
} from './engine/combat.ts';
import {
  calcRoomRewards,
  generateDungeonRoom,
  rollBlessingChoices,
  TOTAL_DUNGEON_ROOMS,
} from './engine/dungeon.ts';
import {
  buildOccupiedSet,
  findPath,
  getAoECells,
  getReachableCells,
  getSpellRangeCells,
} from './engine/grid.ts';
import { gridToScreen, inBounds, posKey, samePos, screenToGrid } from './engine/iso.ts';
import {
  buyShopItem,
  equipItem,
  grantPartyXp,
  recordDungeonClearForQuests,
  recordKillsForQuests,
  sellInventoryItem,
  turnInQuest,
  unequipItem,
} from './engine/progression.ts';
import { clearSave, createInitialSave, loadSave, persistSave } from './engine/save.ts';
import {
  CanvasRenderer,
  type DyingUnitVisual,
  type FloatingText,
  type Particle,
  type SpellVfx,
} from './render/canvasRenderer.ts';
import { createDefaultAnim, type UnitAnimState } from './render/sprites.ts';
import type { Blessing, CombatEvent, CombatState, GearItem, GridPos, SaveState } from './types.ts';
import { HudView } from './ui/hud.ts';

class GameApp {
  private save: SaveState;
  private sound = new SoundEngine();
  private canvas: HTMLCanvasElement;
  private renderer: CanvasRenderer;
  private hud: HudView;

  private mode: 'hub' | 'combat' = 'hub';
  private modalOpen = false;
  private hoverCell: GridPos | null = null;

  // Hub movement
  private hubVisualPos: GridPos;
  private hubWalkPath: GridPos[] = [];
  private hubWalkTimer = 0;
  private pendingNpcId: string | null = null;
  private pendingPortal = false;

  // Run & Combat state
  private combat: CombatState | null = null;
  private runBlessings: Blessing[] = [];
  private runGold = 0;
  private runXp = 0;
  private runLoot: GearItem[] = [];
  private runKills = 0;
  private pendingRoomAdvance = false;

  private selectedSpellId: string | null = null;
  private selectedPrepHeroId: string | null = null;
  private hoveredTimelineUnitId: string | null = null;
  private hoveredBoardUnitId: string | null = null;
  private enemyActing = false;
  private runToken = 0;

  // Visual effects
  private hubPlayerAnim: UnitAnimState = createDefaultAnim(1);
  private unitVisualPos = new Map<string, GridPos>();
  private unitAnims = new Map<string, UnitAnimState>();
  private unitFlash = new Map<string, number>();
  private dyingUnits: DyingUnitVisual[] = [];
  private combatLog: { text: string; kind: string }[] = [];
  private floatingTexts: FloatingText[] = [];
  private vfxList: SpellVfx[] = [];
  private particles: Particle[] = [];
  private ambientTimer = 0;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private panning = false;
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

    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new CanvasRenderer(this.canvas);
    this.hud = new HudView({
      onOpenParty: () => this.openModal(() => this.hud.openPartyModal(this.save)),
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
      onZoomChange: (delta) => {
        this.renderer.setZoom(this.renderer.zoom + delta);
        this.refreshHud();
      },
      onZoomReset: () => {
        this.renderer.resetCamera();
        this.refreshHud();
      },
      onEnterDungeon: () => this.startNewRun(),
      onSelectSpell: (spellId) => {
        this.sound.play('click');
        this.selectedSpellId = spellId;
        this.refreshHud();
      },
      onHoverTimelineUnit: (unitId) => {
        this.hoveredTimelineUnitId = unitId;
        this.updateInspectPillForUnit(unitId ?? this.hoveredBoardUnitId);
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
      onBuyItem: (item) => {
        if (buyShopItem(this.save, item)) {
          persistSave(this.save);
          this.sound.play('click');
          this.hud.showToast(`Bought ${item.name}`);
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
      onPickBlessing: (blessing) => {
        this.runBlessings.push(blessing);
        this.sound.play('heal');
        this.closeModal();
        this.hud.showToast(`Blessing gained: ${blessing.name}`);
        if (this.pendingRoomAdvance && this.combat) {
          this.pendingRoomAdvance = false;
          this.startRoom(this.combat.roomIndex + 1);
        }
      },
      onReturnToHub: () => this.exitToHub(false),
      onNextRoom: () => {
        if (this.combat) this.startRoom(this.combat.roomIndex + 1);
      },
      onRestartDungeon: () => this.startNewRun(),
    });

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
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panOrigX = this.renderer.panX;
        this.panOrigY = this.renderer.panY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.panning = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (this.panning) {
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

      if (this.mode === 'combat' && this.combat && this.hoverCell) {
        const u = getUnitAt(this.combat, this.hoverCell);
        this.hoveredBoardUnitId = u?.id ?? null;
        this.hud.setHoveredTimelineBadge(this.hoveredBoardUnitId);
        this.updateInspectPillForUnit(this.hoveredBoardUnitId ?? this.hoveredTimelineUnitId);
      } else {
        this.hoveredBoardUnitId = null;
        this.hud.setHoveredTimelineBadge(null);
        this.hud.setInspectUnit(null);
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverCell = null;
      this.hoveredBoardUnitId = null;
      this.hud.setHoveredTimelineBadge(null);
      this.hud.setInspectUnit(null);
    });

    this.canvas.addEventListener('click', (e) => {
      if (this.modalOpen || this.enemyActing) return;
      const rect = this.canvas.getBoundingClientRect();
      const cell = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, this.renderer.iso);
      if (this.mode === 'hub') {
        this.handleHubClick(cell);
      } else {
        this.handleCombatClick(cell);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.modalOpen) {
        if (e.key === 'Escape') this.closeModal();
        return;
      }
      if (this.mode !== 'combat' || !this.combat || this.enemyActing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (this.combat.phase === 'prep') {
          this.beginCombatPhase();
        } else {
          this.handleEndTurn();
        }
        return;
      }
      if (e.key === 'Escape') {
        this.selectedSpellId = null;
        this.refreshHud();
        return;
      }
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && this.combat.phase === 'active') {
        const active = getActiveUnit(this.combat);
        if (active && active.team === 'player' && active.spellIds[idx]) {
          const sid = active.spellIds[idx];
          this.selectedSpellId = this.selectedSpellId === sid ? null : sid;
          this.sound.play('click');
          this.refreshHud();
        }
      }
    });
  }

  private updateInspectPillForUnit(unitId: string | null): void {
    if (!this.combat || !unitId) {
      this.hud.setInspectUnit(null);
      return;
    }
    const u = this.combat.units.find((x) => x.id === unitId && x.alive);
    if (!u) {
      this.hud.setInspectUnit(null);
      return;
    }
    const sh = u.shield > 0 ? ` • 🛡 ${u.shield}` : '';
    const mit = calcArmorMitigationPct(u.armor);
    let kitHtml = '';
    if (u.team === 'enemy') {
      const kit = u.spellIds
        .map((id) => SPELLS[id])
        .filter(Boolean)
        .map((s) => {
          const dmgEff = s.effects.find((e) => e.kind === 'damage');
          const healEff = s.effects.find((e) => e.kind === 'heal');
          const tag = dmgEff
            ? `${dmgEff.amount} dmg`
            : healEff
              ? `+${healEff.amount} HP`
              : `${s.apCost} AP`;
          return `${s.name} (rng ${s.maxRange}, ${tag})`;
        })
        .join(' • ');
      if (kit) kitHtml = `<div class="inspect-kit">${kit}</div>`;
    }
    this.hud.setInspectUnit(
      `<div class="inspect-pill-row"><span>${u.name}</span><span>❤ ${u.hp}/${u.maxHp}${sh}</span><span>⚡ ${u.ap} AP</span><span>🥾 ${u.mp} MP</span><span>🛡 ${u.armor} Armor (-${mit}%)</span></div>${kitHtml}`,
    );
  }

  private openModal(fn: () => void): void {
    this.modalOpen = true;
    this.hoverCell = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.selectedSpellId = null;
    this.hud.setInspectUnit(null);
    fn();
  }

  private closeModal(): void {
    this.modalOpen = false;
    this.hud.closeModal();
    this.refreshHud();
  }

  private refreshHud(): void {
    const hubMap = HUB_MAPS[this.save.currentHubMap];
    this.hud.renderTop(this.mode, this.save, hubMap, this.combat, this.runBlessings, this.renderer.zoom);
    if (this.mode === 'hub') {
      this.hud.renderHubBottom(hubMap);
      this.hud.renderCombatLog(null);
    } else if (this.combat) {
      this.hud.renderCombatBottom(this.combat, this.selectedSpellId, this.enemyActing);
      this.hud.renderCombatLog(this.combat.phase === 'active' ? this.combatLog : null);
    }
  }

  private handleHubClick(cell: GridPos): void {
    const map = HUB_MAPS[this.save.currentHubMap];
    if (!inBounds(cell, map.width, map.height)) return;

    this.pendingNpcId = null;
    this.pendingPortal = false;

    const npc = map.npcs.find((n) => samePos(n.pos, cell));
    if (npc) {
      const blocked = new Set(map.npcs.filter((n) => n.id !== npc.id).map((n) => posKey(n.pos)));
      // Walk adjacent or open directly if already close
      if (Math.abs(this.save.hubPos.x - npc.pos.x) + Math.abs(this.save.hubPos.y - npc.pos.y) <= 2) {
        this.sound.play('click');
        this.openModal(() => this.hud.openNpcModal(npc, this.save));
        return;
      }
      const adjCandidates: GridPos[] = [
        { x: npc.pos.x + 1, y: npc.pos.y },
        { x: npc.pos.x - 1, y: npc.pos.y },
        { x: npc.pos.x, y: npc.pos.y + 1 },
        { x: npc.pos.x, y: npc.pos.y - 1 },
      ];
      let bestPath: GridPos[] = [];
      for (const a of adjCandidates) {
        const p = findPath(this.save.hubPos, a, map.tiles, blocked);
        if (p.length > 0 && (bestPath.length === 0 || p.length < bestPath.length)) bestPath = p;
      }
      if (bestPath.length > 0) {
        this.hubWalkPath = bestPath;
        this.pendingNpcId = npc.id;
      } else {
        this.openModal(() => this.hud.openNpcModal(npc, this.save));
      }
      return;
    }

    if (map.portal && samePos(map.portal.pos, cell)) {
      if (Math.abs(this.save.hubPos.x - cell.x) + Math.abs(this.save.hubPos.y - cell.y) <= 1) {
        this.startNewRun();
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

  private startNewRun(): void {
    this.runToken += 1;
    this.closeModal();
    this.runBlessings = [];
    this.runGold = 0;
    this.runXp = 0;
    this.runLoot = [];
    this.runKills = 0;
    this.pendingRoomAdvance = false;
    this.startRoom(0);
  }

  private startRoom(roomIndex: number): void {
    this.mode = 'combat';
    this.enemyActing = false;
    this.selectedSpellId = null;
    this.selectedPrepHeroId = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.hoverCell = null;
    this.floatingTexts = [];
    this.vfxList = [];
    this.particles = [];
    this.dyingUnits = [];
    this.combatLog = [];
    this.hitStopTimer = 0;
    this.renderer.panX = 0;
    this.renderer.panY = 0;

    this.combat = generateDungeonRoom(roomIndex, this.save.party, this.runBlessings);
    this.sound.setTrack(this.combat.isBossRoom ? 'boss' : 'dungeon');
    this.unitVisualPos.clear();
    this.unitAnims.clear();
    this.unitFlash.clear();
    for (const u of this.combat.units) {
      this.unitVisualPos.set(u.id, { ...u.pos });
      this.unitAnims.set(u.id, createDefaultAnim(u.team === 'player' ? 1 : -1));
    }
    this.sound.play('turn');
    this.refreshHud();
    if (this.combat.isBossRoom) {
      this.hud.showTurnBanner('Boss Fight: Royal Gobking!', true);
    }
  }

  private exitToHub(showRetreatToast: boolean): void {
    this.runToken += 1;
    this.combat = null;
    this.enemyActing = false;
    this.mode = 'hub';
    this.runBlessings = [];
    this.selectedSpellId = null;
    this.selectedPrepHeroId = null;
    this.hoveredTimelineUnitId = null;
    this.hoveredBoardUnitId = null;
    this.hoverCell = null;
    this.hubWalkPath = [];
    this.hubVisualPos = { ...this.save.hubPos };
    this.dyingUnits = [];
    this.combatLog = [];
    this.renderer.panX = 0;
    this.renderer.panY = 0;
    this.hud.setInspectUnit(null);
    this.hud.renderCombatLog(null);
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
    this.maybeTriggerEnemyTurn();
  }

  private handleCombatClick(cell: GridPos): void {
    const state = this.combat;
    if (!state || !inBounds(cell, state.width, state.height)) return;

    if (state.phase === 'prep') {
      const clickedHero = getUnitAt(state, cell);
      if (clickedHero && clickedHero.team === 'player' && !this.selectedPrepHeroId) {
        this.selectedPrepHeroId = clickedHero.id;
        this.sound.play('click');
        return;
      }
      if (this.selectedPrepHeroId) {
        if (clickedHero && clickedHero.id === this.selectedPrepHeroId) {
          this.selectedPrepHeroId = null;
          return;
        }
        const ok = placeOrSwapHeroInPrep(state, this.selectedPrepHeroId, cell);
        if (ok) {
          for (const u of state.units) {
            if (u.team === 'player') this.unitVisualPos.set(u.id, { ...u.pos });
          }
          this.sound.play('step');
          this.selectedPrepHeroId = null;
        } else if (clickedHero && clickedHero.team === 'player') {
          this.selectedPrepHeroId = clickedHero.id;
        }
      }
      return;
    }

    if (state.phase !== 'active') return;
    const active = getActiveUnit(state);
    if (!active || active.team !== 'player') return;

    // Spell cast
    if (this.selectedSpellId) {
      const res = castSpell(state, active.id, this.selectedSpellId, cell);
      if (res.ok) {
        this.processCombatEvents(res.events);
        const spell = SPELLS[this.selectedSpellId];
        if (active.ap < (spell?.apCost ?? 99) || (active.cooldowns[this.selectedSpellId] ?? 0) > 0) {
          this.selectedSpellId = null;
        }
        this.refreshHud();
        this.checkPostActionOutcome();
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
      this.refreshHud();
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
    const next = getActiveUnit(this.combat);
    if (next) {
      this.hud.showTurnBanner(`Round ${this.combat.round} — ${next.name}'s Turn`, Boolean(next.isBoss));
    }
    this.refreshHud();
    this.maybeTriggerEnemyTurn();
  }

  private maybeTriggerEnemyTurn(): void {
    if (!this.combat || this.combat.phase !== 'active') return;
    const active = getActiveUnit(this.combat);
    if (!active || active.team !== 'enemy') return;
    this.enemyActing = true;
    this.refreshHud();
    const token = this.runToken;
    void this.runEnemyTurnLoop(token);
  }

  private async runEnemyTurnLoop(token: number): Promise<void> {
    await sleep(360);
    while (token === this.runToken && this.combat && this.combat.phase === 'active') {
      const active = getActiveUnit(this.combat);
      if (!active || active.team !== 'enemy') break;

      const action = chooseNextEnemyAction(this.combat);
      if (!action) break;

      if (action.kind === 'move') {
        const res = moveUnit(this.combat, active.id, action.target);
        if (res.ok) {
          this.sound.play('step');
          this.processCombatEvents(res.events);
        }
      } else {
        const res = castSpell(this.combat, active.id, action.spellId, action.target);
        if (res.ok) {
          this.processCombatEvents(res.events);
        }
      }
      this.refreshHud();
      if (this.checkPostActionOutcome()) {
        this.enemyActing = false;
        return;
      }
      await sleep(420);
    }

    if (token !== this.runToken || !this.combat || this.combat.phase !== 'active') {
      this.enemyActing = false;
      return;
    }
    const events = endTurn(this.combat);
    this.processCombatEvents(events);
    this.enemyActing = false;
    this.refreshHud();

    const next = getActiveUnit(this.combat);
    if (next && next.team === 'enemy' && this.combat.phase === 'active') {
      this.maybeTriggerEnemyTurn();
    } else if (next && next.team === 'player') {
      this.sound.play('turn');
    }
  }

  private checkPostActionOutcome(): boolean {
    if (!this.combat) return false;
    if (this.combat.phase === 'victory') {
      this.sound.play('victory');
      const state = this.combat;
      const rewards = calcRoomRewards(state);
      this.save.gold += rewards.gold;
      this.runGold += rewards.gold;
      this.runXp += rewards.xp;
      const levelUps = grantPartyXp(this.save.party, rewards.xp).map((l) => `${l.name} Lv.${l.newLevel}`);
      if (rewards.loot) {
        this.save.inventory.push(rewards.loot);
        this.runLoot.push(rewards.loot);
      }
      recordKillsForQuests(this.save, state.defeatedEnemies);
      this.runKills += state.defeatedEnemies.length;

      if (state.isBossRoom) {
        recordDungeonClearForQuests(this.save);
        persistSave(this.save);
        this.openModal(() =>
          this.hud.openRunSummary(
            true,
            TOTAL_DUNGEON_ROOMS,
            TOTAL_DUNGEON_ROOMS,
            this.runGold,
            this.runXp,
            this.runLoot,
            this.runKills,
          ),
        );
      } else {
        persistSave(this.save);
        this.pendingRoomAdvance = true;
        const choices = rollBlessingChoices(this.runBlessings.map((b) => b.id));
        this.openModal(() =>
          this.hud.openBlessingDraft(
            state.roomIndex + 1,
            TOTAL_DUNGEON_ROOMS,
            choices,
            rewards.gold,
            rewards.xp,
            rewards.loot,
            levelUps,
          ),
        );
      }
      return true;
    }

    if (this.combat.phase === 'defeat') {
      this.sound.play('defeat');
      const state = this.combat;
      // Record kills from enemies defeated before wipe
      recordKillsForQuests(this.save, state.defeatedEnemies);
      this.runKills += state.defeatedEnemies.length;
      persistSave(this.save);
      this.openModal(() =>
        this.hud.openRunSummary(
          false,
          state.roomIndex + 1,
          TOTAL_DUNGEON_ROOMS,
          this.runGold,
          this.runXp,
          this.runLoot,
          this.runKills,
        ),
      );
      return true;
    }
    return false;
  }

  private pushLog(text: string, kind: string): void {
    this.combatLog.unshift({ text, kind });
    if (this.combatLog.length > 6) this.combatLog.length = 6;
  }

  private processCombatEvents(events: CombatEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'log') {
        this.pushLog(ev.text, 'info');
      } else if (ev.type === 'spell') {
        const spell = SPELLS[ev.spellId];
        const casterAnim = this.unitAnims.get(ev.casterId);
        if (casterAnim) {
          const fromSc = gridToScreen(ev.from, this.renderer.iso);
          const toSc = gridToScreen(ev.to, this.renderer.iso);
          const dx = toSc.x - fromSc.x;
          const dy = toSc.y - fromSc.y;
          const len = Math.hypot(dx, dy) || 1;
          if (Math.abs(dx) > 4) casterAnim.facing = dx >= 0 ? 1 : -1;
          casterAnim.lungeX = (dx / len) * 14;
          casterAnim.lungeY = (dy / len) * 10;
        }
        if (spell) {
          this.vfxList.push({
            from: ev.from,
            to: ev.to,
            area: ev.area,
            color: spell.color,
            kind: spell.vfx,
            life: 0.42,
            maxLife: 0.42,
          });
          if (spell.vfx === 'heal') this.sound.play('heal');
          else if (spell.vfx === 'shield') this.sound.play('shield');
          else if (spell.vfx === 'beam') this.sound.play('magic');
          else if (spell.vfx === 'shockwave') this.sound.play('slam');
          else this.sound.play('hit');
        }
      } else if (ev.type === 'damage') {
        this.unitFlash.set(ev.unitId, 0.16);
        const targetAnim = this.unitAnims.get(ev.unitId);
        if (targetAnim) {
          targetAnim.recoilX = (Math.random() > 0.5 ? 1 : -1) * 7;
          targetAnim.recoilY = -3;
        }
        const sc = gridToScreen(ev.pos, this.renderer.iso);
        const total = ev.amount + ev.shieldAbsorbed;
        const unitName = this.combat?.units.find((u) => u.id === ev.unitId)?.name ?? 'Unit';
        const color =
          ev.damageType === 'collision' ? '#f39c12' : ev.damageType === 'magical' ? '#85c1e9' : '#ff6b6b';
        this.floatingTexts.push({
          x: sc.x + (Math.random() - 0.5) * 14,
          y: sc.y - 48,
          text: ev.shieldAbsorbed > 0 ? `-${total} (${ev.shieldAbsorbed}🛡)` : `-${ev.amount}`,
          color,
          life: 0.95,
          maxLife: 0.95,
        });
        this.pushLog(
          `${unitName} took ${total} ${ev.damageType} dmg${ev.shieldAbsorbed > 0 ? ` (${ev.shieldAbsorbed} blocked)` : ''}`,
          ev.damageType === 'collision' ? 'collision' : 'damage',
        );
        if (ev.damageType === 'collision' || total >= 24) {
          this.hitStopTimer = 0.055;
          this.shakeTimer = 0.18;
          this.shakeIntensity = ev.damageType === 'collision' ? 6.5 : 3.8;
        }
        this.spawnParticles(sc.x, sc.y - 24, color, 9);
      } else if (ev.type === 'heal' && ev.amount > 0) {
        const sc = gridToScreen(ev.pos, this.renderer.iso);
        const unitName = this.combat?.units.find((u) => u.id === ev.unitId)?.name ?? 'Unit';
        this.floatingTexts.push({
          x: sc.x,
          y: sc.y - 52,
          text: `+${ev.amount}`,
          color: '#2ecc71',
          life: 0.95,
          maxLife: 0.95,
        });
        this.pushLog(`${unitName} healed +${ev.amount} HP`, 'heal');
        this.spawnParticles(sc.x, sc.y - 22, '#2ecc71', 6);
      } else if (ev.type === 'shield') {
        const sc = gridToScreen(ev.pos, this.renderer.iso);
        const unitName = this.combat?.units.find((u) => u.id === ev.unitId)?.name ?? 'Unit';
        this.floatingTexts.push({
          x: sc.x,
          y: sc.y - 52,
          text: `+${ev.amount} 🛡`,
          color: '#5dade2',
          life: 0.95,
          maxLife: 0.95,
        });
        this.pushLog(`${unitName} gained +${ev.amount} shield`, 'shield');
      } else if (ev.type === 'buff') {
        const sc = gridToScreen(ev.pos, this.renderer.iso);
        const unitName = this.combat?.units.find((u) => u.id === ev.unitId)?.name ?? 'Unit';
        this.floatingTexts.push({
          x: sc.x,
          y: sc.y - 56,
          text: ev.label,
          color: '#f9e79f',
          life: 1.0,
          maxLife: 1.0,
        });
        this.pushLog(`${unitName} gained ${ev.label}`, 'buff');
      } else if (ev.type === 'death') {
        const u = this.combat?.units.find((x) => x.id === ev.unitId);
        if (u) {
          const anim = this.unitAnims.get(u.id);
          this.dyingUnits.push({ unit: u, pos: { ...ev.pos }, facing: anim?.facing ?? 1, progress: 0 });
          this.pushLog(`${u.name} defeated!`, 'death');
        }
      }
    }
  }

  private loop(ts: number): void {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.elapsed += dt;

    this.update(dt);
    this.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  private update(dt: number): void {
    // Hit-stop freeze frame (visuals only)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Hub walk stepping
    if (this.mode === 'hub' && this.hubWalkPath.length > 0) {
      this.hubWalkTimer += dt;
      if (this.hubWalkTimer >= 0.14) {
        this.hubWalkTimer = 0;
        const next = this.hubWalkPath.shift()!;
        const dx = next.x - this.save.hubPos.x;
        const dy = next.y - this.save.hubPos.y;
        const sx = dx - dy;
        if (sx !== 0) this.hubPlayerAnim.facing = sx > 0 ? 1 : -1;
        this.save.hubPos = { ...next };
        const map = HUB_MAPS[this.save.currentHubMap];

        // Check map exit transition
        const exit = map.exits.find((e) => samePos(e.pos, next));
        if (exit) {
          this.hubWalkPath = [];
          this.pendingNpcId = null;
          this.pendingPortal = false;
          this.save.currentHubMap = exit.targetMap;
          this.save.hubPos = { ...exit.targetSpawn };
          this.hubVisualPos = { ...exit.targetSpawn };
          this.hoverCell = null;
          this.renderer.panX = 0;
          this.renderer.panY = 0;
          persistSave(this.save);
          this.sound.play('turn');
          this.refreshHud();
          return;
        }

        if (this.hubWalkPath.length === 0) {
          persistSave(this.save);
          if (this.pendingNpcId) {
            const npc = map.npcs.find((n) => n.id === this.pendingNpcId);
            this.pendingNpcId = null;
            if (npc) this.openModal(() => this.hud.openNpcModal(npc, this.save));
          } else if (this.pendingPortal) {
            this.pendingPortal = false;
            this.startNewRun();
          }
        }
      }
    }

    // Smooth hub visual interpolation + walk stride
    const hdx = this.save.hubPos.x - this.hubVisualPos.x;
    const hdy = this.save.hubPos.y - this.hubVisualPos.y;
    const hMoving = Math.hypot(hdx, hdy) > 0.04;
    this.hubPlayerAnim.moving = hMoving;
    if (hMoving) this.hubPlayerAnim.walkPhase += dt * 7;
    this.hubVisualPos.x += hdx * Math.min(1, dt * 14);
    this.hubVisualPos.y += hdy * Math.min(1, dt * 14);

    // Smooth combat unit visual interpolation + anim decay
    if (this.combat) {
      for (const u of this.combat.units) {
        const cur = this.unitVisualPos.get(u.id);
        let anim = this.unitAnims.get(u.id);
        if (!anim) {
          anim = createDefaultAnim(u.team === 'player' ? 1 : -1);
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
            const isoX = dx - dy;
            if (Math.abs(isoX) > 0.05) anim.facing = isoX > 0 ? 1 : -1;
          }
          cur.x += dx * Math.min(1, dt * 14);
          cur.y += dy * Math.min(1, dt * 14);
        }
        anim.lungeX *= Math.max(0, 1 - dt * 12);
        anim.lungeY *= Math.max(0, 1 - dt * 12);
        anim.recoilX *= Math.max(0, 1 - dt * 14);
        anim.recoilY *= Math.max(0, 1 - dt * 14);
      }
    }

    // Dying dissolve visuals
    for (const dy of this.dyingUnits) {
      dy.progress += dt * 1.9;
    }
    this.dyingUnits = this.dyingUnits.filter((dy) => dy.progress < 1);

    // Ambient floating pollen / wisps / embers
    this.ambientTimer += dt;
    if (this.ambientTimer >= 0.35 && this.particles.length < 48) {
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

    // Flash decay
    for (const [id, t] of this.unitFlash) {
      const next = t - dt;
      if (next <= 0) this.unitFlash.delete(id);
      else this.unitFlash.set(id, next);
    }

    // Floating text decay
    for (const ft of this.floatingTexts) {
      ft.y -= 28 * dt;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    // VFX decay
    for (const v of this.vfxList) {
      v.life -= dt;
    }
    this.vfxList = this.vfxList.filter((v) => v.life > 0);

    // Particles decay
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity ?? 120) * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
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

  private render(): void {
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    if (this.mode === 'hub') {
      const map = HUB_MAPS[this.save.currentHubMap];
      this.renderer.render({
        mode: 'hub',
        time: this.elapsed,
        hoverCell: this.hoverCell,
        hubMap: map,
        hubPlayerPos: this.save.hubPos,
        hubPlayerVisual: this.hubVisualPos,
        hubPlayerAnim: this.hubPlayerAnim,
        quests: this.save.quests,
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
      return;
    }

    const state = this.combat!;
    const active = state.phase === 'active' ? getActiveUnit(state) : undefined;
    const isPlayerActive = Boolean(active && active.team === 'player' && !this.enemyActing);
    const spell = isPlayerActive && this.selectedSpellId ? SPELLS[this.selectedSpellId] ?? null : null;

    let reachableCells: Map<string, GridPos[]> | undefined;
    let hoverPath: GridPos[] | undefined;
    let rangeCells = undefined;
    let hoverAoE: GridPos[] | undefined;
    let spellPreviews = undefined;
    let enemyThreat: { moveCells: GridPos[]; attackCells: GridPos[] } | null = null;
    const highlightedUnitId = this.hoveredTimelineUnitId ?? this.hoveredBoardUnitId;

    if (!spell && highlightedUnitId) {
      const hu = state.units.find((u) => u.id === highlightedUnitId && u.alive && u.team === 'enemy');
      if (hu) {
        enemyThreat = getEnemyThreatCells(state, hu);
      }
    }

    if (isPlayerActive && active) {
      if (spell) {
        rangeCells = getSpellRangeCells(active, spell, state.tiles, state.units);
        if (this.hoverCell) {
          const hit = rangeCells.find((c) => samePos(c.pos, this.hoverCell!) && c.inLoS);
          if (hit) {
            hoverAoE = getAoECells(active.pos, hit.pos, spell.aoe, state.width, state.height);
            spellPreviews = previewSpellEffect(state, active, spell, hit.pos);
          }
        }
      } else if (active.mp > 0) {
        const blocked = buildOccupiedSet(state.units, active.id);
        reachableCells = getReachableCells(active.pos, active.mp, state.tiles, blocked);
        if (this.hoverCell) {
          hoverPath = reachableCells.get(posKey(this.hoverCell));
        }
      }
    }

    this.renderer.render({
      mode: 'combat',
      time: this.elapsed,
      hoverCell: this.hoverCell,
      combat: state,
      activeUnitId: active?.id,
      highlightedUnitId,
      enemyThreat,
      selectedPrepHeroId: this.selectedPrepHeroId,
      reachableCells,
      hoverPath,
      rangeCells,
      hoverAoE,
      spellPreviews,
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

new GameApp();
