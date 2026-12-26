export async function verifyForecast() {
  const { createProjectileForecast, createProjectileSweep } = await import('/src/combat/index.ts');
  const device = await (await navigator.gpu.requestAdapter()).requestDevice();
  const forecast = createProjectileForecast();
  const id = (m) => m.id;
  const grid = createProjectileSweep(id);
  const valid = (i) => i % 11 !== 0;
  const solid = () => false;
  const actors = Array.from({ length: 800 }, (_, i) => ({
    id: i + 1,
    kind: i % 31 ? 'goblin' : 'goblin_king',
    x: (i % 40) * 50,
    y: Math.floor(i / 40) * 47,
    dead: false,
  }));
  const shots = Array.from({ length: 700 }, (_, i) => ({
    owner: 'player',
    x: actors[i].x - 18,
    y: actors[i].y - 10,
  }));
  const from = shots[0];
  const to = { x: from.x + 19, y: from.y };
  try {
    forecast.connect(device);
    let first = 0;
    for (let tick = 1; tick < 90; tick++) {
      forecast.begin(tick, 3, shots, actors, id);
      if (forecast.first(from, from, to, valid) !== undefined) {
        first = tick;
        break;
      }
      forecast.end(tick, 3, shots);
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    if (!first) throw Error('No completed asynchronous batch');
    actors[0].x += 5;
    forecast.begin(first, 3, shots, actors, id);
    grid.index(actors);
    let matches = 0;
    for (const shot of shots) {
      const end = { x: shot.x + 25, y: shot.y };
      const candidate = forecast.first(shot, shot, end, valid);
      if (candidate === undefined) throw Error('Missing row');
      const a = grid.trace(shot, end, null, valid, solid);
      const b = grid.trace(shot, end, null, valid, solid, candidate);
      if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('Broad phase drift');
      if (b) matches++;
    }
    function fallback(rejection) {
      if (rejection !== undefined) throw Error('Stale forecast accepted');
    }
    fallback(forecast.first({ ...from }, from, to, valid));
    fallback(forecast.first(from, from, { x: from.x + 90, y: from.y }, valid));
    actors[0].x += 100;
    forecast.begin(first, 3, shots, actors, id);
    fallback(forecast.first(from, from, to, valid));
    actors[0].x -= 100;
    for (const [tick, scene] of [
      [first + 1, 3],
      [first, 4],
    ]) {
      forecast.begin(tick, scene, shots, actors, id);
      fallback(forecast.first(from, from, to, valid));
    }
    forecast.end(first, 4, shots);
    forecast.dispose();
    fallback(forecast.first(from, from, to, valid));
    if (matches <= 0 || matches >= shots.length) throw Error('Expected both hits and misses');
    return { shots: shots.length, actors: actors.length, matches, accepted: forecast.accepted() };
  } finally {
    forecast.dispose();
    device.destroy();
  }
}
