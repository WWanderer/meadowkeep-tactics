import { BIOMES, BIOME_TRAITS } from '../data/biomes.ts';
import { getBossMechanicObjective } from '../data/bossMechanics.ts';
import { getSpellIconSvg } from './spellIcons.ts';
import { CLASS_ELEMENTS } from '../data/classes.ts';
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
  getEffectiveGuile,
  getEffectiveRes,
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
import { drawUnitPortrait } from '../render/sprites.ts';
import {
  type AoEShape,
  type Blessing,
  type CombatLogGroup,
  type CombatState,
  type CombatUnit,
  type DifficultyId,
  type DungeonId,
  ELEMENT_ORDER,
  type ElementId,
  ELEMENTS,
  type ExpeditionMap,
  type GearItem,
  type GearSlot,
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
} from '../types.ts';

export interface HudCallbacks {
  onOpenParty: () => void;
  onOpenQuests: () => void;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onSetSfxVolume: (v: number) => void;
  onSetMusicVolume: (v: number) => void;
  onResetSave: () => void;
  onZoomChange: (delta: number) => void;
  onZoomReset: () => void;
  onToggleCreatureMode: () => void;
  onEnterDungeon: (dungeonId?: DungeonId, difficulty?: DifficultyId) => void;
  onSelectSpell: (spellId: string | null) => void;
  onHoverTimelineUnit: (unitId: string | null) => void;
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
  onInvestChar: (heroId: string, stat: 'vit' | 'guile' | ElementId, amount: number) => void;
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
}

const SLOTS: GearSlot[] = ['weapon', 'hat', 'cloak', 'trinket'];

export class HudView {
  private topEl = document.getElementById('hud-top')!;
  private bottomEl = document.getElementById('hud-bottom')!;
  private toastEl = document.getElementById('hud-toast')!;
  private modalEl = document.getElementById('modal-root')!;
  private toastTimer: number | null = null;
  private bannerTimer: number | null = null;
  private audioOpen = false;
  private logCollapsed = false;
  private logGroupCollapsed = new Map<number, boolean>();
  private selectedPartyHeroId: string | null = null;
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

