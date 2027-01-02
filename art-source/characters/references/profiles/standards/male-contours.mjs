// Half widths in male-base bone space, measured along each limb.
// The dressed atlas contains loose cuffs and boots, unsuitable as skin contours.
function curve(t, knots) {
  for (let i = 1; i < knots.length; i++) {
    const [a, x] = knots[i - 1],
      [b, y] = knots[i];
    if (t <= b) {
      const k = Math.max(0, (t - a) / (b - a));
      return x + (y - x) * k * k * (3 - 2 * k);
    }
  }
  return knots.at(-1)[1];
}
export function contour(id, dir, pivot, t, sturdy) {
  const side = dir === 'right',
    diagonal = dir === 'se' || dir === 'ne';
  let x = pivot[0],
    r;
  if (id === 'body') {
    const span = side ? 0.64 : diagonal ? 0.89 : 1;
    r =
      span *
      curve(t, [
        [0, 35],
        [0.13, 36],
        [0.24, 106],
        [0.36, 110],
        [0.7, 80],
        [1, 94],
      ]) *
      (sturdy ? 1.09 : 1);
    if (side)
      x += curve(t, [
        [0, -13],
        [0.37, 5],
        [1, 2],
      ]);
  } else if (id === 'skirt') {
    x = 92;
    r =
      (side ? 0.65 : 1) *
      curve(t, [
        [0, 90],
        [0.5, 92],
        [0.79, 77],
        [1, 16],
      ]);
  } else if (/Arm|Hand/.test(id)) {
    const sign = side ? 0 : id.startsWith('near') === (dir === 'down' || dir === 'ne' || dir === 'up') ? 1 : -1;
    const upper = id.endsWith('Arm');
    x += sign * (upper ? (t - 0.29) * 24 : t * 27);
    r =
      (sturdy ? 1.24 : 1) *
      (upper
        ? curve(t, [
            [0, 1],
            [0.12, 24],
            [0.28, 33],
            [0.6, 29],
            [1, 24],
          ])
        : curve(t, [
            [0, 23],
            [0.2, 28],
            [0.62, 19],
            [0.79, 25],
            [0.92, 23],
            [1, 6],
          ]));
  } else {
    const sign = id.startsWith('near') ? -1 : 1;
    const p = side || diagonal ? (id.endsWith('Boot') ? 0.44 + 0.56 * t : t * 0.52) : t;
    r =
      (sturdy ? 1.08 : 1) *
      curve(p, [
        [0, 38],
        [0.1, 52],
        [0.43, 36],
        [0.58, 41],
        [0.84, 25],
        [0.87, 26],
        [0.962, side || diagonal ? 56 : 38],
        [0.986, side || diagonal ? 57 : 39],
        [1, side || diagonal ? 47 : 28],
      ]);
    x +=
      side || diagonal
        ? curve(p, [
            [0, 0],
            [0.87, 0],
            [0.962, 31],
            [1, 33],
          ])
        : sign *
          curve(p, [
            [0, -5],
            [0.48, 0],
            [0.89, 0],
            [1, 12],
          ]);
  }
  return [x - r, x + r];
}
