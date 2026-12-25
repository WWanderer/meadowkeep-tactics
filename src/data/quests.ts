import type { Quest } from '../types.ts';

export function createStarterQuests(): Quest[] {
  return [
    {
      id: 'q_meadow_pests',
      title: 'Clear the Meadow',
      description: 'Defeat 6 monsters inside the Woolling Hollow dungeon.',
      targetType: 'kill_any',
      targetCount: 6,
      progress: 0,
      goldReward: 65,
      xpReward: 70,
      itemRewardId: 'c_wind_cloak',
      accepted: true,
      completed: false,
      turnedIn: false,
    },
    {
      id: 'q_gobking',
      title: 'Crown of the Hollow',
      description: 'Defeat the Royal Gobking in Room 5 of the dungeon.',
      targetType: 'kill_boss',
      targetCount: 1,
      progress: 0,
      goldReward: 120,
      xpReward: 120,
      itemRewardId: 'h_golden_helm',
      accepted: false,
      completed: false,
      turnedIn: false,
    },
    {
      id: 'q_veteran',
      title: 'Hollow Veteran',
      description: 'Clear the full 5-room Woolling Hollow dungeon twice.',
      targetType: 'clear_dungeon',
      targetCount: 2,
      progress: 0,
      goldReward: 180,
      xpReward: 160,
      itemRewardId: 't_star_brooch',
      accepted: false,
      completed: false,
      turnedIn: false,
    },
  ];
}
