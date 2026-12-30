# Summoner Class Rework — Design & Implementation Plan

## Purpose & Design Goals

Rework Vesper (`summoner`) from a hybrid spellcaster with two tacked-on pets into a true summoner kit where summons do most of the work.

Source idea: [summoner.md](file:///d:/Documents/Code/dofus-clone/docs/ideas/summoner.md)

Core goals:
- Strengthen the summoner identity: fewer pure damage spells on the hero, more utility, buffs, and control that enable summons.
- Move summons into the three elemental ways (`water`, `earth`, `dark`) with **2 specialized summons per element** (6 total).
- Focus the `neutral` spell list on summon control, positioning, and tempo.
- **Confirmed codebase finding:** directional facing and backstab (`updateFacing`, `isBackstab`, `guaranteedCritIf: ['backstab']`) are already implemented in `src/engine/combat.ts`, resolving the `TODO` in `docs/ideas/summoner.md`.

---

## Core Architectural Decisions (Locked)

### 1. Summon Cap & Coexistence

- **Global cap:** `2` active summons per Summoner at once.
- **Species cap:** Max `1` active summon of each species (`summonKind`).
- **Replacement rules:**
  - Re-summoning an already-active species replaces that existing summon of the same `summonKind`.
  - Summoning a 3rd distinct species replaces the oldest active summon (FIFO among the owner's summons).

### 2. Summon Elemental Scaling

- **Elemental summon spells** (`spell.element !== 'neutral'`) scale strictly with their own element (`water`, `earth`, or `dark`) rather than adapting to `bestElement`.
  - Summon `elem[el]` and summon sub-spell elements stay fixed to that element, rewarding builds that invest in the matching way while keeping off-element summons useful for utility/locking.
- **Neutral summon spells** (e.g., Artificer turrets/beacons) keep the existing adaptive `bestElement` behavior.

### 3. Dedicated `tackle` & `flee` Stats (Full Stat Split)

- `guile` remains the stat for AP/MP drain and drain avoidance (`resolveDrain`).
- Add dedicated `tackle` and `flee` stats across the codebase:
  - **Types (`src/types.ts`):** `StatBlock`, `ItemStats`, `ItemStatRanges`, `CharacteristicAlloc`, `BuffStat`, `CombatUnit`.
  - **Base stats (`src/data/classes.ts`, `src/data/enemies.ts`, `src/data/archetypes.ts`):** hero base stats for all 12 classes, enemy templates, and monster archetypes.
  - **Gear (`src/data/items.ts`):** item templates, stat ranges, and rolling.
  - **Progression (`src/engine/progression.ts`):** level-up characteristic point allocation for `tackle` and `flee`.
  - **UI (`src/ui/hud.ts`):** Character Sheet display and level-up point allocation controls.
  - **Combat (`src/engine/combat.ts`):** lock/tackle tax (`getLockPenalty`) uses the adjacent locker's `tackle` vs the moving unit's `flee` via a Dofus-style deterministic ratio:
    - For each adjacent opposing unit `i`: `effTackle_i = getEffectiveTackle(other) + (isHeavyLocker(other) ? 15 : 0)`.
    - Escape ratio per locker: `ratio_i = Math.min(1, (getEffectiveFlee(unit) + 2) / (2 * (effTackle_i + 2)))`.
    - Combined escape ratio: `combinedRatio = Π ratio_i`. If `combinedRatio >= 1`, tax is `0`; otherwise `mpTax = Math.ceil((1 - combinedRatio) * unit.mp)` and `apTax = Math.ceil((1 - combinedRatio) * unit.ap)`. Apply existing `lockTaxReduction` and biome `roots` hazard modifiers afterwards.
  - **Characteristic point cost (`src/engine/progression.ts`):** `tackle` and `flee` each cost **`2` char points per `+1`** (matching `guile`).
  - **Summon `tackle`/`flee` scaling:** Each summon gets role-based base stats plus **`50%` of the Summoner's effective `tackle`/`flee`**:
    - Water summons (`sprite`, `dryad`): base `5` tackle / `25` flee.
    - Earth summons (`golem`, `living_tree`): base `25` tackle / `5` flee.
    - Dark summons (`imp`, `baby_dragon`): base `15` tackle / `15` flee.
  - **Save migration (`src/engine/save.ts`):** default missing `tackle`/`flee` values in `charPointsAlloc` to `0`.

### 4. New Status: `fortify`

- Exact mirror opposite of `vulnerable` (`+25%` final damage taken): `fortify` grants **`-25%` final damage taken**.
- Combines **additively** with `vulnerable` and **multiplicatively** with Paladin auras:
  ```ts
  const vulnMod = vuln ? 0.25 + vulnExtraPct : 0;
  const fortMod = fortify ? 0.25 : 0;
  const mult = Math.max(0.25, 1 + vulnMod - fortMod);
  ```
- Add `'fortify'` to `StatusKind`, `statusLabel`, `statusColor`, damage calculation, and spell preview in `src/types.ts` and `src/engine/combat.ts`.

### 5. New Mechanics

#### Transpose (2-Step Target Picker)
- Selecting `Transpose` enters a 2-step targeting flow in `src/main.ts`, `src/render/pixiOverlays.ts`, and `castSpell(..., secondTargetPos?: GridPos)` in `src/engine/combat.ts`.
  1. Click unit **A** (an owned summon or the Summoner).
  2. Highlight valid unit **B** (another owned summon, or the Summoner if **A** was a summon).
  3. Click unit **B** to swap their positions.

#### Link
- Timed buff (`2t` duration, `3t` CD), max `1` active link per Summoner (re-casting replaces the previous link).
- Whenever either the Summoner or the linked summon takes damage, split the **raw** damage `50/50` (`floor`/`ceil` split so total damage is preserved) **before** each unit applies its own resistance, `fortify`, and `shield`.
- Non-recursive: split damage must not trigger `link` again.

#### Leash
- `1 AP`, `1t` CD, `2t` duration, max `1` active Leash per Summoner (re-casting moves the mark).
- Can target either an **enemy** or an **ally**:
  - Offensive summons prioritize a Leashed enemy in `src/engine/ai.ts`.
  - Support summons (`Sprite`, `Dryad`) prioritize a Leashed ally for heals and buffs.

#### Recall
- Targets **own summons only** (`1 AP`, `1t` CD).
- Store `sourceSpellId` on each spawned summon `CombatUnit`.
- Destroys the targeted summon and reduces remaining cooldown on `sourceSpellId` by `Math.floor(remainingCd / 2)`.
- If the cooldown refund equals `0` turns, refunds `Math.floor(summonSpell.apCost / 2)` AP to the Summoner instead.

---

## Balance Principles & Numerical Baselines

- **Range scaling:** Hero dmg/AP decreases with range — Melee ST `~7.5–8.5/AP`, Mid (1–4) ST `~6.5–7.0/AP`, Long (1–5+) ST `~6.0–6.5/AP`.
- **AoE discount:** AoE spells deal `~15–25%` less dmg/AP than single-target spells at the same range.
- **Secondary-effect discount:** Damage spells with extra effects (push, MP drain, poison, heal/shield dual-use) deal `~15–25%` less dmg/AP than pure damage spells at the same range.
- **Summon scaling:** Summon spells target **`~75–80%`** of hero dmg/AP baselines (Melee ST `~6.0–6.5/AP`, Mid ST `~5.0–5.5/AP`, Long ST `~4.5–5.0/AP`), applying the same AoE and secondary-effect reductions.

---

## Full 20-Spell Kit & 6 Summon Specs

Unlock levels follow the standard class layout:
- **Elemental lists:** `1, 1, 4, 9, 15`
- **Neutral list:** `1, 2, 6, 12, 18`

### Water — Team Support, Boosts & Long-Range Focus

Summon AI prioritizes keeping range rather than rushing into melee.

| Lv | Spell | AP | Range | AoE | CD | Casts | Target | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Summon: Sprite | 3 | 1–3 | `single` | 4 | 1/turn | `empty` | Spawns `sprite` (fixed `water`, ranged/support AI) |
| 1 | Tidal Pulse | 3 | 1–5 (mod) | `single` | 0 | 2/turn | `any` | `15` Water dmg (`5.0/AP`, long-range dual-use) OR `16` Water heal to ally |
| 4 | Flow State | 2 | 0–4 | `cross1` | 3 | 1/turn | `any` | `+2 AP` (`2t`) on summons; `+1 AP` (`1t`) on other ally heroes (excludes self) |
| 9 | Riptide | 3 | 1–4 (lin) | `cone` | 2 | 1/turn | `any` | `14` Water dmg (`4.67/AP`, mid-range AoE + push) + push `1` tile |
| 15 | Summon: Naiad | 4 | 1–3 | `single` | 5 | 1/turn | `empty` | Spawns `naiad` (fixed `water`, ranged/support AI, passive `tidal_renewal` aura) |

### Earth — Shields, Tackle & Movement Hinder (Mid-Range / Melee Summons)

| Lv | Spell | AP | Range | AoE | CD | Casts | Target | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Summon: Rock Golem | 4 | 1–2 | `single` | 5 | 1/turn | `empty` | Spawns `golem` (fixed `earth`, melee, high `tackle`, `heavyLocker`, tanky) |
| 1 | Earthen Ward | 3 | 1–4 | `cross1` | 1 | 1/turn | `any` | `14` Shield (`2t`, excludes self) to other allies + `13` Earth dmg (`4.33/AP`) to enemies |
| 4 | Fortify | 2 | 0–4 | `cross1` | 3 | 1/turn | `any` | Applies `fortify` (`-25%` final dmg taken): `2t` summons / `1t` other non-summon allies (excludes self) |
| 9 | Seismic Crush | 4 | 1–4 | `single` | 2 | 1/turn | `enemy` | `23` Earth dmg (`5.75/AP`, mid-range ST + MP drain) + `2 MP` drain (`1t`) |
| 15 | Summon: Living Tree | 4 | 1–2 | `single` | 5 | 1/turn | `empty` | Spawns `living_tree` (fixed `earth`, melee/mid-range Ent) |

### Dark — Damage & Amplification (Mid-Range Focus)

| Lv | Spell | AP | Range | AoE | CD | Casts | Target | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Summon: Cutthroat Imp | 3 | 1–3 | `single` | 4 | 1/turn | `empty` | Spawns `imp` (fixed `dark`, backstab skirmisher) |
| 1 | Hex | 2 | 1–5 | `single` | 0 | 2/turn (1/target) | `any` | `-20% all_res` (`1t`) on enemy OR `+25% all_elem` (`1t`) on ally |
| 4 | Malevolence | 2 | 0–4 | `cross1` | 3 | 1/turn | `any` | `+25% dmg_pct` (`2t`) on summons / `+15% dmg_pct` (`1t`) on other allies (excludes self) |
| 9 | Blight Nova | 4 | 1–4 | `circle1` | 2 | 1/turn | `any` | `18` Dark dmg (`4.5/AP`, mid-range AoE + poison) + `10` Dark poison (`2t`) |
| 15 | Summon: Baby Dragon | 4 | 1–3 | `single` | 5 | 1/turn | `empty` | Spawns `baby_dragon` (fixed `dark`, mid-range AoE bruiser) |

### Neutral — Summon Control, Positioning & Tempo

| Lv | Spell | AP | Range | AoE | CD | Casts | Target | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Leash | 1 | 1–6 | `single` | 1 | 1/turn | `unit` | Marks enemy or ally (`2t`, max 1 per Summoner) so summons prioritize it |
| 2 | Transpose | 2 | 0–6 | `single` | 2 | 1/turn | `unit` | 2-step picker: swap 2 owned summons, or 1 owned summon and the Summoner |
| 6 | Recall | 1 | 0–6 | `single` | 1 | 1/turn | `summon` | Destroys own summon; refunds `floor(remainingCd / 2)` CD turns, else `floor(apCost / 2)` AP |
| 12 | Tailwind | 2 | 0–4 | `cross1` | 3 | 1/turn | `any` | `+2 MP` (`2t`) on summons / `+1 MP` (`1t`) on other allies (excludes self) |
| 18 | Link | 2 | 0–5 | `single` | 3 | 1/turn | `summon` | Timed link (`2t`, max 1 active); splits raw damage 50/50 before res/fortify/shield |

---

## Summon Stat Blocks & Sub-Spells

All summons inherit `+45%` caster `maxHp`, `100%` caster `elem[el]`, `70%` caster `guile`, and **`50%` caster `tackle`/`flee`**.

| Species (`summonKind`) | Element | Unlock | Base HP | AP | MP | Base Elem | Base Tackle / Flee | Extra | AI Role |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `sprite` | `water` | Lv1 | 60 | 6 | 4 | 10% | 5 / 25 | — | `support` (keeps range) |
| `naiad` | `water` | Lv15 | 78 | 6 | 4 | 15% | 5 / 25 | Passive `tidal_renewal` (`circle2`, 5% missing HP heal at end of ally turn) | `support` (keeps range) |
| `golem` | `earth` | Lv1 | 110 | 6 | 3 | 10% | 25 / 5 | `heavyLocker: true` | `melee` |
| `living_tree` | `earth` | Lv15 | 125 | 6 | 3 | 15% | 25 / 5 | `heavyLocker: true`, passive `overgrowth` (`circle2`, `-15` Guile to enemies) | `melee` |
| `imp` | `dark` | Lv1 | 65 | 6 | 5 | 10% | 15 / 15 | `15%` critChance, `1.5` critMult | `melee` (backstab) |
| `baby_dragon` | `dark` | Lv15 | 90 | 6 | 4 | 15% | 15 / 15 | Passive `draconic_fervor` (`circle2`, `+25%` All Elem to allies) | `ranged` (mid-range) |

### 12 Summon Sub-Spells

| Summon | Spell | AP | Range | AoE | CD | Casts | Target | Effects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sprite | Dewdrop | 3 | 1–5 | `single` | 1 | 1/turn | `ally` | `15` Water heal |
| Sprite | Water Dart | 3 | 1–5 | `single` | 0 | 2/turn | `enemy` | `14` Water dmg (`4.67/AP`, long-range pure ST) |
| Naiad | Bloomwave | 3 | 1–5 | `cross1` | 1 | 1/turn | `any` | `13` Water heal to allies + `11` Water dmg (`3.67/AP`, long-range AoE + heal) to enemies |
| Naiad | Sylvan Grace | 2 | 1–5 | `single` | 2 | 1/turn | `ally` | `+1 MP` (`1t`) + `+15 flee` (`1t`) |
| Rock Golem | Gravitational Tug | 2 | 2–5 (lin) | `single` | 1 | 1/turn | `enemy` | Pulls target up to `4` tiles into contact with golem + `6` Earth dmg (`3.0/AP`, long pull) |
| Rock Golem | Heavy Slam | 3 | 1–1 | `single` | 0 | 2/turn | `enemy` | `16` Earth dmg (`5.33/AP`, melee ST + MP drain) + `1 MP` drain (`1t`) |
| Living Tree | Grasp of Roots | 3 | 1–4 | `cross1` | 1 | 1/turn | `any` | Pulls enemies `2` tiles toward Tree + `8` Earth dmg (`2.67/AP`, mid-range AoE pull) |
| Living Tree | Timber Slam | 3 | 1–1 | `single` | 0 | 2/turn | `enemy` | `15` Earth dmg (`5.0/AP`, melee ST + MP drain) + `2 MP` drain (`1t`) |
| Cutthroat Imp | Backlash | 3 | 1–3 (lin) | `single` | 1 | 1/turn | `enemy` | Jumps behind target + `15` Dark dmg (`5.0/AP`, gap-closer + `+25%` backstab dmg from behind) |
| Cutthroat Imp | Coup de Grâce | 3 | 1–1 | `single` | 1 | 1/turn | `enemy` | `17` Dark dmg (`5.67/AP`, melee finisher); auto-crits from behind (`guaranteedCritIf: ['backstab']`); permanent stacking `+25% crit_mult` on kill |
| Baby Dragon | Cinder Breath | 3 | 1–4 | `circle1` | 1 | 1/turn | `any` | `13` Dark dmg (`4.33/AP`, mid-range AoE) |
| Baby Dragon | Venom Fang | 3 | 1–4 | `single` | 0 | 2/turn (1/target) | `enemy` | Mid-range ST: `11` Dark dmg (`3.67/AP` direct + poison) + `8` Dark poison (`2t`) |

---

## File Impact Checklist

- `src/types.ts` — expand `SummonKind` (6 summoner species + existing `turret`/`beacon`), add `'fortify'`, `'leashed'`, `'linked'` to `StatusKind`, add `tackle`/`flee` across stat interfaces & `BuffStat`, add `sourceSpellId` on `CombatUnit`.
- `src/data/classes.ts` — update Vesper's `spellIds` and `CLASS_INFO.summoner`; add base `tackle`/`flee` for all 12 heroes.
- `src/data/spells.ts` — define 20 new Summoner spells + 12 summon sub-spells.
- `src/data/items.ts`, `src/data/enemies.ts`, `src/data/archetypes.ts` — integrate `tackle`/`flee` stats and gear rolls.
- `src/engine/combat.ts` — enforce global+species summon cap, fixed elemental vs neutral adaptive summon scaling, `tackle`/`flee` lock tax, `fortify` damage multiplier, `link` raw damage split, `recall` CD/AP refund, `transpose` 2-target swap (`secondTargetPos`), `barkskin` per-enemy-hit scaling shield, `coup_de_grace` kill-stacking `crit_mult`.
- `src/engine/ai.ts` — `leash` enemy/ally priority, ranged kiting for `sprite`/`dryad`, backstab positioning for `imp`, melee control for `golem`/`living_tree`.
- `src/engine/progression.ts` & `src/engine/save.ts` — `tackle`/`flee` level-up point allocation; migrate saved Vesper `spellIds` and default missing `tackle`/`flee` allocations to `0`.
- `src/main.ts`, `src/render/pixiOverlays.ts`, `src/render/sprites.ts`, `src/ui/hud.ts`, `src/ui/spellIcons.ts`, `src/ui/spellDescribe.ts` — 2-step Transpose UX, 6 summon sprites, icons, spell descriptions, and `tackle`/`flee` UI.
- `tests/` — deterministic Vitest coverage (following `AGENTS.md`):
  - Summon cap (2 global, 1 per species, replace same species vs oldest).
  - Fixed elemental scaling vs neutral adaptive scaling.
  - `tackle`/`flee` lock tax vs `guile` drain resistance.
  - `fortify` alone and combined additively with `vulnerable` (floor `0.25`).
  - `link` non-recursive raw 50/50 damage split before res/fortify/shield.
  - `leash` AI targeting for both offensive (enemy) and support (ally) summons.
  - `recall` CD refund vs AP refund fallback.
  - `transpose` 2-summon and summon+Summoner swaps.
  - `barkskin` damage + per-enemy-hit shield scaling.
  - `coup_de_grace` backstab auto-crit + permanent kill `crit_mult` stacking.
  - Save migration for old Summoner `spellIds` and missing `tackle`/`flee` allocations.

---

## Implementation Phases & Verification

1. **Phase 1 — `tackle`/`flee` Stat Split:** `src/types.ts`, `src/data/classes.ts`, `src/data/enemies.ts`, `src/data/archetypes.ts`, `src/data/items.ts`, `src/engine/progression.ts`, `src/engine/save.ts`, `getLockPenalty` in `src/engine/combat.ts`.
2. **Phase 2 — Core Engine Mechanics:** summon cap & species replacement, elemental vs neutral summon scaling, `fortify`, `link`, `recall`, `leash`, 2-step `transpose`, `barkskin`, `coup_de_grace`.
3. **Phase 3 — Data & AI:** 20 Summoner spells + 12 summon sub-spells in `src/data/spells.ts`; summon AI behaviors in `src/engine/ai.ts`.
4. **Phase 4 — UI, Rendering & Save Migration:** 2-step Transpose flow (`src/main.ts`, `src/render/pixiOverlays.ts`), 6 summon sprites, spell icons/descriptions, `tackle`/`flee` Character Sheet UI, Vesper `spellIds` save migration.
5. **Phase 5 — Tests & Checks:** deterministic Vitest tests in `tests/`.

Verification commands:
- `npx tsc --noEmit`
- `npm test`
- `npm run build`
