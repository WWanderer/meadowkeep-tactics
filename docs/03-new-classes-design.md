# New Classes Design & Full 20-Spell Rosters

**Status:** Approved Design Specification  
**Scope:** Adds 4 new playable classes (**Assassin**, **Placer/Support**, **Spellsword**, **Alchemist**) using the standard 3 elemental ways (5 spells each at levels `1, 1, 4, 9, 15`) + 5 Neutral spells (levels `1, 2, 6, 11, 17`) = **20 spells per class**.

> **Code Naming Convention & Legacy Refactor Note**
> - **Use class names in code, never character display names.** All spell IDs, hero IDs, handlers, and constants MUST use the class prefix (`assassin_*`, `placer_*`, `spellsword_*`, `alchemist_*`). Character names (e.g., *Nyx*, *Roa*, *Soren*, *Lyra*) are strictly for in-game display.
> - **Legacy cleanup required:** Existing codebase files (`src/data/spells.ts`, `src/data/classes.ts`, and any referencing engine/test files) currently use character names in code identifiers (e.g., `bram_*`, `lina_*`, `mila_*`, `orin_*`, `tink_*`, `vesper_*`, and the existing `kael_*`). These must be purged and migrated to class-name prefixes (`brawler_*`, `archer_*`, `healer_*`, `tank_*`, `artificer_*`, `summoner_*`, etc.).

---

## 1. Elemental Balance Matrix (12 Total Classes)

Adding these 4 classes assigns every element exactly **2 new classes**, preserving perfect global balance (**6 classes per element**). Display names are UI-only.

| Class (`classId`) | Way 1 | Way 2 | Way 3 | Status |
| --- | --- | --- | --- | --- |
| `brawler` | `earth` | `fire` | `wind` | Existing |
| `archer` | `wind` | `fire` | `water` | Existing |
| `healer` | `light` | `water` | `wind` | Existing |
| `tank` | `earth` | `light` | `dark` | Existing |
| `artificer` | `fire` | `earth` | `light` | Existing |
| `summoner` | `water` | `earth` | `dark` | Existing |
| `mage` | `fire` | `water` | `dark` | Existing |
| `martial` | `wind` | `light` | `dark` | Existing |
| **`assassin`** *(display: Nyx)* | **`dark`** (Crit/Burst) | **`earth`** (Trap Network) | **`wind`** (Escalating Poison) | **New** |
| **`placer`** *(display: Roa)* | **`water`** (Debuff/Pull) | **`wind`** (Mobility/Swap) | **`earth`** (Res/Throw Synergy) | **New** |
| **`spellsword`** *(display: Soren)* | **`light`** (Wards/Boosts) | **`fire`** (Mid-Range AoE Magic) | **`dark`** (Arcane Blade/Siphon) | **New** |
| **`alchemist`** *(display: Lyra)* | **`fire`** (Volatile/Ignite) | **`water`** (Elixir/Mist) | **`light`** (Radiant/Catalyst) | **New** |

**Element counts across all 12 classes:** Earth `6` · Wind `6` · Fire `6` · Water `6` · Light `6` · Dark `6`.

---

## 2. New Engine Primitives Required

Before implementing the 4 classes, extend `src/types.ts`, `src/engine/combat.ts`, and `src/engine/ai.ts` with these 7 reusable primitives:

1. **Global Crit System + Tactical Crit Triggers**
   - Add `critChance: number` (default `5%`) and `critMult: number` (default `1.5×`) to `StatBlock`, `ItemStats`, and `BuffStat` (`'crit_chance' | 'crit_mult'`).
   - Add optional `guaranteedCritIf?: ('backstab' | 'from_invisibility' | 'target_marked' | 'target_below_hp_pct')[]` and `critBonusMult?: number` on `Spell`.
   - Backstab = attacker stands in the opposite facing cone of target.

2. **Dofus Sram Invisibility**
   - Add `invisibleTurns: number`, `lastSeenPos?: GridPos` on `CombatUnit`.
   - Add `breaksInvisibility?: boolean` on `Spell` (defaults to `true` for direct damage spells, and **`false` for placing traps, applying indirect poisons, self-buffs, and non-damaging placement**).
   - **Rule:** Placing traps MUST NOT break invisibility, just like applying indirect poisons. Triggered traps also do not reveal the invisible owner.
   - **AI rules:** Enemies cannot directly target an invisible unit; they move/AoE around `lastSeenPos`. Stepping into an invisible unit's cell or hitting it with an AoE reveals it. Breaking invisibility via a direct-damage spell triggers **Ambush Crit** (guaranteed crit + bonus damage).

