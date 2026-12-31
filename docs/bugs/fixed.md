# Fixed Bugs Post-Mortem

## Batch Summary

| Metric | Value |
| --- | --- |
| Date | 2026-12-28 |
| Commit | `0e4d85d` |
| Total Fixed | 12 |
| Severity Breakdown | 2 Critical · 4 High · 4 Medium · 2 Low |
| Oxlint Rules Added | 0 (none stem from JS/TS lintable patterns) |
| Regression Tests Added | 10 (5 in `tests/engine.test.ts` + 5 boss mechanic tests in `tests/procedural.test.ts`, plus test-suite deflake) |
| Final Test Status | 65/65 passing (5/5 deterministic consecutive runs) |
| Typecheck / Lint | `tsc --noEmit`: 0 errors · `oxlint --type-aware --quiet`: 0 errors (225 pre-existing warnings) |

### Rollup by Category

| Category | Count | Share | IDs |
| --- | --- | --- | --- |
| Combat / Engine | 3 | 25% | `BUG-001`, `BUG-002`, `BUG-011` |
| Boss Mechanics | 3 | 25% | `BUG-009`, `BUG-010`, `BUG-012` |
| UI / Visuals & Layout | 3 | 25% | `BUG-004`, `BUG-007`, `BUG-008` |
| Combat Input / UX | 2 | 17% | `BUG-005`, `BUG-006` |
| Progression / Data | 1 | 8% | `BUG-003` |

### Rollup by Root-Cause Tag

| Root-Cause Tag | Count | Share | Meaning |
| --- | --- | --- | --- |
| `cross-cutting-miss` | 4 | 33% | New mechanic added without updating a shared rule (`LoS`, death cleanup, defeat check, turn-advance) |
| `missing-feedback` | 3 | 25% | Feature existed in engine but lacked hover info, validation reason, or clear tooltip |
| `logic-drift` | 2 | 17% | Two code paths drifted out of sync (`castSpell` vs `previewSpellEffect`, `push_to_puddle` targeting) |
| `ux-ergonomics` | 1 | 8% | Post-cast / out-of-range selection state felt sticky |
| `data-mismatch` | 1 | 8% | Numeric balance constants copied inconsistently across classes |
| `css-stacking` | 1 | 8% | HUD container `z-index` trapped tooltips below sibling overlays |

---

## Bug Ledger

