# Global `%elem` Buff & Debuff Scaling Problem

## Problem Statement
Flat `±%` elemental damage buffs and shreds (e.g. `+20% all_elem`, `-20% all_elem`) are tuned around early levels and lose almost all relative impact by level 20 — while flat `-elem` shreds do nothing against `0%`-elem early enemies because effective elemental % is clamped at `0`.

---

## Current Formulas
From `src/engine/combat.ts`:

```ts
raw = baseAmount * (1 + Math.max(0, elemPct) / 100) * (1 + damageBonusPct);
```

- `getEffectiveElemPct` sums base `elem[el]` + `all_elem` / elemental buffs + biome traits, clamped at `Math.max(0, ...)`.
- From `src/engine/progression.ts`:
  - `CHAR_POINTS_PER_LEVEL = 15` → `(level - 1) * 15` points (`285` points at level 20).
  - Decreasing ROI bracket cost (`elemNextPointCost`):
    - `0–100%` costs `1 pt/%` (`100` pts).
    - `100–200%` costs `2 pt/%` (`200` pts).
  - Dumping all `285` points into one element at level 20 yields **`192%`** from stats alone + `~50–120%` from gear = **`~240–310%` `elemPct`** (e.g. **`~270%`** typical).

---

## Relative Damage Impact of Flat `±20% all_elem`

Because buffs add to `elemPct` instead of multiplying final damage, the relative change is:

$$\text{rel\_change} = \frac{\Delta\text{elemPct}}{100 + \text{elemPct}}$$

| Level | Typical `elemPct` | Base Multiplier | `+20% all_elem` (Rel. Dmg) | `-20% all_elem` (Rel. Dmg) |
| :---: | :---: | :---: | :---: | :---: |
| **1** | `0%` | `1.00×` | **`+20.0%`** | **`0.0%`** *(clamped at `0`!)* |
| **5** | `60%` | `1.60×` | **`+12.5%`** | **`-12.5%`** |
| **10** | `130%` | `2.30×` | **`+8.7%`** | **`-8.7%`** |
| **20** | `270%` | `3.70×` | **`+5.4%`** | **`-5.4%`** |

### Dual Failure Mode
1. **Early game (`0%` elem):** Flat `-elem` shreds are completely dead against `0%`-elem enemies because `Math.max(0, ...)` clamps them away.
2. **Late game (`~270%` elem):** A `+20%` or `-20%` `all_elem` buff/debuff drops from `±20%` effective swing at level 1 down to **`±5.4%`** at level 20 — feeling negligible on classes like Berserker (`Crimson Nova`, `Infernal Pyre`), Artificer, Mage, and Martial Artist.

---

## Candidate Solutions (Ranked)

| # | Option | How It Works | Trade-Offs |
| :---: | :--- | :--- | :--- |
| **1** | **Use multiplicative `dmg_pct` for combat buffs/debuffs** *(Recommended)* | Switch in-combat `all_elem` buffs/shreds to final damage `%` (`1 + damageBonusPct`) instead of additive `elemPct`. | Scales identically at level 1 and level 20; works even on `0%`-elem enemies. Does **not** automatically affect `calcElementalHeal` unless heals also read a modifier. |
| **2** | **Scale flat `%elem` buffs/shreds with caster level** | Multiply buff/shred amount by a level factor (similar to `calcScaledShield`: `1 + (level - 1) * 0.08` or `+10%`/lvl) and allow negative `elemPct` down to a floor (e.g. `-25%`). | Keeps existing additive `%elem` stat identity and feeds heals naturally, but requires tuning a new scaling curve and carefully capping negative `elemPct`. |
| **3** | **Make `%elem` buffs percentage-of-current** | Apply `+20%` as `×1.20` on `(100 + elemPct)` rather than `+20` flat. | Mathematically equivalent to Option 1 for damage while still feeding elemental heal scaling. More confusing in tooltips unless clearly labeled as multiplicative. |

---

## Next Steps (When Ready)
- Audit all `all_elem` and single-element buff/shred spells in `src/data/spells.ts`.
- Decide between Option 1 (`dmg_pct`) and Option 2 (level-scaled flat `%elem` + negative floor).
- Update `calcElementalDamage` / `getEffectiveElemPct` in `src/engine/combat.ts` and add unit tests covering level 1 and level 20 edge cases.
