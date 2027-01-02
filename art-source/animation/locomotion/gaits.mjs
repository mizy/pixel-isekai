// Angles in radians, delays in fractions of a stride. Each pair is [walk, run].
// Foot contacts stay on the gameplay clock; the upper body follows through.
const standard = {
  stride: [1, 1],
  arm: [0.66, 0.66],
  bend: [0.91, 0.91],
  lean: 0.14,
  rise: [5, 19],
  transfer: 8,
  roll: 0.065,
  counter: 0.055,
  breath: 0.015,
  settle: 0,
  delay: 0,
  follow: 0,
  diagonalReach: false,
  carriage: 1,
};
const soft = {
  stride: [0.84, 0.86],
  arm: [0.43, 0.56],
  bend: [0.48, 0.78],
  lean: 0.095,
  rise: [3.6, 16],
  transfer: 10,
  roll: 0.078,
  counter: 0.043,
  breath: 0.012,
  settle: 0.014,
  delay: 0.053,
  follow: 0.045,
  diagonalReach: true,
  carriage: 0.82,
};
const gaits = {
  male: standard,
  female: soft,
  tall: {
    ...soft,
    stride: [0.95, 0.92],
    arm: [0.38, 0.51],
    bend: [0.42, 0.74],
    rise: [3, 14],
    transfer: 9,
    roll: 0.068,
    counter: 0.035,
    lean: 0.08,
    breath: 0.01,
    settle: 0.011,
    delay: 0.065,
    wristOcclusion: true,
    follow: 0.055,
  },
  sturdy: {
    ...standard,
    stride: [0.93, 0.96],
    arm: [0.53, 0.6],
    rise: [4.5, 17],
    transfer: 10,
    roll: 0.05,
    lean: 0.12,
    breath: 0.019,
  },
  child: {
    ...standard,
    stride: [0.82, 0.86],
    arm: [0.76, 0.72],
    bend: [0.78, 0.82],
    rise: [6, 20],
    transfer: 7,
    lean: 0.105,
    breath: 0.021,
  },
};
export function gaitFor(body) {
  if (!Object.hasOwn(gaits, body)) throw Error('缺少体型步态 ' + body);
  return gaits[body];
}
