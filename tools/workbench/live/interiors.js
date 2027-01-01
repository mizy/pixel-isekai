import { INTERIOR_ART_LAYOUTS, INTERIOR_ART_SOURCES, paintInteriorArt } from '../../../src/world/index.ts';
import { chapterArt,loadRoom } from '../../../src/assets/index.ts';
import { guildVisitors,roomActivity,paintRoomActor,drawActor } from '../../../src/animation/index.ts';
import { resident } from './actors.js';
import { image } from './controls.js';

const titles = {
  'moon-deer-tavern': '月鹿酒馆',
  'morningstar-guild': '冒险者公会',
  'morningstar-smithy': '铁匠铺',
  'star-tower': '星辉魔法塔',
};
export const rooms = (add) =>
  Object.keys(INTERIOR_ART_LAYOUTS).map((room) =>
    add('room-' + room, titles[room] + ' · 室内', '室内实景', { room }),
  );

export async function roomPlayer(d, ui, rows) {
  const layout = INTERIOR_ART_LAYOUTS[d.room];
  const images = await loadRoom(
    {
      signal: new AbortController().signal,
      loadImage: (path) => image(path),
      loadOptional: (path) => image(path).catch(() => null),
    },
    INTERIOR_ART_SOURCES[d.room],
  );
  if (!images) throw Error('缺室内贴图 ' + d.name);
  const chapter=chapterArt('/assets/',{signal:new AbortController().signal,loadOptional:path=>image(path).catch(()=>null)});
  const details = ui.select('表现', ['正常', '低细节']);
  const zoom = ui.range('缩放', 80, 190, 100);
  const choices = rows.filter((r) => r.preview?.kind === 'motions' && Object.hasOwn(layout.actors, r.value));
  const select = ui.select('动作', {
    base: '游戏动作',
    focus:'接待 / 收势',
    ...Object.fromEntries(
      choices.flatMap((r) =>
        r.preview.config.clips.map((c) => [r.run + '/' + c.id, r.variant + ' · ' + c.id]),
      ),
    ),
  });
  const actors = await Promise.all(
    Object.entries(layout.actors).map(async ([id, [x, y]]) => {
      const cell = d.cast.find((r) => r.value === id)?.cell;
      if (!cell) throw Error('缺室内角色 ' + id);
      const base = {...await resident(cell),chapter};
      const variants = new Map();
      for (const r of choices.filter((r) => r.value === id)) {
        const sheets = await resident(cell, r.preview.config.clips, r.preview.config.weapon);
        for (const c of r.preview.config.clips) variants.set(r.run + '/' + c.id, { sheets, c });
      }
      return { id, cell, x, y, base, variants };
    }),
  );
  const [w, h] = layout.canvasSize;
  return {
    source: '正式室内布景 · 角色与环境联动',
    get duration() {
      const c = actors.find((a) => a.variants.has(select.value))?.variants.get(select.value)?.c;
      return c ? c.frames / c.fps : 6;
    },
    paint(ctx, t) {
      const time = t * this.duration;
      const scale = (Math.min(536 / w, 332 / h) * Number(zoom.value)) / 100;
      ctx.save();
      try {
        ctx.translate(270 - (w * scale) / 2, 170 - (h * scale) / 2);
        ctx.scale(scale, scale);
        paintInteriorArt(
          ctx,
          images,
          layout,
          [...(d.room==='morningstar-guild'?guildVisitors(actors[0].base,time):[]),...actors.map(({ id, x, y, base, variants, cell }) => ({
            x,
            y:id==='geln'?151.1:y,
            paint(c) {
              const v = variants.get(select.value);
              if(!v&&paintRoomActor(c,base,id,roomActivity(id,select.value==='focus'),time,x,y))return;
              drawActor(
                c,
                cell,
                x,
                y,
                {
                  sheets: v?.sheets ?? base,
                  dir: id === 'pip' ? 'left' : 'down',
                  time,
                  phase: 0,
                  stride: 0,
                  moving: false,
                  customClip: v && { id: v.c.id, seconds: time },
                },
                0.85,
              );
            },
          }))],
          { time, receptionNear: select.value==='focus', animate: !Number(details.value) },
        );
      } finally {
        ctx.restore();
      }
    },
  };
}
