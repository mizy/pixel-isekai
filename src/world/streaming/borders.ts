import type { SpacePlan, SpaceGate } from '../generation/spaces';
import type { SpaceSource } from './spaces';

// Align the full shared edge, returning new sources. A link never edits either input.
export function joinSpaceEdges(a: SpaceSource, b: SpaceSource, side: 'east' | 'south') {
  const east = side === 'east';
  const span = (p: SpacePlan) => (east ? p.h : p.w);
  if (a.plan.id === b.plan.id || span(a.plan) !== span(b.plan) || !['east', 'south'].includes(side))
    throw new Error('Incompatible partitions');
  function edge(source: SpaceSource, positive: boolean) {
    const { plan } = source,
      gates = [...source.gates];
    const water = new Map(plan.stream?.map((t) => [t.y * plan.w + t.x, t]));
    const bit = east ? (positive ? 2 : 8) : positive ? 4 : 1;
    function inspect(i: number) {
      const x = east ? (positive ? plan.w - 1 : 0) : i,
        y = east ? i : positive ? plan.h - 1 : 0;
      const cell = plan.rows[y][x];
      const stream = water.get(y * plan.w + x);
      const river = !!(stream && stream.mask & bit);
      const road = cell === '=';
      const ridge = cell === '#' && !stream;
      if (cell === 'D') throw new Error('Invalid border ' + plan.id + ' ' + i);
      return { at: [x, y] as const, river, road, ridge, open: cell !== '#' };
    }
    function link(at: SpaceGate['at'], to: string, landing: SpaceGate['landing']) {
      if (gates.some((g) => g.at[0] === at[0] && g.at[1] === at[1])) throw new Error('Occupied border ' + plan.id);
      gates.push({ at, to, landing });
    }
    return { inspect, link, result: () => ({ plan, gates }) };
  }
  const left = edge(a, true),
    right = edge(b, false);
  for (let i = 0; i < span(a.plan); i++) {
    const l = left.inspect(i),
      r = right.inspect(i);
    if (l.river !== r.river || l.road !== r.road || l.ridge !== r.ridge || l.open !== r.open)
      throw new Error('Broken seam ' + a.plan.id + ' ' + b.plan.id + ' ' + i);
    // A corner shared by four partitions cannot identify a unique destination.
    if (l.open && (span(a.plan) < 3 || (i > 0 && i < span(a.plan) - 1))) {
      left.link(l.at, b.plan.id, r.at);
      right.link(r.at, a.plan.id, l.at);
    }
  }
  return [left.result(), right.result()] as const;
}
