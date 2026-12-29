# Training Gym — Design Document

## Purpose

Add an overworld Training Gym room with a trainer NPC who spawns configurable, motionless, actionless punching bags on a fixed arena. This gives players a safe sandbox to test hero builds and combos, and gives agents a deterministic arena for debugging spells.

Source idea: 
New room in the overworld with an npc.
Npc gives the option to train with motionless/actionless punching bags.
Npc gives options for number of bags (1-4) and hp of the bags (100-1000-5000-10000)
Map is fixed, allow the player to place the punching bags during prep phase.
This might also be useful for agents when debugging a spell is needed.

## Overworld Integration

### Hub Map Type

Extract a shared union type in `src/types.ts`:

```ts
export type HubMapId = 'town_square' | 'dungeon_gate' | 'training_gym';
```

Use `HubMapId` in:
- `HubMap.id`
- `HubMap.exits[number].targetMap`
- `SaveState.currentHubMap`
- `HUB_MAPS: Record<HubMapId, HubMap>` in `src/data/hubMaps.ts`

Extend `HubNpc['role']` in `src/types.ts` to include `'trainer'`.

### Map Connections & Layout

- **`town_square`** (`src/data/hubMaps.ts`):
  - Add a **North exit** at `x = 5..6, y = 0` (`tiles[0][5] = 'exit'`, `tiles[0][6] = 'exit'`).
  - Both exit tiles route to `targetMap: 'training_gym'`, with `targetSpawn: { x: 5, y: 10 }` and `{ x: 6, y: 10 }`, label `'To Training Gym'`.
- **`training_gym`** (`createTrainingGym()` in `src/data/hubMaps.ts`):
  - 12×12 base `floor` grid with decorative walls/props around the perimeter.
  - **South exit** at `x = 5..6, y = 11` routing back to `town_square`, with `targetSpawn: { x: 5, y: 1 }` and `{ x: 6, y: 1 }`, label `'Back to Town'`.
  - Default `spawnPos`: `{ x: 5, y: 10 }`.
  - One NPC: role `'trainer'` (e.g., positioned near `{ x: 5, y: 4 }`), greeting players and opening the Training Config modal on interaction.
- **Save compatibility**: Existing saves with `currentHubMap` set to `'town_square'` or `'dungeon_gate'` load unchanged. No `SAVE_VERSION` bump is required.

## Trainer NPC Modal (`TrainingConfig`)

```ts
export interface TrainingConfig {
  bagCount: 1 | 2 | 3 | 4;
  bagHp: 100 | 1000 | 5000 | 10000;
  bagResPct: 0 | 25 | 50;
}
```

Defaults: `bagCount: 1`, `bagHp: 1000`, `bagResPct: 0`.

Modal controls:
- **Punching Bags**: `1` / `2` / `3` / `4` selector.
- **Bag HP**: `100` / `1000` / `5000` / `10000` selector.
- **Resistance (All Elements)**: `0%` / `25%` / `50%` selector.
- **Start Training** button: launches `createTrainingCombat(save.party, config)` in `prep` phase.

## Punching Bag Unit Spec

Add two optional flags in `src/types.ts`:
- `CombatUnit.isTrainingDummy?: boolean`
- `CombatState.isTraining?: boolean`

Each punching bag unit is constructed with:
- `team: 'enemy'`
- `isTrainingDummy: true`
- `hp = maxHp = config.bagHp`
- `ap = maxAp = 0`
- `mp = maxMp = 0`
- `spellIds: []`
- `guile: 0`
- `initiative: 0`
- `elem: zeroElementStats()`
- `res`: `{ earth: r, wind: r, fire: r, water: r, light: r, dark: r }` where `r = config.bagResPct`
- `immobile: false` (or omitted)

> **Critical Pitfall**: Do **NOT** set `immobile: true` on punching bags. In `src/engine/combat.ts` (`canCastSpell` ~L1732 and `castSpell` ~L2450), `immobile` blocks `carry` and `throw`. Leaving `immobile` unset/false while setting `ap: 0`, `mp: 0`, and `spellIds: []` keeps bags motionless and actionless while preserving push, pull, swap, carry, throw, and wall-collision damage.

### Turn Behavior

Punching bags remain in `state.turnOrder` and auto-pass immediately (`chooseNextEnemyAction` returns `null` because they have no spells and `0` MP). This ensures `beginActiveUnitTurn` and `endTurn` still tick poisons, DoTs, buffs, debuffs, glyphs, and cooldowns normally.

## Fixed Arena & Prep-Phase Placement

- **Dimensions**: Fixed `12 × 12` `floor` grid.
- **Obstacles**: Four symmetric `wall` pillars at `(3,3)`, `(8,3)`, `(3,8)`, `(8,8)` to support Line of Sight and push-collision testing.
- **Default spawns**:
  - Active party heroes placed on south rows (e.g., `(4,9)`, `(5,9)`, `(6,9)`, `(7,9)`).
  - Punching bags placed on north-center rows (e.g., subset of `(5,3)`, `(6,3)`, `(4,4)`, `(7,4)`).
