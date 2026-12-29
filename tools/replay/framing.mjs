// One deterministic focal exchange per half-second. Rewinding cannot retain
// a future target. Long-range attackers are included even outside the cluster.
export function exchanges({ events, hz, result }) {
  const beats = [];
  let index = 0,
    last;
  for (let tick = 0; tick <= result.ticks; tick += hz / 2) {
    while (index < events.length && events[index].tick <= tick) {
      const e = events[index++];
      if (['hit', 'crit', 'parry'].includes(e.kind) && Number.isInteger(e.target)) last = e;
    }
    beats.push(last && tick - last.tick < hz ? last : null);
  }
  return (tick) => beats[Math.floor((tick * 2) / hz)];
}

export function actionFrame(live, exchange, width, height) {
  let points = live;
  if (live.length > 2 && exchange) {
    const target = live.find((v) => v.id === exchange.target);
    const source = live.find((v) => v.id === exchange.actor);
    if (target && source) {
      points = live.filter((v) => v === source || Math.hypot(v.x - target.x, v.y - target.y) <= 92);
    }
  }
  const xs = points.map((v) => v.x),
    ys = points.map((v) => v.y);
  const l = Math.min(...xs) - 36,
    r = Math.max(...xs) + 36;
  const top = Math.min(...ys) - (points.some((v) => v.kind === 'goblin_king') ? 78 : 54);
  const bottom = Math.max(...ys) + 19;
  return {
    scale: Math.min(width / (r - l), height / (bottom - top), Math.max(2, height / 92)),
    x: (l + r) / 2,
    y: (top + bottom) / 2,
  };
}