3. **Trap Networking (`Sram réseau`)**
   - Extend `triggerTrapAt()` and push/pull resolution in `src/engine/combat.ts` so a trap whose effect moves a unit (`push` / `pull`) immediately checks the landing cell for another trap and chains recursively.
   - Guard against infinite loops with `maxChainDepth = 12` and optional `chainBonusPct = +10%` per chained trap in the same sequence.
   - Support directional trap push/pull (`pushFromCenter: true` or fixed direction set on cast).

4. **Escalating Poison / Debilitating Stages**
   - Extend `StatusEffect` (`kind: 'poison'`) with `escalating?: boolean` and `turnsActive?: number`.
   - On each turn tick, escalating poisons increment `turnsActive`:
     - **Turn 1:** Base DoT
     - **Turn 2:** Base DoT + `-1 MP` (1 turn)
     - **Turn 3+:** Base DoT + `-1 AP` & `vulnerable +15%` (1 turn)

5. **Carry & Throw (Placer Core)**
   - Add `carriedUnitId?: string` and `carriedById?: string` on `CombatUnit`.
   - New `SpellEffect` kinds: `{ kind: 'carry'; target: 'ally' | 'enemy' | 'unit' }` and `{ kind: 'throw'; range: number }`.
   - While carrying: mover carries the target onto every tile entered; target cannot be displaced independently. Enemies tagged `heavyLocker` or bosses with `juggernaut` resist Carry.
   - On Throw: lands on an empty cell within range. **Allies** land safely (optional shield/buff). **Enemies** take collision/fall damage and immediately trigger traps/puddles on landing.

6. **Arcane Charge (Spellsword Weaving)**
   - Add `arcaneCharge: number` (0 to 5) on `CombatUnit`.
   - New `SpellEffect` / `Spell` fields: `chargeGain?: number`, `chargeConsume?: number` (empowers damage/AoE/shield per stack spent).
   - Design rhythm: **Melee spells** build Arcane Charge; **mid-range magic AoEs** consume it for amplified bursts and grant mobility/self-boosts to weave back in.

7. **Dual-Effect Puddles & Cross-Element Reactions (Alchemist Core)**
   - Extend `ZoneKind` with `'puddle'`, adding `element: ElementId`, `allyEffects: ZoneEffect[]`, `enemyEffects: ZoneEffect[]` on `GroundZone`.
   - Placing a puddle of Element B overlapping an existing puddle of Element A consumes the overlapping cells and triggers a **Chemical Reaction**:
     - **Fire + Water → `Scalding Steam`:** Immediate AoE Water/Fire damage + applies `range -2` / `ap_drain 1` to enemies in area.
     - **Fire + Light → `Solar Flare`:** High burst Fire/Light damage + grants nearby allies `+15% all_elem` (2 turns).
     - **Water + Light → `Elixir Mist`:** AoE heal + cleanse 1 debuff on allies + `-15% all_res` on enemies (2 turns).

---

## 3. Class 1 — `assassin` *(display name: Nyx)*

**Elements:** Dark (Crit & Burst) · Earth (Trap Network) · Wind (Escalating Poisons) · Neutral  
**Base Stats:** `HP 88` · `AP 6` · `MP 4` · `Init 130` · `Guile 14` · `Crit 15%` · `Crit Mult 1.6×`  
**Identity:** High-tempo trickster who either deletes marked/isolated targets from invisibility, builds multi-trap chain networks (`Sram réseau`), or bleeds down tanks with escalating poisons while staying hidden.

### Dark Way — Critical & Burst

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `assassin_shadow_shiv` | Shadow Shiv | 1 | 2 | 1 (any) | Yes | single | 0 / 3 | 17 Dark dmg; guaranteed crit from stealth/backstab | +20% crit mult |
| `assassin_mark_prey` | Mark for Death | 1 | 2 | 2–5 (any) | Yes | single | 1 / 1 | 10 Dark dmg; marks target (next crit +25%, enables guaranteed crit) | Also shreds 15% Dark res |
| `assassin_throat_slit` | Throat Slit | 4 | 3 | 1 (any) | Yes | single | 1 / 1 | 26 Dark dmg; +35% dmg if target < 40% HP; breaks stealth | Refund 1 AP on kill |
| `assassin_dusk_fang` | Dusk Fang | 9 | 3 | 1–3 (linear) | Yes | single | 1 / 1 | Dash to tile behind enemy (`jump_behind`) + 20 Dark dmg | Applies 15% `vulnerable` |
| `assassin_eclipse_execute` | Eclipse Execute | 15 | 4 | 1–2 (any) | Yes | single | 2 / 1 | 36 Dark dmg; guaranteed crit vs marked or from stealth; +15% per debuff | CD reduced by 1 on crit kill |

