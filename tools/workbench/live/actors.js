import {
  bindHero,
  bindResidentSkin,
  royalSheet,
  actorClips,
  loadActorClips,
  loadActorRigs,
  townRigs,
  loadCreatureSheets,
  creatureSkin,
} from '../../../src/assets/index.ts';
import { WEAPON_BY_ID } from '../../../src/data/index.ts';
import { drawActor, paintCreature, sampleDeparture } from '../../../src/animation/index.ts';
import { image, timeline, label } from './controls.js';

const texture = (path) => image('/assets/' + path);
export async function heroSheets(royal = false) {
  const hero = await texture('web/dawn-hero.webp'),
    alt = royal ? royalSheet(hero) : hero;
  return {
    hero,
    royal: alt,
    skill: hero,
    royalSkill: alt,
    skins: [bindHero(hero), royal ? bindHero(alt) : undefined],
    production: await texture('actors/production.webp'),
  };
}
export async function resident(cell, extra = [], weapon) {
  if (weapon && !Object.hasOwn(WEAPON_BY_ID, weapon)) throw Error('未登记的武器 ' + weapon);
  const bones = townRigs.find((r) => r.cell === cell)?.bones;
  for (const clip of extra)
    for (const key of clip.keys) {
      if (!bones?.some((b) => b.id === key.bone)) throw Error('未登记的骨骼 ' + key.bone);
    }
  const src = actorClips.find((r) => r.cell === cell);
  const skins = [];
  const [clips, cast, castBack, parts, production] = await Promise.all([
    loadActorClips([src], texture),
    texture('web/dawn-cast.webp'),
    texture('web/dawn-cast-back.webp'),
    texture(src.parts),
    cell === 2 ? texture('actors/production.webp') : null,
  ]);
  skins[cell] = bindResidentSkin(parts, cell);
  const rigs = await loadActorRigs(
    townRigs
      .filter((r) => r.cell === cell)
      .map((r) => ({
        ...r,
        weapon: weapon ?? r.weapon,
        clips: [...r.clips.filter((c) => !extra.some((a) => a.id === c.id)), ...extra],
      })),
    skins,
    texture,
    clips,
  );
  return { clips, cast, castBack, walk: cast, skins, rigs, production };
}
const names = {
  idle: '待机',
  walk: '行走',
  run: '奔跑',
  attack: '攻击',
  hurt: '受击',
  death: '倒地',
  windup: '蓄力',
  greet: '招手',
  guard: '格挡',
  kick: '踢击',
  dash: '闪避',
  cast: '施法',
  jump: '跳跃',
};
export function beast(skin, ui, render) {
  const diagonal = { se: 'se', sw: 'se', ne: 'ne', nw: 'ne' };
  const player = timeline(
    ui,
    skin.rig.clips.map((c) => ({ ...c, name: names[c.id] ?? c.id, duration: c.frames / c.fps })),
    (ctx, c, t, solo) => {
      render(
        ctx,
        (dir, size) => {
          const fade = c.id === 'death' && !c.loop
            ? sampleDeparture({ ...c, clip:c.id, creature:skin.kind, x:0, y:0, dir }, t*c.duration)
            : undefined;
          if (c.id==='death' && !c.loop && !fade) return;
          ctx.save();
          ctx.globalAlpha *= fade?.alpha ?? 1;
          paintCreature(
            ctx,
            skin,
            {
              clip: c.id,
              dir: diagonal[dir] ? (dir.endsWith('w') ? 'left' : 'right') : dir,
              diagonal: diagonal[dir],
              frame: fade?.frame ?? Math.min(c.frames - 1, Math.floor(c.frames * t)),
            },
            0,
            0,
            2.6 * size,
          );
          ctx.restore();
        },
        solo,
      );
    },
  );
  player.source =
    (skin.rig.views.ne && skin.rig.views.se ? '八向骨骼 · ' : '四向骨骼 · ') +
    player.clips.length +
    ' 个动作';
  return player;
}
export async function officialActor(d, ui, render, views) {
  if (d.creature) {
    const sheets = await loadCreatureSheets('/assets/', (path) => image(path), d.value);
    let skin = creatureSkin(sheets, d.value);
    if (d.preview?.kind === 'creature') {
      const cfg = d.preview.config;
      if (!skin && (!cfg.parts || !cfg.views || !d.preview.image)) throw Error('新增怪物需完整分件与骨骼');
      const base = skin?.rig;
      const rig = {
        ...base,
        ...cfg,
        views: { ...base?.views, ...cfg.views },
        clips: [...cfg.clips, ...(base?.clips ?? []).filter((c) => !cfg.clips.some((a) => a.id === c.id))],
      };
      const im = d.preview.image ? await image(d.preview.image) : skin.image;
      if (
        !rig.clips.length ||
        !rig.density ||
        rig.clips.some((c) => !c.keys || !(c.frames > 0 && c.fps > 0)) ||
        Object.values(rig.parts).some(
          (p) => p.x < 0 || p.y < 0 || p.x + p.width > im.width || p.y + p.height > im.height,
        )
      )
        throw Error('请检查怪物分件范围、帧数和密度');
      skin = { rig, image: im, kind: d.value };
    }
    if (!skin) throw Error('缺少正式骨骼资源 ' + d.value);
    return beast(skin, ui, render(skin.rig.views.ne && skin.rig.views.se));
  }
  const hero = d.cell === 0;
  const extra = d.preview?.config?.clips ?? [];
  if (!hero && !actorClips.some((a) => a.cell === d.cell)) throw Error('需要已登记角色或 base 骨架');
  const sheets = hero ? await heroSheets() : await resident(d.cell, extra, d.preview?.config.weapon);
  const grid = render(true);
  const compare =
    d.value === 'mira' && !d.preview && ui.select('对照', ['米拉', '主角、米拉与罗兰'], 'compare');
  const roland = actorClips.find((r) => r.actorId === 'roland');
  const group = compare && (await Promise.all([heroSheets(), sheets, resident(roland.cell)]));
  const motions = hero
    ? []
    : [
        ...extra,
        ...townRigs.find((r) => r.cell === d.cell).clips.filter((c) => !extra.some((a) => a.id === c.id)),
      ];
  const actions = hero
    ? ['walk', 'idle', 'run', 'guard', 'dash', 'kick', 'jump', 'cast', 'hurt']
    : ['walk', 'idle', ...motions.map((c) => c.id).filter((id) => !['walk', 'idle'].includes(id))];
  const player = timeline(
    ui,
    actions.map((id) => {
      const c = motions.find((a) => a.id === id);
      return {
        id,
        name: d.preview?.config?.labels?.[id] ?? names[id] ?? id,
        duration: c ? c.frames / c.fps : id === 'idle' ? 1.6 : 0.8,
      };
    }),
    (ctx, c, t, solo) => {
      grid(
        ctx,
        (dir, size) => {
          const id = c.id;
          const pose = {
            sheets,
            dir: dir.length === 2 ? (dir.endsWith('w') ? 'left' : 'right') : dir,
            phase: 0,
            stride: t,
            moving: id === 'walk' || id === 'run',
            sprint: id === 'run',
            time: t * c.duration,
          };
          pose.aimAngle = ((2 - views.indexOf(dir)) * Math.PI) / 4;
          if (motions.some((a) => a.id === id)) pose.customClip = { id, seconds: t * c.duration };
          if (id === 'guard' || id === 'dash')
            pose.defense = { kind: id === 'dash' ? 'dodge' : id, progress: t };
          if (id === 'kick') pose.kick = t;
          if (id === 'jump') pose.jump = t;
          if (id === 'cast') pose.cast = t;
          if (id === 'hurt') pose.hurt = 1 - t;
          drawActor(ctx, d.cell, 0, 0, pose, (hero ? 3 : 2.8) * size);
        },
        solo,
      );
    },
  );
  player.source = hero
    ? '高清八向'
    : d.cell === 2
      ? '八向骨骼样例 · 正面高清行走 · 斜向沿用侧面分件'
      : '八向骨骼 · 斜向沿用侧面分件';
  if (compare) {
    return {
      ...player,
      get duration() {
        return +compare.value ? 6.4 : player.duration;
      },
      paint(ctx, t) {
        if (!+compare.value) return player.paint(ctx, t);
        const dir = document.getElementById('direction').value || views[Math.floor(t * 8) % 8];
        const angle = ((2 - views.indexOf(dir)) * Math.PI) / 4;
        const id = document.getElementById('clip').value;
        const moving = id === 'walk' || (!id && t >= 0.5);
        const pose = {
          time: t * 6.4,
          phase: 0,
          stride: (t * 8) % 1,
          moving,
          aimAngle: angle,
          dir: dir.length === 2 ? (dir.endsWith('w') ? 'left' : 'right') : dir,
        };
        if (id === 'greet') pose.customClip = { id, seconds: (t * 6.4) % 0.8 };
        ctx.fillStyle = '#568497';
        ctx.fillRect(18, 257, 504, 1);
        group.forEach((sheets, i) => {
          const x = 95 + i * 175;
          drawActor(
            ctx,
            [0, d.cell, roland.cell][i],
            x,
            257,
            { ...pose, sheets, customClip: i ? pose.customClip : undefined },
            4,
          );
          label(ctx, ['主角', '米拉', '罗兰'][i], x, 286, 15, '#9deacc');
        });
        return ['下', '右下', '右', '右上', '上', '左上', '左', '左下'][views.indexOf(dir)];
      },
    };
  }
  return player;
}
