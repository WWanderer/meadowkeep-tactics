# Combat Log & Entity Hover Card — Design Document

## Purpose & Source Ideas

Improve tactical readability during combat by making the combat log interactive and turning the entity hover card's active effects into scannable, spell-attributed rows.

Source ideas:
- `docs/ideas/analyzed/combat-log.md`:
  - Make spell casts in the combat log hoverable to show where on the map they were cast and their zone of action.
  - Append effect durations (e.g. `(2t)`, `(1t)`) in the combat log whenever buffs, debuffs, statuses, or timed shields are applied.
- `docs/ideas/analyzed/entity-hover-popup.md`:
  - Every active effect (buff, debuff, status, timed shield, aura) shows the icon of the spell that applied it.
  - Show remaining turns (`2t`, `1t`, etc.) on every timed effect.
  - Group multi-effect buffs from the same spell when they share duration (e.g., `Ironclad Strike` shows `+4% All Res` and `+5 Base Dmg` together under one row with stack count).
  - Replace flat text chips with structured rows: `[Spell Icon] [Effect summary] [×Stacks] [Nt]`.
- Follow-up design request:
  - Allow pinning entity hover cards (unlimited simultaneously) so they stay open after mouseleave, dragging them anywhere on screen, and closing them manually.

---

## Feature 1: Combat Log Improvements

### 1A. Hoverable Casts & Zone Triggers (Map Preview)

#### Data model (`src/types.ts`)

Add `CombatLogCastPreview` and attach it optionally to `CombatLogGroup`:

```ts
export interface CombatLogCastPreview {
  casterPos?: GridPos;
  targetPos: GridPos;
  area: GridPos[];
  color: string;
  spellId?: string;
  kind: 'cast' | 'trigger';
}
```

