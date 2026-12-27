# Visual Rendering Analysis & Asset Strategy

**Status:** Evaluation Draft (paradigm & asset pipeline intentionally open pending PoC bake-off)  
**Target Aesthetic:** Dofus Unity visual clarity & liveliness, pushed toward a slightly darker, moodier fantasy palette (warm torch/spell glow against cool dark stone, slate water, deep moss, crisp isometric silhouettes).

---

## 1. Current State Diagnosis

The current renderer is a zero-dependency HTML5 2D Canvas implementation:

| File | Role | Constraint |
| --- | --- | --- |
| `src/render/canvasRenderer.ts` | 1,499-line isometric world, tile, zone, VFX, and unit loop | CPU-bound per-frame path drawing; no GPU shaders, bloom, normal maps, or dynamic light passes |
| `src/render/sprites.ts` | Procedural Canvas2D character/NPC/enemy drawing | Hard to reach painted/layered Dofus Unity liveliness, smooth lighting response, or ambient texture richness |
| `src/engine/iso.ts` | Pure grid ↔ screen math | **Reusable as-is** for 2.5D renderers and informs grid picking in 3D |
| `src/ui/hud.ts` | DOM-based HUD overlay | **Decoupled from renderer** — stays intact across any WebGL migration |

**Specific bottlenecks holding the world back:**
- **No dynamic lighting / color mood:** Every tile and unit is drawn flat with hardcoded fills. A dark dungeon cannot cast warm torch pools, rim-light silhouettes, or flash nearby walls when a Fireball lands.
- **No post-processing:** No bloom for spells/runes/portals, no subtle vignette, no color grading per biome, no heat distortion or fog overlays.
- **Flat elevation & water:** Tiles sit on a single plane with no true height cliffs, water reflections/ripples, or drifting mist layers.
- **Expensive particles & props:** High counts of ambient dust motes, swaying foliage, glowing embers, and persistent scorch/puddle decals degrade CPU frame time quickly on 14×14 to 20×16 arenas.

---

## 2. Rendering Library & Paradigm Evaluation

> **Note on Phaser / Babylon.js:** Phaser 4 is useful when you want its scene loader, input, and physics stack—we already own the tactical engine (`src/engine/*`) and DOM HUD, so Phaser adds unneeded abstractions compared to PixiJS v8. Babylon.js is capable for 3D, but Three.js has a smaller footprint, stronger ecosystem examples for HD-2D/stylized shaders, and lower friction in a Vite + TypeScript app.

### Option A — 2.5D Illustrated WebGL (`PixiJS v8`)

Keep the isometric projection (`iso.ts`) and render everything on a WebGL2/WebGPU-ready 2D scene graph with layered sprites, normal maps, and custom GLSL filters.

- **How it achieves Dark Dofus Unity:**
  - Multi-layer depth-sorted tile stacks with vertical cliff/bevel skirts for visual elevation.
  - Sprite normal maps or additive/multiply light-map render texture for flickering torches, spell glows, and cool ambient shadow tint.
  - Custom GLSL filters for water ripples, drifting ground fog, portal distortion, bloom, and biome color grading.
  - Animated props (swaying grass/chains/banners), rigged 2D sprites (Spine/DragonBones) or layered multi-part sprites, and GPU-batched particle emitters.
- **Pros:**
  - Closest match to Dofus's crisp, painterly, readable isometric art.
  - Lowest migration risk: `RenderContextData`, `iso.ts`, and grid hit-testing carry over almost 1:1.
  - Small bundle and fast software/integrated-GPU performance (60 FPS easy even on larger 20×16 maps).
- **Cons:**
  - Fixed camera angle (no orbiting/tilting around pillars to peek behind cover).
  - Real dynamic shadows from tall walls require baked shadow sprites or 2D raycast masks.
- **Migration effort:** **Low–Medium** (1–2 weeks to match current feature parity + baseline shaders/lighting).

### Option B — HD-2D Hybrid (`Three.js` 3D world + 2D sprite/billboard units)

Render modular 3D isometric terrain, props, water planes, and real-time lights/shadows under an `OrthographicCamera`, while keeping characters/enemies as crisp 2D sprites (billboards or slightly tilted cards) — similar to *Octopath Traveler* or a darker *Wakfu* diorama.

