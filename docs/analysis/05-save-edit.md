# Save Editor (Dev Mode) — Design Document

## Purpose

Make `SAVE_VERSION` bumps painless during development. When old saves are reset on load (`src/engine/save.ts`), a minimal dev-only Save Editor lets developers immediately set hero levels and stock crafting materials without grinding or hand-editing `localStorage`.

Source idea: 
There should be a save edit function when in dev mode that allows to set the level of the heroes as well as give ample crafting materials.
That would allow painless save version upgrades when developing the game while the save states are not guaranteed to be backwards compatible

## Scope & Decisions

- **Dev Mode gating**: Enabled exclusively when `import.meta.env.DEV` is `true` (Vite dev server; dead-code-eliminated in production builds).
- **Entry point**: A `[DEV]` button in the top HUD bar (`src/ui/hud.ts` `renderTop`), rendered only when `import.meta.env.DEV && mode === 'hub'`, placed next to the existing `#btn-reset` button.
- **Minimal v1 controls**:
  1. **Set All Heroes Level**: integer input/slider clamped to `1..MAX_HERO_LEVEL` (`20`) + **Apply** button. Updates every hero in `save.roster` (which `save.party` references).
  2. **Crafting Materials**: `+99 All Materials` (`grantAllMaterials`) and `Reset Materials` (`resetAllMaterials`).
  3. **Gold**: `+9999g` (`grantGold`) and `Reset Gold` (`resetGold`).
- **Explicit non-goals (v1)**:
  - No duplicate Reset Save button (`#btn-reset` already exists in the top bar via `onResetSave`).
  - No gear/item spawner, quest/dungeon toggles, or per-hero level controls.

## Functional Specification

### 1. Level-Change Invariants (`setAllHeroesLevel`)

For each hero in `save.roster` (falling back to `save.party` if `roster` is absent):

1. Clamp target level: `const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(level)))`.
2. Set `hero.level = lv` and `hero.xp = 0`.
3. **Characteristic points**: keep `hero.charPointsAlloc` if `getSpentCharacteristicPoints(hero) <= getTotalCharacteristicPoints(lv)`; otherwise reset to `emptyCharacteristicAlloc()`.
4. **Spell ranks**: keep `hero.spellRanks` if both:
   - `getSpentSpellPoints(hero) <= getTotalSpellPointsForLevel(lv)`, and
   - no spell with rank `> 1` has `SPELLS[spellId].unlockLevel > lv`;
   otherwise reset to `{}`.
5. Persist immediately with `persistSave(save)`, refresh HUD, and show a toast confirming the new level.

### 2. Grant Materials (`grantAllMaterials`)

- Default `amount = 99`.
- Ensure `save.materials` contains all keys from `createEmptyMaterials()`.
- Add `amount` to every `MaterialId` in `MATERIAL_ORDER`.
- Persist immediately with `persistSave(save)`, refresh HUD, and show a toast.

### 3. UI & Modal

- Modal key: `'dev_save'`.
- Rendered via `hud.openDevSaveModal(save)` using existing `setModalHtml` helper.
- Controls:
  - Number input (`min="1"`, `max="20"`, default = `save.party[0]?.level ?? 1`) + range slider synced with it + `#btn-dev-apply-level`.
  - Single button `#btn-dev-grant-mats` labeled `+99 All Materials`.
  - Standard close button.
- Top bar button `#btn-dev-save` labeled `DEV`, omitted entirely when `!import.meta.env.DEV || mode !== 'hub'`.

## Code Touchpoints

| File | Change |
| --- | --- |
| `src/engine/save.ts` (or `src/engine/progression.ts`) | Export pure helpers `setAllHeroesLevel`, `grantAllMaterials`, `resetAllMaterials`, `grantGold`, and `resetGold`. |
| `src/ui/hud.ts` | Add optional callbacks `onOpenDevSave?: () => void`, `onDevSetAllHeroesLevel?: (level: number) => void`, `onDevGrantAllMaterials?: () => void`. Render `#btn-dev-save` in `renderTop` when `import.meta.env.DEV && mode === 'hub'`. Add `openDevSaveModal(save: SaveState)`. |
| `src/main.ts` | Wire the three callbacks only when `import.meta.env.DEV` is `true`, calling the pure helpers, `persistSave(this.save)`, `this.refreshHud()`, and `this.hud.showToast(...)`. |

## Verification Plan

Add deterministic Vitest unit tests (no RNG needed):

1. `setAllHeroesLevel` clamps values below `1` to `1` and above `20` to `20`, and resets `xp` to `0`.
2. Leveling **up** preserves existing `charPointsAlloc` and `spellRanks`.
3. Leveling **down** below spent characteristic points resets `charPointsAlloc` to `emptyCharacteristicAlloc()`.
4. Leveling **down** below spent spell points resets `spellRanks` to `{}`.
5. Leveling **down** below a ranked spell's `unlockLevel` resets `spellRanks` to `{}` even if total spent SP still fits the lower level's budget.
6. `setAllHeroesLevel` updates all heroes in `save.roster` (including bench heroes not in `save.party`).
7. `grantAllMaterials(save)` increments all 9 `MaterialId` entries in `MATERIAL_ORDER` by `99` (or custom amount) without changing `save.gold`.
8. `resetAllMaterials(save)` sets all 9 `MaterialId` entries back to `0` without changing `save.gold`.
9. `grantGold(save)` adds `9999` (or custom amount) and `resetGold(save)` sets `save.gold` to `0` without changing `save.materials`.