- **Prep-phase placement**:
  - When `state.isTraining === true`, **both** heroes (`team === 'player'`) and punching bags (`team === 'enemy'`) can be clicked and placed or swapped onto **any walkable `floor` tile** (walls/water/out-of-bounds rejected).
  - Engine: extend `placeOrSwapHeroInPrep` or add `placeOrSwapUnitInPrep(state, unitId, targetPos)` in `src/engine/combat.ts`:
    - In training mode, accept any alive unit and any walkable `floor` tile; swap positions if occupied by another alive unit.
    - In normal combat, preserve existing `team === 'player'` and `state.prepTiles` restrictions.
  - Input (`src/main.ts`): during `phase === 'prep'`, allow selecting and moving enemy punching bags when `state.isTraining === true`.
  - Renderer: when `state.isTraining && state.phase === 'prep'`, highlight all walkable `floor` tiles as valid placement targets.

## Combat Lifecycle, Reset & Reward Isolation

- **Zero rewards**: When `state.isTraining === true`, skip:
  - XP and level-ups
  - Gold
  - Loot and crafting materials
  - Quest progress (`kill_any`, `kill_boss`, `clear_dungeon`)
  - `save.totalKills` and `save.dungeonsCleared`
  - Expedition map / blessing state
- **Top bar controls in training mode**:
  - **Reset**: rebuilds combat with the same `TrainingConfig` and enters `prep` phase.
  - **Leave Training**: returns immediately to `training_gym` with no confirm prompt.
- **Victory** (all punching bags at `0` HP): show a lightweight training summary modal with **Train Again** (restarts same config in `prep` phase) and **Return to Gym** (returns to `training_gym`).

## Agent & Spell-Debugging Support

1. **Pure engine builder**: `createTrainingCombat(party: Hero[], config: TrainingConfig): CombatState` in `src/engine/training.ts`. Zero RNG, fully deterministic, directly reusable in Vitest headless tests per [AGENTS.md](file:///C:/Users/Matthias/.gemini/antigravity/worktrees/dofus-clone/ideas_and_training_design/AGENTS.md).
2. **Dev-only browser helper**: Register `window.__startTraining(config?: Partial<TrainingConfig>)` in `src/main.ts` only when `import.meta.env.DEV` is `true`, merging defaults and launching training combat directly so browser agents can enter a configured test fight in one call.

## Code Touchpoints

| File | Change |
| --- | --- |
| `src/types.ts` | Add `HubMapId`, `TrainingConfig`, `HubNpc['role']` `'trainer'`, `CombatUnit.isTrainingDummy?`, `CombatState.isTraining?`. |
| `src/data/hubMaps.ts` | Add north exit on `town_square`; add `createTrainingGym()` and register `training_gym` in `HUB_MAPS`. |
| `src/engine/training.ts` | New pure module exporting `createTrainingCombat(party, config)` and `DEFAULT_TRAINING_CONFIG`. |
| `src/engine/combat.ts` | Add/extend prep placement helper (`placeOrSwapUnitInPrep`) for training mode. |
| `src/ui/hud.ts` | Handle `npc.role === 'trainer'` -> `openTrainingModal()`; render Reset / Leave Training buttons in top bar when `combat?.isTraining`; render training victory modal. |
| `src/main.ts` | Track active `trainingConfig`, wire trainer callbacks, allow selecting/moving bags in training prep, skip rewards on training end, register `window.__startTraining` when `import.meta.env.DEV`. |
| Renderer (`src/render/pixiOverlays.ts` / `pixiRenderer.ts`) | Highlight all walkable `floor` tiles during training `prep` phase. |

## Verification Plan

Add deterministic Vitest tests (no RNG):

1. `createTrainingCombat` builds a 12×12 arena with pillars at `(3,3)`, `(8,3)`, `(3,8)`, `(8,8)`, the requested `bagCount` (1–4), `hp = maxHp = bagHp`, `ap = mp = 0`, `spellIds = []`, `immobile` falsy, and uniform `res` matching `bagResPct`.
2. Prep placement in training mode can move and swap both heroes and punching bags onto any walkable `floor` tile and rejects `wall` tiles.
3. Forced movement (`push`, `pull`, `carry`, `throw`) works on punching bags, including wall-collision damage.
4. Auto-pass bag turns tick poisons/statuses/glyphs without the bag moving or acting.
5. Resistance presets (`0%`, `25%`, `50%`) scale incoming spell damage accurately.
6. Victory and leaving training leave `save.gold`, `save.materials`, `save.quests`, `save.totalKills`, `save.dungeonsCleared`, and hero XP unchanged.