| ID | Category | Severity | Bug | Root-Cause Tag | Why It Appeared | Files | Preventive Measure | Lintable? | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `BUG-001` | Combat / Engine | Medium | Assassin still blocks LoS when invisible | `cross-cutting-miss` | `hasLineOfSight` only checked `u.alive` and wasn't updated when `invisibleTurns` and `carriedById` were introduced | `src/engine/grid.ts` | Skipped invisible/carried units in `blockers`; added deterministic LoS test in `tests/engine.test.ts` | No | `0e4d85d` |
| `BUG-002` | Combat / Engine | High | Spellsword damage preview ignores Arcane Charges | `logic-drift` | `previewSpellEffect` duplicated `castSpell` damage math without `chargeConsume`, `chargeDmgPerStack`, `chargeShieldPerStack`, or conditional bonuses | `src/engine/combat.ts` | Synced `previewSpellEffect` with `castSpell`; added `spellsword_ember_sigil` preview test in `tests/engine.test.ts` | No | `0e4d85d` |
| `BUG-003` | Progression / Data | Medium | Berserker & Paladin spells unlock at different levels (`1,1,2,4,6` / `1,2,2,4,6`) | `data-mismatch` | Early classes used old unlock curves that were never updated when the standard `1,1,4,9,15` / `1,2,6,12,18` curve was adopted | `src/data/spells.ts` | Aligned both classes; added data-invariant test across all 12 hero classes in `tests/engine.test.ts` | No | `0e4d85d` |
| `BUG-004` | UI / Visuals & Layout | Low | Dungeon map still has a parchment background | `cross-cutting-miss` | Dark theme migration updated CSS variables, missing inline SVG hex colors (`#f3e7c9`, `#bfa474`) and `nodeBgColor` in `hud.ts` | `src/ui/hud.ts` | Replaced inline SVG fills/strokes/labels with dark palette | No (inline SVG) | `0e4d85d` |
| `BUG-005` | Combat Input / UX | Low | Spells stay selected after casting | `ux-ergonomics` | `handleCombatClick` kept `selectedSpellId` active whenever AP and cooldown still allowed another cast | `src/main.ts` | Always clear `selectedSpellId = null` after a successful cast | No | `0e4d85d` |
| `BUG-006` | Combat Input / UX | Medium | Clicking outside spell range does not cancel selection | `ux-ergonomics` | Out-of-bounds clicks returned early and `'Out of range'` showed a toast instead of deselecting | `src/main.ts` | Clear `selectedSpellId` on out-of-bounds click and `'Out of range'` | No | `0e4d85d` |
| `BUG-007` | UI / Visuals & Layout | Medium | Combat Log overlaps Spell Tooltip when not full screen (`{09D6C0AB-893C-4F50-9CAC-DCBE475248CD}.png`) | `css-stacking` | `#hud-bottom` (`z-index: 10`) created a stacking context below `.combat-log` (`z-index: 12`), clipping `.spell-tooltip` | `src/styles.css` | Raised `#hud-bottom` to `z-index: 20` (and `#hud-top` to `26` for boss tooltip) | No (CSS) | `0e4d85d` |
| `BUG-008` | UI / Visuals & Layout | Medium | Special tiles have no hover info (had to path through them) | `missing-feedback` | `setInspectUnit` only inspected units; `pixiRenderer.ts` omitted `biomeHazardKind` in `getPathMoveCost` | `src/ui/hud.ts`, `src/main.ts`, `src/render/pixiRenderer.ts` | Added `getTileInspectInfo` for mud, all 7 hazards, water & visible zones; passed `biomeHazardKind` to path MP pill | No | `0e4d85d` |
| `BUG-009` | Boss Mechanics | Critical | Game doesn't end when boss defeats party (`{B84AD1DC-00D2-42E6-857B-DBB02B07C8B4}.png`) | `cross-cutting-miss` | `checkBattleEnd` counted living player summons; `main.ts` missed `checkPostActionOutcome()` after `moveUnit`/`endTurn`/`beginCombatPhase` and didn't advance if active unit died on its own turn | `src/engine/combat.ts`, `src/main.ts` | Excluded `!u.isSummon` from `playersAlive`; cleared `bossAddKind` adds on boss death; added `handleAfterPlayerAction()`, `outcomeHandled` guard, and `try/catch` around save/rewards; added defeat & turn-advance tests | No | `0e4d85d` |
| `BUG-010` | Boss Mechanics | High | Boss invulnerability unlock conditions unclear | `missing-feedback` | Top pill showed a single terse string with no breakdown of steps, progress, or unlock duration | `src/data/bossMechanics.ts`, `src/ui/hud.ts`, `src/styles.css` | Added `getBossMechanicDetails` + `.boss-mech-tooltip` hover card; added test asserting details for all 8 mechanics | No | `0e4d85d` |
| `BUG-011` | Combat / Engine | High | Alchemist's Stirring Draft seems to do nothing / unclear | `logic-drift` + `missing-feedback` | `canCastSpell` allowed casting with zero puddles (silent no-op), pull targeted nearest puddle to clicked cell instead of unit, had no preview, and lacked clear tooltip text | `src/engine/combat.ts`, `src/ui/spellDescribe.ts` | Added `getPuddlePullTarget`, `'Requires an active puddle'` validation, pull preview in `previewSpellEffect`, and updated tooltip text; added regression test | No | `0e4d85d` |
| `BUG-012` | Boss Mechanics | Critical | Soul Totems all gone but boss stays permanently invulnerable | `cross-cutting-miss` | 10 `applyDamageToUnit` kill sites (puddles, glyphs, traps, chemical reactions, poison tick, Overclock, `throw_carried`, `ignite_puddles`, `tick_poisons`, `charge`) bypassed `handleUnitDeathEffects`, skipping `checkBossAddDeathMechanic` | `src/engine/combat.ts`, `src/engine/proceduralCombat.ts` | Unified all 10 kill sites through `handleUnitDeathEffects`; added turn-start safety net for `soul_totems`/`blood_tether`; added puddle & `ignite_puddles` kill test + unit tests for all 8 boss mechanics | No | `0e4d85d` |
| `BUG-013` | Combat / Engine | Medium | Non-Summoner shields had no duration or source tracking | `cross-cutting-miss` | Only `summoner_earthen_ward` passed `duration: 2`; other shield spells/puddles added raw untimed `unit.shield` | `src/types.ts`, `src/data/spells.ts`, `src/engine/combat.ts`, `src/ui/hud.ts`, `src/ui/spellDescribe.ts` | Added `ShieldEntry` (`sourceId`, `label`, `amount`, `turnsLeft`), 2t default on hero/summon/puddle/enemy shields (Boss P2 & Bulwark stay permanent), overwrite-on-same-source, soonest-expiring absorption, and inspect-pill chips; added test in `tests/summoner.test.ts` | No | uncommitted |
| `BUG-014` | Combat Input / UX | Low | Number shortcuts could select spells on cooldown / max casts / insufficient AP | `logic-drift` | `keydown` digit handler did not mirror HUD button `disabled` checks | `src/main.ts` | Gated `Digit0-9` / `Shift+Digit0-9` on `!this.enemyActing`, `active.ap >= s.apCost`, `cd === 0`, and `casts < s.maxCastsPerTurn` | No | uncommitted |
| `BUG-015` | Progression / Data | Medium | Refreshing padded a sub-4 party back to 4 heroes | `cross-cutting-miss` | `loadSave()` filled `activePartyIds` up to 4 from `roster` | `src/engine/save.ts` | Removed pad-to-4 loop; fallback to `[roster[0].id]` only when empty; added test in `tests/saveEdit.test.ts` | No | uncommitted |

---

## Systemic Takeaways (Checklist for Future Changes)

1. **Single death pipeline**: Every new `applyDamageToUnit` call in `src/engine/combat.ts` must route its `.killed` branch through `handleUnitDeathEffects` (never hand-roll `defeatedEnemies.push` / cleanup).
2. **Cast/preview parity**: Any new spell effect, stack resource, or conditional damage bonus added to `castSpell` must also be mirrored in `previewSpellEffect`.
3. **End-of-fight & turn-advance guards**: Every combat transition (`castSpell`, `moveUnit`, `endTurn`, `startCombat`) must call `checkPostActionOutcome()`, and if `phase === 'active'` with `!getActiveUnit(state)`, advance the turn.
4. **Cross-cutting invariants**:
   - New unit visibility/carry states → check `hasLineOfSight` in `src/engine/grid.ts`.
   - New theme colors → grep `src/ui/` for hardcoded inline SVG hex fills/strokes.
   - New HUD overlays/tooltips → respect `z-index` tiers (`.combat-log: 12` < `#hud-bottom: 20` < `.hover-card: 25` < `#hud-top: 26` < `.boss-mech-tooltip: 45` < `#modal-root: 50`).
   - New/edited Vitest tests → follow `AGENTS.md` (no random `generateDungeonRoom` dependence, sync `width`/`height` with `tiles`, explicit positions, reset mutable fields, run 5× to confirm determinism).
