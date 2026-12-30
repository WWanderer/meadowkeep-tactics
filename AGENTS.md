# Agent Rules — dofus-clone

## Deterministic, Non-Flaky Tests

When writing or editing Vitest tests in `tests/`:

1. **Never rely on random state from `generateDungeonRoom`.** Spawn positions, arena dimensions, enemy resistances, elite modifiers, hazards, and zones vary across runs.
2. **Keep grid dimensions in sync.** Whenever replacing `state.tiles`, immediately set `state.width = state.tiles[0].length` and `state.height = state.tiles.length`.
3. **Explicitly place every living unit.** Set `.pos` for every unit involved in the assertion, and mark unused units `u.alive = false` (or park them off-line) so they cannot randomly block Line of Sight or movement.
4. **Reset mutable combat state.** Explicitly clear fields that affect the assertion (`res`, `buffs`, `statuses`, `shield`, `zones`, `eliteModifiers`, `biomeHazardKind`, `ap`, `mp`).
5. **Control randomness.** Pass an explicit seeded `rng` or spy on `Math.random` (`vi.spyOn(Math, 'random')`, restored in cleanup) whenever testing crits, loot, procedural generation, or blessing rolls.

## AoE Geometry Naming

- `circle1` = `cross1`: 5 tiles (center + 4 cardinals, Manhattan distance ≤ 1).
- `cross2`: 9 tiles (center + 2 tiles in each of the 4 cardinal directions).
- `circle2`: 13 tiles (Manhattan distance ≤ 2 diamond, same footprint as Paladin auras).

## General 2.5D Isometric Design & Reference Rules (PixiJS v8)

### 1. Reference Usage (Non-IP Deconstruction)
- External game screenshots (characters or maps) may be used ONLY to extract structural traits: palette mood, lighting direction, material vocabulary, prop density, and silhouette language.
- Never trace, replicate, or preserve copyrighted characters, UI frames, logos, or exact room layouts from reference images.
- When given a map screenshot as reference, first output a short breakdown of (a) biome mood/palette hexes, (b) floor vs. wall value separation, and (c) decorative prop types—then generate original layouts from that spec.

### 2. Visual Style Contract (Characters, Props & Maps)
- Projection: 2:1 isometric grid aligned with `src/engine/iso.ts`.
- Style tokens: Franco-Belgian Flash/vector-inspired 2D, tapered dark ink outlines, clean 2-step cel/soft shading, cohesive muted-earth palettes.
- Banned: PBR/photoreal textures, heavy bloom, noisy cross-hatching, baked text/labels, baked grid overlays, or opaque/checkerboard backgrounds on cutout assets.

### 2b. Map Backdrop & Boundary Mode
- **Indoor / enclosed maps (`backdropMode: 'void'`):** Render the map as a self-contained cutaway room or dungeon chamber over a solid pure-black (`#000000`) void with no surrounding terrain, sky, or horizon bleed. Outside-facing wall edges terminate cleanly into the void.
- **Outdoor / open maps (`backdropMode: 'blended'`):** Extend the surrounding biome field (water, grass, sand, cliffs, or soft atmospheric fog/vignette matching the edge palette) beyond the playable grid so map borders blend into the world rather than cutting to black.
- **Readability safeguard:** In both modes, keep the playable floor diamond distinct in value/contrast from both the outer backdrop and blocking obstacles.

### 3. Map & Tactical Readability Rules (No Tactical-Mode Dependency)
Every playable map must remain 100% readable in normal rendered view without requiring a flat tactical-grid toggle:
- **Zero foreground occlusion over playable tiles:** Purely decorative foreground elements (hanging stalactites, ceiling arches, giant trees, canopies, cliffs) are strictly forbidden from overlapping walkable or targetable grid cells. Keep framing silhouettes outside the combat diamond perimeter, or fade them dynamically (`alpha <= 0.25`) if they ever sit between camera and board.
- **Explicit obstacle vs. terrain separation:**
  - *Walkable floor tiles* stay low-contrast, low-frequency, and slightly desaturated so units and combat telegraphs pop.
  - *Blocking obstacles* (pillars, rocks, crates, walls) must have a crisp grounded base footprint matching the exact 2:1 tile diamond, a clear contact shadow, and distinct vertical height or value contrast (20–30% darker or lighter than adjacent floor).
  - *LOS-blocking vs. walkable-cover props* must be visually distinct (e.g., full-height solid pillar = blocks LOS & movement; low rubble/straw/pelt decal = flat walkable floor detail).
- **Non-blocking floor clutter:** Straw, rugs, pelts, cracks, bones, and puddles belong strictly on the flat ground decal layer with low contrast—never use 3D-looking vertical sprites for walkable tiles.
- **Auto-transparency / X-ray occlusion:** Tall obstacles inside the grid (pillars/columns) must automatically expose units behind them via silhouette X-ray or local alpha fade so no unit is ever hidden during combat.

### 4. Asset & Revision Gates
- Characters: Follow `04-character-models-plan.md` sizes (`128x160`, `180x220`, `64x64`), anchor `(0.5, 0.88)`, alpha/bounds check, and `public/assets/sprites/manifest.json` provenance.
- Maps/Props: Separate layers explicitly into `floorBase` -> `floorDecal` -> `obstacleFootprint` -> `unitsAndTallProps (y-sorted)` -> `foregroundFrame (non-occluding)`.
- On revisions, change ONE axis at a time (e.g., obstacle contrast, prop density, or foreground framing).
