import {
  drawActor,
  drawSkin,
  sampleActorRig,
  sampleHeroCast,
  sampleHeroAttack,
  paintBladeTrail,
} from '../../../src/animation/index.ts';
import { impact, sigil, paintProjectiles, paintStone } from '../../../src/effects/index.ts';
import { heroSheets, resident } from './actors.js';
import { label } from './controls.js';

const unit = (n) => Math.min(1, Math.max(0, n));
export async function skillPlayer(d, ui, timing) {
  const s = d.skill;
  if (!s) throw Error('请选择已登记技能 ID');
  const cfg = d.preview?.config ?? {};
  const mode = ui.select('预览', ['施放', '时间轴']);
  const result = ui.select('情形', ['命中', '挥空', '中断'], 'outcome');
  const face = ui.select('施放朝向', ['右', '右下', '下', '左下', '左', '左上', '上', '右上'], 'aim');
  const caster = s.id === 'fire' ? ui.select('施法者', ['主角', '露娜']) : null;
  const sheets = await heroSheets();
  const luna = caster && d.cast?.find((a) => a.value === 'luna');
  const teacher = luna && (await resident(luna.cell, cfg.clips ?? []));
  const chart = timing(d, ui);
  const color = cfg.color ?? s.color;
  const projectile = ['fire', 'stone'].includes(s.id);
  const physical = ['jump_slash', 'crescent'].includes(s.id);
  const flight = cfg.flight ?? (projectile ? 0.45 : 0.18);
  const radius = cfg.radius ?? 42;
  if (
    !Number.isFinite(flight) ||
    flight <= 0 ||
    flight > 5 ||
    !Number.isFinite(radius) ||
    radius < 1 ||
    radius > 150
  )
    throw Error('特效时间或范围无效');
  const release = 0.22 + s.windup,
    contact = release + flight;
  const duration = contact + Math.max(0.5, s.recover);
  return {
    source: '施法表现预览 · 不结算伤害',
    get duration() {
      return +mode.value ? chart.duration : duration;
    },
    paint(ctx, t) {
      if (+mode.value) return chart.paint(ctx, t);
      const index = +face.value,
        angle = (index * Math.PI) / 4;
      const vx = Math.cos(angle),
        vy = Math.sin(angle) * 0.58;
      const age = t * duration,
        dt = age - release;
      const cancel = +result.value === 2 && age >= release - 0.025;
      const hit = !cancel && result.value === '0';
      const u = unit(dt / flight),
        start = age >= 0.22 && !cancel;
      const dash = ['gust', 'dodge'].includes(s.id);
      const move = dash ? 152 * u : physical && s.id === 'jump_slash' ? 85 * u : 0;
      const x = 270 - 79 * vx,
        y = 208 - 79 * vy;
      const target = { x: x + 158 * vx, y: y + 158 * vy - 40 };
      const isLuna = !!teacher && caster.value === '1';
      const pose = { time: age, phase: 0, stride: 0, moving: false, dir: 'down', aimAngle: angle };
      if (start && dt < flight + s.recover) {
        if (physical) {
          pose.weapon = 'iron_sword';
          Object.assign(pose, sampleHeroAttack(age - 0.22, s.windup + flight, s.windup + flight + s.recover));
        } else if (dash || s.id === 'parry') pose.defense = { kind: dash ? 'dodge' : 'guard', progress: u };
        else {
          pose.cast = sampleHeroCast(Math.max(0, s.recover - dt), dt < 0 ? -dt : undefined, s.windup);
          if (isLuna && cfg.clips?.[0]) {
            pose.dir = ['right', 'right', 'down', 'left', 'left', 'left', 'up', 'right'][index];
            pose.customClip = { id: cfg.clips[0].id, seconds: age - 0.22 };
          }
        }
      }
      const foot = { x: x + move * vx, y: y + move * vy };
      const rig = sampleActorRig(
        isLuna ? teacher : sheets,
        isLuna ? luna.cell : 0,
        pose,
        { ...foot, y: foot.y - (s.id === 'jump_slash' && !cancel ? 44 * Math.sin(u * Math.PI) : 0) },
        3,
      );
      ctx.fillStyle = '#0a122b99';
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y, 31, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      if (physical || projectile) {
        ctx.strokeStyle = '#9aaacc';
        ctx.beginPath();
        ctx.ellipse(target.x, target.y + 40, 23, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (rig?.live) {
        if (physical) paintBladeTrail(ctx, rig.live, color);
        drawSkin(ctx, rig.live);
      } else if (isLuna) {
        drawActor(ctx, luna.cell, foot.x, foot.y, { ...pose, sheets: teacher }, 3);
      }
      if (!cancel && start) {
        const hand = rig?.attachment('cast') ?? { x, y: y - 60 };
        if (dt < 0) sigil(ctx, hand.x, hand.y, 20, unit(1 + dt / s.windup), color);
        else if (projectile && (u < 1 || (!hit && dt < flight + 0.22))) {
          const q = dt / flight;
          const releasePose = {
            dir: 'down',
            aimAngle: angle,
            phase: 0,
            time: release,
            cast: sampleHeroCast(s.recover, undefined, s.windup),
          };
          if (isLuna && cfg.clips?.[0]) {
            releasePose.dir = ['right', 'right', 'down', 'left', 'left', 'left', 'up', 'right'][index];
            releasePose.customClip = { id: cfg.clips[0].id, seconds: s.windup };
          }
          const origin =
            sampleActorRig(
              isLuna ? teacher : sheets,
              isLuna ? luna.cell : 0,
              releasePose,
              { x, y },
              3,
            )?.attachment('cast') ?? hand;
          const px = origin.x + (target.x - origin.x) * q,
            py = origin.y + (target.y - origin.y) * q;
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(2, 2);
          if (s.id === 'fire')
            paintProjectiles(
              ctx,
              [{ x: 0, y: 0, vx, vy, owner: 'player', kind: 'fireball', element: 'fire' }],
              age,
              0,
              0,
              false,
            );
          else paintStone(ctx, 0, -14 * Math.sin(Math.PI * u));
          ctx.restore();
        } else if (!physical && !projectile && dt < flight + 0.27) {
          sigil(ctx, foot.x, foot.y - 43, radius * (0.5 + u * 0.5), unit(dt / (flight + 0.27)), color);
        }
        if (hit && (physical || projectile || s.id === 'parry') && age >= contact && age < contact + 0.28)
          impact(ctx, target.x, target.y, radius, (age - contact) / 0.28, color);
      }
      label(ctx, s.name + '  ·  ' + s.mp + ' MP', 270, 29, 17, color);
      return cancel
        ? '已中断'
        : age < 0.22
          ? '准备'
          : dt < 0
            ? '前摇'
            : age < contact
              ? '释放'
              : hit
                ? '效果'
                : '挥空';
    },
  };
}
