import { sample, createWardrobe } from 'mz-animate/core';
import { draw } from 'mz-animate/canvas';
import { bindHero } from '../../../src/assets/index.ts';
import {
  drawSkin,
  paintCreature,
  sampleActorRig,
  sampleHeroAttack,
  paintBladeTrail,
} from '../../../src/animation/index.ts';
import { weaponStage, WEAPON_BY_ID } from '../../../src/data/index.ts';
import { sigil, impact } from '../../../src/effects/index.ts';
import { image, data, surface, label, timeline } from './controls.js';

async function loadRig(root, project = false) {
  const rig = await data(root + (project ? '/project.json' : '/runtime.json'));
  const pack = {};
  await Promise.all(
    rig.parts.map(async (part) => (pack[part.id] = await image(root + '/' + part.texture, !!part.mesh))),
  );
  const ctx = surface(rig.width, rig.height);
  return {
    rig,
    pack,
    render(id, t, images = pack, r = rig, edit) {
      const pose = sample(r, id, t * r.clips[id].duration);
      if (pose.errors.length) throw Error('无法采样 ' + id);
      edit?.(pose);
      draw(ctx, r, images, pose);
      return ctx.canvas;
    },
  };
}
const views = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const names = ['下', '右下', '右', '右上', '上', '左上', '左', '左下'];
function directions(ui, keys = views) {
  const pick = ui.select(
    '朝向',
    { '': '全部方向', ...Object.fromEntries(keys.map((v) => [v, names[views.indexOf(v)]])) },
    'direction',
  );
  pick.dataset.views = keys.join(',');
  return (ctx, paint, solo) => {
    if (solo) return paint(solo, 1);
    const all = pick.value ? [pick.value] : keys;
    const n = all.length === 1 ? 1 : all.length / 2;
    for (const [k, v] of all.entries()) {
      const x = (((k % n) + 0.5) * 540) / n,
        y = all.length === 1 ? 290 : Math.floor(k / n) * 170 + 135;
      ctx.save();
      ctx.translate(x, y);
      paint(v, all.length === 1 ? 2 : 1);
      ctx.restore();
      label(ctx, names[views.indexOf(v)], x, y + 25, 13, '#9deacc');
    }
  };
}
async function motions(d, ui, rows) {
  const base = '/source/' + d.run + '/';
  const rigs = {};
  const front = d.frontProject ? d.run : (d.frontRun ?? rows.find((r) => r.ok && r.value === 'hero')?.run);
  await Promise.all(
    Object.entries(d.views)
      .filter(([, i]) => typeof i === 'number')
      .map(async ([key]) => (rigs[key] = await loadRig(base + key + '/runtime'))),
  );
  if (front) rigs.walk = await loadRig('/source/' + front + '/edit', true);
  const render = directions(
    ui,
    views.filter((v) => v in d.views),
  );
  return timeline(
    ui,
    d.clips.map((c) => ({ ...c, duration: c.count / d.fps })),
    (ctx, clip, t, solo) => {
      const cells = new Map();
      render(
        ctx,
        (key, size) => {
          const index = d.views[key],
            mirror = typeof index === 'object';
          const dir = mirror ? Object.keys(d.views).find((k) => d.views[k] === index.index) : key;
          const walk = dir === 'down' && clip.id === 'walk';
          const rig = walk ? rigs.walk : rigs[dir];
          if (!rig) throw Error('缺少正面行走工程，请生成主角正面');
          if (!cells.has(dir)) cells.set(dir, rig.render(clip.id, t));
          ctx.scale((mirror ? -1 : 1) * size * 0.099, size * 0.099);
          ctx.drawImage(cells.get(dir), walk ? -352 : -576, walk ? -1041 : -1320);
        },
        solo,
      );
    },
  );
}
async function dress(base, d, ui) {
  const { slots, sets } = await data(base + '/fitting/wardrobe.json');
  const rig = await data(base + '/fitting/runtime/runtime.json');
  await Promise.all(
    Object.values(sets).flatMap((set) => Object.keys(set).map(async (k) => (set[k] = await image(set[k])))),
  );
  const equip = createWardrobe(rig, sets, slots);
  const looks = { base: '旅装', silver: '霜银', ember: '赤焰' };
  const coat = ui.select('上装', looks),
    legs = ui.select('下装', looks);
  coat.value = d.value;
  const labels = {
    idle: '待机',
    walk: '走',
    run: '跑',
    jump: '跳跃',
    dodge: '闪避',
    guard: '格挡',
    hurt: '受击',
    punch: '直拳',
    kick: '踢击',
    recover: '起身',
    bow: '鞠躬',
  };
  const clip = ui.select('动作', Object.fromEntries(Object.keys(rig.clips).map((k) => [k, labels[k] ?? k])));
  clip.value = 'walk';
  const g = surface(512, 512);
  g.scale(4, 4);
  g.imageSmoothingEnabled = false;
  return {
    get duration() {
      return rig.clips[clip.value].duration / 1000;
    },
    paint(ctx, t) {
      const pose = sample(rig, clip.value, t * this.duration * 1000);
      ctx.imageSmoothingEnabled = false;
      for (const [i, pack] of [
        { coat: 'base', legs: 'base' },
        { coat: coat.value, legs: legs.value },
      ].entries()) {
        draw(g, rig, equip(pack), pose);
        ctx.drawImage(g.canvas, 135 + i * 270 - 256, -158, 512, 512);
        label(ctx, i ? '试穿' : '原装', 135 + i * 270, 313);
      }
    },
  };
}
export async function sword(d, ui) {
  const hero = await image('/assets/web/dawn-hero.webp');
  const sheets = {
    hero,
    skill: hero,
    skins: [bindHero(hero)],
    production: await image('/assets/actors/production.webp'),
  };
  const weapon = d.id === 'weapon' ? d.value : (d.weapon ?? 'iron_sword'),
    def = WEAPON_BY_ID[weapon];
  const demo = d.value === 'strike';
  const render = directions(ui);
  const outcome = demo ? ui.select('判定', ['命中', '挥空', '中断']) : undefined;
  const trail = ui.select('剑光', ['开启', '关闭']);
  const clips = ['横斩', '反挑', '蓄力下劈'].map((name, stage) => {
    const { dur, hitAt } = weaponStage(def, stage);
    return { name, stage, id: 'cut' + stage, duration: dur / def.speed, dur, hitAt };
  });
  const player = timeline(ui, clips, (ctx, clip, t, solo) => {
    const { stage, dur, hitAt } = clip;
    const track = demo ? d.tracks[+outcome.value] : undefined;
    const event = track?.[Math.floor(t * track.length)];
    const attack = event?.phase === 'clear' ? {} : sampleHeroAttack(t * dur, hitAt, dur);
    render(
      ctx,
      (dir, size) => {
        const pose = {
          dir: 'down',
          moving: false,
          stride: 0,
          phase: 0,
          time: t * dur,
          weapon,
          stage,
          ...attack,
          aimAngle: ((2 - views.indexOf(dir)) * Math.PI) / 4,
        };
        const { live } = sampleActorRig(sheets, 0, pose, { x: 0, y: 0 }, 2.35 * size);
        if (trail.value === '0') paintBladeTrail(ctx, live, '#ffd587');
        drawSkin(ctx, live);
        if (event?.flash && live.tip)
          impact(ctx, live.tip.x, live.tip.y, 28 * size, (event.tick - 11) / 6, '#ffb15a');
      },
      solo,
    );
  });
  player.drawBase = (ctx, dir, pose) => {
    const aimAngle = ((2 - views.indexOf(dir)) * Math.PI) / 4;
    drawSkin(
      ctx,
      sampleActorRig(sheets, 0, { dir: 'down', phase: 0, weapon, aimAngle, ...pose }, { x: 0, y: 0 }, 2.35)
        .live,
    );
  };
  player.source = '当前游戏骨骼 · 实时渲染';
  return player;
}
async function scene(d, ui) {
  const layers = await Promise.all(
    d.layers.map(async (layer) => ({ ...layer, im: await image('/assets/ai/env/' + layer.path) })),
  );
  const select = ui.select('图层', ['建筑', '灌木', '木桶', '木箱']);
  const scale = ui.range('尺寸', 30, 160, 100);
  const night = ui.range('夜色', 0, 80, 0);
  const initial = structuredClone(d.layers);
  select.onchange = () => {
    const i = +select.value;
    scale.value = (100 * layers[i].anchor[2]) / initial[i].anchor[2];
  };
  ui.button('复位', () => {
    layers.forEach((l, i) => (l.anchor = [...initial[i].anchor]));
    scale.value = 100;
    night.value = 0;
  });
  return {
    source: '当前场景素材 · 点击移动图层',
    point(x, y) {
      layers[+select.value].anchor.splice(0, 2, x, y);
    },
    paint(ctx) {
      layers[+select.value].anchor[2] = (initial[+select.value].anchor[2] * scale.value) / 100;
      layers.forEach(({ im, anchor: [x, y, w] }, i) => {
        const s = w / Math.max(im.width, im.height);
        ctx.drawImage(im, x - (im.width * s) / 2, y - im.height * s, im.width * s, im.height * s);
        if (i === +select.value) {
          ctx.strokeStyle = '#83efd4';
          ctx.strokeRect(x - (im.width * s) / 2, y - im.height * s, im.width * s, im.height * s);
        }
      });
      ctx.fillStyle = 'rgba(12,23,75,' + night.value / 100 + ')';
      ctx.fillRect(0, 0, 540, 340);
    },
  };
}
export async function visual(d, ui, rows) {
  const base = '/source/' + d.run;
  if (d.id === 'scene') return scene(d, ui);
  if (d.id === 'dress') return dress(base, d, ui);
  if (d.id === 'weapon' || d.value === 'hero-sword' || d.value === 'strike') return sword(d, ui);
  if (d.id === 'skill') {
    const radius = ui.range('半径', 50, 125, 100),
      color = d.timeline[0].color;
    let center = [270, 170];
    return {
      duration: 32 / 24,
      source: '点击画布施放',
      point(x, y) {
        center = [x, y];
      },
      paint(ctx, t) {
        const f = t * 32;
        ctx.translate(...center);
        ctx.scale(radius.value / 50, radius.value / 50);
        sigil(ctx, 0, 0, 30 + Math.min(f, 16) * 2, f / 33, color);
        if (f >= 12) impact(ctx, 0, 0, 44, (f - 12) / 21, color);
        return f < 12 ? '蓄力' : '爆发';
      },
    };
  }
  if (d.value === 'hero-four') return motions(d, ui, rows);
  if (d.value === 'stride') {
    const rig = await loadRig(base + '/side/runtime'),
      alt = await data(base + '/stride.json');
    const lock = ui.select('足底锁定', ['开启', '关闭']);
    const long = { ...rig.rig, bones: alt.bones, clips: { walk: alt.walk } };
    return {
      duration: 1.6,
      drawWalk(ctx, t) {
        const cell = rig.render('walk', t, rig.pack, long, (pose) => {
          for (const l of pose.layers)
            if (['near', 'far', 'nearBoot', 'farBoot'].includes(l.id)) l.matrix[3] *= 1.1;
        });
        ctx.drawImage(cell, -57, -131, 114, 139);
      },
      paint(ctx, t) {
        const index = Math.min(39, Math.floor(t * 40));
        for (const [k, model] of [rig.rig, long].entries()) {
          const { x, y } = alt.positions[index * 2 + k];
          const cell = rig.render('walk', (t * 2) % 1, rig.pack, model, (pose) => {
            if (k)
              for (const l of pose.layers)
                if (['near', 'far', 'nearBoot', 'farBoot'].includes(l.id)) l.matrix[3] *= 1.1;
          });
          ctx.fillStyle = '#568497';
          ctx.fillRect(0, 155 + 165 * k, 540, 1);
          ctx.drawImage(
            cell,
            110 + (lock.value === '0' ? x : index * 24) * 0.12,
            155 + k * 165 + ((lock.value === '0' ? y : 0) - 1320) * 0.12,
            138,
            169,
          );
          label(ctx, k ? '长腿' : '原型', 52, 84 + k * 165);
        }
      },
    };
  }
  if (d.rig) {
    const skin = {
      kind: d.value,
      rig: d.rig,
      image: await image('/art-source/creatures/' + d.value + '/parts.png'),
    };
    const render = directions(ui, ['down', 'right', 'up', 'left']);
    const creature = timeline(
      ui,
      d.rig.clips.map((c) => ({ ...c, name: c.id, duration: c.frames / c.fps })),
      (ctx, clip, t, solo) => {
        render(
          ctx,
          (dir, size) =>
            paintCreature(
              ctx,
              skin,
              { clip: clip.id, dir, frame: Math.floor(clip.frames * t) },
              0,
              0,
              2.6 * size,
            ),
          solo,
        );
      },
    );
    creature.source = '候选骨骼 · 当前怪物分件';
    return creature;
  }
  const rig = await loadRig(base + '/edit', true);
  const size = ui.range('缩放', 40, 100, 90);
  return {
    duration: rig.rig.clips.walk.duration / 1000,
    drawWalk(ctx, t) {
      ctx.drawImage(rig.render('walk', t), -35, -104, 70, 108);
    },
    paint(ctx, t) {
      const h = size.value * 3.5,
        w = (h * rig.rig.width) / rig.rig.height;
      ctx.drawImage(rig.render('walk', t), 270 - w / 2, 170 - h / 2, w, h);
    },
  };
}
