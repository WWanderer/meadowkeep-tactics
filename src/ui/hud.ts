import { BIOMES, BIOME_TRAITS } from '../data/biomes.ts';
import { getBossMechanicDetails, getBossMechanicObjective } from '../data/bossMechanics.ts';
import { getSpellIconSvg } from './spellIcons.ts';
import {
  describeSpellEffects,
  describeSpellSummary,
  formatAoELabel,
  renderSpellEffectsHtml,
} from './spellDescribe.ts';
import { CLASS_ELEMENTS, CLASS_INFO } from '../data/classes.ts';
import { DIFFICULTIES, DIFFICULTY_ORDER, DUNGEON_ORDER, DUNGEONS } from '../data/dungeons.ts';
import { ELITE_MODIFIERS } from '../data/eliteModifiers.ts';
import {
  CRAFTING_RECIPES,
  formatItemStatRanges,
  formatItemStats,
  getShopTemplates,
  getTemplateById,
  ITEM_SETS,
  itemMatchesElementFilter,
  MATERIAL_ORDER,
  MATERIALS,
  rarityColor,
} from '../data/items.ts';
import { getRank3PerkLabel, getScaledSpell, getUnitSpell, MAX_SPELL_RANK, SPELLS } from '../data/spells.ts';
import {
  buffLabel,
  getActiveUnit,
  getBerserkerPassive,
  getEffectiveCritChance,
  getEffectiveCritMult,
  getEffectiveFlee,
  getEffectiveGuile,
  getEffectiveRes,
  getEffectiveTackle,
  isHeavyLocker,
  PLAYER_RES_CAP,
  statusLabel,
} from '../engine/combat.ts';
import { ARENA_LABELS } from '../engine/mapGen.ts';
import { getAvailableNodeIds } from '../engine/expedition.ts';
import {
  elemNextPointCost,
  getActiveSetBonuses,
  getAvailableCharacteristicPoints,
  getAvailableSpellPoints,
  getEffectiveStats,
  getMaxCraftableQty,
  getSpentCharacteristicPoints,
  getSpentSpellPoints,
  getTotalCharacteristicPoints,
  getTotalSpellPointsForLevel,
  xpForNextLevel,
} from '../engine/progression.ts';
import { drawHeroPortrait, drawUnitPortrait } from '../render/sprites.ts';
import {
  type Blessing,
  type BuffStat,
  type CombatLogCastPreview,
  type CombatLogGroup,
  type CombatState,
  type CombatUnit,
  type DifficultyId,
  type DungeonId,
  type EffectSourceKind,
  ELEMENT_ORDER,
  type ElementId,
  ELEMENTS,
  type ExpeditionMap,
  type GearItem,
  type GearSlot,
  type GridPos,
  type Hero,
  type HubMap,
  type HubNpc,
  type MapNodeKind,
  type MaterialId,
  type MysteryEvent,
  NEUTRAL_META,
  type SaveState,
  type SetId,
  type Spell,
  type SpellElement,
  type TrainingConfig,
} from '../types.ts';

export interface HudCallbacks {
  onOpenParty: () => void;
  onOpenQuests: () => void;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onSetSfxVolume: (v: number) => void;
  onSetMusicVolume: (v: number) => void;
  onResetSave: () => void;
  onOpenDevSave?: () => void;
  onDevSetAllHeroesLevel?: (level: number) => void;
  onDevGrantAllMaterials?: () => void;
  onDevResetAllMaterials?: () => void;
  onDevGrantGold?: () => void;
  onDevResetGold?: () => void;
  onZoomChange: (delta: number) => void;
  onZoomReset: () => void;
  onToggleCreatureMode: () => void;
  onEnterDungeon: (dungeonId?: DungeonId, difficulty?: DifficultyId) => void;
  onSelectSpell: (spellId: string | null) => void;
  onHoverTimelineUnit: (unitId: string | null) => void;
  onTogglePinUnit?: (unitId: string) => void;
  onLogPreviewHover?: (preview: CombatLogCastPreview | null) => void;
  onReadyCombat: () => void;
  onEndTurn: () => void;
  onRetreatDungeon: () => void;
  onCloseModal: () => void;
  onAcceptQuest: (questId: string) => void;
  onTurnInQuest: (questId: string) => void;
  onBuyItem: (templateId: string, price: number) => void;
  onSellItem: (inventoryIdx: number) => void;
  onEquipItem: (heroId: string, inventoryIdx: number) => void;
  onUnequipItem: (heroId: string, slot: GearSlot) => void;
  onSalvageItem: (inventoryIdx: number) => void;
  onCraftRecipe: (itemId: string, qty?: number) => void;
  onUpgradeSpell: (heroId: string, spellId: string) => void;
  onRespecSpells: (heroId: string) => void;
  onInvestChar: (heroId: string, stat: 'vit' | 'guile' | 'tackle' | 'flee' | ElementId, amount: number) => void;
  onRespecChars: (heroId: string) => void;
  onReorderSpellBar: (heroId: string, newOrder: string[]) => void;
  onToggleRosterHero: (heroId: string) => void;
  onPickBlessing: (blessing: Blessing) => void;
  onReturnToHub: () => void;
  onNextRoom: () => void;
  onRestartDungeon: () => void;
  onOpenExpeditionMap: () => void;
  onSelectMapNode: (nodeId: string) => void;
  onCampfireRest: () => void;
  onCampfireSharpen: () => void;
  onSelectEventChoice: (choiceIdx: number) => void;
  onStartTraining?: (config: TrainingConfig) => void;
  onResetTraining?: () => void;
  onLeaveTraining?: () => void;
}

const SLOTS: GearSlot[] = ['weapon', 'hat', 'cloak', 'trinket'];
const SHEET_TABS = ['gear', 'stats', 'spells', 'forge', 'roster'] as const;
const ROSTER_JUMP_TABS = ['gear', 'stats', 'spells'] as const;
const SPELL_EL_FILTERS = ['all', 'fire', 'water', 'earth', 'wind', 'light', 'dark', 'neutral'] as const;
const BAG_COUNTS = [1, 2, 3, 4] as const;
const BAG_HPS = [100, 1000, 5000, 10000] as const;
const BAG_RES = [0, 25, 50] as const;
const FORGE_RECIPE_SORTS = ['set', 'name', 'rarity', 'gold'] as const;
const FORGE_INV_TABS = ['all', 'gear', 'resources'] as const;
const FORGE_INV_SORTS = ['rarity', 'name', 'slot'] as const;
const INVEST_STATS = ['vit', 'guile', 'tackle', 'flee', ...ELEMENT_ORDER] as const;

function mustEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required HUD element #${id}`);
  return el;
}

function isOneOf<T extends string | number>(val: unknown, list: readonly T[]): val is T {
  return list.some((item) => item === val);
}

function parseElemFilter(val: string): 'all' | ElementId | 'guile' {
  if (val === 'all' || val === 'guile') return val;
  return ELEMENT_ORDER.find((e) => e === val) ?? 'all';
}

function parseMaterialId(key: string): MaterialId | null {
  return MATERIAL_ORDER.find((m) => m === key) ?? null;
}

function parseSetFilter(val: string): 'all' | SetId {
  if (val === 'all') return 'all';
  return Object.values(ITEM_SETS).find((s) => s.id === val)?.id ?? 'all';
}

export interface InspectEffectRow {
  kind: 'passive' | 'aura' | 'shield' | 'status' | 'buff';
  summary: string;
  stacks?: number;
  turnsLeft?: number;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
  spellName?: string;
  accentColor: string;
}

const AURA_LABELS: Record<NonNullable<CombatUnit['activeAura']>['kind'], string> = {
  protection: 'Protection Aura',
  dread: 'Dread Aura',
  sanctuary: 'Sanctuary Aura',
  overgrowth: 'Overgrowth Aura',
  tidal_renewal: 'Tidal Renewal',
  draconic_fervor: 'Draconic Fervor',
};

function resolveSpellForUnit(unit: CombatUnit, spellId: string | undefined): Spell | undefined {
  if (!spellId) return undefined;
  return SPELLS[spellId] ?? unit.customSpells?.[spellId];
}

interface BuffGroup {
  sourceKey?: string;
  sourceSpellId?: string;
  sourceKind?: EffectSourceKind;
  turnsLeft: number;
  statSums: Map<BuffStat, number>;
  statCounts: Map<BuffStat, number>;
}

function buffGroupToRow(unit: CombatUnit, g: BuffGroup): InspectEffectRow {
  const stacks = Math.max(1, ...g.statCounts.values());
  const parts = Array.from(g.statSums.entries()).map(([stat, total]) => buffLabel(stat, total));
  const sp = resolveSpellForUnit(unit, g.sourceSpellId ?? g.sourceKey);
  if (sp && g.sourceKey) {
    const dmgBonus = sp.effects.find((e) => e.kind === 'damage' && e.bonusDmgPerBuffSource?.sourceId === g.sourceKey);
    if (dmgBonus?.kind === 'damage' && dmgBonus.bonusDmgPerBuffSource) {
      parts.push(`+${dmgBonus.bonusDmgPerBuffSource.amount * stacks} Base Dmg`);
    }
  }
  const accent = sp?.element && sp.element !== 'neutral' ? ELEMENTS[sp.element].color : '#ca8a04';
  return {
    kind: 'buff',
    summary: parts.join(', '),
    ...(stacks > 1 ? { stacks } : {}),
    turnsLeft: g.turnsLeft,
    ...(g.sourceSpellId ? { sourceSpellId: g.sourceSpellId } : {}),
    ...(g.sourceKind ? { sourceKind: g.sourceKind } : {}),
    ...(sp?.name ? { spellName: sp.name } : {}),
    accentColor: accent,
  };
}

function buildGroupedBuffRows(unit: CombatUnit): InspectEffectRow[] {
  const groups = new Map<string, BuffGroup>();
  for (const bf of unit.buffs) {
    const sourceKey = bf.sourceSpellId ?? bf.sourceId;
    const key = sourceKey ? `${sourceKey}::${bf.turnsLeft}` : `__anon::${bf.stat}::${bf.turnsLeft}`;
    let g = groups.get(key);
    if (!g) {
      const inferredSpellId = bf.sourceSpellId ?? (bf.sourceId && resolveSpellForUnit(unit, bf.sourceId) ? bf.sourceId : undefined);
      g = {
        sourceKey,
        sourceSpellId: inferredSpellId,
        sourceKind: bf.sourceKind,
        turnsLeft: bf.turnsLeft,
        statSums: new Map(),
        statCounts: new Map(),
      };
      groups.set(key, g);
    } else {
      g.sourceSpellId ??= bf.sourceSpellId;
      g.sourceKind ??= bf.sourceKind;
    }
    g.statSums.set(bf.stat, (g.statSums.get(bf.stat) ?? 0) + bf.amount);
    g.statCounts.set(bf.stat, (g.statCounts.get(bf.stat) ?? 0) + 1);
  }
  return Array.from(groups.values()).map((g) => buffGroupToRow(unit, g));
}

function buildAuraEffectRow(unit: CombatUnit): InspectEffectRow | null {
  const aura = unit.activeAura;
  if (!aura) return null;
  const sp = resolveSpellForUnit(unit, aura.sourceSpellId);
  return {
    kind: 'aura',
    summary: AURA_LABELS[aura.kind],
    ...(aura.passive ? {} : { turnsLeft: aura.turnsLeft }),
    ...(aura.sourceSpellId ? { sourceSpellId: aura.sourceSpellId } : {}),
    ...(aura.sourceKind ? { sourceKind: aura.sourceKind } : {}),
    ...(sp?.name ? { spellName: sp.name } : {}),
    accentColor: '#eab308',
  };
}

function buildShieldEffectRow(unit: CombatUnit, sh: NonNullable<CombatUnit['shieldTimers']>[number]): InspectEffectRow {
  const srcSpellId = sh.sourceSpellId ?? (resolveSpellForUnit(unit, sh.sourceId) ? sh.sourceId : undefined);
  const sp = resolveSpellForUnit(unit, srcSpellId);
  return {
    kind: 'shield',
    summary: sp ? `${sh.amount} Shield` : `${sh.label}: ${sh.amount}`,
    ...(sh.turnsLeft !== undefined ? { turnsLeft: sh.turnsLeft } : {}),
    ...(srcSpellId ? { sourceSpellId: srcSpellId } : {}),
    ...(sh.sourceKind ? { sourceKind: sh.sourceKind } : {}),
    ...(sp?.name ? { spellName: sp.name } : {}),
    accentColor: '#38bdf8',
  };
}

export function buildInspectEffectRows(unit: CombatUnit): InspectEffectRow[] {
  const rows: InspectEffectRow[] = [];
  const bPassive = getBerserkerPassive(unit);
  if (bPassive.dmgBonusPct > 0) {
    rows.push({
      kind: 'passive',
      summary: `+${Math.round(bPassive.dmgBonusPct * 100)}% DMG · +${Math.round(bPassive.dmgReductionPct * 100)}% Res`,
      sourceKind: 'passive',
      accentColor: '#dc2626',
    });
  }
  const auraRow = buildAuraEffectRow(unit);
  if (auraRow) rows.push(auraRow);
  for (const sh of unit.shieldTimers ?? []) rows.push(buildShieldEffectRow(unit, sh));
  for (const st of unit.statuses) {
    const sp = resolveSpellForUnit(unit, st.sourceSpellId);
    rows.push({
      kind: 'status',
      summary: statusLabel(st.kind, st.value, st.element),
      turnsLeft: st.turnsLeft,
      ...(st.sourceSpellId ? { sourceSpellId: st.sourceSpellId } : {}),
      ...(st.sourceKind ? { sourceKind: st.sourceKind } : {}),
      ...(sp?.name ? { spellName: sp.name } : {}),
      accentColor: st.element ? ELEMENTS[st.element].color : '#94a3b8',
    });
  }
  rows.push(...buildGroupedBuffRows(unit));
  return rows;
}

function effectFallbackGlyph(row: InspectEffectRow): string {
  if (row.sourceKind === 'hazard') return '⚠️';
  if (row.sourceKind === 'elite') return '⭐';
  if (row.sourceKind === 'boss') return '👑';
  if (row.kind === 'passive') return '🩸';
  if (row.kind === 'aura') return '✨';
  if (row.kind === 'shield') return '🛡️';
  if (row.kind === 'buff') return '▲';
  return '●';
}

export class HudView {
  private topEl = mustEl('hud-top');
  private bottomEl = mustEl('hud-bottom');
  private toastEl = mustEl('hud-toast');
  private modalEl = mustEl('modal-root');
  private toastTimer: number | null = null;
  private bannerTimer: number | null = null;
  private audioOpen = false;
  private logCollapsed = false;
  private logGroupCollapsed = new Map<number, boolean>();
  private pinnedCards = new Map<string, { el: HTMLElement; x: number; y: number; zIndex: number }>();
  private nextPinnedZ = 60;
  private hoveredUnitId: string | null = null;
  private selectedPartyHeroId: string | null = null;
  private selectedRosterHeroId: string | null = null;
  private pendingSwapInHeroId: string | null = null;
  private selectedSheetTab: 'gear' | 'stats' | 'spells' | 'forge' | 'roster' = 'gear';
  private spellBookElementFilter: 'all' | SpellElement = 'all';
  private itemElemFilter: 'all' | ElementId | 'guile' = 'all';
  private forgeRecipeSearch = '';
  private forgeRecipeSet: 'all' | SetId = 'all';
  private forgeRecipeSort: 'set' | 'name' | 'rarity' | 'gold' = 'set';
  private forgeCraftableOnly = false;
  private selectedRecipeId: string = CRAFTING_RECIPES[0]?.itemId ?? '';
  private forgeQty = 1;
  private forgeInvTab: 'all' | 'gear' | 'resources' = 'all';
  private forgeInvSearch = '';
  private forgeInvSort: 'rarity' | 'name' | 'slot' = 'rarity';
  private selectedSpellDetailId: string | null = null;
  private previewSpellRank: number | null = null;
  private selectedDungeonId: DungeonId = 'wooling_hollow';
  private selectedDifficulty: DifficultyId = 'normal';
  private activeModalKey: string | null = null;
  private cb: HudCallbacks;

  private setModalHtml(key: string, html: string): void {
    const scrollSel = '.modal-body, .scroll-list, .spells-scroll-grid, .craft-table-body, .spell-detail-body';
    let saved: Map<string, number> | null = null;
    if (!this.modalEl.classList.contains('hidden') && this.activeModalKey === key) {
      const snap = new Map<string, number>();
      this.modalEl.querySelectorAll<HTMLElement>(scrollSel).forEach((el, i) => {
        snap.set(el.id ? `#${el.id}` : `idx:${i}`, el.scrollTop);
      });
      saved = snap;
    }
    this.activeModalKey = key;
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = html;
    if (saved) {
      const snap = saved;
      this.modalEl.querySelectorAll<HTMLElement>(scrollSel).forEach((el, i) => {
        const top = snap.get(el.id ? `#${el.id}` : `idx:${i}`);
        if (top !== undefined && top > 0) el.scrollTop = top;
      });
    }
  }

  constructor(cb: HudCallbacks) {
    this.cb = cb;
  }