- **How it achieves Dark Dofus Unity:**
  - True 3D elevation, stairs, canyon drops, and pillar silhouettes with real directional/point-light shadows.
  - Volumetric-feel drifting mist cards, `UnrealBloomPass` for spells/glyphs/puddles, and ACES Filmic tone mapping.
  - Warm dynamic lights attached to torches, traps, glowing runes, and active spell projectiles.
- **Pros:**
  - Strongest dark-fantasy atmosphere per hour of coding — lighting and shadows come "for free."
  - Characters stay 2D (no 3D character rigging/animation bottleneck).
  - Supports subtle camera tilt, parallax, and optional 90°/free rotation if desired.
- **Cons:**
  - Billboards can clip into 3D walls or look flat when camera angles shift steeply; requires alpha-tested shadow cards and careful depth bias.
  - Tile & prop authoring shifts to 3D geometry (modular kits or extruded procedural blocks + textures).
- **Migration effort:** **Medium** (2–4 weeks for terrain builder, picking raycaster, unit billboards, VFX, and post-processing).

### Option C — Full 3D Stylized Isometric (`Three.js` Orthographic 3D meshes)

Full 3D characters (`.glb` + `AnimationMixer`) and 3D modular environments under an orthographic camera.

- **How it achieves Dark Dofus Unity:**
  - Cel/toon or stylized PBR shading (`MeshStandardMaterial` / custom toon ramp + rim light), real-time shadows, full camera rotation, dynamic weapon/spell attachments.
- **Pros:**
  - Highest theoretical ceiling for camera control, dynamic shadows, and 3D spell cinematics.
  - Armor/weapon swaps can attach real 3D meshes directly.
- **Cons:**
  - Massive asset production bottleneck for a solo dev: every hero class (now 12), archetype, biome prop, and boss needs cohesive rigged/animated 3D models.
  - Style consistency across generated/bought `.glb` files is noticeably harder than 2D.
  - Heavier bundle, VRAM, and load times (DRACO/KTX2 decoders, model caching).
- **Migration effort:** **High** (6+ weeks plus ongoing 3D asset pipeline).

### Comparison Matrix

| Criterion | A: PixiJS v8 (2.5D) | B: Three.js HD-2D Hybrid | C: Three.js Full 3D |
| --- | --- | --- | --- |
| **Visual Ceiling** | High (painterly Dofus) | Very High (moody diorama) | Highest (rotatable 3D) |
| **Dark-Dofus Fit** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| **Grid Readability & Picking** | Trivial (`iso.ts`) | Easy (raycast plane/tiles) | Easy (raycast plane/tiles) |
| **Dynamic Lighting / Bloom** | Good (lightmap + filters) | Excellent (native 3D + bloom) | Excellent (native 3D + bloom) |
| **True Elevation & Shadows** | Faked (layer skirts + decals) | Native | Native |
| **Migration Effort** | Low–Medium | Medium | High |
| **Solo-Dev Asset Bottleneck** | Low | Medium (3D env, 2D chars) | High (3D env + 3D rigged chars) |
| **Bundle / Perf (14×14–20×16)** | Light / Very Fast | Moderate / Fast | Heavy / Moderate |

---

## 3. Asset Sourcing Strategy Evaluation

Each rendering paradigm depends heavily on how art is produced or sourced.

### Strategy 1 — Procedural + WebGL Shaders + AI-Generated 2D Textures/Sprites
- **What:** Generate tile surface textures, props, and character sprites via consistent style-prompted AI workflows, clean up transparency/palette in batch, and bring them alive with shaders, normal maps, sway/breathing animations, and dynamic lights.
- **Pros:** Fast iteration for a solo dev; easy to theme 6–8 biomes and 12 hero classes consistently; low cost.
- **Cons:** Needs strict style guide + palette grading to avoid mismatched outputs; AI characters rarely come pre-rigged (requires idle breathing/bobbing/squash-stretch or manual slicing).
- **Best paired with:** **Option A (PixiJS v8)** or **Option B (Three.js HD-2D)**.

### Strategy 2 — AI-Generated 3D Models (`.glb` via Meshy/Tripo) or Low-Poly 3D Packs
- **What:** Generate or buy modular dungeon/prop `.glb` kits and character models, unified by a shared toon/dark-fantasy material ramp in Three.js.
- **Pros:** Real 3D silhouettes and shadows; modular dungeon kits scale well across biomes via texture swaps.
- **Cons:** AI `.glb` topology/rigging for animated characters often needs manual cleanup (weights, animations, scale, UV fixes); mixed packs can break visual cohesion unless heavily re-shaded.
- **Best paired with:** **Option C (Full 3D)** or **Option B (3D props/terrain only, 2D characters)**.