- Extend `CombatLogGroup` with `castPreview?: CombatLogCastPreview`.
- Extend `CombatEvent` (`type: 'zone_trigger'`) with `area?: GridPos[]` so trap, glyph, and puddle triggers record their affected tiles (populated from the triggered zone's `cells` / `triggerAoe` footprint in `src/engine/combat.ts`).

#### Log recording (`src/engine/combat.ts`)

- Update `pushLogGroup` to accept an optional `castPreview?: CombatLogCastPreview`.
- In `appendEventsToLogGroups`:
  - For `ev.type === 'spell'`: attach `castPreview: { casterPos: ev.from, targetPos: ev.to, area: ev.area, color, spellId: ev.spellId, kind: 'cast' }`.
  - For `ev.type === 'zone_trigger'`: attach `castPreview: { targetPos: ev.pos, area: ev.area ?? [ev.pos], color: ev.zoneKind === 'trap' ? '#ea580c' : '#0284c7', kind: 'trigger' }`.

#### HUD interaction (`src/ui/hud.ts`, `src/main.ts`, `src/styles.css`)

- Cast and trigger `.log-group-head` elements with `castPreview` receive a `.has-preview` class (pointer cursor, subtle hover highlight, small target/reticle cue).
- `hud.ts` exposes `onLogPreviewHover?: (preview: CombatLogCastPreview | null) => void`:
  - Called with `g.castPreview` on `mouseenter` of `.log-group-head.has-preview`.
  - Called with `null` on `mouseleave`, when the log collapses, when the log unmounts, or when combat ends.
- `main.ts` stores `hoveredLogPreview: CombatLogCastPreview | null` and passes it through `RenderContextData.logCastPreview`.

#### Map overlay (`src/render/renderTypes.ts`, `src/render/pixiOverlays.ts`)

- Add `logCastPreview?: CombatLogCastPreview | null` to `RenderContextData`.
- When `logCastPreview` is active, **temporarily override** the active spell's range/AoE preview (`rangeCells` / `hoverAoE` / `spellPreviews`) until `mouseleave`.
- Draw order for the preview:
  1. **AoE zone cells** (`area`): filled and stroked isometric diamond in `preview.color`.
  2. **Target tile** (`targetPos`): brighter distinct border/inner diamond so the cast center stands out from the rest of the AoE.
  3. **Caster origin tile** (`casterPos`, when present and distinct from `targetPos`): subtle origin diamond plus a translucent connecting line from `casterPos` to `targetPos`.

### 1B. Effect Durations in Combat Log

#### Data model (`src/types.ts`)

- Add `duration?: number` to `CombatEvent` variants `shield`, `buff`, and `status`.

#### Emission (`src/engine/combat.ts`)

- Populate `duration` on every timed effect event:
  - Timed shields (`addShieldToUnit` when `duration > 0`).
  - Timed buffs and debuffs (`pushUnitBuff` callers, zone buffs, hazard buffs, stat steals, aura activations).
  - Timed statuses (`applyStatus` callers, zone statuses, hazard statuses, leash/link/grapple/taunt/mark/vulnerable).
- Omit `duration` on instant or permanent effects (`Cleansed`, `Revealed!`, `+1 AP` refund, instant AP/MP drain, permanent shields, passive auras).

#### Formatting (`src/engine/combat.ts` -> `formatSimpleLogLine`)

- Append ` (${ev.duration}t)` when `ev.duration !== undefined && ev.duration > 0` and the formatted text does not already end with `t)` (prevents doubling on labels like `Invisible (2t)`).
- Floating map text stays unchanged; durations are combat-log-only.

---

## Feature 2: Entity Hover Card Improvements

### 2A. Source Attribution (`src/types.ts`, `src/engine/combat.ts`)

Track the originating spell and source kind across all effect types:

```ts
export type EffectSourceKind = 'spell' | 'passive' | 'hazard' | 'elite' | 'boss' | 'zone';
```

- `Buff`: keep `sourceId?: string` (used for stack caps and `bonusDmgPerBuffSource`), add `sourceSpellId?: string` and `sourceKind?: EffectSourceKind`. Populate `sourceSpellId` whenever a spell or spell-placed zone applies a buff.
- `StatusEffect`: add `sourceSpellId?: string` and `sourceKind?: EffectSourceKind`. Populate in `applyStatus` and all status push sites (including `leashed`, `linked`, `grappled`, `overclock_explode`, and zone/hazard statuses).
- `UnitAura`: add `sourceSpellId?: string`. Populate when activating auras (and for passive/summon auras).
- `ShieldEntry`: add `sourceSpellId?: string` (keep `sourceId` and `label`). Populate in `addShieldToUnit` from `spell.id` or `zone.sourceSpellId`.

### 2B. Spell Icon Resolution & Non-Spell Fallbacks (`src/ui/hud.ts`, `src/ui/spellIcons.ts`)

- Resolve `sourceSpellId` against `SPELLS[id]` first, then `unit.customSpells?.[id]` (or the caster's spell definition).
- Render `getSpellIconSvg(sp.id, sp.element, sp.effects)` inside a fixed `18×18` (or `20×20`) icon frame.
- For non-spell sources (`passive`, `hazard`, `elite`, `boss`, or missing `sourceSpellId`), render a matching-size themed badge icon (e.g. Berserker blood drop, hazard warning/biome icon, elite/boss emblem, generic shield/status glyph) so every row aligns on the same grid.

### 2C. Grouping & Stacking Rules (`src/ui/hud.ts`)

- **Effect kinds stay on separate rows**: buffs group with buffs; timed shields, statuses, auras, and passives each render as their own row (sharing the same spell icon if from the same spell).
- **Buff grouping key**: `(sourceKey, turnsLeft)` where `sourceKey = bf.sourceSpellId ?? bf.sourceId`.
  - Stacks with **different remaining turns** (e.g., cast on consecutive turns: 1 stack at `1t`, 1 stack at `2t`) render as **separate rows** so the player sees exactly what expires next turn.
  - Unattributed buffs (no `sourceSpellId` and no `sourceId`) group by `(stat, turnsLeft)` only (never merged across unrelated stats).
  - Within a `(sourceKey, turnsLeft)` group:
    - Sum `amount` per `stat` across entries in the group.
    - Compute `stacks = max(entryCount per stat in group)` so a spell applying 2 different stats per cast counts as 1 stack per cast, not 2.
    - Show the `×N` badge only when `stacks > 1`.
- **Spell-conditional stack bonuses (`bonusDmgPerBuffSource`)**:
  - When a buff group's resolved source spell has a `damage` effect with `bonusDmgPerBuffSource.sourceId === sourceKey` (e.g. `berserker_ironclad_strike` with `amount: 5`), append `+${amount * stacks} Base Dmg` to that row's effect summary alongside the real buff stats.
  - Example: `Ironclad Strike` at 2 stacks with 2t left renders `[Icon] +8% All Res, +10 Base Dmg  ×2  2t`.

### 2D. Scannable Row Layout (`src/ui/hud.ts`, `src/styles.css`)

- Replace `.hc-chip` flat pill wrapping in `buildInspectUnitChips` with a vertical stack of structured rows (`.hc-effect-list` / `.hc-effect-row`):
  `[Spell Icon] [Effect summary] [×Stacks?] [Nt?]`
- Compact text: omit inline spell name text and rely on the spell icon to keep the card narrow and scannable.
- Omit `[×Stacks]` when `stacks <= 1`. Omit `[Nt]` for permanent effects (permanent shields, passive auras, Berserker passive).
- Order rows consistently: passive -> auras -> shields -> statuses -> buffs (with subtle left-border or tint by effect kind).

### 2E. Pinnable & Draggable Hover Cards

#### Pin triggers
- **Board quick right-click**: in `src/main.ts`, track pointer movement distance during right-mouse pan (`e.button === 2`). If `mouseup` occurs with total movement `<= 5px` (no pan drag) over a living unit, toggle-pin that unit's card instead of treating it purely as a pan. Right-drag camera panning stays unchanged.
- **Timeline badge click**: clicking a `.tl-unit` badge in `src/ui/hud.ts` calls a new callback `onTogglePinUnit(unitId)` to toggle-pin that unit's card.

#### Unlimited simultaneous pinned cards
- No cap on open pinned cards.
- Track open cards in `hud.ts` as `Map<string, { unitId: string; x: number; y: number; zIndex: number }>` (keyed by `unitId`), each rendered as `.hover-card.pinned` with `pointer-events: auto`.

#### Interaction with normal hover
- Hovering an **unpinned** unit shows the normal ephemeral `#unit-inspect-pill` at the default top-right slot (`pointer-events: none`).
- Hovering an **already-pinned** unit suppresses `#unit-inspect-pill` (no duplicate) and toggles `.highlighted` on that unit's pinned card.
- Tile-only hover info (`tileInfo` with no unit) still renders in `#unit-inspect-pill`.

#### Spawn placement, dragging & closing
- Newly pinned cards spawn cascaded/staggered from the top-right default slot (offset left/down by open card index, clamped within the viewport) so multiple pinned cards don't overlap invisibly.
- `.hc-head` acts as the drag handle (`cursor: grab` / `grabbing`) using window-level `mousemove`/`mouseup` listeners, clamping `(x, y)` inside the viewport. Clicking or dragging a pinned card brings it to the top `zIndex`.
- Header includes a manual close button (`×`, `.hc-close-btn`) that unpins/removes that card (stopping drag propagation).
- Because pinned cards are interactive (`pointer-events: auto`), spell icons inside pinned cards include `title="${spell.name}"` for optional hover identification without adding inline text.

#### Live updates & lifecycle
- Extract a shared unit-card HTML builder used by both `#unit-inspect-pill` and pinned cards.
- Expose `syncPinnedUnits(combat: CombatState | null)` on `hud.ts` (called from `main.ts` whenever combat state updates / HUD renders):
  - Updates each pinned card's body in place (preserving `(x, y)`, `zIndex`, and active drag state) so HP, AP/MP, shield, resistances, and effect durations stay live.
  - Auto-closes any pinned card whose unit is dead (`!u.alive`) or missing.
  - Auto-closes all pinned cards when `combat` is `null` or `combat.phase !== 'active' && combat.phase !== 'prep'` (combat ends or leaving combat).

---

## Files to Touch

- `src/types.ts` — add `CombatLogCastPreview`, `EffectSourceKind`, extend `CombatLogGroup`, `CombatEvent`, `Buff`, `StatusEffect`, `UnitAura`, `ShieldEntry`.
- `src/engine/combat.ts` — record `castPreview` (including zone trigger `area`), emit `duration` on timed effect events, append `(${duration}t)` in `formatSimpleLogLine`, and populate `sourceSpellId` / `sourceKind` on buffs, statuses, auras, and shields.
- `src/ui/hud.ts` — bind log preview hover callback and clear on collapse/unmount/end; resolve spell/fallback icons; group buffs by `(sourceKey, turnsLeft)` with `bonusDmgPerBuffSource`; render `.hc-effect-list` rows; add `onTogglePinUnit`, `togglePinUnit`, `syncPinnedUnits`, drag/close handling, and `.highlighted` state on already-pinned units.
- `src/main.ts` — track `hoveredLogPreview` and pass it into `RenderContextData.logCastPreview`; add right-click no-drag detection (`<= 5px`) to toggle-pin hovered unit; wire `onTogglePinUnit` and call `syncPinnedUnits`.
- `src/render/renderTypes.ts` — add `logCastPreview?: CombatLogCastPreview | null` to `RenderContextData`.
- `src/render/pixiOverlays.ts` — override active spell preview when `logCastPreview` is set; render AoE cells, target tile highlight, and caster origin + connecting line.
- `src/styles.css` — styles for `.log-group-head.has-preview`, `.hc-effect-list`, `.hc-effect-row`, icon frame, stack pill, duration tag, `.hover-card.pinned`, `.hover-card.pinned.highlighted`, `.hc-close-btn`, and drag-handle cursor styles.
- `tests/` — deterministic Vitest tests covering the behaviors below.

## Verification Plan

Add deterministic Vitest tests covering:
1. `CombatLogGroup.castPreview` populated on spell casts and zone triggers (including `casterPos`, `targetPos`, `area`).
2. `(${duration}t)` appended in combat log lines for timed buffs, statuses, and timed shields; omitted for instant/permanent effects; no double `(Nt)` on `Invisible`.
3. Buff grouping by `(sourceSpellId/sourceId, turnsLeft)`:
   - Same-turn multi-stat buffs from the same spell merge with correct `stacks`.
   - Stacks with different `turnsLeft` stay on separate rows.
   - `Ironclad Strike` appends `+5 * stacks Base Dmg` alongside `+4 * stacks% All Res`.
   - Shields and statuses stay on separate rows sharing the spell's `sourceSpellId`.
4. Pinned & draggable hover cards:
   - Pinning/unpinning multiple units creates independent cards with cascaded positions; hovering an already-pinned unit highlights it without duplicating `#unit-inspect-pill`.
   - `syncPinnedUnits` updates live stats in place, auto-closes cards for defeated units, and clears all cards on combat end.
