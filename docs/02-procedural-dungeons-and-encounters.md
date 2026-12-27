# Procedural Dungeons, Monsters, Boss Mechanics & Arenas

**Status:** Approved Design Specification  
**Scope:** Replaces hardcoded dungeon definitions (`src/data/dungeons.ts`, `src/data/enemies.ts`) and cramped arenas (`src/engine/mapGen.ts`) with a curated-biome procedural encounter generator scaled to party level.

---

## 1. Curated Biome Themes

The existing dungeons (`wooling_hollow`, `bramble_bog`) are absorbed into an expandable registry of **7 curated dark-fantasy biomes**. Each run selects (or lets the player pick) a biome that drives visuals, terrain hazards, monster skins/affinities, loot flavor, and boss pools.

| ID | Biome Name | Mood / Palette | Primary Elements | Signature Hazard | Biome Trait |
| --- | --- | --- | --- | --- | --- |
| `wooling_hollow` | **Duskwool Hollow** | Twilight meadow, slate stone, lantern amber | Earth / Wind | Tall briars (`mud`-like slow) | *Stampede*: +1 MP on turn 1 |
| `bramble_bog` | **Bramble Bog** | Murky teal mire, moss, toxic chartreuse | Water / Dark | Acid pools (DoT on enter) | *Venomblood*: +20% poison duration |
| `ashen_foundry` | **Ashen Foundry** | Soot iron, molten ember cracks, warm orange | Fire / Earth | Slag tiles (Fire dmg on end turn) | *Tempered*: +15% Fire/Earth res |
| `sunken_ossuary` | **Sunken Ossuary** | Cold marble, pale bone, spectral cyan | Dark / Water | Flooded channels (LoS-open gap) | *Marrow Chill*: attacks apply brief `-MP` |
| `obsidian_spire` | **Obsidian Spire** | Violet basalt, floating shards, gold runes | Dark / Light | Void fissures (`void` + push danger) | *Arcane Echo*: +10% spell power |
| `moonlit_thicket` | **Moonlit Thicket** | Deep indigo canopy, silver mist, emerald | Wind / Light | Tangled roots (increased lock) | *Shadowstep*: first push/pull reduced by 1 |
| `blighted_sanctum` | **Blighted Sanctum** | Cracked gold nave, crimson rot, violet haze | Light / Fire | Consecrated/blighted glyphs | *Zealot*: +15% power below 50% HP |

### `BiomeThemeDef` Schema

```ts
export interface BiomeThemeDef {
  id: string;
  name: string;
  subtitle: string;
  icon: string;
  palette: {
    ambient: string;
    floorA: string;
    floorB: string;
    wall: string;
    water: string;
    hazard: string;
    accent: string;
    fog: string;
  };
  dominantElements: [ElementId, ElementId];
  weakElement: ElementId;
  hazardKind: 'briar' | 'acid' | 'slag' | 'chill' | 'fissure' | 'roots' | 'blight';
  biomeTraitId: string;
  preferredArenas: ArenaSilhouette[];
  archetypeWeights: Record<MonsterArchetypeId, number>;
  namePrefixes: string[];
  nameRoots: Record<MonsterArchetypeId, string[]>;
  bossNames: string[];
  dropMaterials: MaterialId[];
}
```

---

## 2. Party-Level & Difficulty Scaling

Every generated room scales dynamically to `partyLevel = Math.round(avg(party.map(h => h.level)))` and `DifficultyId` (`normal`, `heroic`, `nightmare`):

```ts
const lvlScaleHp   = 1 + (partyLevel - 1) * 0.14;
const lvlScalePow  = 1 + (partyLevel - 1) * 0.08;
const lvlScaleRes  = Math.min(25, Math.floor((partyLevel - 1) * 1.5));

// Final enemy stat formula
maxHp    = Math.round(archetype.baseHp * lvlScaleHp * diff.hpMult * eliteHpMult);
elemPct  = Math.round((archetype.baseElemPct + (partyLevel - 1) * 8) * diff.powerMult);
res[el]  = clamp(baseRes + biomeResMod + lvlScaleRes, -35, 60);
ap       = archetype.baseAp + (isEliteOrBoss ? diff.eliteBossBonusAp : 0) + (partyLevel >= 12 ? 1 : 0);
mp       = archetype.baseMp + (partyLevel >= 10 && archetype.mobile ? 1 : 0);
xpReward = Math.round(archetype.baseXp * (1 + (partyLevel - 1) * 0.18) * diff.rewardMult);
gold     = Math.round(archetype.baseGold * (1 + (partyLevel - 1) * 0.15) * diff.rewardMult);
```