  public showToast(msg: string): void {
    this.toastEl.innerHTML = `<div class="toast-msg">${escapeHtml(msg)}</div>`;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.innerHTML = '';
    }, 2400);
  }

  private buildBossMechanicHudHtml(mode: 'hub' | 'combat', combat: CombatState | null): string {
    const bossObj =
      mode === 'combat' && combat
        ? combat.units.find((u) => u.alive && u.isBoss && u.bossMechanic)
        : undefined;
    if (!bossObj) return '';
    const bossObjText = getBossMechanicObjective(bossObj);
    if (!bossObjText) return '';
    const bossDetails = getBossMechanicDetails(bossObj);
    const bossTooltipHtml = bossDetails
      ? `<div class="boss-mech-tooltip">
          <div class="bmt-head">
            <strong>${escapeHtml(bossDetails.name)}</strong>
            <span class="bmt-status ${bossDetails.invulnerable ? 'invuln' : 'vuln'}">${escapeHtml(bossDetails.statusLabel)}</span>
          </div>
          <ul class="bmt-steps">${bossDetails.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}</ul>
          ${bossDetails.progress ? `<div class="bmt-progress">${escapeHtml(bossDetails.progress)}</div>` : ''}
          <div class="bmt-reward">${escapeHtml(bossDetails.reward)}</div>
        </div>`
      : '';
    return `<span class="pill boss-obj-chip ${bossObj.bossMechanic?.invulnerable ? 'invuln' : ''}">🛡️ ${escapeHtml(bossObjText)}${bossTooltipHtml}</span>`;
  }

  private buildAudioPopoverHtml(save: SaveState): string {
    if (!this.audioOpen) return '';
    return `
      <div class="audio-popover" id="audio-popover">
        <div class="audio-row">
          <div class="audio-row-head">
            <span>Music</span>
            <button id="btn-music-mute">${save.musicMuted ? 'Muted' : 'On'}</button>
          </div>
          <input id="rng-music" type="range" min="0" max="1" step="0.05" value="${save.musicVolume}" />
        </div>
        <div class="audio-row">
          <div class="audio-row-head">
            <span>SFX</span>
            <button id="btn-sfx-mute">${save.muted ? 'Muted' : 'On'}</button>
          </div>
          <input id="rng-sfx" type="range" min="0" max="1" step="0.05" value="${save.sfxVolume}" />
        </div>
      </div>
    `;
  }

  private formatLocationText(mode: 'hub' | 'combat', hubMap: HubMap, combat: CombatState | null): string {
    if (mode === 'hub' || !combat) return `📍 ${hubMap.name}`;
    const arenaEntry = combat.archetype
      ? Object.entries(ARENA_LABELS).find(([k]) => k === combat.archetype)
      : undefined;
    const arenaLabel = arenaEntry ? ` · ${arenaEntry[1]}` : '';
    return `🏰 Layer ${combat.roomIndex + 1}/${combat.totalRooms}: ${combat.roomName}${arenaLabel}`;
  }

  private buildModeActionHtml(mode: 'hub' | 'combat', combat: CombatState | null): string {
    if (mode !== 'combat') {
      return `${import.meta.env.DEV ? '<button id="btn-dev-save" title="Dev Save Editor">DEV</button>' : ''}<button id="btn-reset">Reset</button>`;
    }
    return combat?.isTraining
      ? '<button id="btn-training-reset">Reset</button><button id="btn-training-leave" class="danger">Leave Training</button>'
      : '<button id="btn-retreat" class="danger">Retreat</button>';
  }

  private buildTopRightButtonsHtml(mode: 'hub' | 'combat', save: SaveState, combat: CombatState | null, creatureMode: boolean): string {
    const questReadyCount = save.quests.filter((q) => q.completed && !q.turnedIn).length;
    const questBadge = questReadyCount > 0 ? ` (${questReadyCount}!)` : '';
    const audioIcon = save.muted && save.musicMuted ? '🔇' : '🔊';
    const creatureBtn = mode === 'combat' ? `<button id="btn-creatures" class="${creatureMode ? 'primary' : ''}" title="Toggle Creature Mode (C)">🐾 Creatures</button>` : '';
    const mapBtn = mode === 'combat' && !combat?.isTraining ? '<button id="btn-map">🗺️ Map</button>' : '';
    return `
      ${creatureBtn}${mapBtn}
      <button id="btn-party">🛡️ Party & Gear</button>
      <button id="btn-quests">📜 Quests${questBadge}</button>
      <div class="audio-wrap"><button id="btn-audio">${audioIcon} Audio</button>${this.buildAudioPopoverHtml(save)}</div>
      ${this.buildModeActionHtml(mode, combat)}
    `;
  }

  public renderTop(
    mode: 'hub' | 'combat',
    save: SaveState,
    hubMap: HubMap,
    combat: CombatState | null,
    blessings: Blessing[],
    zoom = 1.5,
    creatureMode = false,
  ): void {
    const locationText = this.formatLocationText(mode, hubMap, combat);
    const blessingHtml = blessings.map((b) => `<span class="pill blessing" title="${escapeAttr(b.description)}">${b.icon} ${escapeHtml(b.name)}</span>`).join('');
    this.topEl.innerHTML = `
      <div class="top-group">
        <span class="pill">${escapeHtml(locationText)}</span>
        <span class="pill gold">🪙 ${save.gold}</span>
        ${this.buildBossMechanicHudHtml(mode, combat)}
        ${blessingHtml}
      </div>
      <div class="top-group">
        <div class="zoom-pill" title="Mouse wheel to zoom, right-drag to pan">
          <button id="btn-zoom-out">−</button>
          <button id="btn-zoom-reset">${Math.round(zoom * 100)}%</button>
          <button id="btn-zoom-in">+</button>
        </div>
        ${this.buildTopRightButtonsHtml(mode, save, combat, creatureMode)}
      </div>
    `;

    this.topEl.querySelector('#btn-zoom-out')?.addEventListener('click', () => this.cb.onZoomChange(-0.1));
    this.topEl.querySelector('#btn-zoom-reset')?.addEventListener('click', () => this.cb.onZoomReset());
    this.topEl.querySelector('#btn-zoom-in')?.addEventListener('click', () => this.cb.onZoomChange(0.1));
    this.topEl.querySelector('#btn-creatures')?.addEventListener('click', () => this.cb.onToggleCreatureMode());
    this.topEl.querySelector('#btn-map')?.addEventListener('click', () => this.cb.onOpenExpeditionMap());
    this.topEl.querySelector('#btn-party')?.addEventListener('click', () => this.cb.onOpenParty());
    this.topEl.querySelector('#btn-quests')?.addEventListener('click', () => this.cb.onOpenQuests());
    this.topEl.querySelector('#btn-audio')?.addEventListener('click', () => {
      this.audioOpen = !this.audioOpen;
      this.renderTop(mode, save, hubMap, combat, blessings, zoom, creatureMode);
    });
    this.topEl.querySelector('#btn-music-mute')?.addEventListener('click', () => this.cb.onToggleMusicMute());
    this.topEl.querySelector('#btn-sfx-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    this.topEl.querySelector<HTMLInputElement>('#rng-music')?.addEventListener('input', (e) => {
      if (e.target instanceof HTMLInputElement) this.cb.onSetMusicVolume(Number(e.target.value));
    });
    this.topEl.querySelector<HTMLInputElement>('#rng-sfx')?.addEventListener('input', (e) => {
      if (e.target instanceof HTMLInputElement) this.cb.onSetSfxVolume(Number(e.target.value));
    });
    this.topEl.querySelector('#btn-dev-save')?.addEventListener('click', () => this.cb.onOpenDevSave?.());
    this.topEl.querySelector('#btn-reset')?.addEventListener('click', () => {
      if (window.confirm('Reset all saved progress, gold, gear, and quests?')) this.cb.onResetSave();
    });
    this.topEl.querySelector('#btn-training-reset')?.addEventListener('click', () => this.cb.onResetTraining?.());
    this.topEl.querySelector('#btn-training-leave')?.addEventListener('click', () => this.cb.onLeaveTraining?.());
    this.topEl.querySelector('#btn-retreat')?.addEventListener('click', () => this.cb.onRetreatDungeon());
  }

  public showTurnBanner(text: string, isBoss = false): void {
    document.getElementById('turn-banner-el')?.remove();
    const el = document.createElement('div');
    el.id = 'turn-banner-el';
    el.className = `turn-banner${isBoss ? ' boss' : ''}`;
    el.textContent = text;
    document.getElementById('app')?.appendChild(el);
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.remove(), 1200);
  }

  public renderCombatLog(groups: CombatLogGroup[] | null): void {
    let el = document.getElementById('combat-log-el');
    if (!groups) {
      this.cb.onLogPreviewHover?.(null);
      el?.remove();
      return;
    }
    let wasNearBottom = true;
    if (!el) {
      el = document.createElement('div');
      el.id = 'combat-log-el';
      el.className = 'combat-log';
      document.getElementById('app')?.appendChild(el);
    } else {
      const prevBody = el.querySelector<HTMLElement>('.combat-log-body');
      if (prevBody) {
        wasNearBottom = prevBody.scrollHeight - prevBody.scrollTop - prevBody.clientHeight < 36;
      }
    }
    el.classList.toggle('collapsed', this.logCollapsed);

    const groupById = new Map<number, CombatLogGroup>();
    const bodyHtml = groups.length
      ? groups
          .map((g) => {
            groupById.set(g.id, g);
            const hasLines = g.lines.length > 0;
            const hasPreview = Boolean(g.castPreview);
            const isCol = this.logGroupCollapsed.get(g.id) ?? false;
            const toggleBtn = hasLines
              ? `<button type="button" class="log-group-toggle" data-log-group="${g.id}">${isCol ? '▾' : '▴'}</button>`
              : '';
            const previewCue = hasPreview ? `<span class="log-preview-cue" aria-hidden="true">⌖</span>` : '';
            const linesHtml =
              hasLines && !isCol
                ? `<div class="log-group-lines">${g.lines
                    .map(
                      (ln) =>
                        `<div class="log-sub log-${ln.kind ?? 'info'}" style="${ln.color ? `color:${ln.color}` : ''}">${ln.icon ? `${ln.icon} ` : ''}${escapeHtml(ln.text)}</div>`,
                    )
                    .join('')}</div>`
                : '';
            return `
              <div class="log-group log-kind-${g.headerKind}">
                <div class="log-group-head${hasPreview ? ' has-preview' : ''}" data-log-group-id="${g.id}" style="${g.headerColor ? `color:${g.headerColor}` : ''}">
                  <span class="log-group-title">${previewCue}${escapeHtml(g.header)}</span>
                  ${toggleBtn}
                </div>
                ${linesHtml}
              </div>
            `;
          })
          .join('')
      : `<div class="log-info">Battle log ready.</div>`;

    el.innerHTML = `
      <div class="combat-log-head" id="combat-log-toggle">
        <span>Combat Log</span>
        <span>${this.logCollapsed ? '▸' : '▾'}</span>
      </div>
      <div class="combat-log-body">${bodyHtml}</div>
    `;

    el.querySelector('#combat-log-toggle')?.addEventListener('click', () => {
      this.logCollapsed = !this.logCollapsed;
      if (this.logCollapsed) this.cb.onLogPreviewHover?.(null);
      this.renderCombatLog(groups);
    });
    el.querySelectorAll<HTMLButtonElement>('.log-group-toggle').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const gid = Number(btn.dataset.logGroup);
        this.logGroupCollapsed.set(gid, !(this.logGroupCollapsed.get(gid) ?? false));
        this.renderCombatLog(groups);
      });
    });
    el.querySelectorAll<HTMLElement>('.log-group-head.has-preview').forEach((head) => {
      const gid = Number(head.dataset.logGroupId);
      const preview = groupById.get(gid)?.castPreview ?? null;
      if (!preview) return;
      head.addEventListener('mouseenter', () => this.cb.onLogPreviewHover?.(preview));
      head.addEventListener('mouseleave', () => this.cb.onLogPreviewHover?.(null));
    });

    const bodyEl = el.querySelector<HTMLElement>('.combat-log-body');
    if (bodyEl && wasNearBottom) {
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }
  }

  private renderEffectRowIcon(unit: CombatUnit, row: InspectEffectRow): string {
    const sp = resolveSpellForUnit(unit, row.sourceSpellId);
    if (sp) {
      return `<span class="hc-ef-icon">${getSpellIconSvg(sp.id, sp.element, sp.effects)}</span>`;
    }
    return `<span class="hc-ef-icon fallback" style="border-color:${row.accentColor}">${effectFallbackGlyph(row)}</span>`;
  }

  private buildInspectUnitChips(unit: CombatUnit): string {
    const rows = buildInspectEffectRows(unit);
    if (!rows.length) return '';
    return rows
      .map((row) => {
        const tooltip = row.spellName ?? resolveSpellForUnit(unit, row.sourceSpellId)?.name;
        const titleAttr = tooltip ? ` title="${escapeHtml(tooltip)}"` : '';
        const stacksHtml = row.stacks && row.stacks > 1 ? `<span class="hc-ef-stacks">×${row.stacks}</span>` : '';
        const durHtml = row.turnsLeft !== undefined ? `<span class="hc-ef-dur">${row.turnsLeft}t</span>` : '';
        return `<div class="hc-effect-row hc-ef-${row.kind}" style="border-left-color:${row.accentColor}"${titleAttr}>${this.renderEffectRowIcon(unit, row)}<span class="hc-ef-text">${escapeHtml(row.summary)}</span>${stacksHtml}${durHtml}</div>`;
      })
      .join('');
  }

  private buildInspectRoleBadge(unit: CombatUnit): string {
    if (unit.isBoss) return ` <span class="hc-badge boss">👑 P${unit.bossPhase ?? 1}</span>`;
    if (unit.name.startsWith('Elite ')) return ' <span class="hc-badge elite">Elite</span>';
    return '';
  }

  private buildInspectResGrid(unit: CombatUnit, isPlayer: boolean): string {
    return ELEMENT_ORDER.map((elId) => {
      const val = getEffectiveRes(unit, elId);
      let cls = 'hc-res-val';
      let display = `${val}%`;
      if (val < 0) cls += ' weak';
      else if (val === 0) cls += ' zero';
      else if (isPlayer && val >= PLAYER_RES_CAP) cls += ' capped';
      else if (!isPlayer && val >= 100) {
        cls += ' immune';
        display = 'IMM';
      } else if (!isPlayer && val >= 50) cls += ' high';
      return `<div class="hc-res-cell"><span>${ELEMENTS[elId].icon}</span><strong class="${cls}">${display}</strong></div>`;
    }).join('');
  }

  private ensureInspectPill(): HTMLElement {
    let el = document.getElementById('unit-inspect-pill');
    if (!el) {
      el = document.createElement('div');
      el.id = 'unit-inspect-pill';
      el.className = 'hover-card';
      document.getElementById('app')?.appendChild(el);
    }
    return el;
  }

  private buildUnitCardInnerHtml(unit: CombatUnit, tileInfo: TileInspectInfo | null, pinned: boolean): string {
    const isPlayer = unit.team === 'player';
    const dotColor = isPlayer ? '#16a34a' : '#dc2626';
    const roleBadge = this.buildInspectRoleBadge(unit);
    const heavyTag = isHeavyLocker(unit) ? ' <span title="Heavy Locker">🔒</span>' : '';
    const shieldHtml = unit.shield > 0 ? `<span class="hc-shield">🛡 ${unit.shield}</span>` : '';
    const resGrid = this.buildInspectResGrid(unit, isPlayer);
    const effectRowsHtml = this.buildInspectUnitChips(unit);

    const enemySpellsHtml = !isPlayer
      ? `<div class="hc-section">Spells</div><div class="hc-spells">${unit.spellIds
          .map((sid) => {
            const sp = getUnitSpell(unit, sid);
            if (!sp) return '';
            const icon = sp.element === 'neutral' ? NEUTRAL_META.icon : ELEMENTS[sp.element].icon;
            const rng = sp.minRange === sp.maxRange ? `${sp.maxRange}` : `${sp.minRange}–${sp.maxRange}`;
            return `<div class="hc-spell-row"><span>• ${escapeHtml(sp.name)}</span><span>${icon} ${rng}</span></div>`;
          })
          .join('')}</div>`
      : '';

    const eliteModHtml = unit.eliteModifiers?.length
      ? `<div class="hc-mods">${unit.eliteModifiers
          .map((mId) => {
            const md = ELITE_MODIFIERS[mId];
            return `<span class="hc-mod-pill" style="border-color:${md.color};color:${md.color}" title="${escapeHtml(md.description)}">${escapeHtml(md.name)}</span>`;
          })
          .join('')}</div>`
      : '';

    const traitHtml = unit.biomeTraitId
      ? `<div class="hc-trait">Trait: <strong>${escapeHtml(BIOME_TRAITS[unit.biomeTraitId].name)}</strong> — ${escapeHtml(BIOME_TRAITS[unit.biomeTraitId].description)}</div>`
      : '';

    const bossMechText = unit.bossMechanic ? getBossMechanicObjective(unit) : null;
    const bossMechHtml = bossMechText
      ? `<div class="hc-boss-mech">${escapeHtml(bossMechText)}</div>`
      : '';

    const closeBtn = pinned ? `<button type="button" class="hc-close-btn" title="Unpin">×</button>` : '';
    return `
      <div class="hc-head">
        <span class="hc-dot" style="background:${dotColor}"></span>
        <strong class="hc-name">${escapeHtml(unit.name)}</strong>${roleBadge}
        <span class="hc-lv">Lv.${unit.level}</span>${closeBtn}
      </div>
      ${eliteModHtml}${bossMechHtml}${traitHtml}
      <div class="hc-top-row">
        <div class="hc-stats">
          <div class="hc-hp">❤ ${unit.hp}/${unit.maxHp} ${shieldHtml}</div>
          <div class="hc-res-inline">⚡ ${unit.ap} &nbsp; 🥾 ${unit.mp} &nbsp; 🎭 ${getEffectiveGuile(unit)} &nbsp; 🪝 ${getEffectiveTackle(unit)} &nbsp; 💨 ${getEffectiveFlee(unit)}${heavyTag}</div>
        </div>
        <canvas class="hc-portrait" width="44" height="44"></canvas>
      </div>
      <div class="hc-section">RES.%</div>
      <div class="hc-res-grid">${resGrid}</div>
      ${effectRowsHtml ? `<div class="hc-effect-list">${effectRowsHtml}</div>` : ''}
      ${tileInfo ? `<div class="hc-trait" style="margin-top:6px;border-top:1px solid #2e3138;padding-top:5px;"><strong style="color:${tileInfo.accent}">${escapeHtml(tileInfo.title)}</strong>: ${escapeHtml(tileInfo.lines.join(' · '))}</div>` : ''}
      ${enemySpellsHtml}
    `;
  }

  private renderPinnedCardBody(el: HTMLElement, unit: CombatUnit): void {
    el.innerHTML = this.buildUnitCardInnerHtml(unit, null, true);
    const pc = el.querySelector<HTMLCanvasElement>('.hc-portrait');
    if (pc) drawUnitPortrait(pc, unit);
    el.querySelector('.hc-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.removePinnedCard(unit.id);
    });
  }

  private removePinnedCard(unitId: string): void {
    const entry = this.pinnedCards.get(unitId);
    if (!entry) return;
    entry.el.remove();
    this.pinnedCards.delete(unitId);
  }

  public togglePinUnit(unit: CombatUnit): void {
    if (this.pinnedCards.has(unit.id)) {
      this.removePinnedCard(unit.id);
      return;
    }
    const cardW = 240;
    const step = 22;
    const idx = this.pinnedCards.size;
    const rawX = window.innerWidth - cardW - 14 - (idx % 6) * step;
    const rawY = 54 + (idx % 8) * step;
    const x = Math.max(8, Math.min(window.innerWidth - cardW, rawX));
    const y = Math.max(8, Math.min(window.innerHeight - 120, rawY));
    const zIndex = this.nextPinnedZ++;

    const el = document.createElement('div');
    el.className = 'hover-card pinned';
    el.dataset.unitId = unit.id;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.zIndex = `${zIndex}`;
    const entry = { el, x, y, zIndex };

    el.addEventListener('mousedown', (e) => {
      entry.zIndex = this.nextPinnedZ++;
      el.style.zIndex = `${entry.zIndex}`;
      const target = e.target;
      if (!(target instanceof HTMLElement) || !target.closest('.hc-head') || target.closest('.hc-close-btn')) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = entry.x;
      const origY = entry.y;
      el.classList.add('dragging');
      const onMove = (ev: MouseEvent) => {
        const w = el.offsetWidth || cardW;
        const h = Math.min(el.offsetHeight || 160, window.innerHeight - 16);
        entry.x = Math.max(4, Math.min(window.innerWidth - w - 4, origX + (ev.clientX - startX)));
        entry.y = Math.max(4, Math.min(window.innerHeight - h - 4, origY + (ev.clientY - startY)));
        el.style.left = `${entry.x}px`;
        el.style.top = `${entry.y}px`;
      };
      const onUp = () => {
        el.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    this.pinnedCards.set(unit.id, entry);
    document.getElementById('app')?.appendChild(el);
    this.renderPinnedCardBody(el, unit);
    if (this.hoveredUnitId === unit.id) {
      el.classList.add('highlighted');
      document.getElementById('unit-inspect-pill')?.remove();
    }
  }

  public syncPinnedUnits(combat: CombatState | null): void {
    if (!combat || (combat.phase !== 'active' && combat.phase !== 'prep')) {
      for (const id of Array.from(this.pinnedCards.keys())) {
        this.removePinnedCard(id);
      }
      return;
    }
    for (const [unitId, entry] of Array.from(this.pinnedCards.entries())) {
      const u = combat.units.find((x) => x.id === unitId && x.alive);
      if (!u) {
        this.removePinnedCard(unitId);
        continue;
      }
      this.renderPinnedCardBody(entry.el, u);
    }
  }

  public setInspectUnit(unit: CombatUnit | null, tileInfo?: TileInspectInfo | null): void {
    this.hoveredUnitId = unit?.id ?? null;
    for (const [id, entry] of this.pinnedCards.entries()) {
      entry.el.classList.toggle('highlighted', Boolean(unit && id === unit.id));
    }
    if (unit && this.pinnedCards.has(unit.id)) {
      document.getElementById('unit-inspect-pill')?.remove();
      return;
    }
    if (!unit && !tileInfo) {
      document.getElementById('unit-inspect-pill')?.remove();
      return;
    }
    const el = this.ensureInspectPill();
    if (!unit && tileInfo) {
      el.innerHTML = `
        <div class="hc-head">
          <span class="hc-dot" style="background:${tileInfo.accent}"></span>
          <strong class="hc-name">${escapeHtml(tileInfo.title)}</strong>
        </div>
        ${tileInfo.lines.map((l) => `<div class="hc-trait">${escapeHtml(l)}</div>`).join('')}
      `;
      return;
    }
    if (!unit) return;
    el.innerHTML = this.buildUnitCardInnerHtml(unit, tileInfo ?? null, false);
    const pc = el.querySelector<HTMLCanvasElement>('.hc-portrait');
    if (pc) drawUnitPortrait(pc, unit);
  }

  public renderHubBottom(hubMap: HubMap): void {
    const portalBtn = hubMap.portal
      ? `<button id="btn-enter-portal" class="primary">Enter Woolling Hollow</button>`
      : '';
    this.bottomEl.innerHTML = `
      <div class="hub-hint-bar">
        <span>Click any tile to walk • Click NPCs to talk/shop • Step on yellow exits to switch maps</span>
        ${portalBtn}
      </div>
    `;
    this.bottomEl.querySelector('#btn-enter-portal')?.addEventListener('click', () => this.cb.onEnterDungeon());
  }

  public setHoveredTimelineBadge(unitId: string | null): void {
    this.bottomEl.querySelectorAll<HTMLElement>('.tl-unit').forEach((el) => {
      el.classList.toggle('hovered', Boolean(unitId && el.dataset.unitId === unitId));
    });
  }

  private buildSpellSlotHtml(
    active: CombatUnit,
    sid: string | undefined,
    idx: number,
    selectedSpellId: string | null,
    isPlayerTurn: boolean,
  ): string {
    const hk = idx < 10 ? `${(idx + 1) % 10}` : `⇧${(idx - 9) % 10}`;
    if (!sid) return `<div class="spell-slot empty-slot" data-slot-idx="${idx}"></div>`;
    const rank = active.spellRanks?.[sid] ?? 1;
    const s = getScaledSpell(sid, rank);
    if (!s) return `<div class="spell-slot empty-slot" data-slot-idx="${idx}"></div>`;
    const cd = active.cooldowns[sid] ?? 0;
    const casts = active.castsThisTurn[sid] ?? 0;
    const disabled = !isPlayerTurn || active.ap < s.apCost || cd > 0 || casts >= s.maxCastsPerTurn;
    const sel = selectedSpellId === sid ? 'selected' : '';
    const elMeta = s.element === 'neutral' ? NEUTRAL_META : ELEMENTS[s.element];
    const { icon } = getSpellVisual(s.id, s.element, s.effects);
    const overlayText =
      cd > 0 ? `CD${cd}` : casts >= s.maxCastsPerTurn ? 'MAX' : active.ap < s.apCost ? `${s.apCost}` : '';
    return `
      <button class="spell-slot ${sel}" draggable="true" data-slot-idx="${idx}" data-spell="${sid}" aria-label="${escapeAttr(s.name)}" style="--spell-accent:${elMeta.color}" ${disabled ? 'disabled' : ''}>
        <span class="spell-icon">${icon}</span>
        ${overlayText ? `<div class="cd-overlay">${overlayText}</div>` : ''}
        ${buildDofusSpellTooltip(s, rank, hk, active, icon, elMeta.color)}
      </button>
    `;
  }

  private getOrderedUnlockedSpellIds(active: CombatUnit | undefined, heroRef?: Hero): string[] {
    if (!active || active.team !== 'player') return [];
    const unlocked = active.spellIds.filter((sid) => {
      const sp = SPELLS[sid];
      return sp ? active.level >= sp.unlockLevel : false;
    });
    const custom = heroRef?.spellBarOrder ?? [];
    if (!custom.length) return unlocked;
    const set = new Set(unlocked);
    const out = custom.filter((id) => set.has(id));
    for (const id of unlocked) if (!out.includes(id)) out.push(id);
    return out;
  }

  private buildActiveHeroStatusBadges(active: CombatUnit | undefined): string {
    const bPassive = active ? getBerserkerPassive(active) : { dmgBonusPct: 0, dmgReductionPct: 0 };
    const passiveBadge = bPassive.dmgBonusPct > 0
      ? `<span class="res-chip" style="color:#fca5a5;border-color:#dc2626;">🩸 +${Math.round(bPassive.dmgBonusPct * 100)}% / -${Math.round(bPassive.dmgReductionPct * 100)}%</span>`
      : '';
    const aura = active?.activeAura;
    const auraLabel = !aura ? '' : aura.kind === 'protection' ? 'Prot' : aura.kind === 'dread' ? 'Dread' : 'Sanc';
    const auraBadge = aura ? `<span class="res-chip" style="color:#fde047;border-color:#eab308;">✨ ${auraLabel} ${aura.turnsLeft}t</span>` : '';
    return `${passiveBadge}${auraBadge}`;
  }

  private buildActiveHeroMiniHtml(active: CombatUnit | undefined, round: number): string {
    return `
      <div class="dock-card active-hero">
        <canvas class="hero-portrait" id="active-unit-portrait" width="44" height="44"></canvas>
        <div class="hero-stats-mini">
          <div class="hero-name-row"><span>${escapeHtml(active?.name ?? '')}</span><span class="muted">Rd ${round}</span></div>
          <div class="resource-row">
            <span class="res-chip hp">❤ ${active?.hp ?? 0}/${active?.maxHp ?? 0}</span>
            ${active && active.shield > 0 ? `<span class="res-chip shield">🛡 ${active.shield}</span>` : ''}
          </div>
          <div class="resource-row">
            <span class="res-chip ap">⚡ ${active?.ap ?? 0}</span>
            <span class="res-chip mp">🥾 ${active?.mp ?? 0}</span>
            <span class="res-chip guile">🎭 ${active ? getEffectiveGuile(active) : 0}</span>
            ${this.buildActiveHeroStatusBadges(active)}
          </div>
        </div>
      </div>
    `;
  }

  public renderCombatBottom(
    combat: CombatState,
    selectedSpellId: string | null,
    isEnemyActing: boolean,
    heroRef?: Hero,
  ): void {
    if (combat.phase === 'prep') {
      this.bottomEl.innerHTML = `<div class="hub-hint-bar"><span><strong>Placement Phase:</strong> Click a hero, then click any blue tile to reposition or swap.</span><button id="btn-ready" class="primary">Start Fight (Space)</button></div>`;
      this.bottomEl.querySelector('#btn-ready')?.addEventListener('click', () => this.cb.onReadyCombat());
      return;
    }

    const active = getActiveUnit(combat);
    const isPlayerTurn = Boolean(active && active.team === 'player' && !isEnemyActing && combat.phase === 'active');
    const timelineHtml = combat.turnOrder
      .map((id, idx) => {
        const u = combat.units.find((x) => x.id === id);
        if (!u || !u.alive) return '';
        const cls = ['tl-unit', u.team === 'enemy' ? 'enemy' : '', idx === combat.activeIndex ? 'active' : ''].join(' ');
        const textCol = isLightColor(u.color) ? '#2c2419' : '#ffffff';
        return `<div class="${cls}" data-unit-id="${u.id}" style="background:${u.color};color:${textCol}" title="${escapeAttr(u.name)} Lv.${u.level} (${u.hp}/${u.maxHp} HP)">${u.name.charAt(0).toUpperCase()}</div>`;
      }).join('');

    const orderedUnlockedIds = this.getOrderedUnlockedSpellIds(active, heroRef);
    const spellsHtml =
      active && active.team === 'player'
        ? Array.from({ length: 20 }, (_, idx) => this.buildSpellSlotHtml(active, orderedUnlockedIds[idx], idx, selectedSpellId, isPlayerTurn)).join('')
        : `<div class="muted" style="padding: 16px; grid-column: 1 / -1;">${isEnemyActing ? 'Enemy taking turn...' : 'Waiting...'}</div>`;

    this.bottomEl.innerHTML = `
      <div class="combat-bar">
        ${this.buildActiveHeroMiniHtml(active, combat.round)}
        <div class="dock-card spell-dock spell-dock-2x10">${spellsHtml}</div>
        <div class="dock-card turn-controls">
          <div class="timeline">${timelineHtml}</div>
          <button id="btn-end-turn" class="primary" ${!isPlayerTurn ? 'disabled' : ''}>End Turn (Space)</button>
        </div>
      </div>
    `;

    const portraitCanvas = this.bottomEl.querySelector<HTMLCanvasElement>('#active-unit-portrait');
    if (portraitCanvas && active) {
      drawUnitPortrait(portraitCanvas, active);
    }

    let dragSpellId: string | null = null;
    this.bottomEl.querySelectorAll<HTMLButtonElement>('.spell-slot[data-spell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.spell;
        if (!sid) return;
        this.cb.onSelectSpell(selectedSpellId === sid ? null : sid);
      });
      btn.addEventListener('dragstart', (e) => {
        dragSpellId = btn.dataset.spell ?? null;
        e.dataTransfer?.setData('text/plain', dragSpellId ?? '');
      });
    });
    if (active && active.heroId) {
      const heroId = active.heroId;
      this.bottomEl.querySelectorAll<HTMLElement>('.spell-slot[data-slot-idx]').forEach((slot) => {
        slot.addEventListener('dragover', (e) => e.preventDefault());
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          const fromId = dragSpellId ?? e.dataTransfer?.getData('text/plain');
          if (!fromId) return;
          const targetIdx = Number(slot.dataset.slotIdx);
          const next = [...orderedUnlockedIds];
          const fromIdx = next.indexOf(fromId);
          if (fromIdx < 0) return;
          const clampedTarget = Math.max(0, Math.min(next.length - 1, targetIdx));
          const [moved] = next.splice(fromIdx, 1);
          next.splice(clampedTarget, 0, moved);
          this.cb.onReorderSpellBar(heroId, next);
        });
      });
    }

    this.bottomEl.querySelector('#btn-end-turn')?.addEventListener('click', () => this.cb.onEndTurn());
    this.bottomEl.querySelectorAll<HTMLElement>('.tl-unit').forEach((el) => {
      el.addEventListener('mouseenter', () => this.cb.onHoverTimelineUnit(el.dataset.unitId ?? null));
      el.addEventListener('mouseleave', () => this.cb.onHoverTimelineUnit(null));
      el.addEventListener('click', () => {
        const uid = el.dataset.unitId;
        if (uid) this.cb.onTogglePinUnit?.(uid);
      });
    });
  }

  public closeModal(): void {
    this.activeModalKey = null;
    this.modalEl.classList.add('hidden');
    this.modalEl.innerHTML = '';
  }

  public openDevSaveModal(save: SaveState): void {
    const curLv = save.party[0]?.level ?? 1;
    this.setModalHtml('dev_save', `
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>🛠️ Dev Save Editor</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="subcard">
            <div class="craft-section-label">Hero Level (1–20)</div>
            <div style="display:flex;gap:8px;align-items:center;margin:8px 0;">
              <input id="dev-level-range" type="range" min="1" max="20" value="${curLv}" style="flex:1;" />
              <input id="dev-level-num" type="number" min="1" max="20" value="${curLv}" style="width:60px;" />
            </div>
            <button id="btn-dev-apply-level" class="primary" style="width:100%;">Apply Level to All Heroes</button>
          </div>
          <div class="subcard">
            <div class="craft-section-label">Crafting Materials</div>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button id="btn-dev-grant-mats" style="flex:1;">+99 All Materials</button>
              <button id="btn-dev-reset-mats" class="danger" style="flex:1;">Reset Materials</button>
            </div>
          </div>
          <div class="subcard">
            <div class="craft-section-label">Gold</div>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button id="btn-dev-grant-gold" style="flex:1;">+9999g</button>
              <button id="btn-dev-reset-gold" class="danger" style="flex:1;">Reset Gold</button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button id="m-close-2">Close</button>
        </div>
      </div>
    `);
    const rangeEl = this.modalEl.querySelector<HTMLInputElement>('#dev-level-range');
    const numEl = this.modalEl.querySelector<HTMLInputElement>('#dev-level-num');
    rangeEl?.addEventListener('input', () => {
      if (numEl) numEl.value = rangeEl.value;
    });
    numEl?.addEventListener('input', () => {
      if (rangeEl) rangeEl.value = numEl.value;
    });
    this.modalEl.querySelector('#btn-dev-apply-level')?.addEventListener('click', () => {
      this.cb.onDevSetAllHeroesLevel?.(Number(numEl?.value ?? curLv));
    });
    this.modalEl.querySelector('#btn-dev-grant-mats')?.addEventListener('click', () => {
      this.cb.onDevGrantAllMaterials?.();
    });
    this.modalEl.querySelector('#btn-dev-reset-mats')?.addEventListener('click', () => {
      this.cb.onDevResetAllMaterials?.();
    });
    this.modalEl.querySelector('#btn-dev-grant-gold')?.addEventListener('click', () => {
      this.cb.onDevGrantGold?.();
    });
    this.modalEl.querySelector('#btn-dev-reset-gold')?.addEventListener('click', () => {
      this.cb.onDevResetGold?.();
    });
    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
  }

  public openNpcModal(npc: HubNpc, save: SaveState): void {
    if (npc.role === 'anvil') {
      this.openPartyModal(save, 'forge', false);
      return;
    }
    if (npc.role === 'quest') {
      this.openQuestModal(save, npc.greeting);
      return;
    }
    if (npc.role === 'merchant') {
      this.openShopModal(npc, save);
      return;
    }
    if (npc.role === 'trainer') {
      this.openTrainingModal(npc.greeting);
      return;
    }
    // Warden -> Expedition Launcher (pick Dungeon + Difficulty)
    this.openExpeditionLauncher(npc.greeting);
  }

  public openTrainingModal(
    intro?: string,
    initialConfig: TrainingConfig = { bagCount: 1, bagHp: 1000, bagResPct: 0 },
  ): void {
    const counts: TrainingConfig['bagCount'][] = [1, 2, 3, 4];
    const hps: TrainingConfig['bagHp'][] = [100, 1000, 5000, 10000];
    const resPcts: TrainingConfig['bagResPct'][] = [0, 25, 50];
    const cfg: TrainingConfig = { ...initialConfig };

    const render = () => {
      const countBtns = counts
        .map((c) => `<button type="button" class="tab-btn tr-count-btn ${cfg.bagCount === c ? 'active' : ''}" data-count="${c}">${c}</button>`)
        .join('');
      const hpBtns = hps
        .map((h) => `<button type="button" class="tab-btn tr-hp-btn ${cfg.bagHp === h ? 'active' : ''}" data-hp="${h}">${h.toLocaleString()}</button>`)
        .join('');
      const resBtns = resPcts
        .map((r) => `<button type="button" class="tab-btn tr-res-btn ${cfg.bagResPct === r ? 'active' : ''}" data-res="${r}">${r}%</button>`)
        .join('');

      this.setModalHtml('training_config', `
        <div class="modal-card modal-sm">
          <div class="modal-header">
            <h2>🥊 Training Gym</h2>
            <button id="m-close">✕</button>
          </div>
          <div class="modal-body">
            ${intro ? `<p class="muted">${escapeHtml(intro)}</p>` : ''}
            <div class="craft-section-label">Punching Bags</div>
            <div class="tabs">${countBtns}</div>
            <div class="craft-section-label" style="margin-top:8px;">Bag HP</div>
            <div class="tabs">${hpBtns}</div>
            <div class="craft-section-label" style="margin-top:8px;">Resistance (All Elements)</div>
            <div class="tabs">${resBtns}</div>
          </div>
          <div class="modal-footer">
            <button id="m-close-2">Cancel</button>
            <button id="btn-start-training" class="primary">Start Training</button>
          </div>
        </div>
      `);
      this.modalEl.querySelectorAll<HTMLButtonElement>('.tr-count-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const v = Number(b.dataset.count);
          if (isOneOf(v, BAG_COUNTS)) cfg.bagCount = v;
          render();
        });
      });
      this.modalEl.querySelectorAll<HTMLButtonElement>('.tr-hp-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const v = Number(b.dataset.hp);
          if (isOneOf(v, BAG_HPS)) cfg.bagHp = v;
          render();
        });
      });
      this.modalEl.querySelectorAll<HTMLButtonElement>('.tr-res-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const v = Number(b.dataset.res);
          if (isOneOf(v, BAG_RES)) cfg.bagResPct = v;
          render();
        });
      });
      this.modalEl.querySelector('#btn-start-training')?.addEventListener('click', () => {
        this.cb.onStartTraining?.({ ...cfg });
      });
      this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
      this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    };
    render();
  }

  public openTrainingSummary(config: TrainingConfig): void {
    this.setModalHtml('training_summary', `
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>🥊 Training Complete</h2>
        </div>
        <div class="modal-body">
          <p class="muted">All punching bags defeated (${config.bagCount} × ${config.bagHp.toLocaleString()} HP, ${config.bagResPct}% Res). No XP, gold, loot, or quest progress is awarded in training.</p>
        </div>
        <div class="modal-footer">
          <button id="btn-tr-leave">Return to Gym</button>
          <button id="btn-tr-again" class="primary">Train Again</button>
        </div>
      </div>
    `);
    this.modalEl.querySelector('#btn-tr-again')?.addEventListener('click', () => this.cb.onResetTraining?.());
    this.modalEl.querySelector('#btn-tr-leave')?.addEventListener('click', () => this.cb.onLeaveTraining?.());
  }

  public openExpeditionLauncher(intro?: string): void {
    const dCards = DUNGEON_ORDER.map((id) => {
      const d = DUNGEONS[id];
      const b = BIOMES[id];
      const trait = BIOME_TRAITS[b.biomeTraitId];
      const els = b.dominantElements.map((e) => ELEMENTS[e].icon).join('');
      const active = id === this.selectedDungeonId;
      return `
        <button type="button" class="subcard clickable launch-dungeon-card ${active ? 'selected' : ''}" data-dungeon="${id}">
          <div style="font-size:22px;">${d.icon} ${els}</div>
          <strong>${escapeHtml(d.name)}</strong>
          <span class="muted" style="font-size:11px;">${escapeHtml(d.subtitle)}</span>
          <span style="font-size:10.5px;opacity:0.85;">${escapeHtml(trait.name)} • Hazard: ${escapeHtml(b.hazardKind)}</span>
        </button>
      `;
    }).join('');

    const diffPills = DIFFICULTY_ORDER.map((id) => {
      const df = DIFFICULTIES[id];
      const active = id === this.selectedDifficulty;
      return `<button type="button" class="tab-btn launch-diff-btn ${active ? 'active' : ''}" data-diff="${id}">${escapeHtml(df.name)}</button>`;
    }).join('');

    const curDiff = DIFFICULTIES[this.selectedDifficulty];
    const curDung = DUNGEONS[this.selectedDungeonId];

    this.setModalHtml('expedition', `
      <div class="modal-card modal-md">
        <div class="modal-header">
          <h2>🧭 Choose Expedition</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          ${intro ? `<p class="muted">${escapeHtml(intro)}</p>` : ''}
          <div class="craft-section-label">Biome / Dungeon</div>
          <div class="grid-2 biome-grid-scroll">${dCards}</div>
          <div class="craft-section-label" style="margin-top:4px;">Difficulty</div>
          <div class="tabs">${diffPills}</div>
          <div class="subcard" style="background:var(--panel-elevated);font-size:12px;">
            <strong>${escapeHtml(curDiff.name)} Mode:</strong> ${escapeHtml(curDiff.description)}
          </div>
        </div>
        <div class="modal-footer">
          <button id="m-close-2">Cancel</button>
          <button id="m-enter" class="primary">Enter ${escapeHtml(curDung.name)} (${escapeHtml(curDiff.name)})</button>
        </div>
      </div>
    `);
    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.launch-dungeon-card').forEach((b) => {
      b.addEventListener('click', () => {
        const dId = DUNGEON_ORDER.find((id) => id === b.dataset.dungeon);
        if (dId) this.selectedDungeonId = dId;
        this.openExpeditionLauncher(intro);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.launch-diff-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const diff = DIFFICULTY_ORDER.find((id) => id === b.dataset.diff);
        if (diff) this.selectedDifficulty = diff;
        this.openExpeditionLauncher(intro);
      });
    });
    this.modalEl.querySelector('#m-enter')?.addEventListener('click', () =>
      this.cb.onEnterDungeon(this.selectedDungeonId, this.selectedDifficulty),
    );
  }

  public openShopModal(npc: HubNpc, save: SaveState): void {
    const allShop = getShopTemplates();
    const shopItems = allShop.filter((t) => itemMatchesElementFilter(t.statRanges, this.itemElemFilter));
    const filterOpts = (['all', ...ELEMENT_ORDER, 'guile'] as const)
      .map((f) => {
        const label = f === 'all' ? 'All Elements' : f === 'guile' ? '🎭 Guile' : `${ELEMENTS[f].icon} ${ELEMENTS[f].name}`;
        return `<option value="${f}" ${this.itemElemFilter === f ? 'selected' : ''}>${label}</option>`;
      })
      .join('');

    const buyRows = shopItems.length
      ? shopItems
          .map(
            (item, i) => `
            <div class="item-row">
              <div>
                <strong class="rarity-${item.rarity}">${escapeHtml(item.name)}</strong>
                <div class="muted">${item.slot.toUpperCase()} • ${formatItemStatRanges(item.statRanges)}</div>
              </div>
              <button class="buy-btn primary" data-idx="${i}" ${save.gold < item.price ? 'disabled' : ''}>Buy ${item.price}g</button>
            </div>
          `,
          )
          .join('')
      : `<div class="muted">No items match this filter.</div>`;

    const sellRows = save.inventory.length
      ? save.inventory
          .map(
            (item, i) => `
            <div class="item-row">
              <div>
                <strong class="rarity-${item.rarity}">${escapeHtml(item.name)}</strong>
                <div class="muted">${item.slot.toUpperCase()} • ${formatItemStats(item.stats)}</div>
              </div>
              <button class="sell-btn" data-idx="${i}">Sell ${Math.max(5, Math.floor(item.price * 0.5))}g</button>
            </div>
          `,
          )
          .join('')
      : `<div class="muted">Your pack is empty.</div>`;

    this.setModalHtml(`shop:${npc.id}`, `
      <div class="modal-card modal-lg">
        <div class="modal-header">
          <h2>🪙 ${escapeHtml(npc.name)}'s Shop</h2>
          <div class="modal-header-right">
            <span class="pill gold">🪙 ${save.gold}</span>
            <button id="m-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-shrink:0;">
            <p class="muted" style="margin:0;">${escapeHtml(npc.greeting)}</p>
            <select id="shop-elem-filter">${filterOpts}</select>
          </div>
          <div class="grid-2 modal-split">
            <div class="subcard panel-col">
              <h4>For Sale (random roll on buy)</h4>
              <div class="scroll-list">${buyRows}</div>
            </div>
            <div class="subcard panel-col">
              <h4>Your Pack (Sell 50%)</h4>
              <div class="scroll-list">${sellRows}</div>
            </div>
          </div>
        </div>
      </div>
    `);

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector<HTMLSelectElement>('#shop-elem-filter')?.addEventListener('change', (e) => {
      if (e.target instanceof HTMLSelectElement) {
        this.itemElemFilter = parseElemFilter(e.target.value);
        this.openShopModal(npc, save);
      }
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.buy-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const tpl = shopItems[Number(b.dataset.idx)];
        if (tpl) this.cb.onBuyItem(tpl.id, tpl.price);
        this.openShopModal(npc, save);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.sell-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onSellItem(Number(b.dataset.idx));
        this.openShopModal(npc, save);
      });
    });
  }

  public openQuestModal(save: SaveState, intro?: string): void {
    const rows = save.quests
      .map((q) => {
        let actionBtn = '';
        if (q.turnedIn) actionBtn = `<span class="muted">✅ Turned in</span>`;
        else if (q.completed) actionBtn = `<button class="primary q-turnin" data-id="${q.id}">Claim Reward</button>`;
        else if (!q.accepted) actionBtn = `<button class="primary q-accept" data-id="${q.id}">Accept</button>`;
        else actionBtn = `<span class="muted">${q.progress}/${q.targetCount}</span>`;

        return `
          <div class="subcard">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong>${escapeHtml(q.title)}</strong>
              ${actionBtn}
            </div>
            <div class="muted">${escapeHtml(q.description)}</div>
            <div class="muted">Reward: 🪙 ${q.goldReward} • ${q.xpReward} XP${q.itemRewardId ? ' • Bonus Gear' : ''}</div>
          </div>
        `;
      })
      .join('');

    this.setModalHtml('quests', `
      <div class="modal-card modal-md">
        <div class="modal-header">
          <h2>📜 Quests</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          ${intro ? `<p>${escapeHtml(intro)}</p>` : ''}
          ${rows}
          <div class="muted">Total Monsters Defeated: ${save.totalKills} • Dungeons Cleared: ${save.dungeonsCleared}</div>
        </div>
      </div>
    `);

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.q-accept').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (!id) return;
        this.cb.onAcceptQuest(id);
        this.openQuestModal(save, intro);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.q-turnin').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (!id) return;
        this.cb.onTurnInQuest(id);
        this.openQuestModal(save, intro);
      });
    });
  }

  private buildPartyHeroTabsHtml(save: SaveState, hero: Hero): string {
    const activeIdsSet = new Set(save.party.map((h) => h.id));
    const tabHeroes = activeIdsSet.has(hero.id) ? save.party : [...save.party, hero];
    return tabHeroes
      .map((h) => {
        const sp = getAvailableSpellPoints(h);
        const cp = getAvailableCharacteristicPoints(h);
        const isBench = !activeIdsSet.has(h.id);
        const badge =
          this.selectedSheetTab === 'spells' && sp > 0
            ? ` (+${sp})`
            : this.selectedSheetTab === 'stats' && cp > 0
              ? ` (+${cp})`
              : '';
        const benchTag = isBench ? ' [Bench]' : '';
        return `<button class="tab-btn ${h.id === hero.id ? 'active' : ''}${isBench ? ' bench-tab' : ''}" data-hero="${h.id}">${escapeHtml(h.name)} (${h.classId})${benchTag}${badge}</button>`;
      })
      .join('');
  }

  private buildCoreStatAllocRow(
    stat: 'vit' | 'guile' | 'tackle' | 'flee',
    label: string,
    detail: string,
    minCost: number,
    maxAmt: number,
    availPts: number,
    inCombat: boolean,
  ): string {
    const dis = !inCombat && availPts >= minCost ? '' : 'disabled';
    return `
      <div class="item-row char-alloc-row">
        <div><strong>${label}</strong><div class="muted" style="font-size:11px;">${detail}</div></div>
        <div style="display:flex;gap:4px;">
          <button class="char-invest-btn" data-stat="${stat}" data-amt="1" ${dis}>+1</button>
          <button class="char-invest-btn" data-stat="${stat}" data-amt="5" ${dis}>+5</button>
          <button class="char-invest-btn primary" data-stat="${stat}" data-amt="${maxAmt}" ${dis}>Max</button>
        </div>
      </div>
    `;
  }

  private buildPartyStatsTabHtml(hero: Hero, stats: ReturnType<typeof getEffectiveStats>, heroTabs: string, inCombat: boolean): string {
    const availPts = getAvailableCharacteristicPoints(hero);
    const totalPts = getTotalCharacteristicPoints(hero.level);
    const spentPts = getSpentCharacteristicPoints(hero);
    const alloc = hero.charPointsAlloc ?? { vit: 0, guile: 0, tackle: 0, flee: 0, elem: { earth: 0, wind: 0, fire: 0, water: 0, light: 0, dark: 0 } };
    const elemRows = ELEMENT_ORDER.map((el) => {
      const meta = ELEMENTS[el];
      const inv = alloc.elem[el] ?? 0;
      const nextCost = elemNextPointCost(inv);
      const can1 = !inCombat && availPts >= nextCost && inv < 300;
      return `
        <div class="item-row char-alloc-row">
          <div style="display:flex;align-items:center;gap:8px;">
            <span>${meta.icon}</span>
            <div><strong>${meta.name}</strong><div class="muted" style="font-size:11px;">Invested: +${inv}% • Total: <strong>+${stats.elem[el] ?? 0}%</strong></div></div>
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            <span class="pill" style="font-size:10px;padding:1px 6px;">${inv >= 300 ? 'MAX' : `${nextCost}pt`}</span>
            <button class="char-invest-btn" data-stat="${el}" data-amt="1" ${can1 ? '' : 'disabled'}>+1</button>
            <button class="char-invest-btn" data-stat="${el}" data-amt="5" ${can1 ? '' : 'disabled'}>+5</button>
            <button class="char-invest-btn primary" data-stat="${el}" data-amt="300" ${can1 ? '' : 'disabled'}>Max</button>
          </div>
        </div>
      `;
    }).join('');
    const resSummary = ELEMENT_ORDER.map((el) => {
      const raw = stats.res[el] ?? 0;
      return `<div class="char-res-pill">${ELEMENTS[el].icon} <strong>${Math.min(PLAYER_RES_CAP, raw)}%</strong>${raw >= PLAYER_RES_CAP ? ' <span class="cap-tag">MAX</span>' : ''}</div>`;
    }).join('');
    const coreRows = [
      this.buildCoreStatAllocRow('vit', '❤️ Vitality (+2 HP / 1pt)', `Invested: +${alloc.vit * 2} HP • Total Max HP: <strong>${stats.maxHp}</strong>`, 1, 285, availPts, inCombat),
      this.buildCoreStatAllocRow('guile', '🎭 Guile (+1 / 2pt)', `Invested: +${alloc.guile} • Total Guile: <strong>${stats.guile}</strong>`, 2, 142, availPts, inCombat),
      this.buildCoreStatAllocRow('tackle', '🪝 Tackle (+1 / 2pt)', `Invested: +${alloc.tackle ?? 0} • Total Tackle: <strong>${stats.tackle ?? 0}</strong>`, 2, 142, availPts, inCombat),
      this.buildCoreStatAllocRow('flee', '💨 Flee (+1 / 2pt)', `Invested: +${alloc.flee ?? 0} • Total Flee: <strong>${stats.flee ?? 0}</strong>`, 2, 142, availPts, inCombat),
    ].join('');

    return `
      <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;">
        <span><strong>${escapeHtml(hero.name)}</strong> Lv.${hero.level} • Points: <strong>${availPts}</strong> / ${totalPts} (${spentPts} spent • +15/lvl)</span>
        <button id="btn-respec-chars" ${inCombat || spentPts <= 0 ? 'disabled' : ''}>${inCombat ? 'Respec (Town only)' : 'Reset Stats (Free)'}</button>
      </div>
      <div class="grid-2 modal-split">
        <div class="subcard panel-col"><h4>Elements (1:1 → 100%, 2:1 → 200%, 3:1 → 300%)</h4><div class="scroll-list">${elemRows}</div></div>
        <div class="subcard panel-col">
          <h4>Core &amp; Resistances</h4>${coreRows}
          <h4 style="margin-top:10px;">Elemental Resistances (Cap 50%)</h4><div class="char-res-grid">${resSummary}</div>
          <div class="stat-grid" style="margin-top:10px;"><div>⚡ AP: <strong>${stats.ap}</strong></div><div>🥾 MP: <strong>${stats.mp}</strong></div><div>🎯 Rng: <strong>+${stats.range}</strong></div><div>⏱ Init: <strong>${stats.initiative}</strong></div></div>
        </div>
      </div>
    `;
  }

  private buildPartyGearTabHtml(
    save: SaveState,
    hero: Hero,
    stats: ReturnType<typeof getEffectiveStats>,
    setSummary: ReturnType<typeof getActiveSetBonuses>,
    heroTabs: string,
  ): string {
    const equippedHtml = SLOTS.map((slot) => {
      const item = hero.equipment[slot];
      if (!item) return `<div class="item-row"><span class="muted">${slot.toUpperCase()}: Empty</span></div>`;
      const tpl = (() => { try { return getTemplateById(item.templateId); } catch { return null; } })();
      const tip = tpl ? `Roll range: ${formatItemStatRanges(tpl.statRanges)}` : '';
      const setTag = item.setId
        ? `<span class="set-badge" style="border-color:${ITEM_SETS[item.setId].color};color:${ITEM_SETS[item.setId].color}">${escapeHtml(ITEM_SETS[item.setId].name)}</span>`
        : '';
      return `
        <div class="item-row" title="${escapeAttr(tip)}">
          <div><strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong> ${setTag}<div class="muted">${slot.toUpperCase()} • ${formatItemStats(item.stats)}</div></div>
          <button class="unequip-btn" data-slot="${slot}">Unequip</button>
        </div>
      `;
    }).join('');

    const setsHtml = setSummary.activeSets.length
      ? setSummary.activeSets.map((s) => `<div class="set-bonus-box"><strong style="color:${s.set.color}">${escapeHtml(s.set.name)} (${s.count}/4)</strong><div class="${s.has2 ? 'ing-ok' : 'muted'}">2pc: ${escapeHtml(s.set.bonus2.label)}</div><div class="${s.has4 ? 'ing-ok' : 'muted'}">4pc: ${escapeHtml(s.set.bonus4.label)}</div></div>`).join('')
      : `<div class="muted">Equip 2 or 4 pieces of the same Set to unlock bonuses.</div>`;

    const filteredInv = save.inventory.map((item, i) => ({ item, i })).filter(({ item }) => itemMatchesElementFilter(item.stats, this.itemElemFilter));
    const invHtml = filteredInv.length
      ? filteredInv.map(({ item, i }) => {
          const dust = item.rarity === 'epic' ? 12 : item.rarity === 'rare' ? 5 : 2;
          const tpl = (() => { try { return getTemplateById(item.templateId); } catch { return null; } })();
          const tip = tpl ? `Roll range: ${formatItemStatRanges(tpl.statRanges)}` : '';
          const setTag = item.setId
            ? `<span class="set-badge" style="border-color:${ITEM_SETS[item.setId].color};color:${ITEM_SETS[item.setId].color}">${escapeHtml(ITEM_SETS[item.setId].name)}</span>`
            : '';
          return `
            <div class="item-row" title="${escapeAttr(tip)}">
              <div><strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong> ${setTag}<div class="muted">${item.slot.toUpperCase()} • ${formatItemStats(item.stats)}</div></div>
              <div style="display:flex;gap:4px;"><button class="salvage-btn" data-idx="${i}" title="Salvage for ${dust} Forge Dust">✨${dust}</button><button class="equip-btn primary" data-idx="${i}">Equip</button></div>
            </div>
          `;
        }).join('')
      : `<div class="muted">No matching gear in pack.</div>`;

    const elemLine = ELEMENT_ORDER.map((el) => `${ELEMENTS[el].icon}<strong>${stats.elem[el]}%</strong>`).join(' · ');
    const resLine = ELEMENT_ORDER.map((el) => `${ELEMENTS[el].icon}<strong>${Math.min(PLAYER_RES_CAP, stats.res[el])}%</strong>`).join(' · ');
    const filterOpts = (['all', ...ELEMENT_ORDER, 'guile'] as const)
      .map((f) => `<option value="${f}" ${this.itemElemFilter === f ? 'selected' : ''}>${f === 'all' ? 'All' : f === 'guile' ? '🎭 Guile' : `${ELEMENTS[f].icon} ${ELEMENTS[f].name}`}</option>`)
      .join('');

    return `
      <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
      <div class="grid-2 modal-split">
        <div class="subcard panel-col">
          <div class="scroll-list">
            <div style="display:flex;justify-content:space-between;align-items:center;"><strong>${escapeHtml(hero.name)} — Lv.${hero.level} ${hero.classId}</strong><span class="muted">XP ${hero.xp}/${xpForNextLevel(hero.level)}</span></div>
            <div class="stat-grid">
              <div>❤️ HP: <strong>${stats.maxHp}</strong></div><div>⚡ AP: <strong>${stats.ap}</strong></div>
              <div>🥾 MP: <strong>${stats.mp}</strong></div><div>🎭 Guile: <strong>${stats.guile}</strong></div>
              <div>🪝 Tackle: <strong>${stats.tackle ?? 0}</strong></div><div>💨 Flee: <strong>${stats.flee ?? 0}</strong></div>
              <div>⏱ Init: <strong>${stats.initiative}</strong></div><div>🎯 Rng: <strong>+${stats.range}</strong></div>
            </div>
            <div class="muted" style="font-size:11px;margin-top:4px;">Elem%: ${elemLine}</div>
            <div class="muted" style="font-size:11px;">Res%: ${resLine}</div>
            <h4 style="margin-top:6px;">Equipped</h4>${equippedHtml}
            <h4 style="margin-top:6px;">Set Bonuses</h4><div style="display:flex;flex-direction:column;gap:5px;">${setsHtml}</div>
          </div>
        </div>
        <div class="subcard panel-col">
          <div style="display:flex;justify-content:space-between;align-items:center;"><h4>Shared Inventory</h4><select id="inv-elem-filter">${filterOpts}</select></div>
          <div class="scroll-list">${invHtml}</div>
        </div>
      </div>
    `;
  }

  private buildPartySpellsTabHtml(hero: Hero, heroTabs: string, inCombat: boolean): string {
    const availPts = getAvailableSpellPoints(hero);
    const spentPts = getSpentSpellPoints(hero);
    const totalPts = getTotalSpellPointsForLevel(hero.level);
    const classEls = CLASS_ELEMENTS[hero.classId];
    if (!this.selectedSpellDetailId || !hero.spellIds.includes(this.selectedSpellDetailId)) {
      this.selectedSpellDetailId = hero.spellIds[0] ?? null;
      this.previewSpellRank = null;
    }
    const filterPills = (['all', ...classEls, 'neutral'] as ('all' | SpellElement)[])
      .map((f) => {
        const count = f === 'all' ? hero.spellIds.length : hero.spellIds.filter((sid) => SPELLS[sid]?.element === f).length;
        const label = f === 'all' ? `All (${count})` : f === 'neutral' ? `${NEUTRAL_META.icon} Neutral (${count})` : `${ELEMENTS[f].icon} ${ELEMENTS[f].name} (${count})`;
        return `<button type="button" class="spell-el-pill ${this.spellBookElementFilter === f ? 'active' : ''}" data-spell-el="${f}">${label}</button>`;
      }).join('');
    const visibleSpellIds = hero.spellIds.filter((sid) => this.spellBookElementFilter === 'all' || SPELLS[sid]?.element === this.spellBookElementFilter);
    const spellRowsHtml = visibleSpellIds.map((sid) => {
      const rank = hero.spellRanks?.[sid] ?? 1;
      const s = getScaledSpell(sid, rank);
      if (!s) return '';
      const locked = hero.level < s.unlockLevel;
      const { icon } = getSpellVisual(s.id, s.element, s.effects);
      const elMeta = s.element === 'neutral' ? NEUTRAL_META : ELEMENTS[s.element];
      const rangeStr = s.minRange === s.maxRange ? `${s.maxRange}` : `${s.minRange}-${s.maxRange}`;
      const canUp = !locked && availPts > 0 && rank < MAX_SPELL_RANK;
      return `
        <div class="spell-list-row ${sid === this.selectedSpellDetailId ? 'selected' : ''} ${locked ? 'locked' : ''}" data-spell-select="${sid}">
          <div class="spell-list-left">
            <div class="spell-list-icon" style="border-color:${elMeta.color}">${icon}</div>
            <div style="min-width:0;">
              <div class="ellipsis"><strong>${escapeHtml(s.name)}</strong> ${locked ? `<span class="lock-pill">🔒 Lv.${s.unlockLevel}</span>` : ''}</div>
              <div class="muted" style="font-size:11px;">${elMeta.icon} ${s.apCost} AP • ${rangeStr} Rng${s.cooldown > 0 ? ` • CD ${s.cooldown}` : ''}</div>
            </div>
          </div>
          <div class="spell-list-right">
            <span class="spell-rank-label ${rank >= MAX_SPELL_RANK ? 'max' : ''}">R${rank}/${MAX_SPELL_RANK}</span>
            <button type="button" class="spell-quick-up" data-spell-up="${sid}" title="${locked ? `Unlocks at Lv.${s.unlockLevel}` : rank >= MAX_SPELL_RANK ? 'Max Rank' : 'Upgrade (1 SP)'}" ${canUp ? '' : 'disabled'}>+</button>
          </div>
        </div>
      `;
    }).join('');
    const detailHtml = this.selectedSpellDetailId
      ? this.buildSpellDetailHtml(hero, this.selectedSpellDetailId, availPts)
      : `<div class="muted" style="padding:16px;">Select a spell.</div>`;
    return `
      <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;">
        <span><strong>${escapeHtml(hero.name)}</strong> • Spell Points: <strong>${availPts}</strong> / ${totalPts} (${spentPts} spent • +1/lvl, +1 bonus at Lv.5/10/15/20)</span>
        <button id="btn-respec-spells" ${inCombat || spentPts <= 0 ? 'disabled' : ''}>${inCombat ? 'Respec (Town only)' : 'Reset Ranks (Free)'}</button>
      </div>
      <div class="spell-el-filters">${filterPills}</div>
      <div class="spells-book-layout">
        <div class="subcard panel-col"><div class="spell-list-header"><span>Spell</span><span>Rank</span></div><div class="scroll-list" id="spell-book-list">${spellRowsHtml}</div></div>
        <div class="subcard panel-col" id="spell-book-detail">${detailHtml}</div>
      </div>
    `;
  }

  private buildPartyForgeTabHtml(save: SaveState): string {
    const elemFilterOpts = (['all', ...ELEMENT_ORDER, 'guile'] as const)
      .map((f) => `<option value="${f}" ${this.itemElemFilter === f ? 'selected' : ''}>${f === 'all' ? 'All Elem' : f === 'guile' ? '🎭 Guile' : `${ELEMENTS[f].icon} ${ELEMENTS[f].name}`}</option>`)
      .join('');
    return `
      <div class="forge-layout">
        <div class="subcard panel-col">
          <div class="panel-head"><h4>Recipes</h4><span class="muted" id="forge-recipe-count"></span></div>
          <div class="panel-controls"><input id="forge-recipe-search" type="search" placeholder="Search recipes..." value="${escapeAttr(this.forgeRecipeSearch)}" /></div>
          <div class="panel-controls">
            <select id="forge-recipe-set"><option value="all" ${this.forgeRecipeSet === 'all' ? 'selected' : ''}>All Sets</option>${(['wooling', 'slime', 'goblin', 'gobking', 'bog'] as SetId[]).map((s) => `<option value="${s}" ${this.forgeRecipeSet === s ? 'selected' : ''}>${escapeHtml(ITEM_SETS[s].name)}</option>`).join('')}</select>
            <select id="forge-elem-filter">${elemFilterOpts}</select>
            <select id="forge-recipe-sort"><option value="set" ${this.forgeRecipeSort === 'set' ? 'selected' : ''}>Set</option><option value="name" ${this.forgeRecipeSort === 'name' ? 'selected' : ''}>Name</option><option value="rarity" ${this.forgeRecipeSort === 'rarity' ? 'selected' : ''}>Rarity</option><option value="gold" ${this.forgeRecipeSort === 'gold' ? 'selected' : ''}>Gold</option></select>
          </div>
          <div class="scroll-list" id="forge-recipe-list">${this.buildForgeRecipeListHtml(save)}</div>
          <label class="craftable-toggle"><input id="forge-craftable-only" type="checkbox" ${this.forgeCraftableOnly ? 'checked' : ''} /> Show craftable only</label>
        </div>
        <div class="subcard panel-col craft-table-col"><div class="panel-head"><h4>Craft Table</h4></div><div class="craft-table-body" id="forge-craft-table">${this.buildForgeCraftTableHtml(save)}</div></div>
        <div class="subcard panel-col">
          <div class="panel-head"><h4>Inventory</h4><div class="mini-tabs"><button class="mini-tab ${this.forgeInvTab === 'all' ? 'active' : ''}" data-inv-tab="all">All</button><button class="mini-tab ${this.forgeInvTab === 'gear' ? 'active' : ''}" data-inv-tab="gear">Gear</button><button class="mini-tab ${this.forgeInvTab === 'resources' ? 'active' : ''}" data-inv-tab="resources">Mats</button></div></div>
          <div class="panel-controls"><input id="forge-inv-search" type="search" placeholder="Search bag..." value="${escapeAttr(this.forgeInvSearch)}" /><select id="forge-inv-sort"><option value="rarity" ${this.forgeInvSort === 'rarity' ? 'selected' : ''}>Rarity</option><option value="name" ${this.forgeInvSort === 'name' ? 'selected' : ''}>Name</option><option value="slot" ${this.forgeInvSort === 'slot' ? 'selected' : ''}>Slot</option></select></div>
          <div class="scroll-list" id="forge-inv-list">${this.buildForgeInventoryListHtml(save)}</div>
          <div class="inv-footer"><span>🪙 <strong>${save.gold}</strong></span><span>✨ Dust: <strong>${save.materials.forge_dust ?? 0}</strong></span></div>
        </div>
      </div>
    `;
  }

  private bindPartyModalEvents(save: SaveState, roster: Hero[], hero: Hero, inCombat: boolean): void {
    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.sheet-tab').forEach((b) => {
      b.addEventListener('click', () => {
        if (isOneOf(b.dataset.sheet, SHEET_TABS)) this.selectedSheetTab = b.dataset.sheet;
        this.pendingSwapInHeroId = null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.char-invest-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const stat = b.dataset.stat;
        if (!isOneOf(stat, INVEST_STATS)) return;
        this.cb.onInvestChar(hero.id, stat, Number(b.dataset.amt));
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelector('#btn-respec-chars')?.addEventListener('click', () => {
      this.cb.onRespecChars(hero.id);
      this.openPartyModal(save, undefined, inCombat);
    });
    for (const selId of ['#inv-elem-filter', '#forge-elem-filter']) {
      this.modalEl.querySelector<HTMLSelectElement>(selId)?.addEventListener('change', (e) => {
        if (e.target instanceof HTMLSelectElement) {
          this.itemElemFilter = parseElemFilter(e.target.value);
          this.openPartyModal(save, undefined, inCombat);
        }
      });
    }
    this.modalEl.querySelectorAll<HTMLButtonElement>('.spell-el-pill').forEach((b) => {
      b.addEventListener('click', () => {
        if (isOneOf(b.dataset.spellEl, SPELL_EL_FILTERS)) this.spellBookElementFilter = b.dataset.spellEl;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    if (this.selectedSheetTab === 'roster') this.bindRosterInteractions(save, roster, inCombat);
    this.modalEl.querySelectorAll<HTMLButtonElement>('.tab-btn[data-hero]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!b.dataset.hero) return;
        this.selectedPartyHeroId = b.dataset.hero;
        this.selectedSpellDetailId = null;
        this.previewSpellRank = null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.unequip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const slot = SLOTS.find((s) => s === b.dataset.slot);
        if (!slot) return;
        this.cb.onUnequipItem(hero.id, slot);
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.equip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onEquipItem(hero.id, Number(b.dataset.idx));
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelector('#btn-respec-spells')?.addEventListener('click', () => {
      this.cb.onRespecSpells(hero.id);
      this.previewSpellRank = null;
      this.openPartyModal(save, undefined, inCombat);
    });
    if (this.selectedSheetTab === 'forge') this.bindForgeInteractions(save, inCombat);
    else if (this.selectedSheetTab === 'spells') this.bindSpellBookInteractions(save, hero, inCombat);
    else {
      this.modalEl.querySelectorAll<HTMLButtonElement>('.salvage-btn').forEach((b) => {
        b.addEventListener('click', () => {
          this.cb.onSalvageItem(Number(b.dataset.idx));
          this.openPartyModal(save, undefined, inCombat);
        });
      });
    }
  }

  private getSheetTabTitle(): string {
    if (this.selectedSheetTab === 'forge') return '⚒️ Blacksmith Forge';
    if (this.selectedSheetTab === 'spells') return '✨ Spell Ranks';
    if (this.selectedSheetTab === 'stats') return '📊 Characteristics';
    if (this.selectedSheetTab === 'roster') return '🧭 Party Roster';
    return '🛡️ Party & Equipment';
  }

  private buildSheetTabStripHtml(partySize: number): string {
    const items: Array<{ id: 'gear' | 'stats' | 'spells' | 'forge' | 'roster'; label: string }> = [
      { id: 'gear', label: '🛡️ Gear &amp; Sets' },
      { id: 'stats', label: '📊 Stats' },
      { id: 'spells', label: '✨ Spells' },
      { id: 'forge', label: '⚒️ Forge' },
      { id: 'roster', label: `🧭 Roster (${partySize}/4)` },
    ];
    return `<div class="sheet-tabs">${items.map((it) => `<button class="sheet-tab ${this.selectedSheetTab === it.id ? 'active' : ''}" data-sheet="${it.id}">${it.label}</button>`).join('')}</div>`;
  }

  public openPartyModal(
    save: SaveState,
    initialTab?: 'gear' | 'stats' | 'spells' | 'forge' | 'roster',
    inCombat = false,
  ): void {
    if (initialTab) this.selectedSheetTab = initialTab;
    const roster = save.roster && save.roster.length > 0 ? save.roster : save.party;
    const hero: Hero = roster.find((h) => h.id === this.selectedPartyHeroId) ?? save.party[0] ?? roster[0];
    if (!hero) return;
    this.selectedPartyHeroId = hero.id;
    const stats = getEffectiveStats(hero);
    const heroTabs = this.buildPartyHeroTabsHtml(save, hero);
    const bodyHtml =
      this.selectedSheetTab === 'stats'
        ? this.buildPartyStatsTabHtml(hero, stats, heroTabs, inCombat)
        : this.selectedSheetTab === 'gear'
          ? this.buildPartyGearTabHtml(save, hero, stats, getActiveSetBonuses(hero), heroTabs)
          : this.selectedSheetTab === 'spells'
            ? this.buildPartySpellsTabHtml(hero, heroTabs, inCombat)
            : this.selectedSheetTab === 'roster'
              ? this.buildRosterTabHtml(save, roster, inCombat)
              : this.buildPartyForgeTabHtml(save);

    this.setModalHtml(`party:${this.selectedSheetTab}:${hero.id}`, `
      <div class="modal-card modal-lg">
        <div class="modal-header has-sheet-tabs">
          <h2>${this.getSheetTabTitle()}</h2>
          ${this.buildSheetTabStripHtml(save.party.length)}
          <div class="modal-header-right">
            ${this.selectedSheetTab === 'forge' ? `<span class="pill gold">🪙 ${save.gold}</span>` : ''}
            <button id="m-close">✕</button>
          </div>
        </div>
        <div class="modal-body">${bodyHtml}</div>
      </div>
    `);
    this.bindPartyModalEvents(save, roster, hero, inCombat);
  }

  private buildRosterTabHtml(save: SaveState, roster: Hero[], inCombat: boolean): string {
    const activeIds = new Set(save.party.map((h) => h.id));
    const benched = roster.filter((h) => !activeIds.has(h.id));
    if (this.pendingSwapInHeroId && (activeIds.has(this.pendingSwapInHeroId) || save.party.length < 4 || inCombat)) {
      this.pendingSwapInHeroId = null;
    }
    const selectedHero =
      roster.find((h) => h.id === this.selectedRosterHeroId) ?? save.party[0] ?? roster[0];
    this.selectedRosterHeroId = selectedHero?.id ?? null;

    const swapInHero = this.pendingSwapInHeroId
      ? roster.find((h) => h.id === this.pendingSwapInHeroId)
      : undefined;

    const renderRow = (h: Hero, isActive: boolean): string => {
      const info = CLASS_INFO[h.classId];
      const ways = CLASS_ELEMENTS[h.classId].map((el) => ELEMENTS[el].icon).join('');
      const isSelected = selectedHero?.id === h.id;
      const isSwapTarget = Boolean(swapInHero) && isActive;
      const isSwapSource = swapInHero?.id === h.id;

      let actionBtn = '';
      if (inCombat) {
        actionBtn = `<button class="roster-act-btn" disabled>${isActive ? 'Active' : 'Locked'}</button>`;
      } else if (isActive) {
        if (swapInHero) {
          actionBtn = `<button class="roster-act-btn roster-replace-btn" data-swap-out-id="${h.id}">Replace</button>`;
        } else {
          const canBench = save.party.length > 1;
          actionBtn = `<button class="roster-act-btn roster-toggle-btn" data-roster-id="${h.id}" ${canBench ? '' : 'disabled'}>Bench</button>`;
        }
      } else if (save.party.length < 4) {
        actionBtn = `<button class="roster-act-btn primary roster-toggle-btn" data-roster-id="${h.id}">Add</button>`;
      } else {
        actionBtn = `<button class="roster-act-btn ${isSwapSource ? 'swap-active' : 'primary'} roster-swap-in-btn" data-swap-in-id="${h.id}">${isSwapSource ? 'Cancel' : 'Swap'}</button>`;
      }

      return `
        <div class="roster-row${isSelected ? ' selected' : ''}${isSwapTarget ? ' swap-target' : ''}" data-select-roster-id="${h.id}" style="border-left:3px solid ${h.color};">
          <canvas class="roster-portrait-sm" data-portrait-hero-id="${h.id}"></canvas>
          <div class="roster-row-info">
            <div class="roster-row-top">
              <strong class="ellipsis">${escapeHtml(h.name)}</strong>
              <span class="roster-row-lv">Lv.${h.level}</span>
            </div>
            <div class="roster-row-sub">
              <span class="muted ellipsis">${escapeHtml(info.title)}</span>
              <span class="roster-row-els">${ways}</span>
            </div>
          </div>
          ${actionBtn}
        </div>
      `;
    };

    const activeHeaderRight = swapInHero
      ? `<span class="roster-swap-hint">Pick hero to replace with <strong>${escapeHtml(swapInHero.name)}</strong></span> <button class="mini-tab" id="btn-cancel-swap">Cancel</button>`
      : `<span class="muted">${inCombat ? 'Locked in combat' : save.party.length < 4 ? 'Pick 4 before dungeon' : 'Click Swap to replace'}</span>`;

    const activeRows = save.party.map((h) => renderRow(h, true)).join('');
    const benchRows = benched.map((h) => renderRow(h, false)).join('');
    const inspectorHtml = selectedHero
      ? this.buildRosterInspectorHtml(selectedHero, activeIds.has(selectedHero.id), save.party.length, inCombat, Boolean(swapInHero && swapInHero.id === selectedHero.id))
      : `<div class="muted">Select a hero to inspect.</div>`;

    return `
      <div class="roster-layout">
        <div class="subcard panel-col roster-left-col">
          <div class="roster-section-active">
            <div class="panel-head">
              <h4>Active Party (${save.party.length}/4)</h4>
              <div style="display:flex;align-items:center;gap:6px;">${activeHeaderRight}</div>
            </div>
            <div class="roster-active-list">${activeRows}</div>
          </div>
          <div class="roster-section-bench">
            <div class="panel-head">
              <h4>Benched Heroes (${benched.length})</h4>
              <span class="muted">50% passive XP</span>
            </div>
            <div class="scroll-list">${benchRows}</div>
          </div>
        </div>
        <div class="subcard panel-col roster-detail-col">
          ${inspectorHtml}
        </div>
      </div>
    `;
  }

  private buildRosterInspectorHtml(
    h: Hero,
    isActive: boolean,
    partySize: number,
    inCombat: boolean,
    isSwapSource: boolean,
  ): string {
    const info = CLASS_INFO[h.classId];
    const st = getEffectiveStats(h);
    const setSummary = getActiveSetBonuses(h);
    const classEls = new Set(CLASS_ELEMENTS[h.classId]);
    const nextXp = xpForNextLevel(h.level);
    const xpPct = Math.max(0, Math.min(100, Math.round((h.xp / Math.max(1, nextXp)) * 100)));
    const sp = getAvailableSpellPoints(h);
    const cp = getAvailableCharacteristicPoints(h);
    const critChance = Math.round(5 + (st.critChance ?? 0));

    let primaryBtn = '';
    if (inCombat) {
      primaryBtn = `<button disabled>${isActive ? 'Active' : 'Locked'}</button>`;
    } else if (isActive) {
      primaryBtn = `<button class="roster-toggle-btn" data-roster-id="${h.id}" ${partySize > 1 ? '' : 'disabled'}>Bench Hero</button>`;
    } else if (partySize < 4) {
      primaryBtn = `<button class="primary roster-toggle-btn" data-roster-id="${h.id}">Add to Party</button>`;
    } else {
      primaryBtn = `<button class="${isSwapSource ? 'swap-active' : 'primary'} roster-swap-in-btn" data-swap-in-id="${h.id}">${isSwapSource ? 'Cancel Swap' : 'Swap into Party'}</button>`;
    }

    const elPills = CLASS_ELEMENTS[h.classId]
      .map((el) => `<span class="pill" style="padding:1px 7px;font-size:10.5px;border-color:${ELEMENTS[el].color};color:${ELEMENTS[el].color};">${ELEMENTS[el].icon} ${ELEMENTS[el].name}</span>`)
      .join('');

    const elemGrid = ELEMENT_ORDER.map((el) => {
      const m = ELEMENTS[el];
      const ePct = st.elem[el] ?? 0;
      const rPct = st.res[el] ?? 0;
      return `
        <div class="roster-elem-cell${classEls.has(el) ? ' native' : ''}" style="${classEls.has(el) ? `border-color:${m.color}66;` : ''}">
          <span>${m.icon} ${m.name}</span>
          <span class="roster-elem-vals"><strong>+${ePct}%</strong> <span class="muted">/ ${rPct}%</span></span>
        </div>
      `;
    }).join('');

    const slots: { slot: GearSlot; label: string }[] = [
      { slot: 'weapon', label: 'Weapon' },
      { slot: 'hat', label: 'Hat' },
      { slot: 'cloak', label: 'Cloak' },
      { slot: 'trinket', label: 'Trinket' },
    ];
    const gearGrid = slots.map(({ slot, label }) => {
      const item = h.equipment[slot];
      return `
        <button type="button" class="roster-gear-slot roster-jump-btn" data-jump-tab="gear" data-jump-hero="${h.id}" title="Click to manage ${label} in Gear">
          <div class="muted" style="font-size:10px;text-transform:uppercase;">${label}</div>
          <div class="ellipsis" style="font-size:11.5px;font-weight:700;color:${item ? rarityColor(item.rarity) : 'var(--ink-muted)'};">${item ? escapeHtml(item.name) : 'Empty'}</div>
        </button>
      `;
    }).join('');

    const setLine = setSummary.activeSets.length > 0
      ? `<div class="muted" style="font-size:11px;">Sets: ${setSummary.activeSets.map((s) => `<span class="set-badge" style="border-color:${s.set.color};color:${s.set.color};">${escapeHtml(s.set.name)} (${s.count})</span>`).join(' ')}</div>`
      : '';

    const spellFamilies: SpellElement[] = [...CLASS_ELEMENTS[h.classId], 'neutral'];
    const spellCols = spellFamilies.map((el) => {
      const meta = el === 'neutral' ? NEUTRAL_META : ELEMENTS[el];
      const colChips = h.spellIds
        .map((sid) => SPELLS[sid])
        .filter((spDef): spDef is NonNullable<typeof spDef> => Boolean(spDef) && spDef.element === el)
        .map((spDef) => {
          const locked = h.level < spDef.unlockLevel;
          const rank = h.spellRanks?.[spDef.id] ?? 1;
          const iconSvg = getSpellIconSvg(spDef.id, spDef.element, spDef.effects);
          return `
            <button type="button" class="roster-spell-chip${locked ? ' locked' : ''}" data-jump-spell="${spDef.id}" data-jump-hero="${h.id}" title="${escapeAttr(spDef.name)} (Lv.${spDef.unlockLevel})">
              <span class="roster-spell-icon" style="border-color:${meta.color};">${iconSvg}</span>
              <span class="roster-spell-name ellipsis">${escapeHtml(spDef.name)}</span>
              <span class="roster-spell-meta">${locked ? `🔒${spDef.unlockLevel}` : `R${rank}`}</span>
            </button>
          `;
        })
        .join('');
      return `
        <div class="roster-spell-col">
          <div class="roster-spell-col-head" style="color:${meta.color};border-color:${meta.color}55;">${meta.icon} ${meta.name}</div>
          ${colChips}
        </div>
      `;
    }).join('');

    return `
      <div class="roster-insp-scroll">
        <div class="roster-insp-head">
          <canvas class="roster-portrait-lg" data-portrait-hero-id="${h.id}" style="border-color:${h.color};"></canvas>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:18px;">${escapeHtml(h.name)}</strong>
              <span class="pill" style="padding:1px 8px;font-size:11px;">${escapeHtml(info.title)} • ${escapeHtml(info.role)}</span>
              <span class="${isActive ? 'ing-ok' : 'muted'}" style="font-size:11px;font-weight:700;">${isActive ? '● Active' : 'Benched'}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">${elPills}</div>
            <div class="roster-xp-row">
              <span class="muted"><strong>Lv.${h.level}</strong> — ${h.xp}/${nextXp} XP</span>
              <div class="roster-xp-track"><div class="roster-xp-fill" style="width:${xpPct}%;background:${h.color};"></div></div>
            </div>
          </div>
          <div class="roster-insp-actions">
            ${primaryBtn}
          </div>
        </div>

        <div class="roster-jump-row">
          <button type="button" class="mini-tab roster-jump-btn" data-jump-tab="gear" data-jump-hero="${h.id}">🛡️ Gear</button>
          <button type="button" class="mini-tab roster-jump-btn" data-jump-tab="stats" data-jump-hero="${h.id}">📊 Stats${cp > 0 ? ` (+${cp})` : ''}</button>
          <button type="button" class="mini-tab roster-jump-btn" data-jump-tab="spells" data-jump-hero="${h.id}">✨ Spells${sp > 0 ? ` (+${sp})` : ''}</button>
        </div>

        <div class="roster-passive-box">
          <strong>Role &amp; Passive:</strong> ${escapeHtml(info.passive)}
        </div>

        <div class="craft-section-label">Core Stats</div>
        <div class="roster-core-stats">
          <div class="roster-stat-pill"><span>HP</span><strong>${st.maxHp}</strong></div>
          <div class="roster-stat-pill"><span>AP</span><strong>${st.ap}</strong></div>
          <div class="roster-stat-pill"><span>MP</span><strong>${st.mp}</strong></div>
          <div class="roster-stat-pill"><span>Init</span><strong>${st.initiative}</strong></div>
          <div class="roster-stat-pill"><span>Guile</span><strong>${st.guile}</strong></div>
          <div class="roster-stat-pill"><span>Crit</span><strong>${critChance}%</strong></div>
        </div>

        <div class="craft-section-label">Elements (Dmg% / Res%)</div>
        <div class="roster-elem-grid">${elemGrid}</div>

        <div class="craft-section-label">Equipped Gear (click to manage)</div>
        <div class="roster-gear-grid">${gearGrid}</div>
        ${setLine}

        <div class="craft-section-label">Spell Kit (${h.spellIds.length} spells — click to inspect)</div>
        <div class="roster-spell-cols">${spellCols}</div>
      </div>
    `;
  }

  private bindRosterInteractions(save: SaveState, roster: Hero[], inCombat: boolean): void {
    const heroMap = new Map(roster.map((h) => [h.id, h]));
    this.modalEl.querySelectorAll<HTMLCanvasElement>('canvas[data-portrait-hero-id]').forEach((cv) => {
      const h = heroMap.get(cv.dataset.portraitHeroId ?? '');
      if (h) drawHeroPortrait(cv, h);
    });
    this.modalEl.querySelectorAll<HTMLElement>('.roster-row[data-select-roster-id]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('button')) return;
        this.selectedRosterHeroId = row.dataset.selectRosterId ?? null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-toggle-btn').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = b.dataset.rosterId;
        if (!id) return;
        this.pendingSwapInHeroId = null;
        this.cb.onToggleRosterHero(id);
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-swap-in-btn').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = b.dataset.swapInId;
        if (!id) return;
        this.pendingSwapInHeroId = this.pendingSwapInHeroId === id ? null : id;
        this.selectedRosterHeroId = id;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelector('#btn-cancel-swap')?.addEventListener('click', () => {
      this.pendingSwapInHeroId = null;
      this.openPartyModal(save, undefined, inCombat);
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-replace-btn').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const swapOutId = b.dataset.swapOutId;
        const swapInId = this.pendingSwapInHeroId;
        if (!swapOutId || !swapInId) return;
        this.pendingSwapInHeroId = null;
        this.cb.onToggleRosterHero(swapOutId);
        this.cb.onToggleRosterHero(swapInId);
        this.selectedRosterHeroId = swapInId;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-jump-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedPartyHeroId = b.dataset.jumpHero ?? this.selectedPartyHeroId;
        if (isOneOf(b.dataset.jumpTab, ROSTER_JUMP_TABS)) this.selectedSheetTab = b.dataset.jumpTab;
        this.pendingSwapInHeroId = null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-spell-chip').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedPartyHeroId = b.dataset.jumpHero ?? this.selectedPartyHeroId;
        this.selectedSpellDetailId = b.dataset.jumpSpell ?? null;
        this.previewSpellRank = null;
        this.spellBookElementFilter = 'all';
        this.selectedSheetTab = 'spells';
        this.pendingSwapInHeroId = null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
  }

  private buildSummonKitHtml(preview: Spell, previewRank: number): string {
    const summonEff = preview.effects.find((e) => e.kind === 'summon');
    if (!summonEff || summonEff.kind !== 'summon') return '';
    const aura = summonEff.passiveAura;
    const auraDesc = !aura
      ? ''
      : aura.kind === 'overgrowth'
        ? `Overgrowth (Circle ${aura.radius}): -${aura.value} Guile to enemies inside`
        : aura.kind === 'tidal_renewal'
          ? `Tidal Renewal (Circle ${aura.radius}): allies ending turn inside restore ${aura.value}% missing HP`
          : aura.kind === 'draconic_fervor'
            ? `Draconic Fervor (Circle ${aura.radius}): allies inside gain +${aura.value}% All Elem`
            : `${aura.kind} (Circle ${aura.radius})`;
    const subChips = summonEff.spellIds
      .map((subId) => {
        const sub = getScaledSpell(subId, previewRank);
        if (!sub) return '';
        const subEl = sub.element === 'neutral' ? NEUTRAL_META : ELEMENTS[sub.element];
        const subIcon = getSpellIconSvg(sub.id, sub.element, sub.effects);
        return `
          <div class="summon-subspell-chip" style="border-color:${subEl.color}66">
            <span class="summon-subspell-icon">${subIcon}</span>
            <span><strong>${escapeHtml(sub.name)}</strong> <span class="muted">${sub.apCost} AP</span></span>
            ${buildDofusSpellTooltip(sub, previewRank, '', undefined, subIcon, subEl.color)}
          </div>
        `;
      })
      .join('');
    return `
      <div class="craft-section-label">Summon Kit — ${escapeHtml(summonEff.name)}</div>
      <div class="summon-kit-box">
        <div class="summon-stats-row">
          <span>❤ ${summonEff.maxHp} (+45% HP)</span><span>⚡ ${summonEff.ap} AP</span>
          <span>🥾 ${summonEff.mp} MP</span><span>🪝 ${summonEff.baseTackle ?? 10}</span><span>💨 ${summonEff.baseFlee ?? 10}</span>
        </div>
        ${auraDesc ? `<div class="summon-aura-row">🌀 ${escapeHtml(auraDesc)}</div>` : ''}
        <div class="summon-subspell-list">${subChips}</div>
      </div>
    `;
  }

  private buildSpellCharacteristicsHtml(base: Spell, cur: Spell, preview: Spell, curRank: number, previewRank: number): string {
    const perkLabel = getRank3PerkLabel(base);
    const cdDisplay = preview.cooldown < cur.cooldown ? `<span class="val-up">${cur.cooldown} → ${preview.cooldown}t</span>` : `${preview.cooldown}t`;
    const geomMap: Record<NonNullable<Spell['rangeType']>, string> = { star: 'Line + Diag', linear: 'Linear', diagonal: 'Diagonal', any: 'Any' };
    const geomLabel = `${geomMap[preview.rangeType ?? 'any']}${preview.rangeModifiable === false ? ' (Fixed)' : ''}`;
    return `
      <div class="craft-section-label">Characteristics</div>
      <div class="char-grid">
        <div class="char-col">
          <div class="char-row"><span>Casts / turn</span><strong>${preview.maxCastsPerTurn}${preview.maxCastsPerTarget ? ` (${preview.maxCastsPerTarget}/target)` : ''}</strong></div>
          <div class="char-row"><span>Cooldown</span><strong>${cdDisplay}</strong></div>
          <div class="char-row"><span>Area</span><strong>${formatAoELabel(preview.aoe)}</strong></div>
          <div class="char-row"><span>Target</span><strong>${preview.targetKind}</strong></div>
        </div>
        <div class="char-col">
          <div class="char-row"><span>Line of Sight</span><span class="${preview.requiresLoS ? 'chk-yes' : 'chk-no'}">${preview.requiresLoS ? '✓' : '✗'}</span></div>
          <div class="char-row"><span>Geometry</span><strong>${geomLabel}</strong></div>
          <div class="char-row"><span>Empty cell</span><span class="${preview.targetKind === 'empty' ? 'chk-yes' : 'chk-no'}">${preview.targetKind === 'empty' ? '✓' : '✗'}</span></div>
          <div class="char-row"><span>R3 Perk</span><strong class="${previewRank >= 3 || curRank >= 3 ? 'ing-ok' : ''}">${escapeHtml(perkLabel)}</strong></div>
        </div>
      </div>
    `;
  }

  private resolvePreviewRank(curRank: number): number {
    return this.previewSpellRank && this.previewSpellRank >= 1 && this.previewSpellRank <= MAX_SPELL_RANK
      ? this.previewSpellRank
      : curRank;
  }

  private buildSpellDetailHtml(hero: Hero, spellId: string, availPts: number): string {
    const curRank = hero.spellRanks?.[spellId] ?? 1;
    const previewRank = this.resolvePreviewRank(curRank);
    const base = getScaledSpell(spellId, 1);
    const cur = getScaledSpell(spellId, curRank);
    const preview = getScaledSpell(spellId, previewRank);
    if (!base || !cur || !preview) return `<div class="muted">Spell not found.</div>`;

    const { icon } = getSpellVisual(preview.id, preview.element, preview.effects);
    const elMeta = preview.element === 'neutral' ? NEUTRAL_META : ELEMENTS[preview.element];
    const locked = hero.level < preview.unlockLevel;
    const curRange = cur.minRange === cur.maxRange ? `${cur.maxRange}` : `${cur.minRange}–${cur.maxRange}`;
    const prevRange = preview.minRange === preview.maxRange ? `${preview.maxRange}` : `${preview.minRange}–${preview.maxRange}`;
    const rangeDisplay = preview.maxRange > cur.maxRange ? `<span class="val-up">${curRange} → ${prevRange}</span>` : prevRange;
    const rankTabs = [1, 2, 3].map((r) => `<button type="button" class="rank-tab ${r === previewRank ? 'active' : ''} ${r === curRank ? 'owned' : ''}" data-preview-rank="${r}">${r}</button>`).join('');
    const canUpgrade = !locked && availPts > 0 && curRank < MAX_SPELL_RANK;
    const upgradeLabel = locked ? `🔒 Unlocks at Lv. ${preview.unlockLevel}` : curRank >= MAX_SPELL_RANK ? `Max Rank (${MAX_SPELL_RANK}/${MAX_SPELL_RANK})` : `Upgrade to Rank ${curRank + 1} (1 SP)`;

    return `
      <div class="spell-detail-topbar"><span class="muted">Preview Rank:</span><div class="rank-tabs">${rankTabs}</div></div>
      <div class="spell-detail-body">
        <div class="spell-detail-head">
          <div class="spell-list-icon lg" style="border-color:${elMeta.color}">${icon}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:16px;">${escapeHtml(preview.name)}</strong>
              <span class="pill" style="padding:1px 7px;font-size:10.5px;border-color:${elMeta.color};color:${elMeta.color}">${elMeta.icon} ${elMeta.name}</span>
              <span class="pill ${curRank === MAX_SPELL_RANK ? 'gold' : ''}" style="padding:1px 7px;font-size:10.5px;">${locked ? `Lv.${preview.unlockLevel}` : `Owned R${curRank}`}</span>
              ${previewRank !== curRank ? `<span class="pill" style="padding:1px 7px;font-size:10.5px;background:rgba(217,119,6,0.22);border-color:#d97706;color:#fde68a;">Viewing R${previewRank}</span>` : ''}
            </div>
            <div class="muted" style="margin-top:2px;">${escapeHtml(describeSpellSummary(preview))}</div>
          </div>
          <div class="spell-detail-cost"><div><strong>${preview.apCost} AP</strong></div><div class="muted">${rangeDisplay} Rng</div></div>
        </div>
        <div class="craft-section-label">Effects (Rank ${previewRank})</div>
        <div class="effect-table">${renderSpellEffectsHtml(describeSpellEffects(preview, { compare: cur }), 'book')}</div>
        ${this.buildSpellCharacteristicsHtml(base, cur, preview, curRank, previewRank)}
        ${this.buildSummonKitHtml(preview, previewRank)}
      </div>
      <button type="button" id="btn-upgrade-selected-spell" class="primary forge-submit-btn" ${canUpgrade ? '' : 'disabled'}>${upgradeLabel}</button>
    `;
  }

  private bindSpellBookInteractions(save: SaveState, hero: Hero, inCombat: boolean): void {
    const refreshDetail = (preserveScroll = false) => {
      const detailEl = this.modalEl.querySelector('#spell-book-detail');
      if (detailEl && this.selectedSpellDetailId) {
        const prevTop = preserveScroll ? detailEl.querySelector<HTMLElement>('.spell-detail-body')?.scrollTop ?? 0 : 0;
        detailEl.innerHTML = this.buildSpellDetailHtml(hero, this.selectedSpellDetailId, getAvailableSpellPoints(hero));
        if (preserveScroll && prevTop > 0) {
          const nextBody = detailEl.querySelector<HTMLElement>('.spell-detail-body');
          if (nextBody) nextBody.scrollTop = prevTop;
        }
        bindDetailButtons();
      }
    };

    const bindDetailButtons = () => {
      this.modalEl.querySelectorAll<HTMLButtonElement>('.rank-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.previewSpellRank = Number(btn.dataset.previewRank);
          refreshDetail(true);
        });
      });
      this.modalEl.querySelector('#btn-upgrade-selected-spell')?.addEventListener('click', () => {
        if (!this.selectedSpellDetailId) return;
        this.cb.onUpgradeSpell(hero.id, this.selectedSpellDetailId);
        this.previewSpellRank = hero.spellRanks?.[this.selectedSpellDetailId] ?? 1;
        this.openPartyModal(save, undefined, inCombat);
      });
    };

    this.modalEl.querySelectorAll<HTMLElement>('.spell-list-row').forEach((row) => {
      row.addEventListener('click', () => {
        const sid = row.dataset.spellSelect;
        if (!sid) return;
        this.selectedSpellDetailId = sid;
        this.previewSpellRank = hero.spellRanks?.[sid] ?? 1;
        this.modalEl.querySelectorAll<HTMLElement>('.spell-list-row').forEach((r) => {
          r.classList.toggle('selected', r.dataset.spellSelect === sid);
        });
        refreshDetail();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('.spell-quick-up').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = btn.dataset.spellUp;
        if (!sid) return;
        this.cb.onUpgradeSpell(hero.id, sid);
        this.selectedSpellDetailId = sid;
        this.previewSpellRank = hero.spellRanks?.[sid] ?? 1;
        this.openPartyModal(save, undefined, inCombat);
      });
    });

    bindDetailButtons();
  }

  private getFilteredRecipes(save: SaveState) {
    const q = this.forgeRecipeSearch.trim().toLowerCase();
    const rarityOrder: Record<string, number> = { epic: 3, rare: 2, common: 1 };
    const filtered = CRAFTING_RECIPES.filter((r) => {
      const item = getTemplateById(r.itemId);
      if (this.forgeRecipeSet !== 'all' && item.setId !== this.forgeRecipeSet) return false;
      if (!itemMatchesElementFilter(item.statRanges, this.itemElemFilter)) return false;
      if (this.forgeCraftableOnly && getMaxCraftableQty(save, r) <= 0) return false;
      if (q) {
        const hay = `${item.name} ${item.slot} ${item.setId ? ITEM_SETS[item.setId].name : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      const ia = getTemplateById(a.itemId);
      const ib = getTemplateById(b.itemId);
      if (this.forgeRecipeSort === 'name') return ia.name.localeCompare(ib.name);
      if (this.forgeRecipeSort === 'gold') return a.goldCost - b.goldCost;
      if (this.forgeRecipeSort === 'rarity') return (rarityOrder[ib.rarity] ?? 0) - (rarityOrder[ia.rarity] ?? 0);
      return (ia.setId ?? '').localeCompare(ib.setId ?? '') || ia.name.localeCompare(ib.name);
    });
    return filtered;
  }

  private buildForgeRecipeListHtml(save: SaveState): string {
    const recipes = this.getFilteredRecipes(save);
    if (!recipes.length) {
      return `<div class="muted" style="padding:10px;text-align:center;">No matching recipes.</div>`;
    }
    return recipes
      .map((r) => {
        const item = getTemplateById(r.itemId);
        const maxQty = getMaxCraftableQty(save, r);
        const sel = r.itemId === this.selectedRecipeId ? 'selected' : '';
        const setBadge = item.setId
          ? `<span class="set-badge" style="border-color:${ITEM_SETS[item.setId].color};color:${ITEM_SETS[item.setId].color}">${escapeHtml(ITEM_SETS[item.setId].name)}</span>`
          : '';
        const miniIngs = [
          `<span class="${save.gold >= r.goldCost ? 'ing-ok' : 'ing-miss'}">🪙${r.goldCost}</span>`,
          ...Object.entries(r.materials).flatMap(([k, req]) => {
            const id = parseMaterialId(k);
            if (!id) return [];
            const have = save.materials[id] ?? 0;
            const ok = have >= (req ?? 0);
            return [`<span class="${ok ? 'ing-ok' : 'ing-miss'}">${MATERIALS[id].icon}${have}/${req}</span>`];
          }),
        ].join(' ');
        return `
          <button type="button" class="recipe-item ${sel} ${maxQty > 0 ? 'can-craft' : ''}" data-recipe="${r.itemId}">
            <div class="recipe-item-top">
              <strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong>
              ${maxQty > 0 ? `<span class="qty-badge">×${maxQty}</span>` : ''}
            </div>
            <div class="muted" style="font-size:10.5px;">${item.slot.toUpperCase()} ${setBadge}</div>
            <div class="recipe-mini-ings">${miniIngs}</div>
          </button>
        `;
      })
      .join('');
  }

  private buildForgeCraftTableHtml(save: SaveState): string {
    const recipe = CRAFTING_RECIPES.find((r) => r.itemId === this.selectedRecipeId) ?? CRAFTING_RECIPES[0];
    if (!recipe) return `<div class="muted">Select a recipe.</div>`;
    const item = getTemplateById(recipe.itemId);
    const maxQty = getMaxCraftableQty(save, recipe);
    const qty = Math.max(1, Math.min(99, Math.floor(this.forgeQty)));
    const canForge = maxQty >= qty && qty >= 1;
    const setDef = item.setId ? ITEM_SETS[item.setId] : null;

    const ingSlots = [
      ...Object.entries(recipe.materials).flatMap(([k, req]) => {
        const id = parseMaterialId(k);
        if (!id) return [];
        const needed = (req ?? 0) * qty;
        const have = save.materials[id] ?? 0;
        const ok = have >= needed;
        return [`
          <div class="ing-slot ${ok ? 'ok' : 'miss'}" title="${escapeAttr(MATERIALS[id].name)}">
            <div class="ing-slot-icon">${MATERIALS[id].icon}</div>
            <div class="ing-slot-name">${escapeHtml(MATERIALS[id].name)}</div>
            <div class="ing-slot-qty ${ok ? 'ing-ok' : 'ing-miss'}">${have}/${needed}</div>
          </div>
        `];
      }),
      (() => {
        const needed = recipe.goldCost * qty;
        const ok = save.gold >= needed;
        return `
          <div class="ing-slot ${ok ? 'ok' : 'miss'}" title="Gold">
            <div class="ing-slot-icon">🪙</div>
            <div class="ing-slot-name">Gold</div>
            <div class="ing-slot-qty ${ok ? 'ing-ok' : 'ing-miss'}">${save.gold}/${needed}</div>
          </div>
        `;
      })(),
    ].join('');

    return `
      <div class="craft-section-label">Ingredients</div>
      <div class="ingredient-slots">${ingSlots}</div>

      <div class="craft-arrow">⬇</div>

      <div class="craft-result-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong style="color:${rarityColor(item.rarity)};font-size:15px;">${escapeHtml(item.name)}</strong>
          ${setDef ? `<span class="set-badge" style="border-color:${setDef.color};color:${setDef.color}">${escapeHtml(setDef.name)}</span>` : ''}
        </div>
        <div class="muted">${item.slot.toUpperCase()} • ${item.rarity.toUpperCase()}</div>
        <div class="craft-stats">${formatItemStatRanges(item.statRanges)}</div>
        ${
          setDef
            ? `<div class="craft-set-info">
                 <div><strong>2pc:</strong> ${escapeHtml(setDef.bonus2.label)}</div>
                 <div><strong>4pc:</strong> ${escapeHtml(setDef.bonus4.label)}</div>
               </div>`
            : ''
        }
      </div>

      <div class="qty-row">
        <span class="muted">Qty:</span>
        <button type="button" id="forge-qty-dec">−</button>
        <input id="forge-qty" type="number" min="1" max="99" value="${qty}" />
        <button type="button" id="forge-qty-inc">+</button>
        <button type="button" id="forge-qty-max" ${maxQty <= 0 ? 'disabled' : ''}>Max (${maxQty})</button>
      </div>

      <button type="button" id="forge-craft-submit" class="primary forge-submit-btn" ${canForge ? '' : 'disabled'}>
        ⚒️ Forge ×${qty}
      </button>
    `;
  }

  private buildForgeInventoryListHtml(save: SaveState): string {
    const q = this.forgeInvSearch.trim().toLowerCase();
    const parts: string[] = [];

    if (this.forgeInvTab === 'all' || this.forgeInvTab === 'resources') {
      const mats = MATERIAL_ORDER.filter((id) => {
        const count = save.materials[id] ?? 0;
        if (q) {
          return MATERIALS[id].name.toLowerCase().includes(q) && count > 0;
        }
        return true;
      });
      if (mats.length) {
        parts.push(`
          <div class="inv-section-label">Resources</div>
          <div class="res-grid">
            ${mats
              .map((id) => {
                const count = save.materials[id] ?? 0;
                return `
                  <div class="res-tile ${count <= 0 ? 'empty' : ''}" title="${escapeAttr(MATERIALS[id].name)}">
                    <span class="res-tile-icon">${MATERIALS[id].icon}</span>
                    <span class="res-tile-name">${escapeHtml(MATERIALS[id].name.split(' ')[0])}</span>
                    <span class="res-tile-qty">${count}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `);
      }
    }

    if (this.forgeInvTab === 'all' || this.forgeInvTab === 'gear') {
      const rarityOrder: Record<string, number> = { epic: 3, rare: 2, common: 1 };
      const gearEntries = save.inventory
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => {
          if (!q) return true;
          const hay = `${item.name} ${item.slot} ${item.rarity} ${item.setId ? ITEM_SETS[item.setId].name : ''}`.toLowerCase();
          return hay.includes(q);
        });
      gearEntries.sort((a, b) => {
        if (this.forgeInvSort === 'name') return a.item.name.localeCompare(b.item.name);
        if (this.forgeInvSort === 'slot') return a.item.slot.localeCompare(b.item.slot) || a.item.name.localeCompare(b.item.name);
        return (rarityOrder[b.item.rarity] ?? 0) - (rarityOrder[a.item.rarity] ?? 0) || a.item.name.localeCompare(b.item.name);
      });
      parts.push(`<div class="inv-section-label">Spare Gear (${gearEntries.length})</div>`);
      if (gearEntries.length) {
        parts.push(
          gearEntries
            .map(({ item, idx }) => {
              const dust = item.rarity === 'epic' ? 12 : item.rarity === 'rare' ? 5 : 2;
              return `
                <div class="item-row inv-gear-row">
                  <div style="min-width:0;">
                    <div class="ellipsis"><strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong></div>
                    <div class="muted" style="font-size:10.5px;">${item.slot.toUpperCase()} • ${item.rarity.toUpperCase()}</div>
                  </div>
                  <button class="salvage-btn" data-idx="${idx}" title="Salvage for ${dust} Forge Dust">+${dust}✨</button>
                </div>
              `;
            })
            .join(''),
        );
      } else {
        parts.push(`<div class="muted" style="font-size:11.5px;padding:4px;">No matching gear.</div>`);
      }
    }

    return parts.join('');
  }

  private bindForgeInteractions(save: SaveState, inCombat: boolean): void {
    const refreshRecipes = () => {
      const list = this.modalEl.querySelector('#forge-recipe-list');
      if (list) list.innerHTML = this.buildForgeRecipeListHtml(save);
      const countEl = this.modalEl.querySelector('#forge-recipe-count');
      if (countEl) countEl.textContent = `${this.getFilteredRecipes(save).length}`;
      bindRecipeClicks();
    };

    const refreshCraftTable = () => {
      const table = this.modalEl.querySelector('#forge-craft-table');
      if (table) table.innerHTML = this.buildForgeCraftTableHtml(save);
      bindCraftTable();
    };

    const refreshInventory = () => {
      const list = this.modalEl.querySelector('#forge-inv-list');
      if (list) list.innerHTML = this.buildForgeInventoryListHtml(save);
      bindSalvageClicks();
    };

    const bindRecipeClicks = () => {
      this.modalEl.querySelectorAll<HTMLButtonElement>('.recipe-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rec = btn.dataset.recipe;
          if (!rec) return;
          this.selectedRecipeId = rec;
          this.forgeQty = 1;
          refreshRecipes();
          refreshCraftTable();
        });
      });
    };

    const bindCraftTable = () => {
      const qtyInput = this.modalEl.querySelector<HTMLInputElement>('#forge-qty');
      qtyInput?.addEventListener('input', () => {
        const val = parseInt(qtyInput.value, 10);
        if (!Number.isNaN(val)) {
          this.forgeQty = Math.max(1, Math.min(99, val));
          const recipe = CRAFTING_RECIPES.find((r) => r.itemId === this.selectedRecipeId);
          const maxQty = recipe ? getMaxCraftableQty(save, recipe) : 0;
          const submit = this.modalEl.querySelector<HTMLButtonElement>('#forge-craft-submit');
          if (submit) {
            submit.textContent = `⚒️ Forge ×${this.forgeQty}`;
            submit.disabled = maxQty < this.forgeQty || this.forgeQty < 1;
          }
          // Update ingredient counts live without dropping focus from qtyInput
          if (recipe) {
            const slots = this.modalEl.querySelectorAll<HTMLElement>('.ing-slot');
            const entries = [
              ...Object.entries(recipe.materials).flatMap(([k, req]) => {
                const id = parseMaterialId(k);
                return id ? [{ have: save.materials[id] ?? 0, need: (req ?? 0) * this.forgeQty }] : [];
              }),
              { have: save.gold, need: recipe.goldCost * this.forgeQty },
            ];
            slots.forEach((slot, i) => {
              const e = entries[i];
              if (!e) return;
              const ok = e.have >= e.need;
              slot.classList.toggle('ok', ok);
              slot.classList.toggle('miss', !ok);
              const qEl = slot.querySelector('.ing-slot-qty');
              if (qEl) {
                qEl.textContent = `${e.have}/${e.need}`;
                qEl.classList.toggle('ing-ok', ok);
                qEl.classList.toggle('ing-miss', !ok);
              }
            });
          }
        }
      });
      this.modalEl.querySelector('#forge-qty-dec')?.addEventListener('click', () => {
        this.forgeQty = Math.max(1, this.forgeQty - 1);
        refreshCraftTable();
      });
      this.modalEl.querySelector('#forge-qty-inc')?.addEventListener('click', () => {
        this.forgeQty = Math.min(99, this.forgeQty + 1);
        refreshCraftTable();
      });
      this.modalEl.querySelector('#forge-qty-max')?.addEventListener('click', () => {
        const recipe = CRAFTING_RECIPES.find((r) => r.itemId === this.selectedRecipeId);
        const maxQty = recipe ? getMaxCraftableQty(save, recipe) : 1;
        this.forgeQty = Math.max(1, maxQty);
        refreshCraftTable();
      });
      this.modalEl.querySelector('#forge-craft-submit')?.addEventListener('click', () => {
        this.cb.onCraftRecipe(this.selectedRecipeId, this.forgeQty);
        this.forgeQty = 1;
        this.openPartyModal(save, undefined, inCombat);
      });
    };

    const bindSalvageClicks = () => {
      this.modalEl.querySelectorAll<HTMLButtonElement>('.salvage-btn').forEach((b) => {
        b.addEventListener('click', () => {
          this.cb.onSalvageItem(Number(b.dataset.idx));
          this.openPartyModal(save, undefined, inCombat);
        });
      });
    };

    this.modalEl.querySelector<HTMLInputElement>('#forge-recipe-search')?.addEventListener('input', (e) => {
      if (e.target instanceof HTMLInputElement) {
        this.forgeRecipeSearch = e.target.value;
        refreshRecipes();
      }
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-recipe-set')?.addEventListener('change', (e) => {
      if (e.target instanceof HTMLSelectElement) {
        this.forgeRecipeSet = parseSetFilter(e.target.value);
        refreshRecipes();
      }
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-recipe-sort')?.addEventListener('change', (e) => {
      if (e.target instanceof HTMLSelectElement && isOneOf(e.target.value, FORGE_RECIPE_SORTS)) {
        this.forgeRecipeSort = e.target.value;
        refreshRecipes();
      }
    });
    this.modalEl.querySelector<HTMLInputElement>('#forge-craftable-only')?.addEventListener('change', (e) => {
      if (e.target instanceof HTMLInputElement) {
        this.forgeCraftableOnly = e.target.checked;
        refreshRecipes();
      }
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('.mini-tab[data-inv-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isOneOf(btn.dataset.invTab, FORGE_INV_TABS)) this.forgeInvTab = btn.dataset.invTab;
        this.modalEl.querySelectorAll<HTMLButtonElement>('.mini-tab[data-inv-tab]').forEach((x) => {
          x.classList.toggle('active', x.dataset.invTab === this.forgeInvTab);
        });
        refreshInventory();
      });
    });
    this.modalEl.querySelector<HTMLInputElement>('#forge-inv-search')?.addEventListener('input', (e) => {
      if (e.target instanceof HTMLInputElement) {
        this.forgeInvSearch = e.target.value;
        refreshInventory();
      }
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-inv-sort')?.addEventListener('change', (e) => {
      if (e.target instanceof HTMLSelectElement && isOneOf(e.target.value, FORGE_INV_SORTS)) {
        this.forgeInvSort = e.target.value;
        refreshInventory();
      }
    });

    const countEl = this.modalEl.querySelector('#forge-recipe-count');
    if (countEl) countEl.textContent = `${this.getFilteredRecipes(save).length}`;
    bindRecipeClicks();
    bindCraftTable();
    bindSalvageClicks();
  }

  public openBlessingDraft(
    roomNumber: number,
    totalRooms: number,
    choices: Blessing[],
    gold: number,
    xp: number,
    loot: GearItem | null,
    levelUps: string[],
    customTitle?: string,
    materials?: Partial<Record<MaterialId, number>>,
  ): void {
    const cards = choices
      .map(
        (b, i) => `
        <div class="subcard clickable bl-card" data-idx="${i}">
          <div style="font-size:28px;">${b.icon}</div>
          <strong class="rarity-${b.rarity}">${escapeHtml(b.name)}</strong>
          <div class="muted">${escapeHtml(b.description)}</div>
          <span class="muted" style="margin-top:auto;">Run-only • ${b.rarity.toUpperCase()}</span>
        </div>
      `,
      )
      .join('');

    const matsStr = formatMaterials(materials);
    const titleText = customTitle ?? `✨ Layer ${roomNumber}/${totalRooms} Cleared! Choose a Blessing`;
    const hasRewards = gold > 0 || xp > 0 || Boolean(loot) || levelUps.length > 0 || Boolean(matsStr);
    const rewardsHtml = hasRewards
      ? `<div class="subcard" style="background:var(--panel-elevated);border-color:#d97706;">
            <strong>Rewards Earned:</strong> 🪙 +${gold} Gold • +${xp} XP to all heroes
            ${loot ? `• Loot: <strong class="rarity-${loot.rarity}">${escapeHtml(loot.name)}</strong> (${loot.slot})` : ''}
            ${matsStr ? `<br/><strong>Materials:</strong> ${matsStr}` : ''}
            ${levelUps.length ? `<br/><strong>Level Up!</strong> ${escapeHtml(levelUps.join(', '))} (+1 Spell Point!)` : ''}
          </div>`
      : '';

    this.setModalHtml('blessing', `
      <div class="modal-card modal-md">
        <div class="modal-header">
          <h2>${escapeHtml(titleText)}</h2>
        </div>
        <div class="modal-body">
          ${rewardsHtml}
          <div class="grid-3">${cards}</div>
        </div>
      </div>
    `);

    this.modalEl.querySelectorAll<HTMLElement>('.bl-card').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.idx);
        this.cb.onPickBlessing(choices[idx]);
      });
    });
  }

  public openExpeditionMap(
    map: ExpeditionMap,
    party: Hero[],
    blessings: Blessing[],
    heroHp: Record<string, number>,
    readOnly: boolean,
  ): void {
    const availableIds = new Set(readOnly ? [] : getAvailableNodeIds(map));
    const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
    const W = 600;
    const H = 360;
    const sx = (n: { xPct: number }) => (n.xPct / 100) * W;
    const sy = (n: { yPct: number }) => (n.yPct / 100) * H;

    const edgesSvg = map.nodes
      .flatMap((from) =>
        from.nextIds.map((nid) => {
          const to = nodeById.get(nid);
          if (!to) return '';
          const isCompleted = from.cleared && (to.cleared || to.id === map.currentNodeId);
          const isNext =
            !readOnly &&
            (from.id === map.currentNodeId || (map.currentNodeId === null && false)) &&
            availableIds.has(to.id);
          const stroke = isNext ? '#f59e0b' : isCompleted ? '#64748b' : '#3a3d45';
          const dash = isCompleted ? '' : 'stroke-dasharray="6 5"';
          const width = isNext ? '3.5' : isCompleted ? '3' : '2';
          return `<line x1="${sx(from)}" y1="${sy(from)}" x2="${sx(to)}" y2="${sy(to)}" stroke="${stroke}" stroke-width="${width}" ${dash} stroke-linecap="round" />`;
        }),
      )
      .join('');

    const nodesSvg = map.nodes
      .map((n) => {
        const x = sx(n);
        const y = sy(n);
        const isAvailable = availableIds.has(n.id);
        const isCurrent = map.currentNodeId === n.id;
        const cls = [
          'map-node',
          isAvailable ? 'available' : '',
          n.cleared ? 'cleared' : '',
          !isAvailable && !n.cleared && !isCurrent ? 'locked' : '',
          n.kind === 'boss' ? 'boss' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const r = n.kind === 'boss' ? 24 : 19;
        const fill = nodeBgColor(n.kind);
        const icon = nodeIcon(n.kind);
        const check = n.cleared
          ? `<text x="${x + r * 0.68}" y="${y - r * 0.58}" text-anchor="middle" font-size="13" font-weight="bold" fill="#4ade80">✓</text>`
          : '';
        const pulse = isAvailable
          ? `<circle class="node-pulse" cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#f59e0b" stroke-width="3" />`
          : '';
        return `
          <g class="${cls}" data-node="${n.id}">
            ${pulse}
            <circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${isCurrent ? '#38bdf8' : '#4b505c'}" stroke-width="${isCurrent ? 3.5 : 2.2}" />
            <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="${n.kind === 'boss' ? 20 : 16}">${icon}</text>
            ${check}
            <text x="${x}" y="${y + r + 13}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#f3efe6">${escapeHtml(n.title)}</text>
          </g>
        `;
      })
      .join('');

    const hpStrip = buildPartyHpStrip(party, blessings, heroHp);
    const footerHtml = readOnly
      ? `<button id="m-close-map" class="primary">Close</button>`
      : `<span class="muted" style="margin-right:auto;">Choose your next destination • Layers bottom → top</span>
         <button id="m-retreat-map" class="danger">Retreat to Town</button>`;

    const dName = map.dungeonId ? DUNGEONS[map.dungeonId].name : 'Woolling Hollow';
    const diffName = map.difficulty ? DIFFICULTIES[map.difficulty].name : 'Normal';
    this.setModalHtml('map', `
      <div class="modal-card modal-md">
        <div class="modal-header">
          <h2>🗺️ ${escapeHtml(dName)} (${escapeHtml(diffName)})${readOnly ? ' — Preview' : ''}</h2>
          ${readOnly ? '<button id="m-close-map-x">✕</button>' : ''}
        </div>
        <div class="modal-body" style="gap:8px;">
          ${hpStrip}
          <div class="expedition-wrap">
            <svg class="expedition-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
              <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#181a1f" stroke="#3a3d45" stroke-width="2" />
              ${edgesSvg}
              ${nodesSvg}
            </svg>
          </div>
        </div>
        <div class="modal-footer">${footerHtml}</div>
      </div>
    `);

    this.modalEl.querySelector('#m-close-map')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-map-x')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-retreat-map')?.addEventListener('click', () => this.cb.onRetreatDungeon());
    if (!readOnly) {
      this.modalEl.querySelectorAll<SVGGElement>('.map-node.available').forEach((g) => {
        g.addEventListener('click', () => {
          const node = g.dataset.node;
          if (node) this.cb.onSelectMapNode(node);
        });
      });
    }
  }

  public openCampfireModal(
    party: Hero[],
    blessings: Blessing[],
    heroHp: Record<string, number>,
  ): void {
    const hpStrip = buildPartyHpStrip(party, blessings, heroHp);
    this.setModalHtml('campfire', `
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>🔥 Campfire</h2>
        </div>
        <div class="modal-body">
          ${hpStrip}
          <p>The fire crackles softly in the hollow. Choose how your party prepares for the road ahead.</p>
          <div class="grid-2">
            <button class="subcard clickable event-choice-btn" id="camp-rest">
              <div style="font-size:28px;">🏕️</div>
              <strong>Rest by the Fire</strong>
              <span class="muted">Heal all heroes for +45% of Max HP.</span>
            </button>
            <button class="subcard clickable event-choice-btn" id="camp-sharpen">
              <div style="font-size:28px;">✨</div>
              <strong>Sharpen &amp; Meditate</strong>
              <span class="muted">Draft a run-only Blessing (1 of 3).</span>
            </button>
          </div>
        </div>
      </div>
    `);
    this.modalEl.querySelector('#camp-rest')?.addEventListener('click', () => this.cb.onCampfireRest());
    this.modalEl.querySelector('#camp-sharpen')?.addEventListener('click', () => this.cb.onCampfireSharpen());
  }

  public openEventModal(event: MysteryEvent, currentGold: number): void {
    const choicesHtml = event.choices
      .map((c, idx) => {
        const cantAfford = Boolean(c.goldDelta && c.goldDelta < 0 && currentGold < -c.goldDelta);
        return `
          <button class="subcard clickable event-choice-btn" data-idx="${idx}" ${cantAfford ? 'disabled' : ''}>
            <strong>${escapeHtml(c.label)}</strong>
            <span class="muted">${escapeHtml(c.detail)}${cantAfford ? ' (Need more gold)' : ''}</span>
          </button>
        `;
      })
      .join('');

    this.setModalHtml('event', `
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>${event.icon} ${escapeHtml(event.title)}</h2>
          <span class="pill gold">🪙 ${currentGold}</span>
        </div>
        <div class="modal-body">
          <p>${escapeHtml(event.description)}</p>
          <div style="display:flex;flex-direction:column;gap:8px;">${choicesHtml}</div>
        </div>
      </div>
    `);
    this.modalEl.querySelectorAll<HTMLButtonElement>('.event-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectEventChoice(Number(btn.dataset.idx)));
    });
  }

  public openRunSummary(
    victory: boolean,
    roomReached: number,
    totalRooms: number,
    goldEarned: number,
    xpEarned: number,
    lootList: GearItem[],
    kills: number,
    materials?: Partial<Record<MaterialId, number>>,
  ): void {
    const lootHtml = lootList.length
      ? lootList.map((i) => `<span class="rarity-${i.rarity}"><strong>${escapeHtml(i.name)}</strong></span>`).join(', ')
      : 'None';
    const matsStr = formatMaterials(materials) || 'None';

    this.setModalHtml('summary', `
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>${victory ? '🏆 Dungeon Cleared!' : '💀 Party Defeated'}</h2>
        </div>
        <div class="modal-body">
          <p>${victory ? 'You conquered the Woolling Hollow and toppled the Royal Gobking!' : `Your party fell in Room ${roomReached}/${totalRooms}. You keep partial rewards and all gear collected.`}</p>
          <div class="subcard">
            <div>Rooms Cleared: <strong>${victory ? totalRooms : Math.max(0, roomReached - 1)}/${totalRooms}</strong></div>
            <div>Monsters Defeated: <strong>${kills}</strong></div>
            <div>Gold Kept: <strong>🪙 +${goldEarned}</strong></div>
            <div>XP Earned: <strong>+${xpEarned}</strong> per hero</div>
            <div>Gear Collected: ${lootHtml}</div>
            <div>Materials: ${matsStr}</div>
          </div>
        </div>
        <div class="modal-footer">
          <button id="m-hub">Return to Town</button>
          <button id="m-retry" class="primary">Run Again</button>
        </div>
      </div>
    `);
    this.modalEl.querySelector('#m-hub')?.addEventListener('click', () => this.cb.onReturnToHub());
    this.modalEl.querySelector('#m-retry')?.addEventListener('click', () => this.cb.onRestartDungeon());
  }
}

