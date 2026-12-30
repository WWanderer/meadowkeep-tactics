# Rework for the Summoner Class

## Design Goals
* Strengthen the class identity as a true summoner rather than a spellcaster with a few summons tacked on.
* Shift the summoner's kit toward enabling summons to do most of the work: fewer pure damage spells, more utility spells on each elemental list.
* Move summons into the elemental ways, with **2 specialized summons per element**, leaving Neutral focused on summon control and positioning.

---

## Water Spell List
**Identity:** Team support, ally/summon boosts, long-range focus. Summon AI prioritizes keeping range rather than rushing into melee.

* **Summon: Sprite**
  * **Dewdrop:** Long-range single-target heal spell.
  * **Water Dart:** Long-range single-target damage spell.
* **Tidal Pulse:** Single-target spell that damages an enemy or heals an ally.
* **Flow State:** `Cross1` AP boost (`+2 AP` for `2t` on summons, `+1 AP` for `1t` on ally heroes; `3t` CD).
* **Riptide:** `Cone1` linear spell that pushes targets back 1 tile.
* **Summon: Dryad**
  * **Bloomwave:** Long-range `cross1` spell that heals allies and damages enemies.
  * **Sylvan Grace:** Long-range single-target `+1 MP` for `1t` + flee chance (`2t` CD).

---

## Earth Spell List
**Identity:** Shields, tackle chance, and hindering enemy movement. Summoner spells are mid-range; summons fight in melee.

* **Summon: Rock Golem** *(melee, high tackle chance, fairly tanky)*
  * **Gravitational Tug:** Single-target spell that pulls an enemy into contact with the golem.
  * **Heavy Slam:** Melee attack that removes MP.
* **Earthen Ward:** Mid-range `cross1` spell that shields allies and damages enemies.
* **Fortify:** `Cross1` `% final damage reduction` buff (`2t` on summons, `1t` on allies; `3t` CD — *new status, opposite of Vulnerable*).
* **Seismic Crush:** Mid-range, high-damage, high-AP spell with a chance to remove MP.
* **Summon: Living Tree** *(Tolkien Ent–like)*
  * **Barkskin:** Self-cast `cross1` spell that generates a shield scaling with the number of enemies hit.
  * **Entangling Roots:** Mid-range `cross1` spell that reduces MP-loss avoidance and then attempts to remove MP.

---

## Dark Spell List
**Identity:** Damage and damage amplification, mid-range focus.

* **Summon: Cutthroat Imp**
  * **Backlash:** Jumps behind an enemy and deals damage (bonus damage from behind — *TODO: confirm if directional facing/backstab is already implemented*).
  * **Coup de Grâce:** Single-target finisher; auto-crits from behind and boosts crit multiplier on kill.
* **Hex:** Single-target spell that removes `% resistance` on enemies or grants `+% elemental damage` on allies (`1t`).
* **Malevolence:** `Cross1` final damage boost (`2t` on summons, `1t` on allies; `3t` CD).
* **Blight Nova:** `Circle1` high-damage, high-AP spell that also applies Poison.
* **Summon: Baby Dragon**
  * **Cinder Breath:** Mid-range `circle1` AoE damage spell.
  * **Venom Fang:** Single-target damage + Poison spell.

---

## Neutral Spell List
**Identity:** Summon control, positioning, and tempo.

* **Leash:** Marks a target so summons prioritize it on their turn.
* **Transpose:** Select 2 summons, or 1 summon and the Summoner; swaps their positions.
* **Recall:** Destroys a summon and refunds half of its remaining cooldown (rounded down / floor). If this would reimburse `0` turns, refunds half of the summon's AP cost instead.
* **Tailwind:** `Cross1` MP boost (`2t` on summons, `1t` on allies; `3t` CD).
* **Link:** Targets one of the Summoner's summons; whenever either the Summoner or the linked summon takes damage, the damage is split evenly between them.
