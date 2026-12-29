# Character Models & 4-Direction Isometric Sprite Plan

**Status:** Proposed Design & Implementation Plan  
**Target Approach:** Option 1 — **4-Direction Isometric Painted 2D Sprites + PixiJS v8 Procedural Motion**, with **future-proof data-driven equipment attachment sockets** (`hat`, `cloak`, `weapon`) that remain inert until item art is added.

---

## 1. Scope & Current Bottleneck

### Unit Inventory
| Category | Count | Source |
| --- | --- | --- |
| Playable hero classes | **12** (all implemented; `berserker` replaced `brawler`) | `src/data/classes.ts` |
| Enemies & bosses | **9** (7 regular + 2 bosses) | `src/data/enemies.ts` |
| Summons | **3** (`turret`, `sprite`, `golem`) | `src/render/sprites.ts` |
| Hub NPCs | Variable | `src/data/hubMaps.ts` |
| HUD portraits | Per unit | `drawUnitPortrait` in `src/render/sprites.ts` |

### Current Bottleneck
`SpriteTextureCache` in `src/render/pixiTheme.ts` bakes each unit from `src/render/sprites.ts` **once at `time = 0.8`** into a static PixiJS `Texture`. As a result:
- Visuals remain capped at geometric Canvas2D silhouettes rather than expressive, Flash/vector-inspired tactical RPG sprites.
- Per-frame animation from `sprites.ts` (cape sway, walk stride, wing flap, blinking, shield/buff auras) is frozen in the cached texture.
- Facing is limited to a 1-bit horizontal flip (`1 | -1`), with no front/back distinction on the isometric grid.

---

## 2. 4-Direction Isometric Facing Model (`IsoFacing`)

On an isometric grid, combat and hub movement use the **4 diagonal facings**, which only require **2 unique painted views** per character (horizontal mirroring handles the other two):

| `IsoFacing` | Grid / Screen Direction | `IsoView` | `mirrorX` (`scale.x`) |
| --- | --- | --- | --- |
| `'se'` | Down-right (toward camera) | `'front'` | `1` |
| `'sw'` | Down-left (toward camera) | `'front'` | `-1` |
| `'ne'` | Up-right (away from camera) | `'back'` | `1` |
| `'nw'` | Up-left (away from camera) | `'back'` | `-1` |

### Shared Types & Helpers (`src/types.ts` + `src/engine/iso.ts`)

```ts
export type IsoFacing = 'se' | 'sw' | 'ne' | 'nw';
export type IsoView = 'front' | 'back';

export function facingToView(facing: IsoFacing): { view: IsoView; mirrorX: 1 | -1 } {
  switch (facing) {
    case 'se': return { view: 'front', mirrorX: 1 };
    case 'sw': return { view: 'front', mirrorX: -1 };
    case 'ne': return { view: 'back', mirrorX: 1 };
    case 'nw': return { view: 'back', mirrorX: -1 };
  }
}

export function facingFromDelta(dx: number, dy: number, fallback: IsoFacing = 'se'): IsoFacing {
  // Screen-space iso projection: isoX = dx - dy, isoY = dx + dy
  const isoX = dx - dy;
  const isoY = dx + dy;
  if (Math.abs(isoX) < 0.01 && Math.abs(isoY) < 0.01) return fallback;
  const front = isoY >= 0;
  const right = isoX >= 0;
  if (front) return right ? 'se' : 'sw';
  return right ? 'ne' : 'nw';
}
```

> **Note on existing mechanics:** `CombatUnit.facing?: GridPos` is already implemented for `assassin` **backstab** facing checks (`updateFacing` and `isBackstab` in `src/engine/combat.ts`). Keep `CombatUnit.facing` as `GridPos` for gameplay math; `UnitAnimState.facing: IsoFacing` is the visual facing derived from movement/cast deltas.

---

## 3. Future Equipment Visuals Architecture (Attachment Sockets)