function nodeIcon(kind: MapNodeKind): string {
  if (kind === 'boss') return '👑';
  if (kind === 'elite') return '💀';
  if (kind === 'campfire') return '🔥';
  if (kind === 'event') return '❓';
  return '⚔️';
}

function nodeBgColor(kind: MapNodeKind): string {
  if (kind === 'boss') return '#422006';
  if (kind === 'elite') return '#450a0a';
  if (kind === 'campfire') return '#431407';
  if (kind === 'event') return '#2e1065';
  return '#1e293b';
}

function buildPartyHpStrip(
  party: Hero[],
  blessings: Blessing[],
  heroHp: Record<string, number>,
): string {
  const chips = party
    .map((h) => {
      const maxHp = getEffectiveStats(h, blessings).maxHp;
      const cur = Math.max(0, Math.min(maxHp, Math.round(heroHp[h.id] ?? maxHp)));
      const pct = Math.max(0, Math.min(100, Math.round((cur / Math.max(1, maxHp)) * 100)));
      return `
        <div class="party-hp-chip">
          <div class="party-hp-label"><span>${escapeHtml(h.name)}</span><span>${cur}/${maxHp}</span></div>
          <div class="party-hp-track"><div class="party-hp-fill" style="width:${pct}%;background:${h.color};"></div></div>
        </div>
      `;
    })
    .join('');
  return `<div class="party-hp-strip">${chips}</div>`;
}

