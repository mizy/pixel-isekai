import { residentLook } from '../../../src/assets/index.ts';
import {resident} from './actors.js';
import { paintChapterFrame,assembleStory } from '../../../src/animation/index.ts';
import { data, image, timeline } from './controls.js';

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

// Registered projects already have foot-relative 25 fps transforms. Keep the
// same framing for every view and frame, including clips with empty lead-in.
async function publishedPlayer(key, ui, directions) {
  const root = '/assets/chapter-one/' + key;
  const project=await data(root+'.json');
  const file=project.texture;
  const {poses,cuts}=project;
  const sheets=file?await resident(residentLook(project.actor==='traveler_forest'?'ranger':project.actor).cell):undefined;
  const texture=await image('/assets/chapter-one/'+(file??key+'.png'));
  const keys = Object.keys(poses);
  const render = directions(ui, keys);
  const clips = Object.entries(poses.down).map(([id, c]) => ({ id, name: id, duration: c.duration / 1000 }));
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const view of Object.values(poses)) for (const clip of Object.values(view))
    for (const frame of clip.frames) for (const [part, a, b, c, d, x, y] of frame) {
      if(!cuts[part].length)continue;
      const [, , w, h] = cuts[part];
      left = Math.min(left, x + Math.min(0, a*w) + Math.min(0, c*h));
      right = Math.max(right, x + Math.max(0, a*w) + Math.max(0, c*h));
      top = Math.min(top, y + Math.min(0, b*w) + Math.min(0, d*h));
      bottom = Math.max(bottom, y + Math.max(0, b*w) + Math.max(0, d*h));
    }
  if(file){left=Math.min(left,-48);right=Math.max(right,48);top=Math.min(top,-90);bottom=Math.max(bottom,2)}
  const scale = Math.min(124 / (right - left), 128 / (bottom - top));
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('正式工程没有有效画面 ' + key);
  const player = timeline(ui, clips, (ctx, clip, t, solo) => render(ctx, (dir, size) => {
    const { frames } = poses[dir][clip.id];
    const frame = frames[Math.min(frames.length - 1, Math.floor(t * frames.length))];
    const zoom = size * scale;
    const take=assembleStory(sheets,{ image:texture,cuts,frame,view:dir,actor:project.actor,joints:project.joints?.[dir] });
    paintChapterFrame(ctx, take, -(left + right) * zoom / 2, -bottom * zoom, zoom);
  }, solo));
  player.source = '游戏正式资产 · ' + keys.length + ' 向 · ' + clips.length + ' 个动作';
  return player;
}

export async function projectPlayer(d, ui, loadRig, directions) {
  if (d.registered) return publishedPlayer(d.preview.key, ui, directions);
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
export async function heldArt(preview) {
  const source = await image(preview.image);
  const { rect, tipLength, density = 1 } = preview.config;
  if (!Number.isFinite(density) || density <= 0) throw Error('武器像素密度无效');
  if (!(Number.isFinite(tipLength) && tipLength > 0)) throw Error('缺少有效武器长度');
  return { source, density, part: { ...region(source, rect), tipLength, u: 0, v: 0 } };
}