`GearSlot` in `src/types.ts` defines `'weapon' | 'hat' | 'cloak' | 'trinket'`. Visual sockets cover the three visible tactical RPG slots (`trinket` remains stats-only):

```ts
export type VisualGearSlot = 'hat' | 'cloak' | 'weapon';
```

```mermaid
flowchart LR
  Equip["Hero.equipment / CombatUnit.equippedVisuals"] --> Rig["PixiJS UnitRig Container"]
  Facing["IsoFacing ('se'|'sw'|'ne'|'nw')"] --> View["view: 'front'|'back' + mirrorX"]
  View --> Rig
  Manifest["UnitVisualManifest (body + sockets)"] --> Rig
  Rig --> Behind["behindLayer (cloak on front / weapon on back)"]
  Rig --> Body["bodySprite (painted 2D or sprites.ts fallback)"]
  Rig --> Front["frontLayer (hat, weapon on front / cloak on back)"]
  Rig --> Aura["liveAuraLayer (shield bubble + buff sparkles)"]
```

### Manifest Schema (`src/render/unitVisuals.ts`)

```ts
export interface SocketTransform {
  x: number; // local px relative to feet anchor (0, 0)
  y: number;
  rot?: number;
  scale?: number;
  z: 'behind' | 'front';
  mirrorFlip?: boolean; // optional override for asymmetric weapons/cloaks
}

export interface UnitVisualDef {
  id: string;
  textures?: { front: string; back: string }; // omitted => fallback to sprites.ts
  anchor?: { x: number; y: number };          // default { x: 0.5, y: 0.88 }
  scale?: number;                             // default 1.0 (bosses ~1.25)
  sockets?: {
    front?: Partial<Record<VisualGearSlot, SocketTransform>>;
    back?: Partial<Record<VisualGearSlot, SocketTransform>>;
  };
}

export interface ItemVisualDef {
  id: string;
  slot: VisualGearSlot;
  textures: { front: string; back?: string }; // back falls back to front if omitted
  anchor?: { x: number; y: number };
  scale?: number;
}
```

### Layering & Mirroring Rules
- **Default Z-order:**
  - `front` view (`se` / `sw`): `cloak` → `'behind'`; `hat`, `weapon` → `'front'`.
  - `back` view (`ne` / `nw`): `weapon` → `'behind'`; `cloak`, `hat` → `'front'`.
- **Automatic mirroring:** Applying `unitRoot.scale.x = mirrorX * unitScale` mirrors the body and every child socket/attachment together with zero extra art. For asymmetric gear in Phase 4, use `mirrorFlip` on `SocketTransform` or author symmetric/facing-aware item art.
- **Graceful fallback:**
  - If a unit has no `textures` defined, `UnitRig` uses `SpriteTextureCache` (`src/render/sprites.ts`).
  - If an equipped item has no `visualId` or the unit has no matching socket, that slot renders nothing.
  - Units and gear items can therefore be upgraded incrementally without breaking gameplay or rendering.

---

## 4. File-by-File Code Changes

