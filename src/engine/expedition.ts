import { DUNGEONS } from '../data/dungeons.ts';
import type {
  Blessing,
  CombatState,
  DifficultyId,
  DungeonId,
  ExpeditionMap,
  ExpeditionNode,
  Hero,
  MapNodeKind,
} from '../types.ts';
import { getEffectiveStats } from './progression.ts';

export const TOTAL_EXPEDITION_LAYERS = 6;

const KIND_TITLES: Record<MapNodeKind, string> = {
  skirmish: 'Skirmish',
  elite: 'Elite Fight',
  campfire: 'Campfire',
  event: 'Mystery',
  boss: 'Boss',
};

function nodeTitle(dungeonId: DungeonId, kind: MapNodeKind, layer: number, col: number): string {
  const d = DUNGEONS[dungeonId];
  if (kind === 'skirmish') return d.skirmishNames[(layer + col) % d.skirmishNames.length];
  if (kind === 'elite') return d.eliteNames[(layer + col) % d.eliteNames.length];
  if (kind === 'boss') return d.bossTitle;
  return KIND_TITLES[kind];
}

function xPositions(count: number): number[] {
  if (count <= 1) return [50];
  if (count === 2) return [32, 68];
  return [20, 50, 80];
}

function pickMiddleKind(layer: number): MapNodeKind {
  const r = Math.random();
  if (layer === 1) {
    if (r < 0.45) return 'skirmish';
    if (r < 0.8) return 'event';
    return 'campfire';
  }
  if (layer === 2) {
    if (r < 0.35) return 'skirmish';
    if (r < 0.65) return 'elite';
    if (r < 0.88) return 'event';
    return 'campfire';
  }
  // layer 3
  if (r < 0.3) return 'skirmish';
  if (r < 0.6) return 'elite';
  if (r < 0.8) return 'event';
  return 'campfire';
}

export function generateExpeditionMap(
  dungeonId: DungeonId = 'wooling_hollow',
  difficulty: DifficultyId = 'normal',
): ExpeditionMap {
  const layerCounts = [
    2,
    2 + (Math.random() < 0.6 ? 1 : 0),
    2 + (Math.random() < 0.7 ? 1 : 0),
    2 + (Math.random() < 0.6 ? 1 : 0),
    2 + (Math.random() < 0.45 ? 1 : 0),
    1,
  ];

  const byLayer: ExpeditionNode[][] = [];
  for (let layer = 0; layer < TOTAL_EXPEDITION_LAYERS; layer++) {
    const count = layerCounts[layer];
    const xs = xPositions(count);
    const yPct = 88 - (layer / (TOTAL_EXPEDITION_LAYERS - 1)) * 76;
    const row: ExpeditionNode[] = [];

    for (let col = 0; col < count; col++) {
      let kind: MapNodeKind;
      if (layer === 0) kind = 'skirmish';
      else if (layer === TOTAL_EXPEDITION_LAYERS - 1) kind = 'boss';
      else if (layer === 4) kind = Math.random() < 0.45 ? 'skirmish' : 'event';
      else kind = pickMiddleKind(layer);

      row.push({
        id: `n_${layer}_${col}`,
        layer,
        col,
        xPct: xs[col],
        yPct,
        kind,
        title: nodeTitle(dungeonId, kind, layer, col),
        nextIds: [],
        cleared: false,
      });
    }
    byLayer.push(row);
  }

  // Guarantee at least 1 elite across layers 2-3
  const midNodes = [...byLayer[2], ...byLayer[3]];
  if (!midNodes.some((n) => n.kind === 'elite')) {
    const target = byLayer[2][Math.floor(Math.random() * byLayer[2].length)];
    target.kind = 'elite';
    target.title = nodeTitle(dungeonId, 'elite', target.layer, target.col);
  }

  // Guarantee at least 1 event across layers 1-3
  const eventPool = [...byLayer[1], ...byLayer[2], ...byLayer[3]];
  if (!eventPool.some((n) => n.kind === 'event')) {
    const target = byLayer[1][Math.floor(Math.random() * byLayer[1].length)];
    target.kind = 'event';
    target.title = nodeTitle(dungeonId, 'event', target.layer, target.col);
  }

  // Guarantee at least 1 campfire on layer 4 (pre-boss)
  if (!byLayer[4].some((n) => n.kind === 'campfire')) {
    const target = byLayer[4][Math.floor(Math.random() * byLayer[4].length)];
    target.kind = 'campfire';
    target.title = nodeTitle(dungeonId, 'campfire', target.layer, target.col);
  }

  // Connect adjacent layers without crossings, guaranteeing full reachability
  for (let layer = 0; layer < TOTAL_EXPEDITION_LAYERS - 1; layer++) {
    const cur = byLayer[layer];
    const next = byLayer[layer + 1];
    const hasIncoming = new Set<string>();

    // First assign each node to its closest target by normalized xPct (monotonic -> no crossings)
    for (let i = 0; i < cur.length; i++) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let j = 0; j < next.length; j++) {
        const d = Math.abs(cur[i].xPct - next[j].xPct);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = j;
        }
      }
      cur[i].nextIds.push(next[bestIdx].id);
      hasIncoming.add(next[bestIdx].id);

      // Optionally connect to an adjacent neighbor if it stays non-crossing
      if (next.length > 1 && bestIdx + 1 < next.length && i < cur.length - 1) {
        if (Math.random() < 0.55) {
          const nid = next[bestIdx + 1].id;
          if (!cur[i].nextIds.includes(nid)) {
            cur[i].nextIds.push(nid);
            hasIncoming.add(nid);
          }
        }
      } else if (next.length > 1 && bestIdx - 1 >= 0 && i > 0) {
        if (Math.random() < 0.55) {
          const nid = next[bestIdx - 1].id;
          if (!cur[i].nextIds.includes(nid)) {
            cur[i].nextIds.push(nid);
            hasIncoming.add(nid);
          }
        }
      }
    }

    // Ensure every node in next layer has at least 1 incoming edge from nearest node in cur
    for (let j = 0; j < next.length; j++) {
      if (hasIncoming.has(next[j].id)) continue;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < cur.length; i++) {
        const d = Math.abs(cur[i].xPct - next[j].xPct);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (!cur[bestIdx].nextIds.includes(next[j].id)) {
        cur[bestIdx].nextIds.push(next[j].id);
      }
      hasIncoming.add(next[j].id);
    }
  }

  return {
    layers: TOTAL_EXPEDITION_LAYERS,
    nodes: byLayer.flat(),
    currentNodeId: null,
    completedNodeIds: [],
    dungeonId,
    difficulty,
  };
}

