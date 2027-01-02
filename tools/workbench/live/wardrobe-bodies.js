import standards from '../../../art-source/characters/references/profiles/standards/candidate/index.json';
import { anatomy, views } from './wardrobe-anatomy.js';
import { label } from './controls.js';

const names = { female: '女性', male: '男性', tall: '高挑女性', sturdy: '壮硕男性', child: '儿童' };
const byId = Object.fromEntries(standards.map((row) => [row.id, row]));
export const bodyNames = Object.fromEntries(
  Object.keys(names)
    .filter((id) => byId[id])
    .map((id) => [id, names[id]]),
);

const dirNames = ['下', '右下', '右', '右上', '上'];
export function bodyRows(open) {
  return Object.keys(bodyNames).map((body) => ({
    id: 'actor',
    value: body + '-base',
    run: 'actor-' + body + '-base',
    name: names[body] + '素体 · ' + byId[body].reference,
    category: '素体与换装',
    builtin: true,
    ok: true,
    variant: '标准素体',
    version: '换装对照',
    preview: { kind: 'wardrobe', body, open },
  }));
}

// The five source angles share a 600 × 1024 canvas and floor.
export async function standardView(id, prepare) {
  const { reference, ratio } = byId[id];
  const parts = await anatomy(id, byId, names, prepare);
  function thumbnail(ctx, size) {
    const { height, head } = byId[id];
    const side = head * 1.45;
    ctx.drawImage(parts.frames[0], 300 - side / 2, 980 - height - 12, side, side, 0, 0, size, size);
  }
  function paint(ctx, dir) {
    const mirror = ['sw', 'left', 'nw'].includes(dir);
    const key = { sw: 'se', left: 'right', nw: 'ne' }[dir] ?? dir;
    const frames = parts.frames;
    const list = dir ? [frames[views.indexOf(key)]] : frames;
    const scale = dir ? 0.29 : 0.18;
    const floor = dir ? 304 : 255;
    for (const [i, frame] of list.entries()) {
      const x = 270 + (i - (list.length - 1) / 2) * 106;
      ctx.save();
      ctx.fillStyle = '#0b142676';
      ctx.beginPath();
      ctx.ellipse(x, floor + 3, dir ? 62 : 30, dir ? 9 : 6, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.translate(x, floor);
      ctx.scale(mirror ? -scale : scale, scale);
      ctx.drawImage(frame, -300, -1024);
      ctx.restore();
      label(ctx, dir ? dirNames[views.indexOf(key)] : dirNames[i], x, floor + 28, dir ? 14 : 12, '#9deacc');
    }
    label(
      ctx,
      (parts.variant ?? reference) +
        ' · ' +
        names[id] +
        '素体 · ' +
        ratio +
        ' 头身' +
        (parts.changed ? ' · 已替换' : ''),
      16,
      26,
      14,
      '#9deacc',
      'left',
    );
  }
  return {
    parts,
    paint,
    thumbnail,
    pick: (x) => views[Math.max(0, Math.min(4, Math.floor((540 * x - 5) / 106)))],
  };
}