- **Loot Item Level:** Dropped gear rolls at `partyLevel` (±1), with `DifficultyId` increasing rare/epic odds as already defined in `DIFFICULTIES`.
- **Elite HP/Power Multipliers:** Elites receive `1.45×` HP, `1.15×` elemental power, and 1–3 PoE-style modifiers.

---

## 3. On-the-Fly Monster Generator

Instead of authoring unique static stats per biome, each monster is composed at dungeon-generation time from three orthogonal layers:

**`Monster = Archetype + Biome Skin + Modular Spell Kit (+ Elite Modifiers)`**

### Layer 1: 7 Tactical Archetypes

| Archetype | AI Role | Base HP | AP / MP | Guile Tier | Preferred Range | Combat Identity |
| --- | --- | --- | --- | --- | --- | --- |
| `bruiser` | Melee DPS | 85 | 6 / 4 | `low` | melee | Heavy hits, push/wall-slam, gap close |
| `skirmisher` | Fast flanker | 68 | 6 / 5 | `low` | melee | Mobility, bleed/poison, hit-and-run |
| `sniper` | Artillery | 60 | 6 / 3 | `low` | ranged | Long-range LoS pokes, retreats when closed |
| `hexer` | Support/Debuff | 72 | 6 / 3 | `specialist` | support | Heals, shields, glyphs, AP/MP drain, res shred |
| `locker` | Tank/Wall | 115 | 6 / 3 | `specialist` | melee | High lock/res, taunt, pull, holds chokepoints |
| `assassin` | Backline threat | 66 | 6 / 4 | `specialist` | melee | Stealth/blink, high crit/burst, targets squishy heroes |
| `summoner` | Area controller | 74 | 6 / 3 | `specialist` | support | Spawns biome fodder/totems, buffs allies |

### Layer 2: Biome Skin
- **Name:** `biome.namePrefixes` + `biome.nameRoots[archetype]` (e.g., *Soot-Iron Crusher*, *Mirefen Spore-Hexer*, *Bone-Rimed Marksman*).
- **Visuals:** Biome primary/accent colors + archetype silhouette + subtle element/trait particle tag.
- **Elemental Affinity:** Primary damage spells switch element to one of `biome.dominantElements`; resistances tilt `+20` in dominant elements and `-20` in `biome.weakElement`.
- **Biome Trait:** Inherited automatically from `BiomeThemeDef.biomeTraitId`.

### Layer 3: Modular Spell Kit
Each archetype owns a **signature spell** (always included) plus a pool of **3–4 modular spells**. At generation time, roll 1–2 modular spells scaled to `partyLevel` and re-skinned to the monster's chosen element.

```ts
export interface MonsterArchetypeDef {
  id: MonsterArchetypeId;
  role: 'melee' | 'ranged' | 'support';
  guileTier: GuileTier;
  baseHp: number;
  baseAp: number;
  baseMp: number;
  baseInitiative: number;
  baseGuile: number;
  baseElemPct: number;
  baseXp: number;
  baseGold: number;
  mobile?: boolean;
  heavyLocker?: boolean;
  signatureSpellId: string;
  modularSpellPool: string[];
}

export interface GeneratedEnemyDef extends EnemyTemplate {
  biomeId: string;
  archetypeId: MonsterArchetypeId;
  element: ElementId;
  biomeTraitId: string;
  isElite?: boolean;
  eliteModifiers?: EliteModifierId[];
  bossMechanicId?: BossMechanicId;
}
```

---

## 4. PoE-Style Elite Modifiers

Elites appear in mid/late expedition rooms (and as mini-bosses in Elite nodes). Modifier count scales with difficulty:
- **Normal:** 1 modifier (party lvl ≥ 4 can roll 2)
- **Heroic:** 2 modifiers
- **Nightmare:** 2–3 modifiers (never rolls two mutually conflicting mods)

### Curated Modifier Pool (14 Modifiers)