export function getAvailableNodeIds(map: ExpeditionMap): string[] {
  if (!map.currentNodeId) {
    return map.nodes.filter((n) => n.layer === 0).map((n) => n.id);
  }
  const cur = map.nodes.find((n) => n.id === map.currentNodeId);
  return cur ? [...cur.nextIds] : [];
}

export function advanceToNode(map: ExpeditionMap, nodeId: string): ExpeditionNode | null {
  const allowed = getAvailableNodeIds(map);
  if (!allowed.includes(nodeId)) return null;
  const node = map.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  map.currentNodeId = node.id;
  return node;
}

export function markCurrentNodeCleared(map: ExpeditionMap): void {
  if (!map.currentNodeId) return;
  const node = map.nodes.find((n) => n.id === map.currentNodeId);
  if (!node) return;
  node.cleared = true;
  if (!map.completedNodeIds.includes(node.id)) {
    map.completedNodeIds.push(node.id);
  }
}

export function initRunHeroHp(party: Hero[], blessings: Blessing[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const h of party) {
    map[h.id] = getEffectiveStats(h, blessings).maxHp;
  }
  return map;
}

export function applyPostFightRecovery(
  heroHp: Record<string, number>,
  party: Hero[],
  blessings: Blessing[],
  combat: CombatState,
): Record<string, number> {
  const next: Record<string, number> = { ...heroHp };
  for (const h of party) {
    const maxHp = getEffectiveStats(h, blessings).maxHp;
    const unit = combat.units.find((u) => u.heroId === h.id);
    if (unit && unit.alive && unit.hp > 0) {
      next[h.id] = Math.min(maxHp, Math.round(unit.hp + maxHp * 0.1));
    } else {
      next[h.id] = Math.max(1, Math.round(maxHp * 0.2));
    }
  }
  return next;
}

export function applyPartyHpPctDelta(
  heroHp: Record<string, number>,
  party: Hero[],
  blessings: Blessing[],
  pct: number,
): Record<string, number> {
  const next: Record<string, number> = { ...heroHp };
  for (const h of party) {
    const maxHp = getEffectiveStats(h, blessings).maxHp;
    const cur = typeof next[h.id] === 'number' ? next[h.id] : maxHp;
    const delta = Math.round(maxHp * pct);
    next[h.id] = Math.max(1, Math.min(maxHp, cur + delta));
  }
  return next;
}