### Strategy 3 — Free / Paid 2D Isometric Tilesets & Sprite Packs (itch.io, Kenney, etc.)
- **What:** Curate cohesive commercial/CC0 isometric tilesets and dark-fantasy sprite packs, tinting/grading via shaders to unify biomes.
- **Pros:** Zero generation cleanup; crisp pixel/painted consistency inside a single artist's pack; instant start.
- **Cons:** Hard to find one pack covering 6–8 distinct biomes, 12 hero classes, 7 enemy archetypes, and bosses; custom classes/mechanics eventually force art gaps.
- **Best paired with:** **Option A (PixiJS v8)**.

### Strategy 4 — Purely Code-Generated (Procedural Geometry/Textures + Shaders)
- **What:** Upgrade existing procedural drawing (`sprites.ts` / canvas-to-texture atlases) with layered noise, beveled geometry, normal/roughness maps, dynamic lighting, particles, and post-processing. No external art files.
- **Pros:** Instant biome recoloring; infinite procedural variation for monster skins/elite auras; zero licensing/pipeline overhead.
- **Cons:** Hardest path to match *painted* Dofus Unity richness — characters and ornate props will still read as stylized/geometric rather than illustrated.
- **Best paired with:** **Option A (PixiJS v8)** or **Option B (Three.js HD-2D stylized dioramas)**.

### Paradigm × Asset Strategy Matrix

| Asset Strategy | PixiJS v8 (2.5D) | Three.js HD-2D | Three.js Full 3D |
| --- | --- | --- | --- |
| **1. Procedural + Shaders + AI 2D** | **Strongest overall** | **Very Strong** | Weak (no 3D chars) |
| **2. AI `.glb` / Low-Poly 3D** | Weak | Good (env only) | Viable, high effort |
| **3. 2D Isometric Packs** | Strong (gap risk) | Moderate (env mismatch) | Weak |
| **4. Purely Code-Generated** | Good baseline | **Strong dark-stylized** | Moderate (low-poly geom) |

---

## 4. Proof-of-Concept Bake-Off Plan

Before replacing `CanvasRenderer`, build two throwaway **single-room dark isometric combat mockups** using the same **14×14 Sunken Ossuary / Bramble Bog** layout (3 heroes, 4 enemies, 1 boss, water, mud, pillars, 2 torches, 1 glyph, 1 puddle, 1 active spell flash):

1. **PoC 1 — PixiJS v8 (2.5D):** Procedural textured tiles + lightmap + animated water/fog filter + bloom + sprite units + particle embers.
2. **PoC 2 — Three.js HD-2D:** Extruded 3D tile blocks with real shadows + point lights on torches/glyphs + animated water shader + `UnrealBloomPass` + billboard 2D units.

**Evaluation scorecard (score 1–5 each):**
- Visual readability of grid, LoS obstacles, zones, and unit silhouettes during combat.
- Dark-fantasy mood & "liveliness" (motion, light, atmosphere).
- Frame time on target hardware at 1440p with 20×16 grid.
- Effort to author a second biome (color/texture/prop swap speed).
- Subjective gut check: *"Which one would I want to stare at for 100 hours?"*

---

## 5. Engine-Agnostic Liveliness Checklist

Regardless of which library wins the bake-off, the new renderer should implement:

- [ ] **Three-tier lighting:** Cool ambient biome fill + warm local point lights (torches, braziers, glowing runes, portals) + transient spell-impact light flashes.
- [ ] **Animated ground surfaces:** Ripple/caustic water, bubbling acid/mud, swirling void edges, and beveled cliff skirts so arenas float cleanly in darkness.
- [ ] **Ambient biome motion:** Drifting dust motes/spores/embers, slow ground fog bands, swaying grass/vines/chains, flickering torch flames.
- [ ] **Grounded silhouettes:** Soft directional cast shadows under every unit & obstacle, plus crisp rim/hover highlights for tactical clarity.
- [ ] **Combat juice & readability:** Spell cast anticipation, projectile trails/arcs, hit-stop (40–70ms on crits/boss triggers), directional micro-shake, persistent turn decals (scorch marks, blood/sludge splatters), and clear color-coded zone borders (trap vs glyph vs puddle).
- [ ] **Camera auto-fit & smooth pan:** Automatically frame `14×14` to `20×16` arenas with generous breathing room and smooth zoom damping.