| ID | Name | Category | Effect | Telegraph / Counterplay |
| --- | --- | --- | --- | --- |
| `hasted` | **Hasted** | Offensive | `+1 AP`, `+1 MP`, `+20 Initiative` | Amber speed streaks; kill or AP/MP drain |
| `vampiric` | **Vampiric** | Offensive | Heals 30% of direct damage dealt | Crimson fang icon; burst or reduce damage |
| `enraging` | **Enraging** | Offensive | `+10%` elem power per 20% missing HP | Growing red glow; finish quickly |
| `plaguebearer` | **Plaguebearer** | Offensive | Direct hits apply 1-turn escalating poison | Sickly green aura; cleanse or kite |
| `thorns` | **Reflective** | Defensive | Reflects 15% direct damage back to attacker (max 1×/turn/caster) | Spiked ring; use indirect/DoT/traps/puddles |
| `bulwark` | **Bulwark** | Defensive | Gains `18% maxHp` shield at the start of its turn | Blue shield halo; burst through in 1 turn |
| `juggernaut` | **Juggernaut** | Defensive | Immune to push, pull, and throw; `+15% all_res` | Heavy anvil badge; fight without relying on displacement |
| `elemental_ward` | **Prismatic** | Defensive | `+35%` res to its dominant element, `-20%` to its weak element | Colored crystal pips; switch elemental way |
| `phase_step` | **Phase-Stepped** | Positional | First time it takes damage each round, teleports 2 tiles away (no LoS) | Violet flicker; lock down or hit with AoE |
| `tethering` | **Gravity-Bound** | Positional | Start of turn pulls nearest hero within 4 tiles by 1 | Gravity ring; position behind cover |
| `volatile` | **Volatile** | On-Death | Explodes on death in `cross1` after a 1-turn telegraph (or instant if pushed) | Pulsing orange orb; step clear or push into foes |
| `broodmother` | **Splitting** | On-Death | On death, spawns 2 weak biome fodder (`30% HP`) on adjacent empty cells | Egg/spore icon; save AoE |
| `leeching_aura` | **Siphoning Aura** | Hazard | Heroes ending turn within 2 tiles lose 1 AP (once/round) | Purple floor ring; kite out of aura |
| `arcane_orbit` | **Arcane Orbit** | Hazard | Drops 1 random telegraphed glyph under an enemy at end of turn | Rotating rune shard; reposition before trigger |

**UI Rules:**
- Elite nameplate displays short **colored pill badges** for each modifier (e.g., `[Hasted] [Volatile]`).
- Hovering a unit or clicking its portrait shows the exact modifier description and numeric value.
- On-death and aura effects always render a **distinct ground telegraph ring** before triggering.

---

## 5. Boss Invulnerability Mechanics (Hybrid Pool)

- **Activation threshold:** Active on **Heroic (party level ≥ 5)** and **all Nightmare runs**. Lower difficulties fight standard scaled bosses (optional tooltip preview can tease the mechanic).
- **Anti-Softlock Rule (Mandatory):** Every invulnerability mechanic **must be solvable by any 4-hero party composition** without requiring a specific class, element, or displacement spell.

### Puzzle-Reset Pool (Dofus-Style: Starts Invulnerable → Solve → Vulnerable 1–2 Turns → Resets)

| ID | Name | Unlock Condition | Vulnerable Window | Anti-Softlock Guarantee |
| --- | --- | --- | --- | --- |
| `glyph_conduit` | **Glyph Conduit** | Lure or move boss onto a glowing arena Conduit tile (spawns every round near boss) | 2 turns | Uses movement/kiting/aggro; push/throw speeds it up |
| `sacrificial_link` | **Sacrificial Link** | Kill the marked **Link Minion** while it is within 2 tiles of the boss | 2 turns | Minion spawns near boss and can be baited or burst |
| `elemental_resonance` | **Elemental Resonance** | Deal damage to the boss from **2 distinct elements** (or 1 direct + 1 indirect/status) in the same round | 1 turn (rest of round + next turn) | Every hero has 3 elements + neutral; easy for any party |
| `range_ward` | **Shifting Ward** | Boss rotates aura each turn: *Close Ward* (hit from range ≥ 4) ↔ *Far Ward* (hit from melee ≤ 2) | 1 full round | Always has an opposite turn that favors any hero |
| `collision_crack` | **Unstable Shell** | Trigger **collision damage** on boss OR hit it with **2× displacement/trap/puddle triggers** OR lure it across an **unstable arena rune** | 2 turns | Unstable rune guarantees a non-push clear path |

### HP-Threshold Pool (Triggers at 66% & 33% HP until resolved)

