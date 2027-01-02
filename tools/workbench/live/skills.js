import {
  chargeLight,
  drawActor,
  drawSkin,
  sampleActorRig,
  sampleHeroCast,
  sampleHeroAttack,
  paintBladeTrail,
} from '../../../src/animation/index.ts';
import { ACTION_SAMPLING } from '../../../src/data/index.ts';
import { flameCue, paintSkillCue, skillContact, skillRelease, impact, sigil, paintProjectiles, paintStone } from '../../../src/effects/index.ts';
import { skillReview } from './skill-review.js';
import { heroSheets, resident } from './actors.js';
import { label } from './controls.js';

const unit = (n) => Math.min(1, Math.max(0, n));
const center={x:0,y:0};
export const effectSamples=[
  ['fire-throw','火球 · 出手',a=>flameCue(center,a,false)],
  ['fire-burst','火球 · 爆炸',a=>flameCue(center,a,true)],
  ['stone-lift','飞石 · 掀土',()=>skillRelease(center)],
  ['stone-hit','飞石 · 碎裂',a=>skillContact(center,'physical',{
    material:'stone',part:'body',normalSpeed:180,point:{...center,z:0},
    velocity:{x:180*Math.cos(a),y:180*Math.sin(a),z:0},
  }).cue],
  ['frost-wave','冰环 · 扩散',()=>skillRelease(center,48)],
  ['frost-lock','冰环 · 凝结',()=>skillContact(center,'ice',undefined,.48).cue],
];

function paintAt(ctx,cue,at,age,scale,low=false){
  if(age<0||age>=cue.maxT)return;
  ctx.save();
  try{
    ctx.translate(at.x,at.y);ctx.scale(scale,scale);
    paintSkillCue(ctx,{...cue,t:cue.maxT-age},0,0,low);
  }finally{ctx.restore();}
}
function isolatedEffect(d,ui){
  const face=ui.select('方向',['右','右下','下','左下','左','左上','上','右上']);
  const quality=ui.select('画质',['标准','低细节']);
  const duration=d.sample(0).maxT+.16;
  let seek;
  for(const i of [-1,1])ui.button(i<0?'上一帧':'下一帧',()=>seek?.(i,60));
  ui.button('起始帧',()=>seek?.({tick:1},60));
  return {duration,source:'独立特效 · 游戏采样',bindTransport(fn){seek=fn;},
    paint(ctx,t){
      const cue=d.sample(+face.value*Math.PI/4);
      const age=t*duration;
      paintAt(ctx,cue,{x:270,y:169},age,Math.min(4,144/(cue.radius+16)),!!+quality.value);
      return age<cue.maxT?d.name:'结束';
    }};
}
export async function skillPlayer(d, ui, timing) {
  if(d.sample)return isolatedEffect(d,ui);
  const s = d.skill;
  if (!s) throw Error('请选择已登记技能 ID');
  const cfg = d.preview?.config ?? {};
  const live=s.action && !d.preview;
  const mode = ui.select('预览', live?['正式判定','时间轴']:['施放', '时间轴']);
  const result = ui.select('情形', ['命中', '挥空', '中断'], 'outcome');
  const face = ui.select('施放朝向', ['右', '右下', '下', '左下', '左', '左上', '上', '右上'], 'aim');
  const caster = s.id === 'fire' ? ui.select('施法者', ['主角', '露娜']) : null;
  const sheets = await heroSheets();
  const luna = caster && d.cast?.find((a) => a.value === 'luna');
  const teacher = luna && (await resident(luna.cell, cfg.clips ?? []));
  const chart = timing(d, ui);
  if(live){
    const trial=await skillReview(s,ui,sheets,face,result);
    return {source:'实战验收 · 共用战斗判定与特效',
      bindTransport:seek=>trial.bindTransport((step,hz)=>{mode.value='0';seek(step,hz);}),
      get duration(){return +mode.value?chart.duration:trial.duration;},
      paint(ctx,t){return +mode.value?chart.paint(ctx,t):trial.paint(ctx,t);}};
  }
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
  const fire=s.id==='fire';
  const duration = contact + Math.max(fire?.68:.5, s.recover);
  let seek;
  if(fire){
    for(const [name,time] of [['蓄力帧',release-s.windup*.5],['出手帧',release],['爆炸帧',contact+.05]])
      ui.button(name,()=>{mode.value='0';seek?.({tick:Math.round(time*600)+1},600);});
  }
  return {
    bindTransport(fn){seek=fn;},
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
      if (start && dt < (fire&&!isLuna?ACTION_SAMPLING.releaseSeconds:flight + s.recover)) {
        if (physical) {
          pose.weapon = 'iron_sword';
          Object.assign(pose, sampleHeroAttack(age - 0.22, s.windup + flight, s.windup + flight + s.recover));
        } else if (dash || s.id === 'parry') pose.defense = { kind: dash ? 'dodge' : 'guard', progress: u };
        else {
          if(fire&&!isLuna){
            pose.flameCast=true;
            pose.dir=['right','right','down','left','left','left','up','right'][index];
          }
          pose.cast = sampleHeroCast(Math.max(0, (fire&&!isLuna?ACTION_SAMPLING.releaseSeconds:s.recover) - dt), dt < 0 ? -dt : undefined, s.windup);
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
        if(fire&&dt<0)chargeLight(ctx,hand,.95,unit(1+dt/s.windup),color,age,'wand',angle);
        else if (dt < 0) sigil(ctx, hand.x, hand.y, 20, unit(1 + dt / s.windup), color);
        else if (projectile && (u < 1 || (!hit && dt < flight + 0.22))) {
          const q = dt / flight;
          const releasePose = {
            dir: 'down',
            aimAngle: angle,
            phase: 0,
            time: release,
            ...(fire&&!isLuna && {flameCast:true,dir:['right','right','down','left','left','left','up','right'][index]}),
            cast: sampleHeroCast(fire&&!isLuna?ACTION_SAMPLING.releaseSeconds:s.recover, undefined, s.windup),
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
          if(fire)paintAt(ctx,flameCue(center,angle,false),origin,dt,1.3);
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
        if(hit&&fire)paintAt(ctx,flameCue(center,angle,true),target,age-contact,2);
        else if (hit && (physical || projectile || s.id === 'parry') && age >= contact && age < contact + 0.28)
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