| File | Action | Changes |
| --- | --- | --- |
| `src/types.ts` | Modify | Add `IsoFacing`, `IsoView`, `VisualGearSlot`. Add optional `visualId?: string` on `GearItemTemplate` and `GearItem`. Add optional `equippedVisuals?: Partial<Record<VisualGearSlot, string>>` on `CombatUnit`. |
| `src/engine/iso.ts` | Modify | Add `facingToView(facing)` and `facingFromDelta(dx, dy, fallback)`. |
| `src/data/items.ts` | Modify | In `rollItemInstance`, forward optional `visualId` from `GearItemTemplate` onto `GearItem`. |
| `src/engine/dungeon.ts` | Modify | Add `extractEquippedVisuals(equipment)` and populate `equippedVisuals` in `createHeroUnit`. |
| `src/render/sprites.ts` | Modify | Widen `UnitAnimState.facing` from `1 | -1` to `IsoFacing` (default `'se'`); update `createDefaultAnim(facing: IsoFacing = 'se')`. Keep legacy Canvas2D drawing and `drawCreaturePuppet` compatible via `facingToView(anim.facing).mirrorX`. Update `drawHeroPortrait` and `drawUnitPortrait` to use `'se'`. |
| `src/render/renderTypes.ts` | Modify | Widen `DyingUnitVisual.facing` to `IsoFacing`. Add optional `hubPlayerEquipment?: Partial<Record<VisualGearSlot, string>>` on `RenderContextData`. |
| `src/main.ts` | Modify | Set initial facings (`'se'` for players/hub hero, `'nw'` for enemies). Update movement step and spell-cast facing via `facingFromDelta(dx, dy, anim.facing)`. Pass active hub hero's `equippedVisuals` into `RenderContextData`. |
| `src/render/unitVisuals.ts` | **New** | Registry of `UnitVisualDef` and `ItemVisualDef`, async PixiJS `Assets` loader/cache for painted unit and item textures, and fallback lookup helpers. |
| `src/render/pixiTheme.ts` | Modify | Keep `SpriteTextureCache` strictly as the procedural fallback, baking canonical `'se'` facing without baked shield/buff auras. |
| `src/render/pixiRenderer.ts` | Modify | Render each unit as a `UnitRig` `Container` (`behindLayer`, `bodySprite`, `frontLayer`) with `unitRoot.scale.x = mirrorX * unitScale`. Drive Option 1 procedural motion on `unitRoot`. Preserve `creatureMode` puppet bypass and `invisibleTurns` alpha (`0.42`). Mirror `xrayLayer` occlusion silhouettes to match `facing`. |
| `src/render/pixiOverlays.ts` | Modify | Add `drawLiveUnitAuras()` to render animated 60 FPS shield bubbles and rising buff sparkles, replacing baked Canvas2D `drawAuraOverlays`. |

---

## 5. PixiJS Procedural Motion Spec (Option 1 Liveliness)

All motion runs per-frame on `UnitRig` (`unitRoot`) at 60 FPS with zero extra sprite frames:

| State | Motion Formula / Effect |
| --- | --- |
| **Idle breathing** | `scaleY = 1 + Math.sin(t * 3.1 + phase) * 0.025`, `scaleX = 1 - Math.sin(t * 3.1 + phase) * 0.015` (volume-preserving squash-stretch anchored at feet). |
| **Walk hop & tilt** | `y` offset `-Math.abs(Math.sin(anim.walkPhase * 2)) * 3.5` + subtle `rotation = Math.sin(anim.walkPhase * 2) * 0.05`. |
| **Attack lunge** | Forward lunge offset (`anim.lungeX/Y`) + brief `1.08×` directional stretch and slight forward tilt. |
| **Hit recoil & flash** | Damped knockback (`anim.recoilX/Y`) + `bodySprite.tint = 0xffffff` / brightness flash while `unitFlash > 0`. |
| **Death dissolve** | `alpha = Math.max(0, 1 - progress)` + scale decay `1 - progress * 0.2`. |
| **Live auras** | Pulsing translucent shield bubble + rising sparkle particles drawn in `pixiOverlays.ts`. |

---

## 6. Asset Production, Style Lock & QA Pipeline

### Technical Spec
- **Canvas sizes:** `128×160` px (standard heroes, enemies, summons, NPCs), `180×220` px (bosses), `64×64` px (item attachments).
- **Pivot / Anchor:** Bottom-center feet pivot at `anchor = (0.5, 0.88)` so sprites stand cleanly on isometric tile centers.
- **Format:** Transparent RGBA PNG packed into PixiJS `Spritesheet` atlases under `public/assets/sprites/`.
- **Background & cutout hygiene:** Neutral isolated cutout only—zero baked text labels, turnaround titles, perspective grids, scenery props, or ground rings.