| ID | Name | Phase Condition | Resolution | Anti-Softlock Guarantee |
| --- | --- | --- | --- | --- |
| `soul_totems` | **Soul Totems** | Spawns 2–3 destructible totems around the arena | Destroy all totems to break invulnerability | Totems take flat/normal damage from any attack |
| `crystalline_shell` | **Crystalline Shell** | Gains a **hit-count shell** (e.g., 6 hits on Heroic, 8 on Nightmare) | Each separate damage instance removes 1 layer (PoT/puddle/multi-hit all count) | Pure hit count ignores damage numbers and resists |
| `blood_tether` | **Blood Tether** | Spawns 2 channeling adds tethered by visible beams to boss | Defeat both tethered adds (boss keeps acting with `-1 AP`) | Standard combat clear; beams make targets unmistakable |

**UI & Telegraphing:**
- Boss displays a **gold/white shield lock icon** on HP bar while invulnerable, with a 1-line pinned objective chip (e.g., *"Invulnerable — Hit with 2 elements this round (1/2)"*).
- Relevant minions, totems, or Conduit glyphs show matching **animated link lines** to the boss.
- Combat log emits a distinct high-priority banner when invulnerability breaks or resets.

---

## 6. Arena Sizes, Shapes & Archetype Bias

Current arenas (`9×9` to `13×11`) feel cramped for AoE, trap networks, and long-range positioning. New arenas scale to **medium-large Dofus dimensions: `14×14` to `20×16`**.

### Non-Rectangular Silhouettes (carved with `void` tiles)

| Silhouette | Dimensions | Shape Description | Best Tactical Use |
| --- | --- | --- | --- |
| `grand_courtyard` | 16×14 | Broad clipped-corner plaza with symmetrical low cover | Balanced skirmishes, AoE spacing |
| `colosseum_ring` | 18×16 | Oval arena with a central impassable monument/pit | Kiting, trap rings, flanking |
| `l_wing_ruins` | 16×16 | Two wide perpendicular halls joined at a corner elbow | Ambush angles, LoS play |
| `split_canyon` | 18×14 | Two main banks separated by a `void`/water chasm + 2–3 bridges | Ranged duels, chokepoints, push kills |
| `staggered_terraces` | 18×16 | Diagonal stepped lanes with narrow lateral connectors | High mobility, throw shortcuts |
| `hourglass_causeway` | 20×14 | Wide north/south staging zones pinching into a 4–6 tile center | Boss fights, Locker/Tank holds |
| `pillar_catacombs` | 16×16 | Regular grid of LoS-blocking columns with wide 2–3 tile aisles | Assassins, stealth, trap networks |
| `crossroads_plaza` | 18×16 | Cruciform arena with 4 alcoves and open center | Multi-direction spawns, summoners |
| `islet_archipelago` | 18×16 | 3–4 connected island pads across water/acid hazards | Push/pull play, Alchemist puddles |

### Archetype-to-Arena Bias Matrix

When generating a combat room, score candidate silhouettes using the room's dominant monster archetypes (plus biome `preferredArenas` bonus):

| Dominant Room Archetypes | Favored Silhouettes | Obstacle / Hazard Bias |
| --- | --- | --- |
| `sniper` / `hexer` | `split_canyon`, `grand_courtyard`, `hourglass_causeway` | Lower pillar count, open sightlines, water/gap buffers |
| `assassin` / `skirmisher` | `pillar_catacombs`, `l_wing_ruins`, `staggered_terraces` | High LoS cover density, multiple flanking corridors |
| `locker` / `bruiser` | `hourglass_causeway`, `split_canyon`, `colosseum_ring` | Defined chokepoints, wall-slam surfaces near center |
| `summoner` | `crossroads_plaza`, `grand_courtyard`, `islet_archipelago` | Wide backline alcoves, generous empty summon cells |
| **Boss Room** | `colosseum_ring`, `hourglass_causeway`, `grand_courtyard`, `crossroads_plaza` | Guaranteed clear rings/center for boss mechanics & adds |

### Pacing & Camera Guardrails
- **Opening contact rule:** Place `prepTiles` and `enemySpots` so **at least 60% of heroes and enemies can engage on Turn 1 or Turn 2** (avoid dead walking turns even on `20×16` maps).
- **Connectivity invariant:** Reuse `isConnected()` from `src/engine/mapGen.ts` so every prep tile, enemy spot, and boss mechanic tile is reachable without needing teleports.
- **Trap/Hazard safety:** Never place instant-damage hazards directly on `prepTiles` or spawn cells.
- **Camera auto-fit:** Adjust default renderer zoom dynamically based on arena bounding box (`fitWidth`, `fitHeight`) so the full playable silhouette stays readable at combat start.