### Earth Way — Trap Network (`Sram réseau`)

> **Stealth Rule:** Placing traps MUST NOT break invisibility (`breaksInvisibility: false`), just like applying indirect poisons. Trap triggers also keep the owner invisible.

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `assassin_snare_trap` | Snare Trap | 1 | 2 | 1–4 (any) | No | single | 0 / 2 | Trap (3t): 16 Earth dmg + `mp_drain 1` — **no stealth break** | Triggers `cross1` splash |
| `assassin_repel_trap` | Repel Trap | 1 | 2 | 1–4 (any) | No | single | 0 / 2 | Trap (3t): 12 Earth dmg + `push 2` (chains into traps) — **no stealth break** | Push distance becomes 3 |
| `assassin_drag_trap` | Dragline Trap | 4 | 3 | 1–5 (any) | No | single | 1 / 2 | Trap (3t): 14 Earth dmg + `pull 2` toward trap center (`cross1`) — **no stealth break** | +15% dmg if chained |
| `assassin_quicksand_trap` | Quicksand Trap | 9 | 3 | 1–5 (any) | No | `cross1` | 2 / 1 | Trap (3t): 20 Earth dmg + `-2 MP` & `-15% Earth res` — **no stealth break** | Adds `grappled` 1t |
| `assassin_cataclysm_trap` | Cataclysm Mine | 15 | 4 | 1–4 (any) | No | `circle1` | 2 / 1 | Trap (4t): 32 Earth dmg + `push 2` outward (chains into traps) — **no stealth break** | +20% chain escalation |

### Wind Way — Indirect Damage & Escalating Poisons

*Pure poison applications have `breaksInvisibility: false`.*

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `assassin_venom_dart` | Venom Dart | 1 | 2 | 2–5 (any) | Yes | single | 0 / 2 | 8 Wind escalating poison (3t) — **no stealth break** | +3 poison base dmg |
| `assassin_corrosive_mist` | Corrosive Mist | 1 | 3 | 1–4 (any) | Yes | `cross1` | 1 / 1 | 10 Wind dmg + 6 Wind escalating poison (2t) | AoE upgrades to `circle1` |
| `assassin_rupture_gale` | Rupture Gale | 4 | 3 | 1–4 (any) | Yes | single | 1 / 1 | 14 Wind dmg; immediately ticks all poisons on target once | Doesn't consume turnsLeft |
| `assassin_pandemic_lash` | Pandemic Lash | 9 | 3 | 1–4 (any) | Yes | single | 2 / 1 | Spreads target's poisons to enemies within 2 tiles | Spread adds +1 turn |
| `assassin_wither_tempest` | Wither Tempest | 15 | 4 | 1–5 (any) | Yes | `circle1` | 2 / 1 | 14 Wind escalating poison (3t) + starts at Stage 2 (`-1 MP`) | Enemies tick `-1 AP` immediately |

### Neutral Way — Stealth, Placement & Utility

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `assassin_vanish` | Vanish | 1 | 2 | 0 (self) | No | self | 3 / 1 | Enter Invisibility (2t), `+1 MP` (1t) | Duration +1t (3t) |
| `assassin_fear_shove` | Dread Shove | 2 | 2 | 1–2 (linear) | Yes | single | 1 / 2 | `push 3` (no direct dmg, safe for stealth; triggers traps) | Works on diagonal |
| `assassin_shadow_step` | Shadow Step | 6 | 2 | 1–3 (any) | No | empty | 2 / 1 | Teleport to empty cell (no stealth break) | Range +1 |
| `assassin_phantom_swap` | Phantom Swap | 11 | 2 | 1–4 (any) | No | unit | 2 / 1 | Swap positions with any ally/enemy (triggers traps on enemy) | Grants 15% `crit_chance` |
| `assassin_trap_detonate` | Master Detonator | 17 | 2 | 1–6 (any) | No | any | 3 / 1 | Force-trigger any friendly trap immediately (no stealth break) | +25% bonus chain dmg |

