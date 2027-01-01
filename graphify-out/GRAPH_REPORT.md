# Graph Report - dofus-clone  (2027-01-01)

## Corpus Check
- 79 files · ~170,326 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1397 nodes · 4485 edges · 71 communities (64 shown, 7 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 275 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `356e2c27`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- hud.ts
- sprites.ts
- samePos
- save.ts
- Game App & Run Controller
- escapeHtml
- monsterGen.ts
- rigAnimations.ts
- TypeScript Configuration
- summoner.test.ts
- spellDescribe.ts
- rules
- types.ts
- PixiRenderer
- dungeon.ts
- New Classes Design & Full 20-Spell Rosters
- gridToScreen
- Procedural Dungeons, Monsters, Boss Mechanics & Arenas
- spells.ts
- pixiTheme.ts
- 3. Asset Sourcing Strategy Evaluation
- RenderContextData
- Summoner Class Rework — Design & Implementation Plan
- 2. New Engine Primitives Required
- mapGen.ts
- pixiEnvironment.ts
- training.ts
- General rebalancing
- combat.ts
- main.ts
- procedural.test.ts
- General 2.5D Isometric Design & Reference Rules (PixiJS v8)
- bossMechanics.ts
- ai.ts
- elements.md
- pixiRenderer.ts
- handleUnitDeathEffects
- engine.test.ts
- iso.ts
- hud.ts
- proceduralCombat.ts
- progression.ts
- IsoConfig
- Character Models & 4-Direction Isometric Sprite Plan
- HudView
- Hero
- SaveState
- expedition.ts
- pixiTilesets.ts
- spellIcons.ts
- rigSkins.ts
- Combat Log & Entity Hover Card — Design Document
- Blessing
- 2E. Pinnable & Draggable Hover Cards
- .buildPartyGearTabHtml
- getScaledSpell
- Files to Touch
- appendEventsToLogGroups
- BuffStat
- Rework for the Berserker Class
- Rework for the Summoner Class
- Global `%elem` Buff & Debuff Scaling Problem
- Entity Hover Popup Improvements
- Push / Pull Collision Damage Rework
- MysteryEvent
- Engine Changes Required (Next Step)

## God Nodes (most connected - your core abstractions)
1. `GameApp` - 74 edges
2. `HudView` - 74 edges
3. `gridToScreen()` - 54 edges
4. `samePos()` - 51 edges
5. `PixiRenderer` - 50 edges
6. `CombatUnit` - 37 edges
7. `escapeHtml()` - 35 edges
8. `GridPos` - 34 edges
9. `RenderContextData` - 33 edges
10. `CombatState` - 33 edges

## Surprising Connections (you probably didn't know these)
- `Earth Spell List *(replaces Dark)*` --references--> `addShieldToUnit()`  [INFERRED]
  docs/ideas/analyzed/berserker.md → src/engine/combat.ts
- `Formatting (`src/engine/combat.ts` -> `formatSimpleLogLine`)` --references--> `formatSimpleLogLine()`  [INFERRED]
  docs/analysis/08-combat-log-and-hover-card.md → src/engine/combat.ts
- `Implementation Phases & Verification` --references--> `getLockPenalty()`  [INFERRED]
  docs/analysis/implemented/07-summoner-rework.md → src/engine/combat.ts
- `Deterministic, Non-Flaky Tests` --references--> `generateDungeonRoom()`  [INFERRED]
  AGENTS.md → src/engine/dungeon.ts
- `Current Bottleneck` --references--> `SpriteTextureCache`  [INFERRED]
  docs/analysis/04-character-models-plan.md → src/render/pixiTheme.ts

## Import Cycles
- None detected.

## Communities (71 total, 7 thin omitted)

### Community 0 - "hud.ts"
Cohesion: 0.15
Nodes (12): BIOME_ORDER, BIOME_TRAITS, BIOMES, BIOME_BOSS_KIND, BIOME_ROOM_NAMES, DIFFICULTIES, DIFFICULTY_ORDER, DUNGEON_ORDER (+4 more)

### Community 1 - "sprites.ts"
Cohesion: 0.17
Nodes (25): 4. File-by-File Code Changes, facingToView(), SpriteTextureCache, createDefaultAnim(), drawArticulatedEnemy(), drawArticulatedHero(), drawArticulatedSummon(), drawAuraOverlays() (+17 more)

### Community 2 - "samePos"
Cohesion: 0.08
Nodes (59): Punching Bag Unit Spec, Batch Summary, Bug Ledger, Fixed Bugs Post-Mortem, Rollup by Category, Rollup by Root-Cause Tag, Systemic Takeaways (Checklist for Future Changes), applyPuddleEffectsToUnit() (+51 more)

### Community 3 - "save.ts"
Cohesion: 0.14
Nodes (28): 1. Level-Change Invariants (`setAllHeroesLevel`), 2. Grant Materials (`grantAllMaterials`), 3. UI & Modal, Code Touchpoints, Functional Specification, Purpose, Save Editor (Dev Mode) — Design Document, Scope & Decisions (+20 more)

### Community 4 - "Game App & Run Controller"
Cohesion: 0.06
Nodes (19): MusicTrack, NOTE_FREQ, SfxKind, SoundEngine, TrackDef, TRACKS, HUB_MAPS, AiContext (+11 more)

### Community 5 - "escapeHtml"
Cohesion: 0.16
Nodes (6): HubNpc, buildPartyHpStrip(), escapeHtml(), render(), nodeBgColor(), nodeIcon()

### Community 6 - "monsterGen.ts"
Cohesion: 0.27
Nodes (13): createBossMechanicState(), rollBossMechanic(), shouldActivateBossMechanic(), archetypeToEnemyKind(), buildMonsterSpellKit(), clamp(), computeMonsterApMpInit(), computeMonsterElements() (+5 more)

### Community 7 - "rigAnimations.ts"
Cohesion: 0.11
Nodes (25): ALL_BONES, BERSERKER_ATTACK_KEYS, BERSERKER_IDLE_KEYS, BERSERKER_SUPPORT_KEYS, CLASS_ATTACK_CLIPS, CLASS_IDLE_CLIPS, CLASS_SUPPORT_CLIPS, DEATH_KEYS (+17 more)

### Community 8 - "TypeScript Configuration"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+9 more)

### Community 9 - "summoner.test.ts"
Cohesion: 0.06
Nodes (50): Verification Plan, dependencies, pixi.js@^8.24.0, devDependencies, oxlint@^1.99.0, oxlint-tsgolint@^7.1.2000, typescript@^5.6.3, vite@^6.0.3 (+42 more)

### Community 10 - "spellDescribe.ts"
Cohesion: 0.11
Nodes (38): buildDofusSpellTooltip(), assertNever(), AURA_PROSE_NAMES, buffStatName(), callCoreProse(), callProse(), capitalize(), CORE_PROSE_HANDLERS (+30 more)

### Community 11 - "rules"
Cohesion: 0.05
Nodes (40): categories, correctness, perf, suspicious, env, browser, es2022, ignorePatterns (+32 more)

### Community 12 - "types.ts"
Cohesion: 0.10
Nodes (19): ENEMIES, AuraKind, BlessingModifier, CombatLogEntry, CritCondition, ElementMeta, ElementStats, EnemyTemplate (+11 more)

### Community 13 - "PixiRenderer"
Cohesion: 0.12
Nodes (5): LabelPool, destroyDisplayTree(), PixiRenderer, createGlowCanvas(), destroyAllRigSkins()

### Community 14 - "dungeon.ts"
Cohesion: 0.20
Nodes (14): calcEnemyGuile(), computeAvgPartyLevel(), createHeroUnit(), generateDungeonRoom(), GUILE_GROWTH_PER_LEVEL, resolveEnemyForcedKind(), resolveRoomName(), rollEnemyRes() (+6 more)

### Community 15 - "New Classes Design & Full 20-Spell Rosters"
Cohesion: 0.09
Nodes (22): 1. Elemental Balance Matrix (12 Total Classes), 3. Class 1 — `assassin` *(display name: Nyx)*, 4. Class 2 — `placer` *(display name: Roa)*, 5. Class 3 — `spellsword` *(display name: Soren)*, 6. Class 4 — `alchemist` *(display name: Lyra)*, Dark Way — Critical & Burst, Dark Way — Melee AoE & Siphon, Earth Way — Resistance, Guard & Throw Synergy (+14 more)

### Community 16 - "gridToScreen"
Cohesion: 0.22
Nodes (19): gridToScreen(), AURA_COLORS, buildTacticalSets(), cssHex(), diamond(), drawBossMechanicOverlays(), drawGroundZones(), drawLogCastPreview() (+11 more)

### Community 17 - "Procedural Dungeons, Monsters, Boss Mechanics & Arenas"
Cohesion: 0.12
Nodes (16): 1. Curated Biome Themes, 3. On-the-Fly Monster Generator, 4. PoE-Style Elite Modifiers, 5. Boss Invulnerability Mechanics (Hybrid Pool), 6. Arena Sizes, Shapes & Archetype Bias, Archetype-to-Arena Bias Matrix, `BiomeThemeDef` Schema, Curated Modifier Pool (14 Modifiers) (+8 more)

### Community 18 - "spells.ts"
Cohesion: 0.11
Nodes (9): ALL_SPELLS, def(), elColor(), MAX_SPELL_RANK, scalePlaceZoneEffect(), tp, VfxKind, ELEMENTS (+1 more)

### Community 19 - "pixiTheme.ts"
Cohesion: 0.11
Nodes (17): ASHEN_FOUNDRY_THEME, BLIGHTED_SANCTUM_THEME, BOG_THEME, BOSS_THEME, createIsoTileCanvas(), EnvStyle, FORGE_INTERIOR_THEME, HUB_THEME (+9 more)

### Community 20 - "3. Asset Sourcing Strategy Evaluation"
Cohesion: 0.12
Nodes (15): 1. Current State Diagnosis, 2. Rendering Library & Paradigm Evaluation, 3. Asset Sourcing Strategy Evaluation, 4. Proof-of-Concept Bake-Off Plan, 5. Engine-Agnostic Liveliness Checklist, Comparison Matrix, Option A — 2.5D Illustrated WebGL (`PixiJS v8`), Option B — HD-2D Hybrid (`Three.js` 3D world + 2D sprite/billboard units) (+7 more)

### Community 21 - "RenderContextData"
Cohesion: 0.17
Nodes (11): 8.1 Scale, Proportions & Renderer Integration, LockPenalty, SpellPreviewItem, RangeCellInfo, HumanoidRig, drawUnitHudAndStatuses(), isOccludedByObstacle(), FloatingText (+3 more)

### Community 22 - "Summoner Class Rework — Design & Implementation Plan"
Cohesion: 0.11
Nodes (18): 12 Summon Sub-Spells, 1. Summon Cap & Coexistence, 2. Summon Elemental Scaling, 5. New Mechanics, Balance Principles & Numerical Baselines, Core Architectural Decisions (Locked), Dark — Damage & Amplification (Mid-Range Focus), Earth — Shields, Tackle & Movement Hinder (Mid-Range / Melee Summons) (+10 more)

### Community 23 - "2. New Engine Primitives Required"
Cohesion: 0.15
Nodes (14): 8.4 PixiJS Kinematics, Weapons & Per-Class Clips, 2. New Engine Primitives Required, 3. Dedicated `tackle` & `flee` Stats (Full Stat Split), pull(), push(), ActiveSetSummary, CharacteristicAlloc, GroundZone (+6 more)

### Community 24 - "mapGen.ts"
Cohesion: 0.16
Nodes (21): Pacing & Camera Guardrails, applySilhouetteMask(), ARCHETYPE_ARENA_PREFS, carveLine(), carveRectVoid(), clearSpawnsToFloor(), defaultSpawns(), emptyGrid() (+13 more)

### Community 25 - "pixiEnvironment.ts"
Cohesion: 0.15
Nodes (26): ARENA_PROP_TABLES, buildSurroundingEnvironment(), drawBrokenPillar(), drawBush(), drawCrystal(), drawEnvProp(), drawFence(), drawGrassTuft() (+18 more)

### Community 26 - "training.ts"
Cohesion: 0.16
Nodes (18): Agent & Spell-Debugging Support, Code Touchpoints, Combat Lifecycle, Reset & Reward Isolation, Fixed Arena & Prep-Phase Placement, Hub Map Type, Map Connections & Layout, Overworld Integration, Purpose (+10 more)

### Community 27 - "General rebalancing"
Cohesion: 0.50
Nodes (3): Damage balance, General rebalancing, Spell progression

### Community 28 - "combat.ts"
Cohesion: 0.06
Nodes (70): Shared Types & Helpers (`src/types.ts` + `src/engine/iso.ts`), 4. New Status: `fortify`, Purpose & Design Goals, addStatus(), applyForcedMove(), applyOnKillBonuses(), applyTileHazardEndTurn(), applyTileHazardEnter() (+62 more)

### Community 30 - "main.ts"
Cohesion: 0.16
Nodes (19): index.html (Meadowkeep Tactics), DungeonRoomOptions, rollBlessingChoices(), applyPartyHpPctDelta(), markCurrentNodeCleared(), craftRecipeBatch(), equipItem(), recordDungeonClearForQuests() (+11 more)

### Community 33 - "procedural.test.ts"
Cohesion: 0.21
Nodes (10): ARCHETYPE_ORDER, MONSTER_ARCHETYPES, ELITE_MODIFIER_ORDER, ELITE_MODIFIERS, EliteModifierDef, rollEliteModifiers(), ALL_SILHOUETTES, ARENA_LABELS (+2 more)

### Community 35 - "General 2.5D Isometric Design & Reference Rules (PixiJS v8)"
Cohesion: 0.20
Nodes (9): 1. Reference Usage (Non-IP Deconstruction), 2. Visual Style Contract (Characters, Props & Maps), 2b. Map Backdrop & Boundary Mode, 3. Map & Tactical Readability Rules (No Tactical-Mode Dependency), 4. Asset & Revision Gates, Agent Rules — dofus-clone, AoE Geometry Naming, Deterministic, Non-Flaky Tests (+1 more)

### Community 36 - "bossMechanics.ts"
Cohesion: 0.15
Nodes (15): 2. Party-Level & Difficulty Scaling, BIOME_MECHANIC_BIAS, BOSS_MECHANIC_ORDER, BOSS_MECHANICS, BossMechanicDef, BossMechanicDetails, getBossMechanicBody(), getBossMechanicDetails() (+7 more)

### Community 37 - "ai.ts"
Cohesion: 0.12
Nodes (37): Emission (`src/engine/combat.ts`), Candidate Solutions (Ranked), Next Steps (When Ready), getUnitSpell(), calcMoveHazardPenalty(), chooseBestMove(), chooseNextAiAction(), chooseNextAlliedSummonAction() (+29 more)

### Community 39 - "pixiRenderer.ts"
Cohesion: 0.09
Nodes (27): pixi.js, drawForgeAnvil(), drawForgeExterior(), p(), drawForgeFloorGrate(), p(), drawForgeInteriorWalls(), p() (+19 more)

### Community 40 - "handleUnitDeathEffects"
Cohesion: 0.28
Nodes (31): applyDamageToUnit(), applyForcedMoveCollisionDamage(), applyLinkedDamage(), applyPostHitTraits(), applyZoneDamageEffect(), calcCollisionDamage(), calcElementalDamage(), castHandleCarryThrow() (+23 more)

### Community 41 - "engine.test.ts"
Cohesion: 0.10
Nodes (24): CRAFTING_RECIPES, formatStatRange(), getShopTemplates(), ITEM_SETS, ITEM_TEMPLATES, MATERIALS, rollItemInstance(), rollLootItem() (+16 more)

### Community 42 - "iso.ts"
Cohesion: 0.11
Nodes (17): applyBone(), BoneRest, createBoneRecord(), createSpriteRecord(), getPart(), makeBoneContainer(), REST_BACK, REST_FRONT (+9 more)

### Community 43 - "hud.ts"
Cohesion: 0.11
Nodes (23): PLAYER_RES_CAP, AURA_LABELS, BAG_COUNTS, BAG_HPS, BAG_RES, buffGroupToRow(), buildAuraEffectRow(), buildGroupedBuffRows() (+15 more)

### Community 44 - "proceduralCombat.ts"
Cohesion: 0.19
Nodes (22): Turn Behavior, applyEliteEndTurnEffects(), applyTidalRenewalEndTurn(), beginActiveUnitTurn(), cleanupOwnerSummons(), clearGrappleLink(), endTurn(), getAuraGuilePenalty() (+14 more)

### Community 45 - "progression.ts"
Cohesion: 0.13
Nodes (21): addMaterials(), AUTO_HP_PER_LEVEL, BONUS_SP_LEVELS, buildBaseHeroStatBlock(), canCraftRecipe(), CHAR_POINTS_PER_LEVEL, craftRecipe(), elemNextPointCost() (+13 more)

### Community 46 - "IsoConfig"
Cohesion: 0.26
Nodes (11): IsoConfig, EnvBuildOptions, diamond(), hexNum(), IsoTileKind, RendererTheme, TileVariant, tileVariantAt() (+3 more)

### Community 47 - "Character Models & 4-Direction Isometric Sprite Plan"
Cohesion: 0.11
Nodes (18): 1. Scope & Current Bottleneck, 2. 4-Direction Isometric Facing Model (`IsoFacing`), 3. Future Equipment Visuals Architecture (Attachment Sockets), 5. PixiJS Procedural Motion Spec (Option 1 Liveliness), 6. Asset Production, Style Lock & QA Pipeline, 7. Phased Rollout & Verification, 8.2 3/4 Isometric Anatomy & Z-Order Rules, 8.3 Seamless Flash-Vector Joints & Texture Style (+10 more)

### Community 48 - "HudView"
Cohesion: 0.25
Nodes (3): CombatState, CombatUnit, HudView

### Community 49 - "Hero"
Cohesion: 0.17
Nodes (7): Hero, bindDetailButtons(), refreshDetail(), renderRow(), isLightColor(), isOneOf(), parseElemFilter()

### Community 50 - "SaveState"
Cohesion: 0.27
Nodes (12): getTemplateById(), rarityColor(), getMaxCraftableQty(), SaveState, escapeAttr(), bindCraftTable(), bindRecipeClicks(), bindSalvageClicks() (+4 more)

### Community 51 - "expedition.ts"
Cohesion: 0.16
Nodes (16): addEdgeIfMissing(), advanceToNode(), applyPostFightRecovery(), connectExpeditionLayers(), generateExpeditionMap(), getAvailableNodeIds(), initRunHeroHp(), KIND_TITLES (+8 more)

### Community 52 - "pixiTilesets.ts"
Cohesion: 0.20
Nodes (15): getObsSpec(), getSurfaceTex(), getSurfacePalette(), createObstacleCanvas(), createSurfaceTileCanvas(), drawDirtTileDetail(), drawGrassTileDetail(), drawGravelGrassSeam() (+7 more)

### Community 53 - "spellIcons.ts"
Cohesion: 0.15
Nodes (14): SpellElement, Accent, ACCENTS, BgStyle, ElementPalette, fallbackSpec(), getSpellIconSvg(), IconSpec (+6 more)

### Community 54 - "rigSkins.ts"
Cohesion: 0.28
Nodes (11): 8.5 Checklist for Adding the Next Hero Class, bakeVectorPart(), buildBerserkerSkin(), bake(), makeForearm(), makeShin(), makeThigh(), makeUpperArm() (+3 more)

### Community 55 - "Combat Log & Entity Hover Card — Design Document"
Cohesion: 0.18
Nodes (10): 1A. Hoverable Casts & Zone Triggers (Map Preview), 1B. Effect Durations in Combat Log, Combat Log & Entity Hover Card — Design Document, Data model (`src/types.ts`), Feature 1: Combat Log Improvements, Formatting (`src/engine/combat.ts` -> `formatSimpleLogLine`), HUD interaction (`src/ui/hud.ts`, `src/main.ts`, `src/styles.css`), Map overlay (`src/render/renderTypes.ts`, `src/render/pixiOverlays.ts`) (+2 more)

### Community 56 - "Blessing"
Cohesion: 0.24
Nodes (8): BLESSINGS, RoomRewards, Blessing, GearItem, GearSlot, MaterialId, formatMaterials(), HudCallbacks

### Community 57 - "2E. Pinnable & Draggable Hover Cards"
Cohesion: 0.20
Nodes (10): 2B. Spell Icon Resolution & Non-Spell Fallbacks (`src/ui/hud.ts`, `src/ui/spellIcons.ts`), 2C. Grouping & Stacking Rules (`src/ui/hud.ts`), 2D. Scannable Row Layout (`src/ui/hud.ts`, `src/styles.css`), 2E. Pinnable & Draggable Hover Cards, Feature 2: Entity Hover Card Improvements, Interaction with normal hover, Live updates & lifecycle, Pin triggers (+2 more)

### Community 58 - ".buildPartyGearTabHtml"
Cohesion: 0.27
Nodes (7): formatItemStatRanges(), formatItemStats(), itemMatchesElementFilter(), getActiveSetBonuses(), applyBonus(), mergeItemStats(), xpForNextLevel()

### Community 59 - "getScaledSpell"
Cohesion: 0.33
Nodes (4): getRank3PerkLabel(), getScaledSpell(), Spell, getSpellVisual()

### Community 60 - "Files to Touch"
Cohesion: 0.33
Nodes (9): 2A. Source Attribution (`src/types.ts`, `src/engine/combat.ts`), Data model (`src/types.ts`), Files to Touch, Buff, CombatLogCastPreview, CombatLogGroup, ShieldEntry, StatusEffect (+1 more)

### Community 61 - "appendEventsToLogGroups"
Cohesion: 0.43
Nodes (6): Log recording (`src/engine/combat.ts`), appendEventsToLogGroups(), ensureGroup(), copyGridPosList(), handleLogHeaderEvent(), pushLogGroup()

### Community 62 - "BuffStat"
Cohesion: 0.29
Nodes (7): File Impact Checklist, BuffStat, EffectSourceKind, StatusKind, SummonKind, BuffGroup, InspectEffectRow

### Community 63 - "Rework for the Berserker Class"
Cohesion: 0.29
Nodes (6): Air / Wind Spell List, Design Goals & Core Rules, Earth Spell List *(replaces Dark)*, Fire Spell List, Neutral Spell List, Rework for the Berserker Class

### Community 64 - "Rework for the Summoner Class"
Cohesion: 0.29
Nodes (6): Dark Spell List, Design Goals, Earth Spell List, Neutral Spell List, Rework for the Summoner Class, Water Spell List

### Community 65 - "Global `%elem` Buff & Debuff Scaling Problem"
Cohesion: 0.33
Nodes (5): Current Formulas, Dual Failure Mode, Global `%elem` Buff & Debuff Scaling Problem, Problem Statement, Relative Damage Impact of Flat `±20% all_elem`

### Community 66 - "Entity Hover Popup Improvements"
Cohesion: 0.50
Nodes (3): Entity Hover Popup Improvements, Goals, Requirements

### Community 67 - "Push / Pull Collision Damage Rework"
Cohesion: 0.50
Nodes (3): Notes, Push / Pull Collision Damage Rework, Status

### Community 68 - "MysteryEvent"
Cohesion: 0.50
Nodes (3): MYSTERY_EVENTS, pickMysteryEvent(), MysteryEvent

## Knowledge Gaps
- **1 isolated node(s):** `index.html (Meadowkeep Tactics)`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 330 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CombatUnit` connect `HudView` to `sprites.ts`, `samePos`, `Game App & Run Controller`, `monsterGen.ts`, `summoner.test.ts`, `types.ts`, `dungeon.ts`, `gridToScreen`, `spells.ts`, `pixiTheme.ts`, `RenderContextData`, `Summoner Class Rework — Design & Implementation Plan`, `2. New Engine Primitives Required`, `combat.ts`, `bossMechanics.ts`, `ai.ts`, `hud.ts`, `proceduralCombat.ts`, `Hero`, `getScaledSpell`, `BuffStat`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **What connects `index.html (Meadowkeep Tactics)` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `samePos` be split into smaller, more focused modules?**
  _Cohesion score 0.08294930875576037 - nodes in this community are weakly interconnected._
- **Why does `gridToScreen()` connect `gridToScreen` to `Game App & Run Controller`, `PixiRenderer`, `RenderContextData`, `pixiEnvironment.ts`, `main.ts`, `pixiRenderer.ts`, `engine.test.ts`, `iso.ts`, `IsoConfig`, `pixiTilesets.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `save.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14204545454545456 - nodes in this community are weakly interconnected._
- **Why does `2. New Engine Primitives Required` connect `2. New Engine Primitives Required` to `samePos`, `New Classes Design & Full 20-Spell Rosters`, `HudView`, `getScaledSpell`, `Files to Touch`, `BuffStat`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `Game App & Run Controller` be split into smaller, more focused modules?**
  _Cohesion score 0.05852842809364549 - nodes in this community are weakly interconnected._