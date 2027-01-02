import assert from 'node:assert/strict';

// Probe both independent alpha masks around a joint in canvas coordinates.
// Inverse rotation samples the moving layer in its own rest pose.
export function contacts(atlas, { bones, layers }, label, mira = false) {
  const masks = new Map();
  function sample(name, x, y) {
    if (!masks.has(name)) {
      const { uv, origin } = layers.find((l) => l.name === name);
      masks.set(name, { image: atlas.getImageData(...uv), origin });
    }
    const { image, origin } = masks.get(name);
    const u = Math.floor(x - origin[0]),
      v = Math.floor(y - origin[1]);
    return (
      u >= 0 &&
      u < image.width &&
      v >= 0 &&
      v < image.height &&
      image.data[4 * (v * image.width + u) + 3] >= 128
    );
  }
  const results = {};
  for (const s of ['near', 'far']) {
    for (const [joint, parent, child] of mira
      ? [
          ['Shoulder', 'body', s + 'Arm'],
          ['Elbow', s + 'Arm', s + 'Hand'],
          ['Hip', 'pelvis', s],
        ]
      : [
          ['Shoulder', 'body', s + 'Arm'],
          ['Elbow', s + 'Arm', s + 'Forearm'],
          ['Wrist', s + 'Forearm', s + 'Hand'],
          ['Hip', 'pelvis', s + 'Thigh'],
          ['Knee', s + 'Thigh', s + 'Shin'],
          ['Ankle', s + 'Shin', s + 'Foot'],
        ]) {
      const [x, y] = bones[s + joint].xy;
      const trials = [-15, 0, 15].map((degrees) => {
        const a = (-degrees * Math.PI) / 180,
          c = Math.cos(a),
          d = Math.sin(a);
        let overlap = 0;
        for (let u = -10; u <= 10; u++)
          for (let v = -10; v <= 10; v++) {
            if (
              u * u + v * v <= 100 &&
              sample(parent, x + u, y + v) &&
              sample(child, x + u * c - v * d, y + v * c + u * d)
            )
              overlap++;
          }
        assert(overlap > 0, label + ' disconnected ' + s + joint + ' at ' + degrees);
        return overlap;
      });
      results[s + joint] = Math.min(...trials);
    }
  }
  return results;
}
