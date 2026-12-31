import { actorProduction } from '../../../src/assets/index.ts';
import { image, timeline } from './controls.js';

export function joinCandidates(official, items) {
  return items.map((r) => {
    const master = official.find(
      (o) =>
        o.id === r.id &&
        (o.pieceId === r.value || o.skill?.id === r.value || (o.slot === r.slot && o.value === r.value)),
    );
    const base = master ?? official.find((o) => o.id === r.id && o.value === r.base);
    return {
      ...r,
      value: master?.value ?? r.value,
      cast: base?.cast,
      cell: base?.cell,
      creature: r.preview.kind === 'creature',
      skill: base?.skill,
      portrait: base?.portrait,
      pieceId: r.preview.kind === 'garment' ? r.value : undefined,
      category: master?.category ?? r.category,
      name: master?.name ?? r.name,
      variant: r.name,
    };
  });
}

export async function projectPlayer(d, ui, loadRig, directions) {
  const { views, feet } = d.preview;
  const rigs = Object.fromEntries(
    await Promise.all(Object.entries(views).map(async ([k, v]) => [k, await loadRig(v, true)])),
  );
  const mirror = { left: 'right', nw: 'ne', sw: 'se' };
  const all = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
  const keys = all.filter((k) => rigs[k] || rigs[mirror[k]]);
  const render = directions(ui, keys);
  const first = Object.values(rigs)[0].rig;
  const clips = Object.entries(first.clips).map(([id, c]) => ({ id, name: id, duration: c.duration / 1000 }));
  for (const { rig } of Object.values(rigs)) {
    if (
      Object.keys(rig.clips).length !== clips.length ||
      clips.some((c) => rig.clips[c.id]?.duration !== Math.round(c.duration * 1000) || c.duration <= 0)
    )
      throw Error('各方向动作名称和时长需一致');
  }
  const player = timeline(ui, clips, (ctx, c, t, solo) => {
    const cache = new Map();
    render(
      ctx,
      (dir, size) => {
        const k = rigs[dir] ? dir : mirror[dir];
        const rig = rigs[k];
        if (!cache.has(k)) cache.set(k, rig.render(c.id, t));
        const canvas = cache.get(k);
        const [x, y] = feet?.[k] ?? [canvas.width / 2, canvas.height];
        const scale = size * Math.min(132 / canvas.height, 124 / canvas.width);
        ctx.scale((dir === k ? 1 : -1) * scale, scale);
        ctx.drawImage(canvas, -x, -y);
      },
      solo,
    );
  });
  player.source = 'MZ Animate · ' + keys.length + ' 向 · ' + clips.length + ' 个动作';
  return player;
}

function region(source, values) {
  if (!Array.isArray(values) || values.length !== 6 || !values.every(Number.isFinite))
    throw Error('需要分件矩形及枢轴');
  const [x, y, width, height, pivotX, pivotY] = values;
  if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > source.width || y + height > source.height)
    throw Error('分件超出源图范围');
  return { x, y, width, height, pivotX, pivotY };
}
export async function garmentParts(outfit) {
  const parts = {};
  for (const slot of ['coat', 'trousers']) {
    const item = outfit[slot + 'Art'];
    if (!item) continue;
    const source = await image(item.image);
    const entries = Object.entries(item.config.parts);
    if (!entries.length) throw Error('缺服装分件');
    for (const [id, part] of entries) {
      if (actorProduction.parts[id]?.slot !== slot) throw Error('分件槽位不匹配 ' + id);
      parts[id] = { source, ...region(source, part) };
    }
  }
  return Object.keys(parts).length ? parts : undefined;
}
export async function heldArt(preview) {
  const source = await image(preview.image);
  const { rect, tipLength, density = 1 } = preview.config;
  if (!Number.isFinite(density) || density <= 0) throw Error('武器像素密度无效');
  if (!(Number.isFinite(tipLength) && tipLength > 0)) throw Error('缺少有效武器长度');
  return { source, density, part: { ...region(source, rect), tipLength, u: 0, v: 0 } };
}