function getSpellVisual(
  spellId: string,
  element: SpellElement,
  effects: { kind: string; zoneKind?: string; status?: string }[],
): { icon: string; accent: string } {
  const accent = element === 'neutral' ? NEUTRAL_META.color : ELEMENTS[element].color;
  return { icon: getSpellIconSvg(spellId, element, effects), accent };
}

function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function formatMaterials(materials?: Partial<Record<MaterialId, number>>): string {
  if (!materials) return '';
  return MATERIAL_ORDER.filter((id) => (materials[id] ?? 0) > 0)
    .map((id) => `${MATERIALS[id].icon} +${materials[id]} ${escapeHtml(MATERIALS[id].name)}`)
    .join(', ');
}

function buildDofusSpellTooltip(
  s: Spell,
  rank: number,
  hotkey: string,
  caster: CombatUnit | undefined,
  iconSvg: string,
  accent: string,
): string {
  const maxR = s.maxRange + (s.maxRange > 1 && s.rangeModifiable !== false ? (caster?.rangeBonus ?? 0) : 0);
  const rangeStr = s.minRange === s.maxRange ? `${s.maxRange}` : `${s.minRange} - ${maxR}`;
  const modLabel = s.maxRange > 1 && s.rangeModifiable !== false ? ' (modifiable)' : '';
  const typeLabel = s.rangeType !== 'any' ? ` • ${s.rangeType}` : '';
  const losLabel = s.requiresLoS ? '<span class="dc-los ok">👁</span>' : '<span class="dc-los no">No LoS</span>';
  const critChance = caster ? getEffectiveCritChance(caster) : 5;
  const critMult = (caster ? getEffectiveCritMult(caster) : 1.5) + (s.critBonusMult ?? 0);
  const hasGuarCrit = Boolean(s.guaranteedCritIf && s.guaranteedCritIf.length > 0);
  const critExtra = hasGuarCrit ? ' <span class="crit-inline">(auto*)</span>' : '';
  const effectsHtml = renderSpellEffectsHtml(describeSpellEffects(s, { critMult }), 'tooltip');

  return `
    <div class="spell-tooltip dofus-card">
      <div class="dc-head">
        <div class="dc-icon" style="border-color:${accent}">${iconSvg}</div>
        <div class="dc-head-text">
          <div class="dc-title">${escapeHtml(s.name)}</div>
          <div class="dc-rank">Rank ${rank}</div>
        </div>
        <kbd class="dofus-kbd">${hotkey}</kbd>
      </div>
      <div class="dc-meta">
        <div class="dc-meta-row"><span>Cost <strong>${s.apCost}</strong> <span class="dc-ap-star">★</span></span><span>AoE <strong>${formatAoELabel(s.aoe)}</strong></span></div>
        <div class="dc-meta-row"><span>Range <strong>${rangeStr}</strong> ${losLabel}${modLabel}${typeLabel}</span></div>
        <div class="dc-meta-row"><span>Casts/turn <strong>${s.maxCastsPerTurn}</strong></span>${s.maxCastsPerTarget ? `<span>Per target <strong>${s.maxCastsPerTarget}</strong></span>` : s.cooldown > 0 ? `<span>Cooldown <strong>${s.cooldown}t</strong></span>` : ''}</div>
        <div class="dc-meta-row"><span>Crit <strong>${critChance}%</strong> <span class="dc-crit-bang">!</span>${critExtra}</span>${s.cooldown > 0 && s.maxCastsPerTarget ? `<span>Cooldown <strong>${s.cooldown}t</strong></span>` : ''}</div>
      </div>
      <div class="dc-desc">${escapeHtml(describeSpellSummary(s))}</div>
      <div class="dc-sec-label">EFFECTS</div>
      <div class="dc-effects">${effectsHtml}</div>
      <div class="dc-foot">Drag to reorder in spell bar</div>
    </div>
  `;
}

