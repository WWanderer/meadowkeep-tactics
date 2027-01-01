# Rework for the Berserker Class

## Design Goals & Core Rules
* **Elements:** Fire / Wind (Air) / Earth *(replaces Dark)* / Neutral.
* **Identity & Tuning:** Currently, the Berserker is too weak and lacks a strong identity because it damages itself too much for the boosts it gains.
* **Passive Curve:** Scales linearly up to `+33%` final damage dealt (`×1.33`) and `-33%` final damage received (`×0.67`) at `25%` max HP remaining. Both are true multiplicative final-damage modifiers, separate from elemental resistance (so Earth's `+all_res` stacks cleanly without colliding with `PLAYER_RES_CAP`).
* **Self-Damage Floor:** All self-damaging spells clamp HP at `25%` max HP (e.g., casting a `10%` self-damage spell at `28%` HP only costs `3%` HP; at `≤25%` HP it costs `0`). Self-damage bypasses shields.
* **Lifesteal:** Fixed at `50%` of damage dealt across all lifesteal spells.
* **Range:** All spells have fixed range (`rangeModifiable: false`).
* **Notation:** `c/t` = casts per turn, `CD` = cooldown (turns), `R3` = spell rank 3.
* **Spell-Level Scaling Scope:** Fits into the existing Rank 1/2/3 (`1.0× / 1.2× / 1.4×` + R3 perk) system for now.
* **Out of Scope (TODO):** Reworking R3 spell perks / adding a generic per-rank override table so spells scale non-damage stats (range, pull distance, CD, exact crit %) across ranks.

---

## Fire Spell List
**Identity:** Highest raw damage output.

| Spell | Lvl | AP | Range (Fixed) | Shape / AoE | CD / c/t | Self-Dmg | Rank 1 Effect | R3 Perk |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: | :--- | :--- |
| **Cinder Leech** | 1 | 3 | 1–3 (any, LoS) | `single` | 0 / 2 | 0% | 17 Fire dmg (`50%` lifesteal) | `+15% Power` |
| **Searing Sweep** | 1 | 2 | 1–3 (linear, LoS) | `staff` | 0 / 2 | 0% | 13 Fire dmg, push `1` | `+1 Push/Pull` *(push 2 at R3; per-rank range deferred to TODO)* |
| **Crimson Nova** | 4 | 4 | 1–2 (any, LoS) | `circle2` | 0 / 1 | 0% | 20 Fire dmg (`50%` lifesteal); steals `20%` `all_elem` per enemy hit for `2t` (uncapped per cast, max `1` active buff — recasting overrides previous) | `+15% Power` |
| **Thermal Sunder** | 9 | 3 | 1–3 (any, LoS) | `cross1` | 0 / 1 | 5% | 24 Fire dmg, `-15%` `all_res` (`2t`) | `+1 Turn` *(alt: `-20%` `all_res` at R3)* |
| **Infernal Pyre** | 15 | 4 | 0–3 (any, LoS, target `any`) | `cross2` | 0 / 2 | 10% | 28 Fire dmg (ignores allies, no target entity needed); self `+20%` `all_elem` (`2t`) | `+15% Power` |

---

## Air / Wind Spell List
**Identity:** High mobility and micro-placement (low-range swaps, displacement).

| Spell | Lvl | AP | Range (Fixed) | Shape / AoE | CD / c/t | Self-Dmg | Rank 1 Effect | R3 Perk |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: | :--- | :--- |
| **Gale Reaver** | 1 | 3 | 1–2 (any, LoS) | `cross1` | 0 / 2 | 0% | 16 Wind dmg (`50%` lifesteal) | `+15% Power` |
| **Mirror Flank** | 1 | 2 | 1–2 (any, LoS, target `unit`) | `single` | 0 / 2 | 0% | 13 Wind dmg (enemies only). Teleports symmetrically across target; swaps if occupied. If landing tile is OOB/unwalkable, still deals damage without moving; if occupied by immobile unit, no swap | `+1 Range` |
| **Tempest Switch** | 4 | 2 | 1–3 (any, no LoS, target `unit`) | `single` | 1 / 1 | 0% | Swap positions; 14 Wind dmg (enemies only) | `+1 Range` *(keeps 1t CD)* |
| **Vortex Leap** | 9 | 3 | 1–3 (any, no LoS, target `empty`) | `cross1` (excl. center) | 1 / 1 | 5% | Jump to tile; 20 Wind dmg to enemies in `cross1` (excl. center) and push all units in `cross1` back `1` | `+1 Push/Pull` |
| **Cyclone Draw** | 15 | 4 | 1–3 (any, LoS, target `any`) | `circle2` | 0 / 2 | 10% | 24 Wind dmg (enemies only, no target entity needed); pulls all units in zone `2` tiles toward Berserker | `+15% Power` |

---

## Earth Spell List *(replaces Dark)*
**Identity:** Tanky hindrance playstyle; self-shields, grants resistances, and removes flee chance.

| Spell | Lvl | AP | Range (Fixed) | Shape / AoE | CD / c/t | Self-Dmg | Rank 1 Effect | R3 Perk |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: | :--- | :--- |
| **Granite Bite** | 1 | 3 | 0–0 (self) | `cross1` | 0 / 2 | 0% | 16 Earth dmg (`50%` lifesteal) | `+15% Power` |
| **Quake Hook** | 1 | 2 | 1–3 (linear, LoS) | `staff` | 0 / 2 | 0% | 12 Earth dmg, pull `1` | `+1 Push/Pull` *(pull 2 at R3; per-rank range deferred to TODO)* |
| **Dust Cloud** | 4 | 3 | 1–2 (any, LoS, target `any`) | `circle2` | 1 / 1 | 0% | 18 Earth dmg, `-20` Flee (`2t`) | `+1 Turn` |
| **Ironclad Strike** | 9 | 3 | 1–1 (any, LoS) | `single` | 0 / 2 | 0% | 20 Earth dmg; grants a `2t` stack (max `3` stacks): `+4%` `all_res` (`+5%` R2 / `+6%` R3) **and** `+5` base dmg to subsequent Ironclad Strikes per active stack (both expire together after `2t`) | `+15% Power` |
| **Tectonic Bastion** | 15 | 4 | 0–0 (self) | `circle2` | 0 / 2 | 10% | 22 Earth dmg (ignores allies); grants `5%` max HP shield **per enemy hit** *(max `1` active application per source via `addShieldToUnit` — recasting refreshes with the new value rather than stacking)* | `+15% Power` |

---

## Neutral Spell List
**Identity:** Displacement, sustain, and low-HP risk/reward tools.

| Spell | Lvl | AP | Range (Fixed) | Shape / AoE | CD / c/t | Self-Dmg | Rank 1 Effect | R3 Perk |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: | :--- | :--- |
| **Blood Pull** | 1 | 2 | 1–5 (linear, LoS, target `unit`) | `single` | 0 / 1 | 0% | Pulls target `3` tiles, no damage *(target design: pull `2/3/4`, range `3/5/7` once per-rank TODO lands)* | `+1 Push/Pull` |
| **Transposition** | 2 | 2 | 1–5 (any, no LoS, target `unit`) | `single` | 2 / 1 | 0% | Swaps positions with target *(per-rank range + CD scaling deferred to TODO)* | `-1 CD` |
| **Coagulation** | 6 | 2 | 0–0 (self) | `single` | 3 / 1 | 0% | Shield for `15%` max HP (`2t`, scales `15%` / `18%` / `21%`) + `cleanse 1` | `+1 Turn` |
| **Blood Rage** | 12 | 2 | 0–0 (self) | `single` | 4 / 1 | 0% | Grants `crit_chance` for `2t`, snapshotted at cast time by missing HP (max at `25%` HP): `10% + (0–10%)` at R1 *(max `+20%`; scales via rank mult to `12% + (0–12%)` R2 / `14% + (0–14%)` R3; exact custom table deferred to TODO)* | `+1 Turn` |
| **Undying Grit** | 18 | 2 | 0–0 (self) | `single` | 6 / 1 | 0% | `1t` undying state (until start of next turn): every lethal hit including poison/hazards clamps HP to `1` instead of killing | `-1 CD` *(5t at R3)* |

---

## Engine Changes Required (Next Step)
- [ ] **Passive final-damage multipliers:** Change `getBerserkerPassive` in `src/engine/combat.ts` to apply true `×(1 + bonus)` dealt and `×(1 - reduction)` taken (max `±33%` at `25%` HP), separate from `dmg_pct` and `PLAYER_RES_CAP`.
- [ ] **25% self-damage floor:** Clamp `applySpellSelfHpCost` at `Math.ceil(caster.maxHp * 0.25)` (costs `0` at or below `25%` HP; bypasses shields).
- [ ] **`all_elem` stat steal (override semantics):** Apply `-20% all_elem` (`2t`) to each enemy hit and a single overriding `+20% × hits` `all_elem` buff (`2t`) on the caster (recasting replaces the previous buff instance).
- [ ] **Symmetrical teleport/swap (`Mirror Flank`):** Compute landing tile across target; swap if occupied by movable unit; no-op movement if OOB/unwalkable/immobile while still applying damage.
- [ ] **Center-excluded AoE push (`Vortex Leap`):** Support jumping to target empty tile then damaging/pushing `cross1` excluding center.
- [ ] **Stacking `all_res` + spell base-dmg ramp (`Ironclad Strike`):** Add `ironclad_stack` (max `3` stacks, `2t` each, `+4/5/6% all_res`, `+5` base dmg per active stack on subsequent casts).
- [ ] **`% max HP` shield & conditional on-hit shield:** Support `maxHpPct` scaling for `Coagulation` and "grant shield if ≥1 enemy takes damage" for `Tectonic Bastion`.
- [ ] **Cast-snapshotted missing-HP crit buff (`Blood Rage`):** Compute `crit_chance` bonus at cast time based on missing HP (maxing at `25%` HP).
- [ ] **`undying` status (`Undying Grit`):** Clamp lethal HP loss (attacks, poison, hazards) to `1` HP until the start of the Berserker's next turn.
- [ ] **Dark → Earth migration:** Update `CLASS_ELEMENTS.berserker` in `src/data/classes.ts`, spell IDs/icons, and save sanitization in `src/engine/save.ts`.
