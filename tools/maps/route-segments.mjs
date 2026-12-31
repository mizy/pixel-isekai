function center(tx, tz, TILE) {
  if (!Number.isFinite(tx) || !Number.isFinite(tz)) throw new RangeError('Invalid town waypoint');
  return { x: (tx + 0.5) * TILE, y: (tz + 0.5) * TILE };
}

// Include both ends and sample at most one pixel apart. The return trip retraces these segments.
function firstBlock(world, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  if (!Number.isSafeInteger(steps)) throw new RangeError('Invalid town segment');
  for (let i = 0; i <= steps; i++) {
    const x = from.x + dx * (i / steps);
    const y = from.y + dy * (i / steps);
    if (world.circleBlocked(x, y, 4)) return { x, y };
  }
  return null;
}

export function routeSegments(world, routes, TILE, layout) {
  const segments = [];
  for (const [id, { stops }] of Object.entries(routes)) {
    const spawn = world.npcSpawns.find((npc) => npc.id === id);
    if (!spawn) throw new Error(`Missing NPC spawn: ${layout}/${id}`);
    if (!stops.length) throw new Error(`Empty route: ${id}`);
    let from = center(spawn.tx, spawn.tz, TILE);
    for (const [index, [tx, tz]] of stops.entries()) {
      const to = center(tx, tz, TILE);
      segments.push({ layout, id, index, from, to, blockedAt: firstBlock(world, from, to) });
      from = to;
    }
  }
  return segments;
}
