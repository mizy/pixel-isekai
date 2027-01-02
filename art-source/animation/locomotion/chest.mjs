// Torso-local offsets on the 1130-unit ruler. Only these adult rigs opt in.
const mounts = {
  female: { spacing: 35, depth: 32, rise: 102, response: 0.56, limit: 7 },
  tall: { spacing: 34, depth: 30, rise: 97, response: 0.64, limit: 8 },
};

// Bake a periodic, damped response to vertical acceleration. Warm up across
// the seam so seeking, mirroring and instanced rendering need no spring state.
function spring(path, { response, limit }) {
  const n = path.length;
  let y = 0,
    velocity = 0;
  const result = [];
  for (let j = 0; j < 8 * n; j++) {
    const i = j % n;
    const acceleration = path[(i + 1) % n] - 2 * path[i] + path[(i + n - 1) % n];
    velocity = 0.5 * velocity - 0.42 * y - response * acceleration;
    y += velocity;
    result[i] = +(limit * Math.tanh(y / limit)).toFixed(4);
  }
  return result;
}

export function chestTracks(body, bones, motions) {
  const mount = mounts[body];
  if (!mount) return;
  const tracks = {};
  for (const [key, frames] of Object.entries(motions)) {
    const dir = key.split('-')[0];
    const angle = (['down', 'se', 'right', 'ne', 'up'].indexOf(dir) * Math.PI) / 4;
    const torso = frames.map((frame) => frame.find((row) => bones[row[0]] === 'body'));
    const project = (side) => {
      const x = mount.depth * Math.sin(angle) + side * mount.spacing * Math.cos(angle);
      const y = -mount.rise;
      const path = torso.map(
        ([, , v, r, , sy]) =>
          v + x * Math.sin((r * Math.PI) / 180) + y * (sy / torso[0][5]) * Math.cos((r * Math.PI) / 180),
      );
      return {
        x: +x.toFixed(4),
        y,
        offset: spring(path, { ...mount, response: mount.response * (key.endsWith('-run') ? 0.4 : 1) }),
      };
    };
    tracks[key] = { chestLeft: project(1), chestRight: project(-1) };
  }
  return { parent: 'body', tracks };
}
