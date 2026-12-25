import type { Hero } from '../types.ts';
import { getItemById } from './items.ts';

export function createStarterParty(): Hero[] {
  return [
    {
      id: 'hero_brawler',
      name: 'Bram',
      classId: 'brawler',
      color: '#e67e22',
      accentColor: '#fce5b8',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 115,
        ap: 6,
        mp: 4,
        physical: 14,
        magical: 4,
        armor: 14,
        initiative: 95,
      },
      spellIds: ['brawler_haymaker', 'brawler_shove', 'brawler_leap', 'brawler_whirlwind'],
      equipment: {
        weapon: getItemById('w_wood_gauntlet'),
      },
    },
    {
      id: 'hero_archer',
      name: 'Lina',
      classId: 'archer',
      color: '#27ae60',
      accentColor: '#d4f5df',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 90,
        ap: 6,
        mp: 4,
        physical: 16,
        magical: 6,
        armor: 8,
        initiative: 120,
      },
      spellIds: ['archer_shot', 'archer_recoil', 'archer_volley', 'archer_focus'],
      equipment: {
        weapon: getItemById('w_ash_bow'),
      },
    },
    {
      id: 'hero_healer',
      name: 'Mila',
      classId: 'healer',
      color: '#e86f9e',
      accentColor: '#ffe3ef',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 95,
        ap: 6,
        mp: 3,
        physical: 4,
        magical: 16,
        armor: 10,
        initiative: 105,
      },
      spellIds: ['healer_mend', 'healer_bolt', 'healer_haste', 'healer_pulse'],
      equipment: {
        weapon: getItemById('w_clover_wand'),
      },
    },
    {
      id: 'hero_tank',
      name: 'Orin',
      classId: 'tank',
      color: '#2e86de',
      accentColor: '#d6ecff',
      level: 1,
      xp: 0,
      baseStats: {
        maxHp: 140,
        ap: 6,
        mp: 3,
        physical: 10,
        magical: 6,
        armor: 26,
        initiative: 85,
      },
      spellIds: ['tank_bash', 'tank_aegis', 'tank_hook', 'tank_slam'],
      equipment: {
        weapon: getItemById('w_oak_buckler'),
      },
    },
  ];
}
