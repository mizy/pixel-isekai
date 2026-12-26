import { monsterIntent } from './intent';

// Interleaved x, y, aggro radius after the two player coordinates.
// Preserve row order. Cooldown, vulnerability and RNG remain authoritative on the main thread.
export function proximity(input: ArrayBuffer) {
  const rows = new Float64Array(input);
  if (rows.length < 2 || (rows.length - 2) % 3) throw new RangeError('Invalid monster batch');
  const output = new Float64Array((rows.length - 2) / 3);
  for (let i = 0; i < output.length; i++) {
    const offset = 2 + i * 3;
    const dx = rows[0] - rows[offset], dy = rows[1] - rows[offset + 1];
    const distance = Math.hypot(dx, dy);
    const intent = monsterIntent(distance < rows[offset + 2] ? { dx, dy, distance } : null, 0);
    output[i] = intent.kind === 'roam' ? -1 : intent.kind === 'face' ? 0 : distance;
  }
  return output.buffer;
}