---

## 4. Class 2 — `placer` *(display name: Roa)*

**Elements:** Water (Debuffs & Pulls) · Wind (Mobility & Repositioning) · Earth (Res & Throw Synergy) · Neutral  
**Base Stats:** `HP 118` · `AP 6` · `MP 4` · `Init 112` · `Guile 14` · `Crit 8%` · `Crit Mult 1.5×`  
**Identity:** Free-flowing battlefield conductor (no stances) who carries and throws allies or enemies, shreds resistances, stacks her own durability, and turns terrain/traps/puddles into lethal weapons.

### Water Way — Debuffs, Vulnerability & Pulls

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `placer_undertow` | Undertow | 1 | 2 | 2–5 (linear) | Yes | single | 0 / 2 | 13 Water dmg + `pull 2` | Pull distance becomes 3 |
| `placer_brine_splash` | Brine Splash | 1 | 3 | 1–4 (any) | Yes | `cross1` | 0 / 2 | 15 Water dmg + `-15% all_res` (2t) | Shred becomes -20% |
| `placer_mire_bind` | Mire Bind | 4 | 3 | 1–4 (any) | Yes | single | 1 / 1 | 18 Water dmg + `mp_drain 2` & `vulnerable 15%` (1t) | Adds `ap_drain 1` |
| `placer_vortex_draw` | Vortex Draw | 9 | 3 | 1–4 (any) | No | `circle1` | 2 / 1 | 16 Water dmg; pulls all units in `circle1` toward center | Also hits center for +8 |
| `placer_abyssal_dread` | Abyssal Verdict | 15 | 4 | 1–4 (any) | Yes | `cross1` | 2 / 1 | 26 Water dmg + `vulnerable 25%` & `-20% all_res` (2t) | Cleanse 1 buff from enemies |

### Wind Way — High Mobility & Repositioning

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `placer_gale_kick` | Gale Kick | 1 | 2 | 1 (linear) | Yes | single | 0 / 2 | 14 Wind dmg + `push 2` | Self gains `+1 MP` (1t) |
| `placer_slipstream` | Slipstream | 1 | 2 | 1–4 (any) | No | ally | 1 / 1 | Swap with ally + both gain `+1 MP` (1t) | Grants 14 shield to ally |
| `placer_cyclone_leap` | Cyclone Leap | 4 | 3 | 1–4 (any) | No | empty | 1 / 1 | Teleport + 15 Wind dmg `cross1` pushing away 1 | AoE upgrades to `ring1` |
| `placer_tailwind_surge` | Tailwind Surge | 9 | 3 | 0–3 (any) | No | `cross1` | 2 / 1 | Allies gain `+2 MP` (1t) & `+15% wind_res` (2t) | Also cleanses 1 debuff |
| `placer_tempest_toss` | Tempest Toss | 15 | 4 | 1–4 (any) | Yes | `circle1` | 2 / 1 | 24 Wind dmg + `push 3` outward from center | +50% collision bonus dmg |

### Earth Way — Resistance, Guard & Throw Synergy

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `placer_stone_palm` | Stone Palm | 1 | 2 | 1 (any) | Yes | single | 0 / 2 | 16 Earth dmg + self `+10% all_res` (2t, stacks) | +15% res per stack |
| `placer_quake_slam` | Quake Slam | 1 | 3 | 1–2 (linear) | Yes | `staff` | 0 / 2 | 19 Earth dmg + `mp_drain 1` | Self gains 16 shield |
| `placer_bulwark_throw` | Bulwark Impact | 4 | 3 | 1–3 (any) | Yes | single | 1 / 1 | 22 Earth dmg (or +10 bonus if target was thrown this turn) | Applies `taunt 1t` |
| `placer_granite_skin` | Granite Skin | 9 | 2 | 0 (self) | No | self | 2 / 1 | `+25% all_res` & `28 shield` (2t) | Reflects 10% dmg while active |
| `placer_tectonic_drop` | Tectonic Drop | 15 | 4 | 1–2 (any) | No | `circle1` | 2 / 1 | 30 Earth dmg + `-15% earth_res` + `vulnerable 15%` | +12 bonus if holding target |

