import type { MysteryEvent } from '../types.ts';

export const MYSTERY_EVENTS: MysteryEvent[] = [
  {
    id: 'goblin_peddler',
    title: 'Goblin Peddler',
    icon: '🎒',
    description:
      'A grinning goblin waves a velvet satchel over a fallen log. "Shiny gear for shiny coin, tactician!"',
    choices: [
      {
        label: 'Buy Mystery Satchel',
        detail: '-45 Gold • Gain a Rare/Epic gear piece',
        goldDelta: -45,
        grantLoot: true,
      },
      {
        label: 'Trade Trinket Tips',
        detail: '+25 Gold',
        goldDelta: 25,
      },
      {
        label: 'Walk Past',
        detail: 'No change',
      },
    ],
  },
  {
    id: 'cursed_idol',
    title: 'Cursed Idol',
    icon: '🗿',
    description:
      'A mossy stone idol hums with amber power. Its eyes follow your party across the clearing.',
    choices: [
      {
        label: 'Offer Blood Tribute',
        detail: '-20% Party HP • Draft a Blessing',
        hpPctDelta: -0.2,
        grantBlessing: true,
      },
      {
        label: 'Smash the Idol',
        detail: '+40 Gold',
        goldDelta: 40,
      },
      {
        label: 'Leave It Be',
        detail: 'No change',
      },
    ],
  },
  {
    id: 'meadow_spring',
    title: 'Meadow Spring',
    icon: '💧',
    description:
      'Crystal-clear water bubbles out of a flowering boulder. The air smells faintly of clover and mint.',
    choices: [
      {
        label: 'Drink Deeply',
        detail: '+35% Party HP',
        hpPctDelta: 0.35,
      },
      {
        label: 'Bottle the Dew',
        detail: '-10% Party HP • Draft a Blessing',
        hpPctDelta: -0.1,
        grantBlessing: true,
      },
    ],
  },
  {
    id: 'lost_chest',
    title: 'Lost Chest',
    icon: '🧰',
    description:
      'Half-buried beneath brambles sits an iron-bound chest with a suspicious spring-loaded keyhole.',
    choices: [
      {
        label: 'Force the Lock',
        detail: '-15% Party HP • +30 Gold • Gain gear',
        hpPctDelta: -0.15,
        goldDelta: 30,
        grantLoot: true,
      },
      {
        label: 'Walk Away Safely',
        detail: 'No change',
      },
    ],
  },
  {
    id: 'wandering_alchemist',
    title: 'Wandering Alchemist',
    icon: '⚗️',
    description:
      'An eccentric herbalist adjusts her goggles. "Fresh tonics! Or a drop of something... weirder."',
    choices: [
      {
        label: 'Buy Healing Draught',
        detail: '-35 Gold • +40% Party HP',
        goldDelta: -35,
        hpPctDelta: 0.4,
      },
      {
        label: 'Sample Experimental Vial',
        detail: '-20 Gold • Draft a Blessing',
        goldDelta: -20,
        grantBlessing: true,
      },
      {
        label: 'Decline Politely',
        detail: 'No change',
      },
    ],
  },
  {
    id: 'runic_shrine',
    title: 'Runic Shrine',
    icon: '🔮',
    description:
      'Faint violet runes glow softly on an ancient obelisk left behind by the first wardens of Meadowkeep.',
    choices: [
      {
        label: 'Pray for Guidance',
        detail: 'Draft a Blessing',
        grantBlessing: true,
      },
      {
        label: 'Harvest the Runes',
        detail: '+55 Gold • -10% Party HP',
        goldDelta: 55,
        hpPctDelta: -0.1,
      },
    ],
  },
];

export function pickMysteryEvent(usedIds: string[]): MysteryEvent {
  const pool = MYSTERY_EVENTS.filter((e) => !usedIds.includes(e.id));
  const list = pool.length > 0 ? pool : MYSTERY_EVENTS;
  return list[Math.floor(Math.random() * list.length)];
}
