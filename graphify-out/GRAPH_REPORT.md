# Graph Report - dofus-clone  (2026-12-30)

## Corpus Check
- 69 files · ~139,349 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 984 nodes · 3173 edges · 39 communities (33 shown, 6 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 221 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ac0d1408`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- hud.ts
- sprites.ts
- combat.ts
- engine.test.ts
- Game App & Run Controller
- hud.ts
- monsterGen.ts
- rigAnimations.ts
- TypeScript Configuration
- Package & Build Scripts
- spellDescribe.ts
- rules
- types.ts
- PixiRenderer
- dungeon.ts
- New Classes Design & Full 20-Spell Rosters
- pixiRenderer.ts
- Procedural Dungeons, Monsters, Boss Mechanics & Arenas
- spells.ts
- pixiTheme.ts
- 3. Asset Sourcing Strategy Evaluation
- GridPos
- Summoner Class Rework — Design & Implementation Plan
- 2. New Engine Primitives Required
- mapGen.ts
- pixiEnvironment.ts
- training.ts
- General rebalancing
- Rework for the Summoner Class
- DungeonId
- procedural.test.ts
- General 2.5D Isometric Design & Reference Rules (PixiJS v8)
- bossMechanics.ts
- berserker.md
- elements.md

## God Nodes (most connected - your core abstractions)
1. `castSpell()` - 76 edges
2. `GameApp` - 48 edges
3. `HudView` - 43 edges
4. `samePos()` - 36 edges
5. `endTurn()` - 33 edges
6. `rules` - 32 edges
7. `previewSpellEffect()` - 29 edges
8. `applyForcedMove()` - 28 edges
9. `GridPos` - 28 edges
10. `PixiRenderer` - 27 edges

## Surprising Connections (you probably didn't know these)
- `Implementation Phases & Verification` --references--> `getLockPenalty()`  [INFERRED]
  docs/analysis/implemented/07-summoner-rework.md → src/engine/combat.ts
- `Deterministic, Non-Flaky Tests` --references--> `generateDungeonRoom()`  [INFERRED]
  AGENTS.md → src/engine/dungeon.ts
- `Option A — 2.5D Illustrated WebGL (`PixiJS v8`)` --references--> `RenderContextData`  [INFERRED]
  docs/analysis/implemented/01-visual-rendering-analysis.md → src/render/renderTypes.ts
- `2. Party-Level & Difficulty Scaling` --references--> `DifficultyId`  [INFERRED]
  docs/analysis/implemented/02-procedural-dungeons-and-encounters.md → src/types.ts
- `Recall` --references--> `CombatUnit`  [INFERRED]
  docs/analysis/implemented/07-summoner-rework.md → src/types.ts

## Import Cycles
- None detected.

## Communities (39 total, 6 thin omitted)

### Community 0 - "hud.ts"
Cohesion: 0.16
Nodes (12): BIOME_ORDER, BIOME_TRAITS, BIOMES, BIOME_BOSS_KIND, BIOME_ROOM_NAMES, DIFFICULTIES, DIFFICULTY_ORDER, DUNGEON_ORDER (+4 more)

### Community 1 - "sprites.ts"
Cohesion: 0.12
Nodes (30): 1. Scope & Current Bottleneck, 2. 4-Direction Isometric Facing Model (`IsoFacing`), 3. Future Equipment Visuals Architecture (Attachment Sockets), 4. File-by-File Code Changes, 5. PixiJS Procedural Motion Spec (Option 1 Liveliness), 6. Asset Production, Style Lock & QA Pipeline, 7. Phased Rollout & Verification, Character Models & 4-Direction Isometric Sprite Plan (+22 more)

### Community 2 - "combat.ts"
Cohesion: 0.06
Nodes (124): Shared Types & Helpers (`src/types.ts` + `src/engine/iso.ts`), Punching Bag Unit Spec, Turn Behavior, 4. New Status: `fortify`, Purpose & Design Goals, Batch Summary, Bug Ledger, Fixed Bugs Post-Mortem (+116 more)

### Community 3 - "engine.test.ts"
Cohesion: 0.06
Nodes (74): 1. Level-Change Invariants (`setAllHeroesLevel`), 2. Grant Materials (`grantAllMaterials`), 3. UI & Modal, Code Touchpoints, Functional Specification, Purpose, Save Editor (Dev Mode) — Design Document, Scope & Decisions (+66 more)

### Community 4 - "Game App & Run Controller"
Cohesion: 0.11
Nodes (14): MusicTrack, NOTE_FREQ, SfxKind, SoundEngine, TrackDef, TRACKS, getActiveUnit(), rollBlessingChoices() (+6 more)

### Community 5 - "hud.ts"
Cohesion: 0.05
Nodes (66): Code Touchpoints, CLASS_INFO, CRAFTING_RECIPES, formatItemStatRanges(), formatItemStats(), formatStatRange(), getShopTemplates(), getTemplateById() (+58 more)

### Community 6 - "monsterGen.ts"
Cohesion: 0.29
Nodes (11): createBossMechanicState(), rollBossMechanic(), shouldActivateBossMechanic(), rollEliteModifiers(), archetypeToEnemyKind(), clamp(), generateProceduralMonster(), pickWeightedArchetype() (+3 more)

### Community 7 - "rigAnimations.ts"
Cohesion: 0.06
Nodes (53): 8.1 Scale, Proportions & Renderer Integration, 8.2 3/4 Isometric Anatomy & Z-Order Rules, 8.3 Seamless Flash-Vector Joints & Texture Style, 8.5 Checklist for Adding the Next Hero Class, 8. Lessons Learned & Next-Character Playbook (From Berserker), pixi.js, applyBone(), BoneRest (+45 more)

### Community 8 - "TypeScript Configuration"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+9 more)

### Community 9 - "Package & Build Scripts"
Cohesion: 0.09
Nodes (26): dependencies, pixi.js@^8.24.0, devDependencies, oxlint@^1.99.0, oxlint-tsgolint@^7.1.2000, typescript@^5.6.3, vite@^6.0.3, vitest@^2.1.8 (+18 more)

### Community 10 - "spellDescribe.ts"
Cohesion: 0.25
Nodes (19): buildDofusSpellTooltip(), assertNever(), buffStatName(), capitalize(), critConditionLabel(), describeEffectProse(), describeSpellEffects(), describeSpellSummary() (+11 more)

### Community 11 - "rules"
Cohesion: 0.05
Nodes (43): categories, correctness, perf, suspicious, env, browser, es2022, ignorePatterns (+35 more)

### Community 12 - "types.ts"
Cohesion: 0.08
Nodes (25): ENEMIES, MYSTERY_EVENTS, pickMysteryEvent(), AuraKind, BiomeHazardKind, BlessingModifier, Buff, CombatLogEntry (+17 more)

### Community 13 - "PixiRenderer"
Cohesion: 0.12
Nodes (10): IsoConfig, EnvBuildOptions, LabelPool, diamond(), hexNum(), PixiRenderer, createGlowCanvas(), pickTheme() (+2 more)

### Community 14 - "dungeon.ts"
Cohesion: 0.14
Nodes (18): BLESSINGS, rollLootItem(), calcEnemyGuile(), calcRoomRewards(), createHeroUnit(), generateDungeonRoom(), GUILE_GROWTH_PER_LEVEL, rollEnemyRes() (+10 more)

### Community 15 - "New Classes Design & Full 20-Spell Rosters"
Cohesion: 0.09
Nodes (22): 1. Elemental Balance Matrix (12 Total Classes), 3. Class 1 — `assassin` *(display name: Nyx)*, 4. Class 2 — `placer` *(display name: Roa)*, 5. Class 3 — `spellsword` *(display name: Soren)*, 6. Class 4 — `alchemist` *(display name: Lyra)*, Dark Way — Critical & Burst, Dark Way — Melee AoE & Siphon, Earth Way — Resistance, Guard & Throw Synergy (+14 more)

### Community 16 - "pixiRenderer.ts"
Cohesion: 0.22
Nodes (15): getPathMoveCost(), getTileMoveCost(), gridToScreen(), cssHex(), diamond(), drawGroundZones(), drawPushArrows(), drawScreenParticles() (+7 more)

### Community 17 - "Procedural Dungeons, Monsters, Boss Mechanics & Arenas"
Cohesion: 0.11
Nodes (18): 1. Curated Biome Themes, 2. Party-Level & Difficulty Scaling, 3. On-the-Fly Monster Generator, 4. PoE-Style Elite Modifiers, 5. Boss Invulnerability Mechanics (Hybrid Pool), 6. Arena Sizes, Shapes & Archetype Bias, Archetype-to-Arena Bias Matrix, `BiomeThemeDef` Schema (+10 more)

### Community 18 - "spells.ts"
Cohesion: 0.11
Nodes (10): 8.4 PixiJS Kinematics, Weapons & Per-Class Clips, ALL_SPELLS, def(), elColor(), MAX_SPELL_RANK, tp, VfxKind, AoEShape (+2 more)

### Community 19 - "pixiTheme.ts"
Cohesion: 0.12
Nodes (16): ASHEN_FOUNDRY_THEME, BLIGHTED_SANCTUM_THEME, BOG_THEME, BOSS_THEME, createIsoPillarCanvas(), createIsoTileCanvas(), EnvStyle, HUB_THEME (+8 more)

### Community 20 - "3. Asset Sourcing Strategy Evaluation"
Cohesion: 0.12
Nodes (15): 1. Current State Diagnosis, 2. Rendering Library & Paradigm Evaluation, 3. Asset Sourcing Strategy Evaluation, 4. Proof-of-Concept Bake-Off Plan, 5. Engine-Agnostic Liveliness Checklist, Comparison Matrix, Option A — 2.5D Illustrated WebGL (`PixiJS v8`), Option B — HD-2D Hybrid (`Three.js` 3D world + 2D sprite/billboard units) (+7 more)

### Community 21 - "GridPos"
Cohesion: 0.18
Nodes (19): LockPenalty, PushPreview, SpellPreviewItem, getSpellEffectiveMaxRange(), RangeCellInfo, CARDINAL_DIRS, FloatingTextDrawOpts, PillEntry (+11 more)

### Community 22 - "Summoner Class Rework — Design & Implementation Plan"
Cohesion: 0.11
Nodes (18): 12 Summon Sub-Spells, 1. Summon Cap & Coexistence, 2. Summon Elemental Scaling, 5. New Mechanics, Balance Principles & Numerical Baselines, Core Architectural Decisions (Locked), Dark — Damage & Amplification (Mid-Range Focus), Earth — Shields, Tackle & Movement Hinder (Mid-Range / Melee Summons) (+10 more)

### Community 23 - "2. New Engine Primitives Required"
Cohesion: 0.13
Nodes (17): 2. New Engine Primitives Required, 3. Dedicated `tackle` & `flee` Stats (Full Stat Split), File Impact Checklist, pull(), push(), ActiveSetSummary, BuffStat, CharacteristicAlloc (+9 more)

### Community 24 - "mapGen.ts"
Cohesion: 0.24
Nodes (16): getReachableCells(), posKey(), applySilhouetteMask(), carveLine(), carveRectVoid(), defaultSpawns(), emptyGrid(), GeneratedArena (+8 more)

### Community 25 - "pixiEnvironment.ts"
Cohesion: 0.30
Nodes (11): buildSurroundingEnvironment(), drawBrokenPillar(), drawBush(), drawCrystal(), drawFence(), drawGrassTuft(), drawGroundPatches(), drawRock() (+3 more)

### Community 26 - "training.ts"
Cohesion: 0.09
Nodes (25): Agent & Spell-Debugging Support, Combat Lifecycle, Reset & Reward Isolation, Fixed Arena & Prep-Phase Placement, Hub Map Type, Map Connections & Layout, Overworld Integration, Purpose, Trainer NPC Modal (`TrainingConfig`) (+17 more)

### Community 27 - "General rebalancing"
Cohesion: 0.50
Nodes (3): Damage balance, General rebalancing, Spell progression

### Community 28 - "Rework for the Summoner Class"
Cohesion: 0.29
Nodes (6): Dark Spell List, Design Goals, Earth Spell List, Neutral Spell List, Rework for the Summoner Class, Water Spell List

### Community 30 - "DungeonId"
Cohesion: 0.28
Nodes (9): DungeonRoomOptions, ProceduralMonsterOptions, ArenaSilhouette, DifficultyId, DungeonId, ElementId, EnemyKind, MonsterArchetypeId (+1 more)

### Community 33 - "procedural.test.ts"
Cohesion: 0.20
Nodes (10): ARCHETYPE_ORDER, MONSTER_ARCHETYPES, ELITE_MODIFIER_ORDER, ELITE_MODIFIERS, EliteModifierDef, PLAYER_RES_CAP, ALL_SILHOUETTES, ARENA_LABELS (+2 more)

### Community 35 - "General 2.5D Isometric Design & Reference Rules (PixiJS v8)"
Cohesion: 0.20
Nodes (9): 1. Reference Usage (Non-IP Deconstruction), 2. Visual Style Contract (Characters, Props & Maps), 2b. Map Backdrop & Boundary Mode, 3. Map & Tactical Readability Rules (No Tactical-Mode Dependency), 4. Asset & Revision Gates, Agent Rules — dofus-clone, AoE Geometry Naming, Deterministic, Non-Flaky Tests (+1 more)

### Community 36 - "bossMechanics.ts"
Cohesion: 0.22
Nodes (9): BIOME_MECHANIC_BIAS, BOSS_MECHANIC_ORDER, BOSS_MECHANICS, BossMechanicDef, BossMechanicDetails, getBossMechanicDetails(), getBossMechanicObjective(), BossMechanicId (+1 more)

## Knowledge Gaps
- **1 isolated node(s):** `index.html (Meadowkeep Tactics)`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 267 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CombatUnit` connect `GridPos` to `sprites.ts`, `combat.ts`, `hud.ts`, `monsterGen.ts`, `types.ts`, `dungeon.ts`, `spells.ts`, `pixiTheme.ts`, `Summoner Class Rework — Design & Implementation Plan`, `2. New Engine Primitives Required`, `training.ts`, `bossMechanics.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `castSpell()` (e.g. with `Punching Bag Unit Spec` and `Bug Ledger`) actually correct?**
  _`castSpell()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `index.html (Meadowkeep Tactics)` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `sprites.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11932773109243698 - nodes in this community are weakly interconnected._
- **Why does `2. New Engine Primitives Required` connect `2. New Engine Primitives Required` to `combat.ts`, `New Classes Design & Full 20-Spell Rosters`, `spells.ts`, `GridPos`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `endTurn()` (e.g. with `Turn Behavior` and `Bug Ledger`) actually correct?**
  _`endTurn()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `combat.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06430254741330939 - nodes in this community are weakly interconnected._