import { describe, expect, it, vi } from 'vitest';
import { MATERIAL_ORDER } from '../src/data/items.ts';
import { SPELLS } from '../src/data/spells.ts';
import {
  investCharacteristic,
  upgradeHeroSpell,
} from '../src/engine/progression.ts';
import {
  createInitialSave,
  grantAllMaterials,
  grantGold,
  loadSave,
  resetAllMaterials,
  resetGold,
  setAllHeroesLevel,
} from '../src/engine/save.ts';
import { emptyCharacteristicAlloc } from '../src/types.ts';

describe('dev save edit helpers', () => {
  it('clamps level to 1..20, resets xp to 0, and updates all roster heroes including bench', () => {
    const save = createInitialSave();
    const roster = save.roster!;
    expect(roster.length).toBeGreaterThan(save.party.length);
    for (const h of roster) h.xp = 42;

    setAllHeroesLevel(save, 99);
    for (const h of roster) {
      expect(h.level).toBe(20);
      expect(h.xp).toBe(0);
    }

    for (const h of roster) h.xp = 17;
    setAllHeroesLevel(save, -5);
    for (const h of roster) {
      expect(h.level).toBe(1);
      expect(h.xp).toBe(0);
    }
  });

  it('preserves characteristic allocations and spell ranks when leveling up', () => {
    const save = createInitialSave();
    const hero = save.party[0];
    setAllHeroesLevel(save, 5);
    expect(investCharacteristic(hero, 'vit', 10)).toBe(10);
    expect(upgradeHeroSpell(hero, hero.spellIds[0])).toBe(true);

    setAllHeroesLevel(save, 12);
    expect(hero.level).toBe(12);
    expect(hero.charPointsAlloc?.vit).toBe(10);
    expect(hero.spellRanks?.[hero.spellIds[0]]).toBe(2);
  });

  it('resets charPointsAlloc when leveling down below spent characteristic points', () => {
    const save = createInitialSave();
    const hero = save.party[0];
    setAllHeroesLevel(save, 5);
    expect(investCharacteristic(hero, 'vit', 30)).toBe(30);

    // Level 2 has only 15 char points < 30 spent
    setAllHeroesLevel(save, 2);
    expect(hero.charPointsAlloc).toEqual(emptyCharacteristicAlloc());
  });

  it('resets spellRanks when leveling down below spent spell points', () => {
    const save = createInitialSave();
    const hero = save.party[0];
    setAllHeroesLevel(save, 5);
    const sid = hero.spellIds[0];
    expect(upgradeHeroSpell(hero, sid)).toBe(true);
    expect(upgradeHeroSpell(hero, sid)).toBe(true);
    expect(hero.spellRanks?.[sid]).toBe(3);

    // Level 2 has only 1 SP < 2 spent
    setAllHeroesLevel(save, 2);
    expect(hero.spellRanks).toEqual({});
  });

  it('resets spellRanks when leveling down below a ranked spell unlockLevel even if SP fits', () => {
    const save = createInitialSave();
    const hero = save.party.find((h) =>
      h.spellIds.some((sid) => (SPELLS[sid]?.unlockLevel ?? 1) > 2),
    )!;
    const lockedSpellId = hero.spellIds.find((sid) => (SPELLS[sid]?.unlockLevel ?? 1) > 2)!;
    const unlockLevel = SPELLS[lockedSpellId].unlockLevel;

    setAllHeroesLevel(save, 20);
    expect(upgradeHeroSpell(hero, lockedSpellId)).toBe(true);
    expect(hero.spellRanks?.[lockedSpellId]).toBe(2);

    // At unlockLevel - 1 (>= 2), total SP is >= 1, so only unlockLevel triggers the reset
    setAllHeroesLevel(save, unlockLevel - 1);
    expect(hero.spellRanks).toEqual({});
  });

  it('adds 99 materials by default (or custom amount) without touching gold', () => {
    const save = createInitialSave();
    const startGold = save.gold;
    grantAllMaterials(save);
    for (const mat of MATERIAL_ORDER) {
      expect(save.materials[mat]).toBe(99);
    }
    expect(save.gold).toBe(startGold);

    grantAllMaterials(save, 15);
    for (const mat of MATERIAL_ORDER) {
      expect(save.materials[mat]).toBe(114);
    }
    expect(save.gold).toBe(startGold);
  });

  it('resets every material in MATERIAL_ORDER back to 0 without touching gold', () => {
    const save = createInitialSave();
    const startGold = save.gold;
    grantAllMaterials(save, 50);
    resetAllMaterials(save);
    for (const mat of MATERIAL_ORDER) {
      expect(save.materials[mat]).toBe(0);
    }
    expect(save.gold).toBe(startGold);
  });

  it('grants and resets gold independently of materials', () => {
    const save = createInitialSave();
    const startGold = save.gold;
    grantGold(save);
    expect(save.gold).toBe(startGold + 9999);
    expect(save.materials[MATERIAL_ORDER[0]]).toBe(0);

    resetGold(save);
    expect(save.gold).toBe(0);
    expect(save.materials[MATERIAL_ORDER[0]]).toBe(0);
  });

  it('preserves party size < 4 on loadSave and only falls back to 1 hero if empty', () => {
    const save = createInitialSave();
    const firstTwo = save.roster!.slice(0, 2);
    save.activePartyIds = firstTwo.map((h) => h.id);
    save.party = firstTwo;

    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => { storage.set(k, v); },
    });
    try {
      storage.set('meadowkeep_tactics_save_v1', JSON.stringify(save));
      const loaded = loadSave();
      expect(loaded.activePartyIds).toEqual(firstTwo.map((h) => h.id));
      expect(loaded.party).toHaveLength(2);

      // Empty activePartyIds after filtering falls back to 1 hero (not 4)
      save.activePartyIds = ['nonexistent_hero'];
      storage.set('meadowkeep_tactics_save_v1', JSON.stringify(save));
      const fallbackLoaded = loadSave();
      expect(fallbackLoaded.activePartyIds).toEqual([save.roster![0].id]);
      expect(fallbackLoaded.party).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