### Style Bible & Non-IP Guardrails
- **Target aesthetic:** Franco-Belgian tactical 2D / Flash-vector inspired—clean tapered dark ink curves, expressive compact silhouettes, and soft 2-step cel/gradient fills.
- **Proportion budget:** Short/chibi-leaning torso with exaggerated extremities (boots, gloves, hats, weapons) so gear reads clearly at isometric board scale. Scale boss silhouettes (`gobking`) up to `180×220` while keeping the same line weight ratio.
- **Anti-drift bans:** No PBR/3D renders, no heavy rim-light bloom, no noisy cross-hatching or painterly micro-texture, and no anime/JRPG boilerplate proportions.
- **Reference quarantine:** Never pass copyrighted game character screenshots as image inputs. Only reference the approved project style anchor (`berserker` `front`) plus written style tokens and hex palettes.
- **Portrait consistency:** Derive HUD portraits (`drawUnitPortrait` / `drawHeroPortrait`) from the approved `front` head/bust crop rather than unanchored separate prompts.

### Consistency & Automated QA
1. **Single style-seed workflow:** Approve one hero `front` sprite (`berserker` `front`) first; generate `berserker` `back` and the rest of the roster referencing that approved seed so line weight, proportions, and palette do not drift.
2. **Alpha, bounds & edge checks (`create-game-assets` skill):**
   - Run `asset_report.py --require-alpha` to reject opaque backgrounds or fake checkerboards.
   - Verify exact dimensions (`128×160`, `180×220`, `64×64`) and non-empty alpha bounds centered near `(0.5, 0.88)` so feet neither float nor clip.
   - Inspect cut-out edges composited over both light (`hub`) and dark (`goblin_outpost` / `bramble_bog`) tiles for bright halos or fringe boxes.
   - Check `front` vs. `back` silhouette balance so `mirrorX` in `UnitRig` stays visually balanced.
3. **One-axis revision rule:** When a draft misses, adjust only one axis per pass (*detail density*, *palette saturation*, or *silhouette/proportions*).
4. **Provenance log:** Record every asset's source tool/prompt/license and QA pass status in `public/assets/sprites/manifest.json` for Steam AI-disclosure compliance.

---

## 7. Phased Rollout & Verification

| Phase | Scope | Est. Effort | Done Criteria |
| --- | --- | --- | --- |
| **Phase 1 — Engine Plumbing** | `IsoFacing` 4-dir, `UnitRig` container + socket support, `liveAuraLayer`, procedural fallback | ~2–3h | Zero new art needed; all existing units render and animate identically with 4-dir facing + live auras |
| **Phase 1.5 — Style-Lock Gate** | Non-character swatch/line-weight check + `berserker` `front` anchor approved in-engine | ~1h | Palette contrast, tapered ink weight, and cutout edges pass over both `hub` and `bramble_bog` tiles |
| **Phase 2 — 3-Unit PoC** | Painted `front` + `back` sprites for `berserker`, `goblin`, `gobking` + 1 test `hat` or `weapon` attachment | ~2–3h | Verified socket alignment, mirroring across all 4 facings, and x-ray occlusion in live combat |
| **Phase 3 — Full Roster** | Remaining 11 heroes, 7 enemies, 1 boss, 3 summons, Hub NPCs, HUD portraits cropped from `front` sprite | ~2–3 days | All units use cohesive painted sprites with clean alpha and manifest entries |
| **Phase 4 — Equipment Visuals** | Populate `visualId` on gear templates and tune per-class socket coordinates (`mirrorFlip` if needed) | Ongoing | Equipped `hat`, `cloak`, and `weapon` render cleanly in front/back/mirrored views |

### Verification Checklist
- **Automated:** `npm run build` (0 TS/oxlint errors) and `npm test` (26/26 passing).
- **Manual / Browser:**
  - Verify units update facing across all 4 diagonals (`se`, `sw`, `ne`, `nw`) during movement and spell casts.
  - Verify pillar x-ray ghost silhouettes mirror correctly when an occluded unit changes facing.
  - Verify fallback units (no painted texture yet) and items (no `visualId` yet) render without console errors.
  - Verify `asset_report.py --require-alpha` and light/dark tile fringe checks pass on every committed sprite.