# Graph Report - dofus-clone  (2026-12-29)

## Corpus Check
- 60 files · ~120,412 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 868 nodes · 2862 edges · 35 communities (30 shown, 5 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 182 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3189f0ef`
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
- audio.ts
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
- spellIcons.ts
- Character Models & 4-Direction Isometric Sprite Plan
- expedition.ts
- pixiEnvironment.ts
- mapGen.ts
- General rebalancing
- summoner.md
- DungeonId
- eliteModifiers.ts

## God Nodes (most connected - your core abstractions)
1. `castSpell()` - 65 edges
2. `GameApp` - 48 edges
3. `HudView` - 43 edges
4. `samePos()` - 35 edges
5. `endTurn()` - 32 edges
6. `rules` - 32 edges
7. `GridPos` - 28 edges
8. `applyForcedMove()` - 28 edges
9. `previewSpellEffect()` - 28 edges
10. `beginActiveUnitTurn()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Layering & Mirroring Rules` --references--> `SpriteTextureCache`  [INFERRED]
  docs/analysis/04-character-models-plan.md → src/render/pixiTheme.ts
- `Option A — 2.5D Illustrated WebGL (`PixiJS v8`)` --references--> `RenderContextData`  [INFERRED]
  docs/analysis/implemented/01-visual-rendering-analysis.md → src/render/renderTypes.ts
- `2. Party-Level & Difficulty Scaling` --references--> `DifficultyId`  [INFERRED]
  docs/analysis/implemented/02-procedural-dungeons-and-encounters.md → src/types.ts
- `Pacing & Camera Guardrails` --references--> `isConnected()`  [INFERRED]
  docs/analysis/implemented/02-procedural-dungeons-and-encounters.md → src/engine/mapGen.ts
- `2. Grant Materials (`grantAllMaterials`)` --references--> `MaterialId`  [INFERRED]
  docs/analysis/05-save-edit.md → src/types.ts

## Import Cycles
- None detected.

## Communities (35 total, 5 thin omitted)

### Community 0 - "hud.ts"
Cohesion: 0.14
Nodes (18): BIOME_ORDER, BIOME_TRAITS, BIOMES, CLASS_INFO, BIOME_BOSS_KIND, BIOME_ROOM_NAMES, DIFFICULTIES, DIFFICULTY_ORDER (+10 more)

### Community 1 - "sprites.ts"
Cohesion: 0.19
Nodes (18): 1. Scope & Current Bottleneck, 4. File-by-File Code Changes, Current Bottleneck, Style Bible & Non-IP Guardrails, Unit Inventory, SpriteTextureCache, createDefaultAnim(), drawArticulatedEnemy() (+10 more)

### Community 2 - "combat.ts"
Cohesion: 0.07
Nodes (112): Punching Bag Unit Spec, Turn Behavior, Batch Summary, Bug Ledger, Fixed Bugs Post-Mortem, Rollup by Category, Rollup by Root-Cause Tag, Systemic Takeaways (Checklist for Future Changes) (+104 more)

### Community 3 - "engine.test.ts"
Cohesion: 0.05
Nodes (90): 1. Level-Change Invariants (`setAllHeroesLevel`), 2. Grant Materials (`grantAllMaterials`), 3. UI & Modal, Code Touchpoints, Functional Specification, Purpose, Save Editor (Dev Mode) — Design Document, Scope & Decisions (+82 more)

### Community 4 - "Game App & Run Controller"
Cohesion: 0.12
Nodes (10): SoundEngine, getActiveUnit(), rollBlessingChoices(), applyPartyHpPctDelta(), markCurrentNodeCleared(), persistSave(), GameApp, sleep() (+2 more)

### Community 5 - "hud.ts"
Cohesion: 0.08
Nodes (36): Agent & Spell-Debugging Support, Code Touchpoints, Combat Lifecycle, Reset & Reward Isolation, Fixed Arena & Prep-Phase Placement, Purpose, Trainer NPC Modal (`TrainingConfig`), Training Gym — Design Document, getBossMechanicDetails() (+28 more)

### Community 6 - "monsterGen.ts"
Cohesion: 0.16
Nodes (19): ARCHETYPE_ORDER, MONSTER_ARCHETYPES, BIOME_MECHANIC_BIAS, BOSS_MECHANIC_ORDER, BossMechanicDef, BossMechanicDetails, createBossMechanicState(), rollBossMechanic() (+11 more)

### Community 7 - "audio.ts"
Cohesion: 0.33
Nodes (5): MusicTrack, NOTE_FREQ, SfxKind, TrackDef, TRACKS

### Community 8 - "TypeScript Configuration"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+9 more)

### Community 9 - "Package & Build Scripts"
Cohesion: 0.09
Nodes (25): dependencies, pixi.js@^8.24.0, devDependencies, oxlint@^1.99.0, oxlint-tsgolint@^7.1.2000, typescript@^5.6.3, vite@^6.0.3, vitest@^2.1.8 (+17 more)

### Community 10 - "spellDescribe.ts"
Cohesion: 0.15
Nodes (27): getRank3PerkLabel(), getScaledSpell(), evaluateCrit(), getEffectiveCritChance(), getEffectiveCritMult(), CritCondition, StatusKind, ZoneEffect (+19 more)

### Community 11 - "rules"
Cohesion: 0.05
Nodes (43): categories, correctness, perf, suspicious, env, browser, es2022, ignorePatterns (+35 more)

### Community 12 - "types.ts"
Cohesion: 0.10
Nodes (25): 2. New Engine Primitives Required, ENEMIES, pull(), push(), AuraKind, BiomeHazardKind, BlessingModifier, Buff (+17 more)

### Community 13 - "PixiRenderer"
Cohesion: 0.15
Nodes (8): IsoConfig, EnvBuildOptions, LabelPool, diamond(), hexNum(), PixiRenderer, pickTheme(), RendererTheme

### Community 14 - "dungeon.ts"
Cohesion: 0.11
Nodes (22): Agent Rules — dofus-clone, Deterministic, Non-Flaky Tests, BLESSINGS, calcEnemyGuile(), createHeroUnit(), generateDungeonRoom(), GUILE_GROWTH_PER_LEVEL, rollEnemyRes() (+14 more)

### Community 15 - "New Classes Design & Full 20-Spell Rosters"
Cohesion: 0.09
Nodes (22): 1. Elemental Balance Matrix (12 Total Classes), 3. Class 1 — `assassin` *(display name: Nyx)*, 4. Class 2 — `placer` *(display name: Roa)*, 5. Class 3 — `spellsword` *(display name: Soren)*, 6. Class 4 — `alchemist` *(display name: Lyra)*, Dark Way — Critical & Burst, Dark Way — Melee AoE & Siphon, Earth Way — Resistance, Guard & Throw Synergy (+14 more)

### Community 16 - "pixiRenderer.ts"
Cohesion: 0.24
Nodes (17): pixi.js, getPathMoveCost(), gridToScreen(), cssHex(), diamond(), drawGroundZones(), drawPushArrows(), drawScreenParticles() (+9 more)

### Community 17 - "Procedural Dungeons, Monsters, Boss Mechanics & Arenas"
Cohesion: 0.11
Nodes (18): 1. Curated Biome Themes, 2. Party-Level & Difficulty Scaling, 3. On-the-Fly Monster Generator, 4. PoE-Style Elite Modifiers, 5. Boss Invulnerability Mechanics (Hybrid Pool), 6. Arena Sizes, Shapes & Archetype Bias, Archetype-to-Arena Bias Matrix, `BiomeThemeDef` Schema (+10 more)

### Community 18 - "spells.ts"
Cohesion: 0.11
Nodes (9): ALL_SPELLS, def(), elColor(), MAX_SPELL_RANK, tp, VfxKind, AoEShape, ELEMENTS (+1 more)

### Community 19 - "pixiTheme.ts"
Cohesion: 0.11
Nodes (17): ASHEN_FOUNDRY_THEME, BLIGHTED_SANCTUM_THEME, BOG_THEME, BOSS_THEME, createGlowCanvas(), createIsoPillarCanvas(), createIsoTileCanvas(), EnvStyle (+9 more)

### Community 20 - "3. Asset Sourcing Strategy Evaluation"
Cohesion: 0.12
Nodes (15): 1. Current State Diagnosis, 2. Rendering Library & Paradigm Evaluation, 3. Asset Sourcing Strategy Evaluation, 4. Proof-of-Concept Bake-Off Plan, 5. Engine-Agnostic Liveliness Checklist, Comparison Matrix, Option A — 2.5D Illustrated WebGL (`PixiJS v8`), Option B — HD-2D Hybrid (`Three.js` 3D world + 2D sprite/billboard units) (+7 more)

### Community 21 - "GridPos"
Cohesion: 0.21
Nodes (15): LockPenalty, PushPreview, SpellPreviewItem, RangeCellInfo, PillarNode, DyingUnitVisual, FloatingText, Particle (+7 more)

### Community 22 - "spellIcons.ts"
Cohesion: 0.14
Nodes (15): SpellElement, getSpellVisual(), Accent, ACCENTS, BgStyle, ElementPalette, fallbackSpec(), getSpellIconSvg() (+7 more)

### Community 23 - "Character Models & 4-Direction Isometric Sprite Plan"
Cohesion: 0.14
Nodes (13): 2. 4-Direction Isometric Facing Model (`IsoFacing`), 3. Future Equipment Visuals Architecture (Attachment Sockets), 5. PixiJS Procedural Motion Spec (Option 1 Liveliness), 6. Asset Production, Style Lock & QA Pipeline, 7. Phased Rollout & Verification, Character Models & 4-Direction Isometric Sprite Plan, Consistency & Automated QA, Layering & Mirroring Rules (+5 more)

### Community 24 - "expedition.ts"
Cohesion: 0.17
Nodes (12): advanceToNode(), generateExpeditionMap(), getAvailableNodeIds(), KIND_TITLES, nodeTitle(), pickMiddleKind(), xPositions(), ExpeditionMap (+4 more)

### Community 25 - "pixiEnvironment.ts"
Cohesion: 0.30
Nodes (11): buildSurroundingEnvironment(), drawBrokenPillar(), drawBush(), drawCrystal(), drawFence(), drawGrassTuft(), drawGroundPatches(), drawRock() (+3 more)

### Community 26 - "mapGen.ts"
Cohesion: 0.08
Nodes (35): Hub Map Type, Map Connections & Layout, Overworld Integration, Verification Plan, createDungeonGate(), createTownSquare(), createTrainingGym(), HUB_MAPS (+27 more)

### Community 27 - "General rebalancing"
Cohesion: 0.50
Nodes (3): Damage balance, General rebalancing, Spell progression

### Community 30 - "DungeonId"
Cohesion: 0.32
Nodes (8): DungeonRoomOptions, ProceduralMonsterOptions, ArenaSilhouette, DifficultyId, DungeonId, ElementId, GearSlot, HudCallbacks

### Community 33 - "eliteModifiers.ts"
Cohesion: 0.50
Nodes (4): ELITE_MODIFIER_ORDER, ELITE_MODIFIERS, EliteModifierDef, EliteModifierId

## Knowledge Gaps
- **1 isolated node(s):** `index.html (Meadowkeep Tactics)`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 223 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `2. New Engine Primitives Required` connect `types.ts` to `sprites.ts`, `combat.ts`, `engine.test.ts`, `New Classes Design & Full 20-Spell Rosters`, `GridPos`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `castSpell()` (e.g. with `Punching Bag Unit Spec` and `Bug Ledger`) actually correct?**
  _`castSpell()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `index.html (Meadowkeep Tactics)` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `hud.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1380952380952381 - nodes in this community are weakly interconnected._
- **Why does `New Classes Design & Full 20-Spell Rosters` connect `New Classes Design & Full 20-Spell Rosters` to `types.ts`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `endTurn()` (e.g. with `Turn Behavior` and `Bug Ledger`) actually correct?**
  _`endTurn()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `combat.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07461316548649358 - nodes in this community are weakly interconnected._