export interface TileInspectInfo {
  title: string;
  accent: string;
  lines: string[];
}

const HAZARD_INFO_MAP: Record<NonNullable<CombatState['biomeHazardKind']>, { title: string; accent: string; line: string }> = {
  briar: { title: 'Briar', accent: '#65a30d', line: 'Costs 2 MP to enter.' },
  acid: { title: 'Acid Pool', accent: '#84cc16', line: 'On enter: 6% max HP Water damage + Poison (1t).' },
  slag: { title: 'Molten Slag', accent: '#f97316', line: 'End of turn: 8% max HP Fire damage.' },
  chill: { title: 'Frost Tile', accent: '#38bdf8', line: 'On enter: -1 MP (1t).' },
  fissure: { title: 'Fissure', accent: '#a855f7', line: 'Push into void deals +50% collision damage.' },
  roots: { title: 'Tangled Roots', accent: '#22c55e', line: '+1 MP & +1 AP tackle penalty while locked.' },
  blight: { title: 'Blight', accent: '#eab308', line: 'End of turn: Vulnerable (+20% dmg taken, 1t).' },
};

export function getTileInspectInfo(state: CombatState, pos: GridPos): TileInspectInfo | null {
  const tile = state.tiles[pos.y]?.[pos.x];
  const lines: string[] = [];
  let title = '';
  let accent = '#94a3b8';

  if (tile === 'mud') {
    title = 'Mud';
    accent = '#a16207';
    lines.push('Costs 2 MP to enter.');
  } else if (tile === 'hazard') {
    const info = state.biomeHazardKind ? HAZARD_INFO_MAP[state.biomeHazardKind] : undefined;
    title = info?.title ?? 'Hazard Tile';
    accent = info?.accent ?? '#f97316';
    lines.push(info?.line ?? 'Special biome hazard.');
  } else if (tile === 'water') {
    title = 'Water';
    accent = '#38bdf8';
    lines.push('Blocks movement. Does not block Line of Sight.');
  }

  for (const z of state.zones) {
    if (!z.cells.some((c) => c.x === pos.x && c.y === pos.y)) continue;
    if (z.kind === 'trap' && z.ownerTeam !== 'player') continue;
    const kindLabel = z.kind === 'glyph' ? 'Glyph' : z.kind === 'puddle' ? 'Puddle' : 'Trap';
    if (!title) {
      title = z.name;
      accent = z.color;
    }
    lines.push(`${z.name} (${kindLabel}, ${z.turnsLeft}t)`);
  }

  if (!title) return null;
  return { title, accent, lines };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