### Neutral Way — Carry, Throw & Support

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `placer_hoist` | Hoist | 1 | 1 | 1 (any) | Yes | unit | 0 / 2 | **Carry** adjacent ally or enemy (drop safe if used again) | Costs 0 AP once/turn |
| `placer_hurl` | Hurl | 2 | 2 | 1–5 (any) | No | empty | 0 / 2 | **Throw** carried unit to empty cell (enemies take fall dmg + trigger zones) | Range becomes 6 |
| `placer_anchor_ward` | Anchor Ward | 6 | 2 | 0–3 (any) | No | ally | 2 / 1 | Grant ally `25 shield` + `+15% all_res` (2t) | Duration +1t |
| `placer_rescue_pull` | Rescue Pull | 11 | 2 | 2–6 (linear) | No | ally | 2 / 1 | Pull ally safely adjacent to Placer + cleanse 1 debuff | Grants `+1 MP` to ally |
| `placer_colossus_pact` | Colossus Pact | 17 | 3 | 0 (self) | No | self | 3 / 1 | `+1 AP`, `+1 MP`, `+20% all_res`, immune to push/pull (2t) | Also shields nearby allies 20 |

---

## 5. Class 3 — `spellsword` *(display name: Soren)*

**Elements:** Light (Boosts & Protection) · Fire (Mid-Range Large AoE Magic) · Dark (Melee Cleave & Siphon) · Neutral  
**Base Stats:** `HP 106` · `AP 6` · `MP 4` · `Init 115` · `Guile 12` · `Crit 10%` · `Crit Mult 1.5×`  
**Identity:** Melee ↔ Magic weaver powered by **Arcane Charge** (0–5 stacks). Melee strikes build stacks; mid-range Fire/Light AoEs consume stacks for amplified blasts and self-boosts to dart back into melee.

### Light Way — Boosts, Wards & Empowered Cleave

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `spellsword_sun_edge` | Sun Edge | 1 | 2 | 1 (any) | Yes | single | 0 / 2 | 16 Light dmg; **+1 Arcane Charge**; self `+10% all_elem` (2t) | +1 shield per hit |
| `spellsword_aegis_arc` | Aegis Arc | 1 | 3 | 1 (linear) | Yes | `staff` | 0 / 2 | 18 Light dmg; **+1 Charge**; grants self/ally in arc `14 shield` | Shield becomes 20 |
| `spellsword_prism_wave` | Prism Wave | 4 | 3 | 2–4 (any) | Yes | `cross1` | 1 / 1 | 20 Light dmg; **consumes up to 2 Charges** (+8 dmg & +6 ally shield/stack) | AoE becomes `circle1` |
| `spellsword_radiant_lunge` | Radiant Lunge | 9 | 3 | 2–4 (linear) | Yes | single | 1 / 1 | Charge enemy + 20 Light dmg + self `20 shield` + **+1 Charge** | Cleanse 1 debuff on self |
| `spellsword_halo_nova` | Halo Nova | 15 | 4 | 0–3 (any) | No | `circle2` | 2 / 1 | 26 Light dmg; **consumes up to 3 Charges** (+10 dmg/stack); allies +15 shield | Grants `+15% all_res` (1t) |

### Fire Way — Mid-Range Large AoE Magic

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `spellsword_ember_sigil` | Ember Sigil | 1 | 3 | 2–5 (any) | Yes | `cross1` | 0 / 2 | 18 Fire dmg; **consumes up to 1 Charge** (+10 dmg) | Applies 5 Fire burn (2t) |
| `spellsword_flame_sweep` | Flame Sweep | 1 | 3 | 1 (linear) | Yes | `cone` | 0 / 2 | 19 Fire dmg; **+1 Charge** | `+1 MP` (1t) on hit |
| `spellsword_cinder_burst` | Cinder Burst | 4 | 4 | 2–5 (any) | Yes | `circle1` | 1 / 1 | 24 Fire dmg; **consumes up to 2 Charges** (+10 dmg/stack) | Self `+15% all_elem` (1t) |
| `spellsword_pyre_step` | Pyre Step | 9 | 3 | 2–4 (any) | No | empty | 2 / 1 | Teleport; 18 Fire dmg `ring1` around destination; **+1 Charge** | Leaves 5 Fire burn |
| `spellsword_meteor_arcana` | Meteor Arcana | 15 | 4 | 2–5 (any) | Yes | `circle2` | 2 / 1 | 30 Fire dmg; **consumes up to 3 Charges** (+12 dmg/stack) | Adds `vulnerable 15%` |

