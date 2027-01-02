import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { readFileSync, existsSync } from 'node:fs';

export function infer(root) {
  const forma = (process.env.FORMA_ROOT ?? homedir() + '/projects/forma') + '/local/mlx/bin/python';
  const cached = homedir() + '/.cache/pixel-isekai/sam/' + (process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const python = process.env.SPLIT_PYTHON ?? [cached, forma].find(existsSync);
  if (!python) throw Error('Run pnpm character:sam:install or set SPLIT_PYTHON');
  execFileSync(python, [fileURLToPath(new URL('sam.py', import.meta.url)), root], {
    stdio: 'inherit',
    env: { ...process.env, HF_HUB_OFFLINE: '1' },
  });
}

// Rank alternatives by agreement with input prompts, never by the evaluation masks.
export function bestMask(masks, owner, label) {
  const n = owner.length;
  if (masks.length !== n * 3) throw Error('SAM mask size mismatch');
  let best;
  for (let i = 0; i < 3; i++) {
    const mask = masks.subarray(i * n, (i + 1) * n);
    let both = 0,
      union = 0;
    for (let k = 0; k < n; k++) {
      if (mask[k] && owner[k] === label) both++;
      if (mask[k] || owner[k] === label) union++;
    }
    const score = union ? both / union : 0;
    if (!best || score > best.score) best = { mask, score, index: i };
  }
  return best;
}

export function refine(group, view, w, h, root, dir) {
  const width = view.end - view.start,
    n = width * h;
  const owner = new Uint8Array(n),
    claims = new Uint8Array(n);
  const slots = [...group.keys()];
  const masks = readFileSync(root + '/' + dir + '.sam');
  if (masks.length !== 3 * n * slots.length) throw Error('SAM output truncated: ' + dir);
  const local = (k) => Math.floor(k / w) * width + (k % w) - view.start;
  for (const [i, id] of slots.entries()) for (const k of group.get(id)) owner[local(k)] = i + 1;
  const selected = slots.map((id, i) => bestMask(masks.subarray(i * 3 * n, (i + 1) * 3 * n), owner, i + 1));
  const stats = {};
  for (const [i, id] of slots.entries()) {
    const { mask, index, score } = selected[i];
    // Avoid adopting masks that include an entire body instead of a small accessory.
    const accepted = score >= 0.6;
    stats[id] = { index, score, accepted, gained: 0, lost: 0 };
    if (accepted) for (let k = 0; k < n; k++) if (mask[k]) claims[k] = claims[k] ? 255 : i + 1;
  }
  const output = new Map(slots.map((id) => [id, []]));
  const radius = Math.max(1, Math.round(h * 0.008));
  for (const [i, id] of slots.entries())
    for (const k of group.get(id)) {
      const p = local(k),
        claim = claims[p];
      let dest = id;
      if (claim && claim !== 255 && claim !== i + 1) {
        // Only a unique nearby claimant can move the boundary. Keep the core and original silhouette.
        for (let d = 1; d <= radius; d++) {
          const x = p % width;
          if (
            (x >= d && owner[p - d] === claim) ||
            (x + d < width && owner[p + d] === claim) ||
            owner[p - width * d] === claim ||
            owner[p + width * d] === claim
          ) {
            dest = slots[claim - 1];
            stats[id].lost++;
            stats[dest].gained++;
            break;
          }
        }
      }
      output.get(dest).push(k);
    }
  for (const [id, pixels] of output) if (!pixels.length) throw Error('SAM removed ' + dir + '/' + id);
  return { output, stats };
}