  public renderTop(
    mode: 'hub' | 'combat',
    save: SaveState,
    hubMap: HubMap,
    combat: CombatState | null,
    blessings: Blessing[],
    zoom = 0.9,
    creatureMode = false,
  ): void {
    const arenaLabel =
      combat?.archetype && combat.archetype in ARENA_LABELS
        ? ` · ${ARENA_LABELS[combat.archetype as keyof typeof ARENA_LABELS]}`
        : '';
    const locationText =
      mode === 'hub'
        ? `📍 ${hubMap.name}`
        : `🏰 Layer ${combat!.roomIndex + 1}/${combat!.totalRooms}: ${combat!.roomName}${arenaLabel}`;

    const blessingHtml = blessings
      .map((b) => `<span class="pill blessing" title="${escapeAttr(b.description)}">${b.icon} ${escapeHtml(b.name)}</span>`)
      .join('');

    const questReadyCount = save.quests.filter((q) => q.completed && !q.turnedIn).length;
    const questBadge = questReadyCount > 0 ? ` (${questReadyCount}!)` : '';
    const audioIcon = save.muted && save.musicMuted ? '🔇' : '🔊';

    const audioPopover = this.audioOpen
      ? `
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
      `
      : '';

    const bossObj =
      mode === 'combat' && combat
        ? combat.units.find((u) => u.alive && u.isBoss && u.bossMechanic)
        : undefined;
    const bossObjText = bossObj ? getBossMechanicObjective(bossObj) : null;
    const bossObjHtml = bossObjText
      ? `<span class="pill boss-obj-chip ${bossObj?.bossMechanic?.invulnerable ? 'invuln' : ''}">🛡️ ${escapeHtml(bossObjText)}</span>`
      : '';

    this.topEl.innerHTML = `
      <div class="top-group">
        <span class="pill">${escapeHtml(locationText)}</span>
        <span class="pill gold">🪙 ${save.gold}</span>
        ${bossObjHtml}
        ${blessingHtml}
      </div>
      <div class="top-group">
        <div class="zoom-pill" title="Mouse wheel to zoom, right-drag to pan">
          <button id="btn-zoom-out">−</button>
          <button id="btn-zoom-reset">${Math.round(zoom * 100)}%</button>
          <button id="btn-zoom-in">+</button>
        </div>
        ${mode === 'combat' ? `<button id="btn-creatures" class="${creatureMode ? 'primary' : ''}" title="Toggle Creature Mode (C)">🐾 Creatures</button>` : ''}
        ${mode === 'combat' ? '<button id="btn-map">🗺️ Map</button>' : ''}
        <button id="btn-party">🛡️ Party & Gear</button>
        <button id="btn-quests">📜 Quests${questBadge}</button>
        <div class="audio-wrap">
          <button id="btn-audio">${audioIcon} Audio</button>
          ${audioPopover}
        </div>
        ${mode === 'combat' ? '<button id="btn-retreat" class="danger">Retreat</button>' : '<button id="btn-reset">Reset</button>'}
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
      this.cb.onSetMusicVolume(Number((e.target as HTMLInputElement).value));
    });
    this.topEl.querySelector<HTMLInputElement>('#rng-sfx')?.addEventListener('input', (e) => {
      this.cb.onSetSfxVolume(Number((e.target as HTMLInputElement).value));
    });
    this.topEl.querySelector('#btn-reset')?.addEventListener('click', () => {
      if (window.confirm('Reset all saved progress, gold, gear, and quests?')) this.cb.onResetSave();
    });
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

    const bodyHtml = groups.length
      ? groups
          .map((g) => {
            const hasLines = g.lines.length > 0;
            const isCol = this.logGroupCollapsed.get(g.id) ?? false;
            const toggleBtn = hasLines
              ? `<button type="button" class="log-group-toggle" data-log-group="${g.id}">${isCol ? '▾' : '▴'}</button>`
              : '';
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
                <div class="log-group-head" style="${g.headerColor ? `color:${g.headerColor}` : ''}">
                  <span>${escapeHtml(g.header)}</span>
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

    const bodyEl = el.querySelector<HTMLElement>('.combat-log-body');
    if (bodyEl && wasNearBottom) {
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }
  }

  public setInspectUnit(unit: CombatUnit | null): void {
    let el = document.getElementById('unit-inspect-pill');
    if (!unit) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'unit-inspect-pill';
      el.className = 'hover-card';
      document.getElementById('app')?.appendChild(el);
    }
    const isPlayer = unit.team === 'player';
    const dotColor = isPlayer ? '#16a34a' : '#dc2626';
    const roleBadge = unit.isBoss
      ? ` <span class="hc-badge boss">👑 P${unit.bossPhase ?? 1}</span>`
      : unit.name.startsWith('Elite ')
        ? ` <span class="hc-badge elite">Elite</span>`
        : '';
    const heavyTag = isHeavyLocker(unit) ? ' <span title="Heavy Locker">🔒</span>' : '';
    const shieldHtml = unit.shield > 0 ? `<span class="hc-shield">🛡 ${unit.shield}</span>` : '';

    const resGrid = ELEMENT_ORDER.map((elId) => {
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

    const bPassive = getBerserkerPassive(unit);
    const passiveChip = bPassive.dmgBonusPct > 0
      ? `<span class="hc-chip" style="border-color:#dc2626;color:#991b1b">🩸 +${Math.round(bPassive.dmgBonusPct * 100)}% DMG · +${Math.round(bPassive.dmgReductionPct * 100)}% Res</span>`
      : '';
    const auraChip = unit.activeAura
      ? `<span class="hc-chip buff" style="border-color:#eab308">✨ ${unit.activeAura.kind === 'protection' ? 'Protection' : unit.activeAura.kind === 'dread' ? 'Dread' : 'Sanctuary'} Aura (${unit.activeAura.turnsLeft}t)</span>`
      : '';

    const statusChips = [
      passiveChip,
      auraChip,
      ...unit.statuses.map(
        (st) =>
          `<span class="hc-chip" style="border-color:${st.element ? ELEMENTS[st.element].color : '#94a3b8'}">${escapeHtml(statusLabel(st.kind, st.value, st.element))} (${st.turnsLeft}t)</span>`,
      ),
      ...unit.buffs.map(
        (bf) =>
          `<span class="hc-chip buff">${escapeHtml(buffLabel(bf.stat, bf.amount))} (${bf.turnsLeft}t)</span>`,
      ),
    ].join('');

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

    el.innerHTML = `
      <div class="hc-head">
        <span class="hc-dot" style="background:${dotColor}"></span>
        <strong class="hc-name">${escapeHtml(unit.name)}</strong>${roleBadge}
        <span class="hc-lv">Lv.${unit.level}</span>
      </div>
      ${eliteModHtml}${bossMechHtml}${traitHtml}
      <div class="hc-top-row">
        <div class="hc-stats">
          <div class="hc-hp">❤ ${unit.hp}/${unit.maxHp} ${shieldHtml}</div>
          <div class="hc-res-inline">⚡ ${unit.ap} &nbsp; 🥾 ${unit.mp} &nbsp; 🎭 ${getEffectiveGuile(unit)}${heavyTag}</div>
        </div>
        <canvas id="hc-portrait" class="hc-portrait" width="44" height="44"></canvas>
      </div>
      <div class="hc-section">RES.%</div>
      <div class="hc-res-grid">${resGrid}</div>
      ${statusChips ? `<div class="hc-chips">${statusChips}</div>` : ''}
      ${enemySpellsHtml}
    `;
    const pc = el.querySelector<HTMLCanvasElement>('#hc-portrait');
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

  public renderCombatBottom(
    combat: CombatState,
    selectedSpellId: string | null,
    isEnemyActing: boolean,
    heroRef?: Hero,
  ): void {
    if (combat.phase === 'prep') {
      this.bottomEl.innerHTML = `
        <div class="hub-hint-bar">
          <span><strong>Placement Phase:</strong> Click a hero, then click any blue tile to reposition or swap.</span>
          <button id="btn-ready" class="primary">Start Fight (Space)</button>
        </div>
      `;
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
        const initial = u.name.charAt(0).toUpperCase();
        const textCol = isLightColor(u.color) ? '#2c2419' : '#ffffff';
        return `<div class="${cls}" data-unit-id="${u.id}" style="background:${u.color};color:${textCol}" title="${escapeAttr(u.name)} Lv.${u.level} (${u.hp}/${u.maxHp} HP)">${initial}</div>`;
      })
      .join('');

    const orderedUnlockedIds = (() => {
      if (!active || active.team !== 'player') return [] as string[];
      const unlocked = active.spellIds.filter((sid) => {
        const sp = SPELLS[sid];
        return sp ? active.level >= sp.unlockLevel : false;
      });
      const custom = heroRef?.spellBarOrder ?? [];
      if (!custom.length) return unlocked;
      const set = new Set(unlocked);
      const out = custom.filter((id) => set.has(id));
      for (const id of unlocked) {
        if (!out.includes(id)) out.push(id);
      }
      return out;
    })();

    const spellsHtml =
      active && active.team === 'player'
        ? Array.from({ length: 20 }, (_, idx) => {
            const sid = orderedUnlockedIds[idx];
            const hk = idx < 10 ? `${(idx + 1) % 10}` : `⇧${(idx - 9) % 10}`;
            if (!sid) {
              return `<div class="spell-slot empty-slot" data-slot-idx="${idx}"></div>`;
            }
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
          }).join('')
        : `<div class="muted" style="padding: 16px; grid-column: 1 / -1;">${isEnemyActing ? 'Enemy taking turn...' : 'Waiting...'}</div>`;

    const bPassive = active ? getBerserkerPassive(active) : { dmgBonusPct: 0, dmgReductionPct: 0 };
    const passiveBadge = bPassive.dmgBonusPct > 0
      ? `<span class="res-chip" style="color:#fca5a5;border-color:#dc2626;">🩸 +${Math.round(bPassive.dmgBonusPct * 100)}% / -${Math.round(bPassive.dmgReductionPct * 100)}%</span>`
      : '';
    const auraBadge = active?.activeAura
      ? `<span class="res-chip" style="color:#fde047;border-color:#eab308;">✨ ${active.activeAura.kind === 'protection' ? 'Prot' : active.activeAura.kind === 'dread' ? 'Dread' : 'Sanc'} ${active.activeAura.turnsLeft}t</span>`
      : '';

    this.bottomEl.innerHTML = `
      <div class="combat-bar">
        <div class="dock-card active-hero">
          <canvas class="hero-portrait" id="active-unit-portrait" width="44" height="44"></canvas>
          <div class="hero-stats-mini">
            <div class="hero-name-row">
              <span>${escapeHtml(active?.name ?? '')}</span>
              <span class="muted">Rd ${combat.round}</span>
            </div>
            <div class="resource-row">
              <span class="res-chip hp">❤ ${active?.hp ?? 0}/${active?.maxHp ?? 0}</span>
              ${active && active.shield > 0 ? `<span class="res-chip shield">🛡 ${active.shield}</span>` : ''}
            </div>
            <div class="resource-row">
              <span class="res-chip ap">⚡ ${active?.ap ?? 0}</span>
              <span class="res-chip mp">🥾 ${active?.mp ?? 0}</span>
              <span class="res-chip guile">🎭 ${active ? getEffectiveGuile(active) : 0}</span>
              ${passiveBadge}${auraBadge}
            </div>
          </div>
        </div>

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
        const sid = btn.dataset.spell!;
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
    });
  }

  public closeModal(): void {
    this.activeModalKey = null;
    this.modalEl.classList.add('hidden');
    this.modalEl.innerHTML = '';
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
    // Warden -> Expedition Launcher (pick Dungeon + Difficulty)
    this.openExpeditionLauncher(npc.greeting);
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
          <div class="subcard" style="background:#faf3e1;font-size:12px;">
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
        this.selectedDungeonId = b.dataset.dungeon as DungeonId;
        this.openExpeditionLauncher(intro);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.launch-diff-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedDifficulty = b.dataset.diff as DifficultyId;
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
        <div class="modal-footer"><button id="m-close-2">Done</button></div>
      </div>
    `);

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector<HTMLSelectElement>('#shop-elem-filter')?.addEventListener('change', (e) => {
      this.itemElemFilter = (e.target as HTMLSelectElement).value as 'all' | ElementId | 'guile';
      this.openShopModal(npc, save);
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
        <div class="modal-footer"><button id="m-close-2">Close</button></div>
      </div>
    `);

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.q-accept').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onAcceptQuest(b.dataset.id!);
        this.openQuestModal(save, intro);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.q-turnin').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onTurnInQuest(b.dataset.id!);
        this.openQuestModal(save, intro);
      });
    });
  }

  public openPartyModal(
    save: SaveState,
    initialTab?: 'gear' | 'stats' | 'spells' | 'forge' | 'roster',
    inCombat = false,
  ): void {
    if (initialTab) this.selectedSheetTab = initialTab;
    const hero: Hero =
      save.party.find((h) => h.id === this.selectedPartyHeroId) ?? save.party[0];
    if (!hero) return;
    this.selectedPartyHeroId = hero.id;
    const stats = getEffectiveStats(hero);
    const setSummary = getActiveSetBonuses(hero);

    const sheetTabs = `
      <div class="sheet-tabs">
        <button class="sheet-tab ${this.selectedSheetTab === 'gear' ? 'active' : ''}" data-sheet="gear">🛡️ Gear &amp; Sets</button>
        <button class="sheet-tab ${this.selectedSheetTab === 'stats' ? 'active' : ''}" data-sheet="stats">📊 Stats</button>
        <button class="sheet-tab ${this.selectedSheetTab === 'spells' ? 'active' : ''}" data-sheet="spells">✨ Spells</button>
        <button class="sheet-tab ${this.selectedSheetTab === 'forge' ? 'active' : ''}" data-sheet="forge">⚒️ Forge</button>
        <button class="sheet-tab ${this.selectedSheetTab === 'roster' ? 'active' : ''}" data-sheet="roster">🧭 Roster (${save.party.length}/4)</button>
      </div>
    `;

    const heroTabs = save.party
      .map((h) => {
        const sp = getAvailableSpellPoints(h);
        const cp = getAvailableCharacteristicPoints(h);
        const badge =
          this.selectedSheetTab === 'spells' && sp > 0
            ? ` (+${sp})`
            : this.selectedSheetTab === 'stats' && cp > 0
              ? ` (+${cp})`
              : '';
        return `<button class="tab-btn ${h.id === hero.id ? 'active' : ''}" data-hero="${h.id}">${escapeHtml(h.name)} (${h.classId})${badge}</button>`;
      })
      .join('');

    let bodyHtml = '';

    if (this.selectedSheetTab === 'stats') {
      const availPts = getAvailableCharacteristicPoints(hero);
      const totalPts = getTotalCharacteristicPoints(hero.level);
      const spentPts = getSpentCharacteristicPoints(hero);
      const alloc = hero.charPointsAlloc ?? { vit: 0, guile: 0, elem: { earth: 0, wind: 0, fire: 0, water: 0, light: 0, dark: 0 } };

      const elemRows = ELEMENT_ORDER.map((el) => {
        const meta = ELEMENTS[el];
        const inv = alloc.elem[el] ?? 0;
        const nextCost = elemNextPointCost(inv);
        const totalEl = stats.elem[el] ?? 0;
        const can1 = !inCombat && availPts >= nextCost && inv < 300;
        return `
          <div class="item-row char-alloc-row">
            <div style="display:flex;align-items:center;gap:8px;">
              <span>${meta.icon}</span>
              <div>
                <strong>${meta.name}</strong>
                <div class="muted" style="font-size:11px;">Invested: +${inv}% • Total: <strong>+${totalEl}%</strong></div>
              </div>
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
        const capped = Math.min(PLAYER_RES_CAP, raw);
        const isCap = raw >= PLAYER_RES_CAP;
        return `<div class="char-res-pill">${ELEMENTS[el].icon} <strong>${capped}%</strong>${isCap ? ' <span class="cap-tag">MAX</span>' : ''}</div>`;
      }).join('');

      bodyHtml = `
        <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;">
          <span><strong>${escapeHtml(hero.name)}</strong> Lv.${hero.level} • Points: <strong>${availPts}</strong> / ${totalPts} (${spentPts} spent • +15/lvl)</span>
          <button id="btn-respec-chars" ${inCombat || spentPts <= 0 ? 'disabled' : ''}>${inCombat ? 'Respec (Town only)' : 'Reset Stats (Free)'}</button>
        </div>
        <div class="grid-2 modal-split">
          <div class="subcard panel-col">
            <h4>Elements (1:1 → 100%, 2:1 → 200%, 3:1 → 300%)</h4>
            <div class="scroll-list">${elemRows}</div>
          </div>
          <div class="subcard panel-col">
            <h4>Core &amp; Resistances</h4>
            <div class="item-row char-alloc-row">
              <div>
                <strong>❤️ Vitality (+2 HP / 1pt)</strong>
                <div class="muted" style="font-size:11px;">Invested: +${alloc.vit * 2} HP • Total Max HP: <strong>${stats.maxHp}</strong></div>
              </div>
              <div style="display:flex;gap:4px;">
                <button class="char-invest-btn" data-stat="vit" data-amt="1" ${!inCombat && availPts >= 1 ? '' : 'disabled'}>+1</button>
                <button class="char-invest-btn" data-stat="vit" data-amt="5" ${!inCombat && availPts >= 1 ? '' : 'disabled'}>+5</button>
                <button class="char-invest-btn primary" data-stat="vit" data-amt="285" ${!inCombat && availPts >= 1 ? '' : 'disabled'}>Max</button>
              </div>
            </div>
            <div class="item-row char-alloc-row">
              <div>
                <strong>🎭 Guile (+1 / 2pt)</strong>
                <div class="muted" style="font-size:11px;">Invested: +${alloc.guile} • Total Guile: <strong>${stats.guile}</strong></div>
              </div>
              <div style="display:flex;gap:4px;">
                <button class="char-invest-btn" data-stat="guile" data-amt="1" ${!inCombat && availPts >= 2 ? '' : 'disabled'}>+1</button>
                <button class="char-invest-btn" data-stat="guile" data-amt="5" ${!inCombat && availPts >= 2 ? '' : 'disabled'}>+5</button>
                <button class="char-invest-btn primary" data-stat="guile" data-amt="142" ${!inCombat && availPts >= 2 ? '' : 'disabled'}>Max</button>
              </div>
            </div>
            <h4 style="margin-top:10px;">Elemental Resistances (Cap 50%)</h4>
            <div class="char-res-grid">${resSummary}</div>
            <div class="stat-grid" style="margin-top:10px;">
              <div>⚡ AP: <strong>${stats.ap}</strong></div>
              <div>🥾 MP: <strong>${stats.mp}</strong></div>
              <div>🎯 Rng: <strong>+${stats.range}</strong></div>
              <div>⏱ Init: <strong>${stats.initiative}</strong></div>
            </div>
          </div>
        </div>
      `;
    } else if (this.selectedSheetTab === 'gear') {
      const equippedHtml = SLOTS.map((slot) => {
        const item = hero.equipment[slot];
        if (!item) {
          return `<div class="item-row"><span class="muted">${slot.toUpperCase()}: Empty</span></div>`;
        }
        const tpl = (() => {
          try { return getTemplateById(item.templateId); } catch { return null; }
        })();
        const tip = tpl ? `Roll range: ${formatItemStatRanges(tpl.statRanges)}` : '';
        const setTag = item.setId
          ? `<span class="set-badge" style="border-color:${ITEM_SETS[item.setId].color};color:${ITEM_SETS[item.setId].color}">${escapeHtml(ITEM_SETS[item.setId].name)}</span>`
          : '';
        return `
          <div class="item-row" title="${escapeAttr(tip)}">
            <div>
              <strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong> ${setTag}
              <div class="muted">${slot.toUpperCase()} • ${formatItemStats(item.stats)}</div>
            </div>
            <button class="unequip-btn" data-slot="${slot}">Unequip</button>
          </div>
        `;
      }).join('');

      const setsHtml = setSummary.activeSets.length
        ? setSummary.activeSets
            .map(
              (s) => `
                <div class="set-bonus-box">
                  <strong style="color:${s.set.color}">${escapeHtml(s.set.name)} (${s.count}/4)</strong>
                  <div class="${s.has2 ? 'ing-ok' : 'muted'}">2pc: ${escapeHtml(s.set.bonus2.label)}</div>
                  <div class="${s.has4 ? 'ing-ok' : 'muted'}">4pc: ${escapeHtml(s.set.bonus4.label)}</div>
                </div>
              `,
            )
            .join('')
        : `<div class="muted">Equip 2 or 4 pieces of the same Set to unlock bonuses.</div>`;

      const filteredInv = save.inventory
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => itemMatchesElementFilter(item.stats, this.itemElemFilter));

      const invHtml = filteredInv.length
        ? filteredInv
            .map(({ item, i }) => {
              const dust = item.rarity === 'epic' ? 12 : item.rarity === 'rare' ? 5 : 2;
              const tpl = (() => {
                try { return getTemplateById(item.templateId); } catch { return null; }
              })();
              const tip = tpl ? `Roll range: ${formatItemStatRanges(tpl.statRanges)}` : '';
              const setTag = item.setId
                ? `<span class="set-badge" style="border-color:${ITEM_SETS[item.setId].color};color:${ITEM_SETS[item.setId].color}">${escapeHtml(ITEM_SETS[item.setId].name)}</span>`
                : '';
              return `
                <div class="item-row" title="${escapeAttr(tip)}">
                  <div>
                    <strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong> ${setTag}
                    <div class="muted">${item.slot.toUpperCase()} • ${formatItemStats(item.stats)}</div>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button class="salvage-btn" data-idx="${i}" title="Salvage for ${dust} Forge Dust">✨${dust}</button>
                    <button class="equip-btn primary" data-idx="${i}">Equip</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="muted">No matching gear in pack.</div>`;

      const elemLine = ELEMENT_ORDER.map((el) => `${ELEMENTS[el].icon}<strong>${stats.elem[el]}%</strong>`).join(' · ');
      const resLine = ELEMENT_ORDER.map((el) => `${ELEMENTS[el].icon}<strong>${Math.min(PLAYER_RES_CAP, stats.res[el])}%</strong>`).join(' · ');
      const filterOpts = (['all', ...ELEMENT_ORDER, 'guile'] as const)
        .map((f) => {
          const label = f === 'all' ? 'All' : f === 'guile' ? '🎭 Guile' : `${ELEMENTS[f].icon} ${ELEMENTS[f].name}`;
          return `<option value="${f}" ${this.itemElemFilter === f ? 'selected' : ''}>${label}</option>`;
        })
        .join('');

      bodyHtml = `
        <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
        <div class="grid-2 modal-split">
          <div class="subcard panel-col">
            <div class="scroll-list">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${escapeHtml(hero.name)} — Lv.${hero.level} ${hero.classId}</strong>
                <span class="muted">XP ${hero.xp}/${xpForNextLevel(hero.level)}</span>
              </div>
              <div class="stat-grid">
                <div>❤️ HP: <strong>${stats.maxHp}</strong></div>
                <div>⚡ AP: <strong>${stats.ap}</strong></div>
                <div>🥾 MP: <strong>${stats.mp}</strong></div>
                <div>🎭 Guile: <strong>${stats.guile}</strong></div>
                <div>⏱ Init: <strong>${stats.initiative}</strong></div>
                <div>🎯 Rng: <strong>+${stats.range}</strong></div>
              </div>
              <div class="muted" style="font-size:11px;margin-top:4px;">Elem%: ${elemLine}</div>
              <div class="muted" style="font-size:11px;">Res%: ${resLine}</div>
              <h4 style="margin-top:6px;">Equipped</h4>
              ${equippedHtml}
              <h4 style="margin-top:6px;">Set Bonuses</h4>
              <div style="display:flex;flex-direction:column;gap:5px;">${setsHtml}</div>
            </div>
          </div>
          <div class="subcard panel-col">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h4>Shared Inventory</h4>
              <select id="inv-elem-filter">${filterOpts}</select>
            </div>
            <div class="scroll-list">${invHtml}</div>
          </div>
        </div>
      `;
    } else if (this.selectedSheetTab === 'spells') {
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
          const count =
            f === 'all'
              ? hero.spellIds.length
              : hero.spellIds.filter((sid) => SPELLS[sid]?.element === f).length;
          const label =
            f === 'all'
              ? `All (${count})`
              : f === 'neutral'
                ? `${NEUTRAL_META.icon} Neutral (${count})`
                : `${ELEMENTS[f].icon} ${ELEMENTS[f].name} (${count})`;
          return `<button type="button" class="spell-el-pill ${this.spellBookElementFilter === f ? 'active' : ''}" data-spell-el="${f}">${label}</button>`;
        })
        .join('');

      const visibleSpellIds = hero.spellIds.filter((sid) => {
        if (this.spellBookElementFilter === 'all') return true;
        return SPELLS[sid]?.element === this.spellBookElementFilter;
      });

      const spellRowsHtml = visibleSpellIds
        .map((sid) => {
          const rank = hero.spellRanks?.[sid] ?? 1;
          const s = getScaledSpell(sid, rank);
          if (!s) return '';
          const locked = hero.level < s.unlockLevel;
          const { icon } = getSpellVisual(s.id, s.element, s.effects);
          const elMeta = s.element === 'neutral' ? NEUTRAL_META : ELEMENTS[s.element];
          const rangeStr = s.minRange === s.maxRange ? `${s.maxRange}` : `${s.minRange}-${s.maxRange}`;
          const isSel = sid === this.selectedSpellDetailId;
          const canUp = !locked && availPts > 0 && rank < MAX_SPELL_RANK;
          return `
            <div class="spell-list-row ${isSel ? 'selected' : ''} ${locked ? 'locked' : ''}" data-spell-select="${sid}">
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
        })
        .join('');

      const detailHtml = this.selectedSpellDetailId
        ? this.buildSpellDetailHtml(hero, this.selectedSpellDetailId, availPts)
        : `<div class="muted" style="padding:16px;">Select a spell.</div>`;

      bodyHtml = `
        <div class="tabs" style="flex-shrink:0;">${heroTabs}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;">
          <span><strong>${escapeHtml(hero.name)}</strong> • Spell Points: <strong>${availPts}</strong> / ${totalPts} (${spentPts} spent • +1/lvl, +1 bonus at Lv.5/10/15/20)</span>
          <button id="btn-respec-spells" ${inCombat || spentPts <= 0 ? 'disabled' : ''}>${inCombat ? 'Respec (Town only)' : 'Reset Ranks (Free)'}</button>
        </div>
        <div class="spell-el-filters">${filterPills}</div>
        <div class="spells-book-layout">
          <div class="subcard panel-col">
            <div class="spell-list-header">
              <span>Spell</span>
              <span>Rank</span>
            </div>
            <div class="scroll-list" id="spell-book-list">${spellRowsHtml}</div>
          </div>
          <div class="subcard panel-col" id="spell-book-detail">
            ${detailHtml}
          </div>
        </div>
      `;
    } else if (this.selectedSheetTab === 'roster') {
      const roster = save.roster && save.roster.length > 0 ? save.roster : save.party;
      const activeIds = new Set(save.party.map((h) => h.id));
      const cardsHtml = roster
        .map((h) => {
          const isActive = activeIds.has(h.id);
          const st = getEffectiveStats(h);
          const canAdd = !inCombat && (isActive ? save.party.length > 1 : save.party.length < 4);
          const btnLabel = inCombat
            ? isActive
              ? 'Active'
              : 'Locked'
            : isActive
              ? 'Bench'
              : save.party.length >= 4
                ? 'Party Full'
                : 'Add to Party';
          const ways = CLASS_ELEMENTS[h.classId].map((el) => ELEMENTS[el].icon).join(' ');
          return `
            <div class="subcard roster-card ${isActive ? 'active' : ''}" style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-left:4px solid ${h.color};">
              <div style="min-width:0;">
                <div><strong>${escapeHtml(h.name)}</strong> <span class="pill" style="padding:1px 6px;font-size:10px;">${escapeHtml(h.classId)} ${ways}</span> ${isActive ? '<span class="ing-ok" style="font-size:11px;">● Active</span>' : '<span class="muted" style="font-size:11px;">Benched (50% XP)</span>'}</div>
                <div class="muted" style="font-size:11px;">Lv.${h.level} • XP ${h.xp}/${xpForNextLevel(h.level)} • HP ${st.maxHp} • AP ${st.ap} • MP ${st.mp} • 🎭 ${st.guile}</div>
              </div>
              <button class="roster-toggle-btn ${isActive ? '' : 'primary'}" data-roster-id="${h.id}" ${canAdd ? '' : 'disabled'}>${btnLabel}</button>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <span>Active Party: <strong>${save.party.length} / 4</strong>${save.party.length !== 4 ? ' <span class="ing-miss">(Pick 4 before entering a dungeon)</span>' : ''}</span>
          <span class="muted">${inCombat ? 'Swapping locked during combat' : 'Benched heroes earn 50% passive XP'}</span>
        </div>
        <div class="scroll-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:8px;align-content:start;">
          ${cardsHtml}
        </div>
      `;
    } else {
      const recipeListHtml = this.buildForgeRecipeListHtml(save);
      const craftTableHtml = this.buildForgeCraftTableHtml(save);
      const invListHtml = this.buildForgeInventoryListHtml(save);
      const elemFilterOpts = (['all', ...ELEMENT_ORDER, 'guile'] as const)
        .map((f) => {
          const label = f === 'all' ? 'All Elem' : f === 'guile' ? '🎭 Guile' : `${ELEMENTS[f].icon} ${ELEMENTS[f].name}`;
          return `<option value="${f}" ${this.itemElemFilter === f ? 'selected' : ''}>${label}</option>`;
        })
        .join('');

      bodyHtml = `
        <div class="forge-layout">
          <div class="subcard panel-col">
            <div class="panel-head">
              <h4>Recipes</h4>
              <span class="muted" id="forge-recipe-count"></span>
            </div>
            <div class="panel-controls">
              <input id="forge-recipe-search" type="search" placeholder="Search recipes..." value="${escapeAttr(this.forgeRecipeSearch)}" />
            </div>
            <div class="panel-controls">
              <select id="forge-recipe-set">
                <option value="all" ${this.forgeRecipeSet === 'all' ? 'selected' : ''}>All Sets</option>
                ${(['wooling', 'slime', 'goblin', 'gobking', 'bog'] as SetId[])
                  .map((s) => `<option value="${s}" ${this.forgeRecipeSet === s ? 'selected' : ''}>${escapeHtml(ITEM_SETS[s].name)}</option>`)
                  .join('')}
              </select>
              <select id="forge-elem-filter">${elemFilterOpts}</select>
              <select id="forge-recipe-sort">
                <option value="set" ${this.forgeRecipeSort === 'set' ? 'selected' : ''}>Set</option>
                <option value="name" ${this.forgeRecipeSort === 'name' ? 'selected' : ''}>Name</option>
                <option value="rarity" ${this.forgeRecipeSort === 'rarity' ? 'selected' : ''}>Rarity</option>
                <option value="gold" ${this.forgeRecipeSort === 'gold' ? 'selected' : ''}>Gold</option>
              </select>
            </div>
            <div class="scroll-list" id="forge-recipe-list">${recipeListHtml}</div>
            <label class="craftable-toggle">
              <input id="forge-craftable-only" type="checkbox" ${this.forgeCraftableOnly ? 'checked' : ''} />
              Show craftable only
            </label>
          </div>

          <div class="subcard panel-col craft-table-col">
            <div class="panel-head">
              <h4>Craft Table</h4>
            </div>
            <div class="craft-table-body" id="forge-craft-table">${craftTableHtml}</div>
          </div>

          <div class="subcard panel-col">
            <div class="panel-head">
              <h4>Inventory</h4>
              <div class="mini-tabs">
                <button class="mini-tab ${this.forgeInvTab === 'all' ? 'active' : ''}" data-inv-tab="all">All</button>
                <button class="mini-tab ${this.forgeInvTab === 'gear' ? 'active' : ''}" data-inv-tab="gear">Gear</button>
                <button class="mini-tab ${this.forgeInvTab === 'resources' ? 'active' : ''}" data-inv-tab="resources">Mats</button>
              </div>
            </div>
            <div class="panel-controls">
              <input id="forge-inv-search" type="search" placeholder="Search bag..." value="${escapeAttr(this.forgeInvSearch)}" />
              <select id="forge-inv-sort">
                <option value="rarity" ${this.forgeInvSort === 'rarity' ? 'selected' : ''}>Rarity</option>
                <option value="name" ${this.forgeInvSort === 'name' ? 'selected' : ''}>Name</option>
                <option value="slot" ${this.forgeInvSort === 'slot' ? 'selected' : ''}>Slot</option>
              </select>
            </div>
            <div class="scroll-list" id="forge-inv-list">${invListHtml}</div>
            <div class="inv-footer">
              <span>🪙 <strong>${save.gold}</strong></span>
              <span>✨ Dust: <strong>${save.materials.forge_dust ?? 0}</strong></span>
            </div>
          </div>
        </div>
      `;
    }

    this.setModalHtml(`party:${this.selectedSheetTab}:${hero.id}`, `
      <div class="modal-card modal-lg">
        <div class="modal-header">
          <h2>${this.selectedSheetTab === 'forge' ? '⚒️ Blacksmith Forge' : this.selectedSheetTab === 'spells' ? '✨ Spell Ranks' : this.selectedSheetTab === 'stats' ? '📊 Characteristics' : this.selectedSheetTab === 'roster' ? '🧭 Party Roster' : '🛡️ Party & Equipment'}</h2>
          <div class="modal-header-right">
            ${this.selectedSheetTab === 'forge' ? `<span class="pill gold">🪙 ${save.gold}</span>` : ''}
            <button id="m-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          ${sheetTabs}
          ${bodyHtml}
        </div>
        <div class="modal-footer"><button id="m-close-2">Close</button></div>
      </div>
    `);

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.sheet-tab').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSheetTab = b.dataset.sheet as 'gear' | 'stats' | 'spells' | 'forge' | 'roster';
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.char-invest-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onInvestChar(hero.id, b.dataset.stat as 'vit' | 'guile' | ElementId, Number(b.dataset.amt));
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelector('#btn-respec-chars')?.addEventListener('click', () => {
      this.cb.onRespecChars(hero.id);
      this.openPartyModal(save, undefined, inCombat);
    });
    this.modalEl.querySelector<HTMLSelectElement>('#inv-elem-filter')?.addEventListener('change', (e) => {
      this.itemElemFilter = (e.target as HTMLSelectElement).value as 'all' | ElementId | 'guile';
      this.openPartyModal(save, undefined, inCombat);
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.spell-el-pill').forEach((b) => {
      b.addEventListener('click', () => {
        this.spellBookElementFilter = b.dataset.spellEl as 'all' | SpellElement;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-elem-filter')?.addEventListener('change', (e) => {
      this.itemElemFilter = (e.target as HTMLSelectElement).value as 'all' | ElementId | 'guile';
      this.openPartyModal(save, undefined, inCombat);
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.roster-toggle-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onToggleRosterHero(b.dataset.rosterId!);
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.tab-btn[data-hero]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedPartyHeroId = b.dataset.hero!;
        this.selectedSpellDetailId = null;
        this.previewSpellRank = null;
        this.openPartyModal(save, undefined, inCombat);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.unequip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onUnequipItem(hero.id, b.dataset.slot as GearSlot);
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

    if (this.selectedSheetTab === 'forge') {
      this.bindForgeInteractions(save, inCombat);
    } else if (this.selectedSheetTab === 'spells') {
      this.bindSpellBookInteractions(save, hero, inCombat);
    } else {
      this.modalEl.querySelectorAll<HTMLButtonElement>('.salvage-btn').forEach((b) => {
        b.addEventListener('click', () => {
          this.cb.onSalvageItem(Number(b.dataset.idx));
          this.openPartyModal(save, undefined, inCombat);
        });
      });
    }
  }

  private buildSpellDetailHtml(hero: Hero, spellId: string, availPts: number): string {
    const curRank = hero.spellRanks?.[spellId] ?? 1;
    const previewRank =
      this.previewSpellRank && this.previewSpellRank >= 1 && this.previewSpellRank <= MAX_SPELL_RANK
        ? this.previewSpellRank
        : curRank;
    const base = getScaledSpell(spellId, 1);
    const cur = getScaledSpell(spellId, curRank);
    const preview = getScaledSpell(spellId, previewRank);
    if (!base || !cur || !preview) return `<div class="muted">Spell not found.</div>`;

    const { icon } = getSpellVisual(preview.id, preview.element, preview.effects);
    const elMeta = preview.element === 'neutral' ? NEUTRAL_META : ELEMENTS[preview.element];
    const locked = hero.level < preview.unlockLevel;
    const perkLabel = getRank3PerkLabel(base);
    const rangeUp = preview.maxRange > cur.maxRange;
    const cdImproved = preview.cooldown < cur.cooldown;
    const curRange = cur.minRange === cur.maxRange ? `${cur.maxRange}` : `${cur.minRange}–${cur.maxRange}`;
    const prevRange = preview.minRange === preview.maxRange ? `${preview.maxRange}` : `${preview.minRange}–${preview.maxRange}`;
    const rangeDisplay = rangeUp ? `<span class="val-up">${curRange} → ${prevRange}</span>` : prevRange;
    const cdDisplay = cdImproved ? `<span class="val-up">${cur.cooldown} → ${preview.cooldown}t</span>` : `${preview.cooldown}t`;

    const rankTabs = [1, 2, 3]
      .map(
        (r) =>
          `<button type="button" class="rank-tab ${r === previewRank ? 'active' : ''} ${r === curRank ? 'owned' : ''}" data-preview-rank="${r}">${r}</button>`,
      )
      .join('');

    const canUpgrade = !locked && availPts > 0 && curRank < MAX_SPELL_RANK;
    const upgradeLabel = locked
      ? `🔒 Unlocks at Lv. ${preview.unlockLevel}`
      : curRank >= MAX_SPELL_RANK
        ? `Max Rank (${MAX_SPELL_RANK}/${MAX_SPELL_RANK})`
        : `Upgrade to Rank ${curRank + 1} (1 SP)`;

    return `
      <div class="spell-detail-topbar">
        <span class="muted">Preview Rank:</span>
        <div class="rank-tabs">${rankTabs}</div>
      </div>
      <div class="spell-detail-body">
        <div class="spell-detail-head">
          <div class="spell-list-icon lg" style="border-color:${elMeta.color}">${icon}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:16px;">${escapeHtml(preview.name)}</strong>
              <span class="pill" style="padding:1px 7px;font-size:10.5px;border-color:${elMeta.color};color:${elMeta.color}">${elMeta.icon} ${elMeta.name}</span>
              <span class="pill ${curRank === MAX_SPELL_RANK ? 'gold' : ''}" style="padding:1px 7px;font-size:10.5px;">${locked ? `Lv.${preview.unlockLevel}` : `Owned R${curRank}`}</span>
              ${previewRank !== curRank ? `<span class="pill" style="padding:1px 7px;font-size:10.5px;background:#fef3c7;">Viewing R${previewRank}</span>` : ''}
            </div>
            <div class="muted" style="margin-top:2px;">${escapeHtml(preview.description)}</div>
          </div>
          <div class="spell-detail-cost">
            <div><strong>${preview.apCost} AP</strong></div>
            <div class="muted">${rangeDisplay} Rng</div>
          </div>
        </div>

        <div class="craft-section-label">Effects (Rank ${previewRank})</div>
        <div class="effect-table">
          ${buildSpellEffectsRows(preview, cur)}
        </div>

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
            <div class="char-row"><span>Geometry</span><strong>${preview.rangeType === 'star' ? 'Line + Diag' : preview.rangeType === 'linear' ? 'Linear' : preview.rangeType === 'diagonal' ? 'Diagonal' : 'Any'}${preview.rangeModifiable === false ? ' (Fixed)' : ''}</strong></div>
            <div class="char-row"><span>Empty cell</span><span class="${preview.targetKind === 'empty' ? 'chk-yes' : 'chk-no'}">${preview.targetKind === 'empty' ? '✓' : '✗'}</span></div>
            <div class="char-row"><span>R3 Perk</span><strong class="${previewRank >= 3 || curRank >= 3 ? 'ing-ok' : ''}">${escapeHtml(perkLabel)}</strong></div>
          </div>
        </div>
      </div>
      <button type="button" id="btn-upgrade-selected-spell" class="primary forge-submit-btn" ${canUpgrade ? '' : 'disabled'}>
        ${upgradeLabel}
      </button>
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
        const sid = row.dataset.spellSelect!;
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
        const sid = btn.dataset.spellUp!;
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
          ...Object.entries(r.materials).map(([k, req]) => {
            const id = k as MaterialId;
            const have = save.materials[id] ?? 0;
            const ok = have >= (req ?? 0);
            return `<span class="${ok ? 'ing-ok' : 'ing-miss'}">${MATERIALS[id].icon}${have}/${req}</span>`;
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
      ...Object.entries(recipe.materials).map(([k, req]) => {
        const id = k as MaterialId;
        const needed = (req ?? 0) * qty;
        const have = save.materials[id] ?? 0;
        const ok = have >= needed;
        return `
          <div class="ing-slot ${ok ? 'ok' : 'miss'}" title="${escapeAttr(MATERIALS[id].name)}">
            <div class="ing-slot-icon">${MATERIALS[id].icon}</div>
            <div class="ing-slot-name">${escapeHtml(MATERIALS[id].name)}</div>
            <div class="ing-slot-qty ${ok ? 'ing-ok' : 'ing-miss'}">${have}/${needed}</div>
          </div>
        `;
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
          this.selectedRecipeId = btn.dataset.recipe!;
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
              ...Object.entries(recipe.materials).map(([k, req]) => ({
                have: save.materials[k as MaterialId] ?? 0,
                need: (req ?? 0) * this.forgeQty,
              })),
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
      this.forgeRecipeSearch = (e.target as HTMLInputElement).value;
      refreshRecipes();
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-recipe-set')?.addEventListener('change', (e) => {
      this.forgeRecipeSet = (e.target as HTMLSelectElement).value as 'all' | SetId;
      refreshRecipes();
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-recipe-sort')?.addEventListener('change', (e) => {
      this.forgeRecipeSort = (e.target as HTMLSelectElement).value as 'set' | 'name' | 'rarity' | 'gold';
      refreshRecipes();
    });
    this.modalEl.querySelector<HTMLInputElement>('#forge-craftable-only')?.addEventListener('change', (e) => {
      this.forgeCraftableOnly = (e.target as HTMLInputElement).checked;
      refreshRecipes();
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('.mini-tab[data-inv-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.forgeInvTab = btn.dataset.invTab as 'all' | 'gear' | 'resources';
        this.modalEl.querySelectorAll<HTMLButtonElement>('.mini-tab[data-inv-tab]').forEach((x) => {
          x.classList.toggle('active', x.dataset.invTab === this.forgeInvTab);
        });
        refreshInventory();
      });
    });
    this.modalEl.querySelector<HTMLInputElement>('#forge-inv-search')?.addEventListener('input', (e) => {
      this.forgeInvSearch = (e.target as HTMLInputElement).value;
      refreshInventory();
    });
    this.modalEl.querySelector<HTMLSelectElement>('#forge-inv-sort')?.addEventListener('change', (e) => {
      this.forgeInvSort = (e.target as HTMLSelectElement).value as 'rarity' | 'name' | 'slot';
      refreshInventory();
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
      ? `<div class="subcard" style="background:#fff7df;">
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
          const stroke = isNext ? '#d97706' : isCompleted ? '#5a4326' : '#a88f68';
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
          ? `<text x="${x + r * 0.68}" y="${y - r * 0.58}" text-anchor="middle" font-size="13" font-weight="bold" fill="#15803d">✓</text>`
          : '';
        const pulse = isAvailable
          ? `<circle class="node-pulse" cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#f59e0b" stroke-width="3" />`
          : '';
        return `
          <g class="${cls}" data-node="${n.id}">
            ${pulse}
            <circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${isCurrent ? '#2563eb' : '#4a3720'}" stroke-width="${isCurrent ? 3.5 : 2.2}" />
            <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="${n.kind === 'boss' ? 20 : 16}">${icon}</text>
            ${check}
            <text x="${x}" y="${y + r + 13}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#3a2c1a">${escapeHtml(n.title)}</text>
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
              <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#f3e7c9" stroke="#bfa474" stroke-width="2" />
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
        g.addEventListener('click', () => this.cb.onSelectMapNode(g.dataset.node!));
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
  if (kind === 'boss') return '#fde68a';
  if (kind === 'elite') return '#fecaca';
  if (kind === 'campfire') return '#fed7aa';
  if (kind === 'event') return '#e9d5ff';
  return '#fef9c3';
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

function formatAoELabel(aoe: AoEShape): string {
  if (aoe === 'cross1') return 'Cross (1)';
  if (aoe === 'circle1') return 'Circle (1)';
  if (aoe === 'circle2') return 'Circle (2)';
  if (aoe === 'line2') return 'Line (2)';
  if (aoe === 'ring1') return 'Ring (1)';
  if (aoe === 'staff') return 'Staff (3)';
  if (aoe === 'hammer') return 'Hammer (4)';
  if (aoe === 'cone') return 'Cone (4)';
  return 'Single';
}

function formatStatusEffectText(status: string, value: number, element?: ElementId): string {
  if (status === 'poison') {
    const elTxt = element ? `${ELEMENTS[element].icon}${ELEMENTS[element].name} ` : '';
    return `${elTxt}Poison (${value}/t, mitigated by Res%)`;
  }
  if (status === 'vulnerable') return `Vulnerable (+${value}% post-res & collision dmg)`;
  if (status === 'ap_drain') return `-${value} AP (Guile contested)`;
  if (status === 'mp_drain') return `-${value} MP (Guile contested)`;
  if (status === 'taunt') return `Taunted (enemies prioritize caster)`;
  if (status === 'grappled') return `Grappled (0 MP, push-immune)`;
  if (status === 'overclock_explode') return `Explodes after turn (${value} adaptive dmg, Circle 2, friendly fire)`;
  if (status === 'marked') return `Marked (+${value}% crit dmg & enables guaranteed crit)`;
  if (status === 'push_immune') return `Immune to push and pull`;
  if (status === 'spell_parry') return `Next hit received grants +1 Arcane Charge`;
  return `${status} (${value})`;
}

function diffVal(prev: number, cur: number, suffix = ''): string {
  return prev !== cur ? `<span class="val-up">${cur} → ${prev}${suffix}</span>` : `${prev}${suffix}`;
}

function buildSpellEffectsRows(preview: Spell, compare: Spell): string {
  const aoeTag = `<span class="effect-aoe">${formatAoELabel(preview.aoe)}</span>`;
  const rows: string[] = [];

  for (let i = 0; i < preview.effects.length; i++) {
    const e = preview.effects[i];
    const c = compare.effects[i];
    if (e.kind === 'damage') {
      const prevAmt = c?.kind === 'damage' ? c.amount : e.amount;
      const meta = ELEMENTS[e.element];
      rows.push(`<div class="effect-row"><span>${meta.icon} Deals ${diffVal(e.amount, prevAmt)} ${meta.name} dmg (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'heal') {
      const prevAmt = c?.kind === 'heal' ? c.amount : e.amount;
      const elTxt = e.element ? ` (${ELEMENTS[e.element].icon}${ELEMENTS[e.element].name})` : '';
      rows.push(`<div class="effect-row"><span>💚 Heals ${diffVal(e.amount, prevAmt)} HP${elTxt} (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'shield') {
      const prevAmt = c?.kind === 'shield' ? c.amount : e.amount;
      rows.push(`<div class="effect-row"><span>🛡️ +${diffVal(e.amount, prevAmt)} Shield (scales +8%/Lv, ${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'cleanse') {
      rows.push(`<div class="effect-row"><span>✨ Cleanses ${e.count} status (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'push') {
      const prevTiles = c?.kind === 'push' ? c.tiles : e.tiles;
      const diagNote = e.diagonalTiles ? ` / ${e.diagonalTiles} diag` : '';
      const dirNote = e.pushFromCenter ? ' outward from center' : '';
      rows.push(`<div class="effect-row"><span>💨 Pushes ${diffVal(e.tiles, prevTiles, ' tile(s)')}${diagNote}${dirNote} (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'self_push') {
      const diagNote = e.diagonalTiles ? ` / ${e.diagonalTiles} diag` : '';
      rows.push(`<div class="effect-row"><span>↩️ Pushes caster back ${e.tiles} tile(s)${diagNote}</span>${aoeTag}</div>`);
    } else if (e.kind === 'pull') {
      const prevTiles = c?.kind === 'pull' ? c.tiles : e.tiles;
      rows.push(`<div class="effect-row"><span>🪝 Pulls ${diffVal(e.tiles, prevTiles, ' tile(s)')} toward caster (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'charge') {
      const prevDmg = c?.kind === 'charge' ? c.damageAmount : e.damageAmount;
      const meta = ELEMENTS[e.element];
      const shNote = e.shieldAmount ? ` + ${e.shieldAmount} Shield` : '';
      rows.push(`<div class="effect-row"><span>${meta.icon} Charges to target, deals ${diffVal(e.damageAmount, prevDmg)} ${meta.name} dmg${shNote}</span>${aoeTag}</div>`);
    } else if (e.kind === 'swap') {
      rows.push(`<div class="effect-row"><span>🔄 Swaps positions with target (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'jump_behind') {
      rows.push(`<div class="effect-row"><span>🤼 Jumps behind target &amp; grapples both (${e.grappleDuration}t, 0 MP, caster ½ AP)</span>${aoeTag}</div>`);
    } else if (e.kind === 'summon') {
      const prevHp = c?.kind === 'summon' ? c.maxHp : e.maxHp;
      rows.push(`<div class="effect-row"><span>🤖 Summons ${escapeHtml(e.name)} (${diffVal(e.maxHp, prevHp, ' HP')}, adaptive element, max ${e.maxActive})</span>${aoeTag}</div>`);
    } else if (e.kind === 'buff') {
      const prevAmt = c?.kind === 'buff' ? c.amount : e.amount;
      const prevDur = c?.kind === 'buff' ? c.duration : e.duration;
      const label = buffLabel(e.stat, prevAmt);
      rows.push(`<div class="effect-row"><span>${e.amount < 0 ? '🔻' : '⚡'} ${escapeHtml(label)} for ${diffVal(e.duration, prevDur, 't')} (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'status') {
      const prevDur = c?.kind === 'status' ? c.duration : e.duration;
      rows.push(`<div class="effect-row"><span>🎯 Inflicts ${formatStatusEffectText(e.status, e.value, e.element)} for ${diffVal(e.duration, prevDur, 't')} (${e.target})</span>${aoeTag}</div>`);
    } else if (e.kind === 'teleport') {
      rows.push(`<div class="effect-row"><span>🦘 Teleports caster to target empty cell</span>${aoeTag}</div>`);
    } else if (e.kind === 'place_zone') {
      const triggerAoeLabel = e.triggerAoe ? formatAoELabel(e.triggerAoe) : formatAoELabel(preview.aoe);
      const trigTag = `<span class="effect-aoe">${triggerAoeLabel}</span>`;
      const icon = e.zoneKind === 'trap' ? '🪤' : e.zoneKind === 'puddle' ? '🧪' : '💠';
      const triggerWhen = e.zoneKind === 'trap' ? 'on step' : e.zoneKind === 'puddle' ? 'on enter / turn start' : 'turn start';
      const ffNote = e.zoneKind === 'puddle' ? 'dual-effect' : 'friendly fire';
      rows.push(`<div class="effect-row"><span>${icon} Places ${escapeHtml(e.name)} (${e.duration}t, ${triggerWhen}, ${ffNote})</span>${aoeTag}</div>`);
      for (let zi = 0; zi < e.effects.length; zi++) {
        const ze = e.effects[zi];
        const cz = c?.kind === 'place_zone' ? c.effects[zi] : undefined;
        let sub = '';
        if (ze.kind === 'damage') sub = `${ELEMENTS[ze.element].icon} Deals ${diffVal(ze.amount, cz?.kind === 'damage' ? cz.amount : ze.amount)} ${ELEMENTS[ze.element].name} dmg`;
        else if (ze.kind === 'heal') sub = `💚 Heals ${diffVal(ze.amount, cz?.kind === 'heal' ? cz.amount : ze.amount)} HP`;
        else if (ze.kind === 'shield') sub = `🛡️ +${diffVal(ze.amount, cz?.kind === 'shield' ? cz.amount : ze.amount)} Shield`;
        else if (ze.kind === 'push') sub = `💨 Pushes back ${diffVal(ze.tiles, cz?.kind === 'push' ? cz.tiles : ze.tiles, ' tile(s)')}`;
        else if (ze.kind === 'pull') sub = `🪝 Pulls ${diffVal(ze.tiles, cz?.kind === 'pull' ? cz.tiles : ze.tiles, ' tile(s)')}`;
        else if (ze.kind === 'buff') sub = `⚡ ${escapeHtml(buffLabel(ze.stat, ze.amount))} for ${diffVal(ze.duration, cz?.kind === 'buff' ? cz.duration : ze.duration, 't')}`;
        else if (ze.kind === 'cleanse') sub = `✨ Cleanses ${ze.count} debuff(s)`;
        else if (ze.kind === 'status') sub = `🎯 Inflicts ${formatStatusEffectText(ze.status, ze.value, ze.element)} for ${diffVal(ze.duration, cz?.kind === 'status' ? cz.duration : ze.duration, 't')}`;
        rows.push(`<div class="effect-row sub-effect"><span>↳ ${sub}</span>${trigTag}</div>`);
      }
    }
  }

  return rows.join('');
}

function formatZoneSubEffect(ze: NonNullable<Extract<Spell['effects'][number], { kind: 'place_zone' }>['effects']>[number]): string {
  if (ze.kind === 'damage') return `${ELEMENTS[ze.element].icon} ${ze.amount} ${ELEMENTS[ze.element].name} dmg`;
  if (ze.kind === 'heal') return `💚 +${ze.amount} HP`;
  if (ze.kind === 'shield') return `🛡️ +${ze.amount} Shield`;
  if (ze.kind === 'push') return `💨 Push ${ze.tiles}`;
  if (ze.kind === 'pull') return `🪝 Pull ${ze.tiles}`;
  if (ze.kind === 'cleanse') return `✨ Cleanse ${ze.count}`;
  if (ze.kind === 'buff') return `⚡ ${escapeHtml(buffLabel(ze.stat, ze.amount))} (${ze.duration}t)`;
  return `🎯 ${formatStatusEffectText(ze.status, ze.value, ze.element)} (${ze.duration}t)`;
}

function buildDofusSpellTooltip(
  s: Spell,
  rank: number,
  hotkey: string,
  caster: CombatUnit,
  iconSvg: string,
  accent: string,
): string {
  const maxR = s.maxRange + (s.maxRange > 1 && s.rangeModifiable !== false ? caster.rangeBonus : 0);
  const rangeStr = s.minRange === s.maxRange ? `${s.maxRange}` : `${s.minRange} - ${maxR}`;
  const modLabel = s.maxRange > 1 && s.rangeModifiable !== false ? ' (modifiable)' : '';
  const typeLabel = s.rangeType !== 'any' ? ` • ${s.rangeType}` : '';
  const losLabel = s.requiresLoS ? '<span class="dc-los ok">👁</span>' : '<span class="dc-los no">No LoS</span>';
  const critChance = getEffectiveCritChance(caster);
  const critMult = getEffectiveCritMult(caster) + (s.critBonusMult ?? 0);
  const hasGuarCrit = Boolean(s.guaranteedCritIf && s.guaranteedCritIf.length > 0);
  const critExtra = hasGuarCrit ? ' <span class="crit-inline">(auto*)</span>' : '';

  const effRows: string[] = [];
  for (const e of s.effects) {
    if (e.kind === 'damage') {
      const meta = ELEMENTS[e.element];
      const critDmg = Math.round(e.amount * critMult);
      const tauntNote = e.bonusDmgIfTaunted ? ` <span class="dc-dim">(+${e.bonusDmgIfTaunted} vs Taunt)</span>` : '';
      effRows.push(`<div class="dc-eff-row">${meta.icon} <strong>${e.amount}</strong> ${meta.name} dmg${tauntNote} <span class="crit-inline">(Crit ${critDmg})</span></div>`);
    } else if (e.kind === 'heal') {
      const ico = e.element ? ELEMENTS[e.element].icon : '💚';
      effRows.push(`<div class="dc-eff-row">${ico} <strong>+${e.amount}</strong> HP <span class="dc-dim">(${e.target})</span></div>`);
    } else if (e.kind === 'shield') {
      const perCh = e.bonusPerCharge ? ` +${e.bonusPerCharge}/Charge` : '';
      const perMiss = e.bonusPerMissingHpPct ? ` (up to +${e.bonusPerMissingHpPct} low HP)` : '';
      effRows.push(`<div class="dc-eff-row">🛡️ <strong>+${e.amount}</strong> Shield${perCh}${perMiss} <span class="dc-dim">(${e.target})</span></div>`);
    } else if (e.kind === 'activate_aura') {
      const label =
        e.auraKind === 'protection'
          ? `Protection: allies taken -${e.value}% dmg`
          : e.auraKind === 'dread'
            ? `Dread: foes dealt -${e.value}% dmg`
            : `Sanctuary: allies +${e.value} HP/turn`;
      effRows.push(`<div class="dc-eff-row">✨ <strong>${label}</strong> (r${e.radius}, ${e.duration}t)</div>`);
    } else if (e.kind === 'cleanse') {
      effRows.push(`<div class="dc-eff-row">✨ Cleanse <strong>${e.count}</strong> <span class="dc-dim">(${e.target})</span></div>`);
    } else if (e.kind === 'push') {
      effRows.push(`<div class="dc-eff-row">💨 Push <strong>${e.tiles}</strong> tile(s)${e.pushFromCenter ? ' outward' : ''}</div>`);
    } else if (e.kind === 'self_push') {
      effRows.push(`<div class="dc-eff-row">↩️ Push self back <strong>${e.tiles}</strong> tile(s)</div>`);
    } else if (e.kind === 'pull') {
      effRows.push(`<div class="dc-eff-row">🪝 Pull <strong>${e.tiles}</strong> tile(s)${e.pullToCenter ? ' to center' : ''}</div>`);
    } else if (e.kind === 'charge') {
      const meta = ELEMENTS[e.element];
      const critDmg = Math.round(e.damageAmount * critMult);
      effRows.push(`<div class="dc-eff-row">${meta.icon} Charge <strong>${e.damageAmount}</strong> ${meta.name} dmg <span class="crit-inline">(Crit ${critDmg})</span>${e.shieldAmount ? ` +${e.shieldAmount}🛡` : ''}</div>`);
    } else if (e.kind === 'swap') {
      effRows.push(`<div class="dc-eff-row">🔄 Swap positions <span class="dc-dim">(${e.target})</span></div>`);
    } else if (e.kind === 'jump_behind') {
      effRows.push(`<div class="dc-eff-row">🤼 Jump behind${e.grappleDuration ? ` &amp; Grapple (${e.grappleDuration}t)` : ''}</div>`);
    } else if (e.kind === 'teleport') {
      effRows.push(`<div class="dc-eff-row">🦘 Teleport to empty cell</div>`);
    } else if (e.kind === 'invisibility') {
      effRows.push(`<div class="dc-eff-row">👻 Invisibility <strong>${e.duration}t</strong></div>`);
    } else if (e.kind === 'carry') {
      effRows.push(`<div class="dc-eff-row">🤲 Carry adjacent unit</div>`);
    } else if (e.kind === 'throw') {
      effRows.push(`<div class="dc-eff-row">🚀 Throw carried unit (rng ${e.range})</div>`);
    } else if (e.kind === 'arcane_charge') {
      const lbl = e.fillToMax ? 'Fill to 5' : e.perTwoTargets ? '+1/2 targets' : `+${e.delta}`;
      effRows.push(`<div class="dc-eff-row">✨ Arcane Charge <strong>${lbl}</strong></div>`);
    } else if (e.kind === 'summon') {
      effRows.push(`<div class="dc-eff-row">🤖 Summon ${escapeHtml(e.name)} (${e.maxHp} HP)</div>`);
    } else if (e.kind === 'buff') {
      effRows.push(`<div class="dc-eff-row">${e.amount < 0 ? '🔻' : '⚡'} <strong>${escapeHtml(buffLabel(e.stat, e.amount))}</strong> - ${e.duration}t <span class="dc-dim">(${e.target})</span></div>`);
    } else if (e.kind === 'status') {
      effRows.push(`<div class="dc-eff-row">🎯 ${formatStatusEffectText(e.status, e.value, e.element)} - ${e.duration}t</div>`);
    } else if (e.kind === 'place_zone') {
      const ico = e.zoneKind === 'trap' ? '🪤' : e.zoneKind === 'puddle' ? '🧪' : '💠';
      effRows.push(`<div class="dc-eff-row">${ico} ${escapeHtml(e.name)} (${e.duration}t)</div>`);
      if (e.allyEffects?.length) effRows.push(`<div class="dc-eff-row sub">↳ Allies: ${e.allyEffects.map(formatZoneSubEffect).join(', ')}</div>`);
      if (e.enemyEffects?.length) effRows.push(`<div class="dc-eff-row sub">↳ Foes: ${e.enemyEffects.map(formatZoneSubEffect).join(', ')}</div>`);
      if (e.effects.length > 0) effRows.push(`<div class="dc-eff-row sub">↳ ${e.effects.map(formatZoneSubEffect).join(', ')}</div>`);
    } else if (e.kind === 'detonate_trap') {
      effRows.push(`<div class="dc-eff-row">💣 Detonate friendly trap</div>`);
    } else if (e.kind === 'tick_poisons') {
      effRows.push(`<div class="dc-eff-row">☠️ Trigger all poisons immediately</div>`);
    } else if (e.kind === 'spread_poisons') {
      effRows.push(`<div class="dc-eff-row">☠️ Spread poisons (${e.radius} tiles)</div>`);
    } else if (e.kind === 'trigger_puddle') {
      effRows.push(`<div class="dc-eff-row">🧪 Force-trigger puddle tick</div>`);
    } else if (e.kind === 'expand_puddles') {
      effRows.push(`<div class="dc-eff-row">🧪 Expand touched puddles +1t</div>`);
    } else if (e.kind === 'ignite_puddles') {
      effRows.push(`<div class="dc-eff-row">🔥 Ignite puddles (+${e.bonusDmg} dmg)</div>`);
    } else if (e.kind === 'all_reactions') {
      effRows.push(`<div class="dc-eff-row">⚗️ Trigger all 3 reactions</div>`);
    } else if (e.kind === 'push_to_puddle') {
      effRows.push(`<div class="dc-eff-row">💨 Pull foes toward nearest puddle</div>`);
    }
  }

  const tags: string[] = [];
  if (s.breaksInvisibility === false) tags.push('<span class="dc-tag stealth">Stealth-safe</span>');
  if (s.chargeConsume) tags.push(`<span class="dc-tag charge">Uses up to ${s.chargeConsume} Charge</span>`);
  if (s.selfHpCostPct) tags.push(`<span class="dc-tag" style="color:#fca5a5;border-color:#dc2626;">-${s.selfHpCostPct}% HP</span>`);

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
      <div class="dc-desc">${escapeHtml(s.description)}${tags.length > 0 ? `<div class="dc-tags">${tags.join('')}</div>` : ''}</div>
      <div class="dc-sec-label">EFFECTS</div>
      <div class="dc-effects">${effRows.join('')}</div>
      <div class="dc-foot">Drag to reorder in spell bar</div>
    </div>
  `;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