### Dark Way — Melee AoE & Siphon

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `spellsword_void_slash` | Void Slash | 1 | 2 | 1 (any) | Yes | single | 0 / 3 | 15 Dark dmg; heals 30% dealt; **+1 Charge** | +5% crit chance |
| `spellsword_reaper_arc` | Reaper Arc | 1 | 3 | 1 (linear) | Yes | `staff` | 0 / 2 | 19 Dark dmg + `-10% dark_res` (2t); **+1 Charge** | Res shred becomes -18% |
| `spellsword_dusk_cleave` | Dusk Cleave | 4 | 3 | 0 (self) | No | `ring1` | 1 / 1 | 22 Dark dmg; **+1 Charge** (per 2 targets hit, max +2) | Heals 8 per target hit |
| `spellsword_shadow_lance` | Shadow Lance | 9 | 3 | 2–5 (linear) | Yes | `line2` | 1 / 1 | 22 Dark dmg; **consumes up to 2 Charges** (+9 dmg & +10% life steal/stack) | Range +1 |
| `spellsword_umbral_storm` | Umbral Storm | 15 | 4 | 1–2 (linear) | Yes | `hammer` | 2 / 1 | 32 Dark dmg; **consumes up to 3 Charges** (+10 dmg/stack) + heals 25% dealt | Refunds 1 Charge on kill |

### Neutral Way — Weaving, Mobility & Protection

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `spellsword_arcane_edge` | Arcane Edge | 1 | 1 | 0 (self) | No | self | 2 / 1 | Gain **+2 Arcane Charges** + `+15% all_elem` (2t) | Grants +10% crit (1t) |
| `spellsword_blink_strike` | Blink Strike | 2 | 2 | 1–3 (any) | No | empty | 2 / 1 | Teleport to empty cell + `+1 MP` (1t) | Range +1 |
| `spellsword_runic_ward` | Runic Ward | 6 | 2 | 0–2 (any) | No | ally | 2 / 1 | Grant `22 shield` (+5 per Charge held, not consumed) | Cleanse 1 debuff |
| `spellsword_spell_parry` | Spell Parry | 11 | 2 | 0 (self) | No | self | 3 / 1 | `+20% all_res` (2t); next hit received grants **+1 Charge** | Grants `20 shield` |
| `spellsword_convergence` | Convergence | 17 | 2 | 0 (self) | No | self | 3 / 1 | Fill to **5 Arcane Charges** + `+1 AP` (1t) | `+15% crit_mult` (1t) |

---

## 6. Class 4 — `alchemist` *(display name: Lyra)*

**Elements:** Fire (Volatile Flasks & Ignite) · Water (Elixir & Mist Puddles) · Light (Radiant Buffs & Catalysts) · Neutral  
**Base Stats:** `HP 92` · `AP 6` · `MP 3` · `Init 110` · `Guile 16` · `Crit 8%` · `Crit Mult 1.5×`  
**Identity:** Area-control chemist who tosses dual-effect **Puddles** that help allies and hurt enemies simultaneously — then overlaps different elemental puddles to trigger **Chemical Reactions** (*Scalding Steam*, *Solar Flare*, *Elixir Mist*).

