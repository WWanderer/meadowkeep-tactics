import { getShopItems, rarityColor } from '../data/items.ts';
import { SPELLS } from '../data/spells.ts';
import { getActiveUnit } from '../engine/combat.ts';
import { getEffectiveStats, xpForNextLevel } from '../engine/progression.ts';
import { drawUnitPortrait } from '../render/sprites.ts';
import type { Blessing, CombatState, GearItem, GearSlot, Hero, HubMap, HubNpc, SaveState } from '../types.ts';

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
  onEnterDungeon: () => void;
  onSelectSpell: (spellId: string | null) => void;
  onHoverTimelineUnit: (unitId: string | null) => void;
  onReadyCombat: () => void;
  onEndTurn: () => void;
  onRetreatDungeon: () => void;
  onCloseModal: () => void;
  onAcceptQuest: (questId: string) => void;
  onTurnInQuest: (questId: string) => void;
  onBuyItem: (item: GearItem) => void;
  onSellItem: (inventoryIdx: number) => void;
  onEquipItem: (heroId: string, inventoryIdx: number) => void;
  onUnequipItem: (heroId: string, slot: GearSlot) => void;
  onPickBlessing: (blessing: Blessing) => void;
  onReturnToHub: () => void;
  onNextRoom: () => void;
  onRestartDungeon: () => void;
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
  private selectedPartyHeroId: string | null = null;
  private cb: HudCallbacks;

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
  ): void {
    const locationText =
      mode === 'hub'
        ? `📍 ${hubMap.name}`
        : `🏰 Room ${combat!.roomIndex + 1}/${combat!.totalRooms}: ${combat!.roomName}`;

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

    this.topEl.innerHTML = `
      <div class="top-group">
        <span class="pill">${escapeHtml(locationText)}</span>
        <span class="pill gold">🪙 ${save.gold}</span>
        ${blessingHtml}
      </div>
      <div class="top-group">
        <div class="zoom-pill" title="Mouse wheel to zoom, right-drag to pan">
          <button id="btn-zoom-out">−</button>
          <button id="btn-zoom-reset">${Math.round(zoom * 100)}%</button>
          <button id="btn-zoom-in">+</button>
        </div>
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
    this.topEl.querySelector('#btn-party')?.addEventListener('click', () => this.cb.onOpenParty());
    this.topEl.querySelector('#btn-quests')?.addEventListener('click', () => this.cb.onOpenQuests());
    this.topEl.querySelector('#btn-audio')?.addEventListener('click', () => {
      this.audioOpen = !this.audioOpen;
      this.renderTop(mode, save, hubMap, combat, blessings, zoom);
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

  public renderCombatLog(entries: { text: string; kind: string }[] | null): void {
    let el = document.getElementById('combat-log-el');
    if (!entries) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'combat-log-el';
      el.className = 'combat-log';
      document.getElementById('app')?.appendChild(el);
    }
    el.classList.toggle('collapsed', this.logCollapsed);
    const body = entries.length
      ? entries.map((e) => `<div class="log-${e.kind}">${escapeHtml(e.text)}</div>`).join('')
      : `<div class="log-info">Battle log ready.</div>`;
    el.innerHTML = `
      <div class="combat-log-head" id="combat-log-toggle">
        <span>Combat Log</span>
        <span>${this.logCollapsed ? '▸' : '▾'}</span>
      </div>
      <div class="combat-log-body">${body}</div>
    `;
    el.querySelector('#combat-log-toggle')?.addEventListener('click', () => {
      this.logCollapsed = !this.logCollapsed;
      this.renderCombatLog(entries);
    });
  }

  public setInspectUnit(info: string | null): void {
    let el = document.getElementById('unit-inspect-pill');
    if (!info) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'unit-inspect-pill';
      el.className = 'inspect-pill';
      document.getElementById('app')?.appendChild(el);
    }
    el.innerHTML = info;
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

    // Timeline chips
    const timelineHtml = combat.turnOrder
      .map((id, idx) => {
        const u = combat.units.find((x) => x.id === id);
        if (!u || !u.alive) return '';
        const cls = ['tl-unit', u.team === 'enemy' ? 'enemy' : '', idx === combat.activeIndex ? 'active' : ''].join(' ');
        const initial = u.name.charAt(0).toUpperCase();
        const textCol = isLightColor(u.color) ? '#2c2419' : '#ffffff';
        return `<div class="${cls}" data-unit-id="${u.id}" style="background:${u.color};color:${textCol}" title="${escapeAttr(u.name)} (${u.hp}/${u.maxHp} HP)">${initial}</div>`;
      })
      .join('');

    const spellsHtml =
      active && active.team === 'player'
        ? active.spellIds
            .map((sid, idx) => {
              const s = SPELLS[sid];
              if (!s) return '';
              const cd = active.cooldowns[sid] ?? 0;
              const casts = active.castsThisTurn[sid] ?? 0;
              const disabled = !isPlayerTurn || active.ap < s.apCost || cd > 0 || casts >= s.maxCastsPerTurn;
              const sel = selectedSpellId === sid ? 'selected' : '';
              const rangeStr = s.minRange === s.maxRange ? `${s.maxRange}` : `${s.minRange}-${s.maxRange + (s.maxRange > 1 ? active.rangeBonus : 0)}`;
              const hasPushPull = s.effects.some((e) => e.kind === 'push' || e.kind === 'pull');
              const pushNote = hasPushPull ? `<br/><span class="muted">Collision: 12 × remaining tiles dmg</span>` : '';
              const { icon, accent } = getSpellVisual(s.id, s.effects);
              const aoeGlyph = s.aoe === 'cross1' ? '✦' : s.aoe === 'ring1' || s.aoe === 'circle1' ? '◎' : s.aoe === 'line2' ? '━' : '';
              const overlayText = cd > 0 ? `CD ${cd}` : casts >= s.maxCastsPerTurn ? 'MAX' : active.ap < s.apCost ? `${s.apCost}AP` : '';
              return `
                <button class="spell-slot ${sel}" data-spell="${sid}" style="--spell-accent:${accent}" ${disabled ? 'disabled' : ''}>
                  <span class="hotkey">${idx + 1}</span>
                  <span class="ap-tag">${s.apCost}</span>
                  <span class="spell-icon">${icon}</span>
                  ${aoeGlyph ? `<span class="aoe-glyph">${aoeGlyph}</span>` : ''}
                  ${overlayText ? `<div class="cd-overlay">${overlayText}</div>` : ''}
                  <div class="spell-tooltip">
                    <strong>${escapeHtml(s.name)}</strong> (${s.apCost} AP)<br/>
                    ${escapeHtml(s.description)}<br/>
                    <span class="muted">Range ${rangeStr} • ${s.rangeType} • ${s.requiresLoS ? 'Needs LoS' : 'No LoS'}${s.aoe !== 'single' ? ` • ${s.aoe.toUpperCase()}` : ''}${s.cooldown > 0 ? ` • CD ${s.cooldown}` : ''}</span>${pushNote}
                  </div>
                </button>
              `;
            })
            .join('')
        : `<div class="muted" style="padding: 16px;">${isEnemyActing ? 'Enemy taking turn...' : 'Waiting...'}</div>`;

    this.bottomEl.innerHTML = `
      <div class="combat-bar">
        <div class="dock-card active-hero">
          <canvas class="hero-portrait" id="active-unit-portrait" width="48" height="48"></canvas>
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
              <span class="res-chip ap">⚡ ${active?.ap ?? 0} AP</span>
              <span class="res-chip mp">🥾 ${active?.mp ?? 0} MP</span>
            </div>
          </div>
        </div>

        <div class="dock-card spell-dock">${spellsHtml}</div>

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

    this.bottomEl.querySelectorAll<HTMLButtonElement>('.spell-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.spell!;
        this.cb.onSelectSpell(selectedSpellId === sid ? null : sid);
      });
    });

    this.bottomEl.querySelector('#btn-end-turn')?.addEventListener('click', () => this.cb.onEndTurn());
    this.bottomEl.querySelectorAll<HTMLElement>('.tl-unit').forEach((el) => {
      el.addEventListener('mouseenter', () => this.cb.onHoverTimelineUnit(el.dataset.unitId ?? null));
      el.addEventListener('mouseleave', () => this.cb.onHoverTimelineUnit(null));
    });
  }

  public closeModal(): void {
    this.modalEl.classList.add('hidden');
    this.modalEl.innerHTML = '';
  }

  public openNpcModal(npc: HubNpc, save: SaveState): void {
    if (npc.role === 'anvil') {
      this.openPartyModal(save);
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
    // Warden
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card" style="max-width:520px;">
        <div class="modal-header">
          <h2>🛡️ ${escapeHtml(npc.name)}</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          <p>${escapeHtml(npc.greeting)}</p>
          <div class="subcard">
            <strong>Woolling Hollow</strong>
            <p class="muted">5 rooms • 4 tactical skirmishes + Royal Gobking Boss. Draft 1 of 3 run-only blessings after every room. Keep all XP, gold, and gear!</p>
          </div>
        </div>
        <div class="modal-footer">
          <button id="m-close-2">Later</button>
          <button id="m-enter" class="primary">Enter Dungeon</button>
        </div>
      </div>
    `;
    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-enter')?.addEventListener('click', () => this.cb.onEnterDungeon());
  }

  public openShopModal(npc: HubNpc, save: SaveState): void {
    const shopItems = getShopItems();
    const buyRows = shopItems
      .map(
        (item, i) => `
        <div class="item-row">
          <div>
            <strong class="rarity-${item.rarity}">${escapeHtml(item.name)}</strong>
            <div class="muted">${item.slot.toUpperCase()} • ${formatStats(item.stats)}</div>
          </div>
          <button class="buy-btn primary" data-idx="${i}" ${save.gold < item.price ? 'disabled' : ''}>Buy ${item.price}g</button>
        </div>
      `,
      )
      .join('');

    const sellRows = save.inventory.length
      ? save.inventory
          .map(
            (item, i) => `
            <div class="item-row">
              <div>
                <strong class="rarity-${item.rarity}">${escapeHtml(item.name)}</strong>
                <div class="muted">${item.slot.toUpperCase()} • ${formatStats(item.stats)}</div>
              </div>
              <button class="sell-btn" data-idx="${i}">Sell ${Math.max(5, Math.floor(item.price * 0.5))}g</button>
            </div>
          `,
          )
          .join('')
      : `<div class="muted">Your pack is empty.</div>`;

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h2>🪙 ${escapeHtml(npc.name)}'s Shop — ${save.gold} Gold</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          <p class="muted">${escapeHtml(npc.greeting)}</p>
          <div class="grid-2">
            <div><h3>For Sale</h3><div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">${buyRows}</div></div>
            <div><h3>Your Pack (Sell 50%)</h3><div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">${sellRows}</div></div>
          </div>
        </div>
        <div class="modal-footer"><button id="m-close-2">Done</button></div>
      </div>
    `;

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.buy-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const item = shopItems[Number(b.dataset.idx)];
        this.cb.onBuyItem(item);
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

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card" style="max-width:640px;">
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
    `;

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

  public openPartyModal(save: SaveState): void {
    const hero: Hero =
      save.party.find((h) => h.id === this.selectedPartyHeroId) ?? save.party[0];
    this.selectedPartyHeroId = hero.id;
    const stats = getEffectiveStats(hero);

    const tabs = save.party
      .map(
        (h) => `<button class="tab-btn ${h.id === hero.id ? 'active' : ''}" data-hero="${h.id}">${escapeHtml(h.name)} (${h.classId})</button>`,
      )
      .join('');

    const equippedHtml = SLOTS.map((slot) => {
      const item = hero.equipment[slot];
      if (!item) {
        return `<div class="item-row"><span class="muted">${slot.toUpperCase()}: Empty</span></div>`;
      }
      return `
        <div class="item-row">
          <div>
            <strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong>
            <div class="muted">${slot.toUpperCase()} • ${formatStats(item.stats)}</div>
          </div>
          <button class="unequip-btn" data-slot="${slot}">Unequip</button>
        </div>
      `;
    }).join('');

    const invHtml = save.inventory.length
      ? save.inventory
          .map(
            (item, i) => `
            <div class="item-row">
              <div>
                <strong style="color:${rarityColor(item.rarity)}">${escapeHtml(item.name)}</strong>
                <div class="muted">${item.slot.toUpperCase()} • ${formatStats(item.stats)}</div>
              </div>
              <button class="equip-btn primary" data-idx="${i}">Equip</button>
            </div>
          `,
          )
          .join('')
      : `<div class="muted">No spare gear in pack.</div>`;

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h2>🛡️ Party & Equipment</h2>
          <button id="m-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="tabs">${tabs}</div>
          <div class="grid-2">
            <div class="subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${escapeHtml(hero.name)} — Lv.${hero.level} ${hero.classId}</strong>
                <span class="muted">XP ${hero.xp}/${xpForNextLevel(hero.level)}</span>
              </div>
              <div class="stat-grid">
                <div>❤️ HP: <strong>${stats.maxHp}</strong></div>
                <div>⚡ AP: <strong>${stats.ap}</strong></div>
                <div>🥾 MP: <strong>${stats.mp}</strong></div>
                <div>⏱ Init: <strong>${stats.initiative}</strong></div>
                <div>⚔️ Phys: <strong>${stats.physical}</strong></div>
                <div>✨ Mag: <strong>${stats.magical}</strong></div>
                <div>🛡️ Armor: <strong>${stats.armor}</strong></div>
              </div>
              <h4 style="margin-top:6px;">Equipped</h4>
              ${equippedHtml}
            </div>
            <div class="subcard">
              <h4>Shared Inventory</h4>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:300px;overflow-y:auto;">${invHtml}</div>
            </div>
          </div>
        </div>
        <div class="modal-footer"><button id="m-close-2">Close</button></div>
      </div>
    `;

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelector('#m-close-2')?.addEventListener('click', () => this.cb.onCloseModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedPartyHeroId = b.dataset.hero!;
        this.openPartyModal(save);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.unequip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onUnequipItem(hero.id, b.dataset.slot as GearSlot);
        this.openPartyModal(save);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('.equip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onEquipItem(hero.id, Number(b.dataset.idx));
        this.openPartyModal(save);
      });
    });
  }

  public openBlessingDraft(
    roomNumber: number,
    totalRooms: number,
    choices: Blessing[],
    gold: number,
    xp: number,
    loot: GearItem | null,
    levelUps: string[],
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

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h2>✨ Room ${roomNumber}/${totalRooms} Cleared! Choose a Blessing</h2>
        </div>
        <div class="modal-body">
          <div class="subcard" style="background:#fff7df;">
            <strong>Rewards Earned:</strong> 🪙 +${gold} Gold • +${xp} XP to all heroes
            ${loot ? `• Loot: <strong class="rarity-${loot.rarity}">${escapeHtml(loot.name)}</strong> (${loot.slot})` : ''}
            ${levelUps.length ? `<br/><strong>Level Up!</strong> ${escapeHtml(levelUps.join(', '))}` : ''}
          </div>
          <div class="grid-3">${cards}</div>
        </div>
      </div>
    `;

    this.modalEl.querySelectorAll<HTMLElement>('.bl-card').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.idx);
        this.cb.onPickBlessing(choices[idx]);
      });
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
  ): void {
    const lootHtml = lootList.length
      ? lootList.map((i) => `<span class="rarity-${i.rarity}"><strong>${escapeHtml(i.name)}</strong></span>`).join(', ')
      : 'None';

    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card" style="max-width:560px;">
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
          </div>
        </div>
        <div class="modal-footer">
          <button id="m-hub">Return to Town</button>
          <button id="m-retry" class="primary">Run Again</button>
        </div>
      </div>
    `;
    this.modalEl.querySelector('#m-hub')?.addEventListener('click', () => this.cb.onReturnToHub());
    this.modalEl.querySelector('#m-retry')?.addEventListener('click', () => this.cb.onRestartDungeon());
  }
}

function getSpellVisual(
  spellId: string,
  effects: { kind: string; damageType?: string }[],
): { icon: string; accent: string } {
  if (effects.some((e) => e.kind === 'teleport')) return { icon: '🦘', accent: '#8e44ad' };
  if (effects.some((e) => e.kind === 'push' || e.kind === 'pull')) return { icon: '💨', accent: '#d97706' };
  if (effects.some((e) => e.kind === 'heal')) return { icon: '💚', accent: '#16a34a' };
  if (effects.some((e) => e.kind === 'shield')) return { icon: '🛡️', accent: '#0284c7' };
  if (effects.some((e) => e.kind === 'buff')) return { icon: '⚡', accent: '#7c3aed' };
  if (spellId.includes('archer')) return { icon: '🏹', accent: '#ea580c' };
  if (effects.some((e) => e.kind === 'damage' && e.damageType === 'magical')) {
    return { icon: '✨', accent: '#2563eb' };
  }
  return { icon: '⚔️', accent: '#ea580c' };
}

function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function formatStats(stats: Partial<Record<string, number>>): string {
  return Object.entries(stats)
    .filter(([, v]) => typeof v === 'number' && v !== 0)
    .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
    .join(', ');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