### Fire Way — Volatile Flasks & Ignite

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alchemist_ember_flask` | Ember Flask | 1 | 2 | 2–5 (any) | Yes | single | 0 / 2 | 15 Fire dmg; leaves **Fire puddle** (2t: enemies 6 Fire; allies `+10% all_elem`) | Puddle becomes `cross1` |
| `alchemist_alembic_toss` | Alembic Toss | 1 | 3 | 2–5 (any) | Yes | `cross1` | 0 / 2 | 16 Fire dmg; leaves **Fire puddle** (`cross1`, 2t) | +3 puddle Fire dmg |
| `alchemist_flash_burn` | Flash Burn | 4 | 3 | 1–4 (any) | Yes | `cross1` | 1 / 1 | 20 Fire dmg + `-15% fire_res` (2t); ignites existing puddles for +10 | AoE becomes `circle1` |
| `alchemist_magma_vial` | Magma Vial | 9 | 3 | 2–5 (any) | No | `circle1` | 2 / 1 | 22 Fire dmg; leaves **Fire puddle** (`circle1`, 3t: enemies `vulnerable 10%`) | Allies gain `+1 MP` inside |
| `alchemist_inferno_distill` | Inferno Distillate | 15 | 4 | 2–5 (any) | No | `circle1` | 2 / 1 | 30 Fire dmg; **double-triggers reactions** on overlapped puddles | Leaves 3t scorched puddle |

### Water Way — Elixir Puddles & Debuffs

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alchemist_tonic_flask` | Tonic Flask | 1 | 2 | 1–5 (any) | Yes | single | 0 / 2 | Ally heal 16 / enemy 13 Water dmg; leaves **Water puddle** (2t: ally +6 heal / enemy `-1 MP`) | Puddle becomes `cross1` |
| `alchemist_mist_bomb` | Mist Bomb | 1 | 3 | 2–5 (any) | Yes | `cross1` | 0 / 2 | 14 Water dmg; leaves **Water puddle** (`cross1`, 2t: ally +8 heal / enemy `-10% all_res`) | Duration +1t |
| `alchemist_frost_brine` | Frost Brine | 4 | 3 | 1–4 (any) | Yes | `cross1` | 1 / 1 | 18 Water dmg + `mp_drain 1`; leaves Water puddle (`cross1`, 2t) | Adds `ap_drain 1` |
| `alchemist_soothing_pool` | Soothing Pool | 9 | 3 | 1–5 (any) | No | `circle1` | 2 / 1 | Ally heal 22; leaves **Water puddle** (`circle1`, 3t: cleanse 1/turn on enter) | Allies also gain `12 shield` |
| `alchemist_deluge_flask` | Deluge Flask | 15 | 4 | 2–5 (any) | No | `circle2` | 2 / 1 | 22 Water dmg / 22 ally heal; massive **Water puddle** (`circle2`, 2t) | Triggers reactions twice |

### Light Way — Radiant Catalysts & Buff Puddles

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alchemist_lumen_vial` | Lumen Vial | 1 | 2 | 2–5 (any) | Yes | single | 0 / 2 | 14 Light dmg; leaves **Light puddle** (2t: allies `10 shield`; enemies `-10% all_res`) | Puddle becomes `cross1` |
| `alchemist_sun_elixir` | Sun Elixir | 1 | 3 | 1–5 (any) | Yes | `cross1` | 0 / 2 | Allies `+15% all_elem` (2t) / enemies 15 Light dmg; leaves **Light puddle** (`cross1`, 2t) | Duration +1t |
| `alchemist_purify_spray` | Purify Spray | 4 | 3 | 1–4 (any) | Yes | `cross1` | 1 / 1 | Cleanse 1 debuff on allies / 18 Light dmg on enemies; leaves Light puddle | Cleanse becomes 2 |
| `alchemist_golden_catalyst` | Golden Catalyst | 9 | 3 | 2–5 (any) | No | `circle1` | 2 / 1 | 20 Light dmg; expands any touched puddle by 1 tile radius & refreshes +1t | Allies gain `+1 AP` (1t) |
| `alchemist_panacea_flask` | Panacea Flask | 15 | 4 | 1–5 (any) | No | `circle1` | 2 / 1 | Allies `26 shield` + `+15% all_res` (2t) / enemies `26 Light dmg` + `vulnerable 20%` | Leaves Light puddle (3t) |

### Neutral Way — Mixing, Propulsion & Utility

| ID | Name | Lvl | AP | Range (Type) | LoS | AoE | CD / Turn | Effects | Rank-3 Perk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alchemist_splash_step` | Splash Step | 1 | 2 | 1–3 (any) | No | empty | 2 / 1 | Dash to empty cell; leaves tiny 1-turn hazard/heal puddle behind | Range +1 |
| `alchemist_stir_draft` | Stirring Draft | 2 | 2 | 1–4 (any) | Yes | `cross1` | 1 / 2 | Push enemies 1 tile toward center of nearest puddle (triggers enter effects) | Push distance becomes 2 |
| `alchemist_distill` | Distill | 6 | 2 | 0 (self) | No | self | 3 / 1 | `+1 AP` & `+20% guile` (2t) | Also refreshes lowest CD |
| `alchemist_volatile_mix` | Volatile Mix | 11 | 2 | 1–5 (any) | No | any | 2 / 1 | Force-trigger a chosen puddle's immediate tick on all occupants | +30% reaction bonus |
| `alchemist_magnum_opus` | Magnum Opus | 17 | 3 | 2–5 (any) | No | `circle1` | 4 / 1 | Triggers **all 3 reactions** (*Steam*, *Flare*, *Mist*) in a single `circle1` | Leaves 2t prismatic puddle |
