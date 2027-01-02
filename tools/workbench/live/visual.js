import {wardrobePlayer} from './wardrobe.js';
import {hdPreview,portraitPlayer} from './resident-preview.js';
import { twoHandedPlayer } from './two-handed/factory.mjs';
import { airLight,chargeLight } from '../../../src/animation/index.ts';
import { shock } from './finishers.js';
import { breakLight } from './breakthrough.js';
import { heavyStroke } from './heavy.js';
import { wandPlayer } from './wand.js';
import { sparring as practiceTarget } from './sparring.js';
import { pursuitFrame,sparringPartner } from './pursuit.js';
import { weaponBranch } from './weapon-branches.js';
import { templateClips, templates, formName } from './sword-templates.js';
import { weaponForm } from '../../../art-source/animation/combat/weapon-moves.mjs';
import { weaponSound,attackLight,afterimages,arrow } from './weapon-feedback.js';
import { roomPlayer } from './interiors.js';
import { projectPlayer, heldArt } from './projects.js';
import { bowCandidate } from './bow-candidate.js';
import { sample } from 'mz-animate/core';
import { draw } from 'mz-animate/canvas';
import { resident, heroSheets, officialActor } from './actors.js';
import { drawSkin, sampleActorRig, sampleHeroAttack, paintBladeTrail } from '../../../src/animation/index.ts';
import { canEquipShield, weaponStage, WEAPON_BY_ID } from '../../../src/data/index.ts';
import { sigil, impact } from '../../../src/effects/index.ts';
import { image, data, surface, label, timeline } from './controls.js';

export async function loadRig(root, project = false) {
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
export function directions(ui, keys = views) {
  const pick = ui.select(
    '朝向',
    { '': '全部方向', ...Object.fromEntries(keys.map((v) => [v, names[views.indexOf(v)]])) },
    'direction',
  );
  pick.dataset.views = keys.join(',');
  return (ctx, paint, solo) => {
    if (solo) return paint(solo, 1);
    const all = pick.value ? [pick.value] : keys;
    const n = Math.ceil(all.length / 2);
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
          if (!rig) throw Error('缺少正面行走工程，请检查角色资料');
          if (!cells.has(dir)) cells.set(dir, rig.render(clip.id, t));
          ctx.scale((mirror ? -1 : 1) * size * 0.099, size * 0.099);
          ctx.drawImage(cells.get(dir), walk ? -352 : -576, walk ? -1041 : -1320);
        },
        solo,
      );
    },
  );
}
async function dress(ui, outfit) {
  const sheets = await heroSheets(outfit.cell === 1);
  const render = directions(ui);
  const clip = ui.select(
    '动作',
    {
      walk: '行走',
      idle: '待机',
      run: '奔跑',
      guard: '格挡',
      dodge: '闪避',
      kick: '踢击',
      cut: '铁剑三连击',
    },
    'clip',
  );

  const clothing = {
    coat: outfit.coat === 'base' ? undefined : outfit.coat,
    trousers: outfit.trousers === 'base' ? undefined : outfit.trousers,
  };
  const wardrobe=[outfit.coatArt??(clothing.coat&&clothing.coat+'-coat'),outfit.trousersArt??(clothing.trousers&&clothing.trousers+'-trousers')];
  await Promise.all(wardrobe.map(id=>id&&sheets.assembly.prepare(sheets.assembly.gear[id]??{})));
  const sword = WEAPON_BY_ID.iron_sword;
  const cuts = [0, 1, 2].map((i) => weaponStage(sword, i));
  return {
    get duration() {
      return (
        { idle: 1.6, run: 0.55, cut: cuts.reduce((n, c) => n + c.dur, 0) / sword.speed }[clip.value] ?? 0.86
      );
    },
    paint(ctx, t) {
      const action = clip.value;
      const pose = {
        dir: 'down',
        clothing, wardrobe,
        phase: 0,
        time: t * this.duration,
        stride: t,
        moving: action === 'walk' || action === 'run',
        sprint: action === 'run',
      };
      if (action === 'guard' || action === 'dodge') pose.defense = { kind: action, progress: t };
      if (action === 'kick') pose.kick = t;
      if (action === 'cut') {
        let elapsed = pose.time * sword.speed,
          stage = 0;
        while (stage < 2 && elapsed >= cuts[stage].dur) elapsed -= cuts[stage++].dur;
        Object.assign(
          pose,
          { weapon: sword.id, stage },
          sampleHeroAttack(elapsed, cuts[stage].hitAt, cuts[stage].dur),
        );
      }
      render(ctx, (dir, size) => {
        const aimAngle = ((2 - views.indexOf(dir)) * Math.PI) / 4;
        drawSkin(
          ctx,
          sampleActorRig(
            sheets,
            outfit.cell,
            { ...pose, aimAngle },
            { x: 0, y: 0 },
            (action === 'cut' ? 2.35 : 3.4) * size,
          ).live,
        );
      });
    },
  };
}
export async function sword(d, ui, fittedSheets) {
  const sheets = fittedSheets ?? (await heroSheets());
  const held = d.art ? await heldArt(d.art) : d.preview?.kind==='weapon' ? await heldArt(d.preview) : undefined;
  const weapon = d.id === 'weapon' ? (d.base ?? d.value) : (d.weapon ?? 'iron_sword'),
    def = WEAPON_BY_ID[weapon];
  if (!def) throw Error('基础武器未登记 '+weapon);
  const keepBowOverlay=!!held&&d.preview?.kind==='weapon'&&d.preview.config.preserveNativeBowOverlays===true;
  if(keepBowOverlay&&weapon!=='reed_shortbow')throw Error('当前弓视觉候选仅适配芦羽短弓');
  const weaponRig=(body,cell,pose,origin,scale)=>{const rig=sampleActorRig(body,cell,keepBowOverlay?{...pose,heldArt:undefined}:pose,origin,scale).live;return keepBowOverlay?bowCandidate(rig,held):rig;};
  const branch=weaponBranch(weapon);
  const available=d.value!=='strike' && branch.forms.length>1;
  const form=available?ui.select('攻击招式',Object.fromEntries(
    branch.forms.map(id=>[id,formName(id)])),'comboTemplate'):null;
  const factory=d.id==='weapon';
  const targets={goblin:'哥布林 · 中型',slime:'史莱姆 · 轻型',bristle_boar:'野猪 · 重型'};
  const partner=factory&&branch.key==='fist'?ui.select('对练目标',targets,'partner'):null;
  const skins=await Promise.all((partner?Object.keys(targets):factory?['goblin']:[]).map(sparringPartner));
  const sparring=()=>skins[partner?.selectedIndex??0];
  const sound=factory?weaponSound(ui,def.family):null;
  const camera=factory?ui.select('镜头',['轻震','固定'],'weaponCamera'):null;
  const result=factory?ui.select('判定',['命中','挥空'],'pursuitHit'):null;
  const slot = canEquipShield(weapon) ? ui.select('副手', ['空手','木盾'], 'offhand') : null;
  if(slot && d.offhand==='wood_shield') slot.value='1';
  const offhand=()=>slot?.value==='1'?'wood_shield':undefined;
  const cast = d.cast ?? [];
  const picker = cast.length ? ui.select('试用角色', ['主角', ...cast.map(a=>a.name)],'wielder') : null;
  const bodies = [sheets, ...await Promise.all(cast.map(async a=>{
    const {skins,assembly} = await resident(a.cell);
    return {skins,assembly};
  }))];
  const demo = d.value === 'strike';
  const render = directions(ui);
  const outcome = demo ? ui.select('判定', ['命中', '挥空', '中断']) : undefined;
  const trail = factory||def.family==='sword' ? ui.select('特效', ['开启', '关闭']) : undefined;
  const clips = (def.family === 'sword' ? ['横斩', '反挑', '蓄力下劈'] : ['第一击', '第二击', '第三击']).map(
    (name, stage) => {
      const { dur, hitAt } = weaponStage(def, stage);
      return { name, stage, id: 'cut' + stage, duration: dur / def.speed, dur, hitAt };
    },
  );
  if(slot && !demo) clips.push({id:'guard',name:'格挡',duration:1,dur:1});
  const original=clips.slice();
  const paths=new Map();
  const player = timeline(ui, clips, (ctx, clip, t, solo) => {
    const { stage, dur, hitAt } = clip;
    const hit=solo?!!clip.hit:result?.value!=='1';
    if(!clip.charging)sound?.update(clip,t,hit,!!solo||player.playing);
    const track = demo ? d.tracks[+outcome.value] : undefined;
    const event = track?.[Math.floor(t * track.length)];
    const attack = clip.motion ? {strike:clip.phase(t)} : clip.id==='guard' ? {defense:{kind:'guard',progress:t}} : event?.phase === 'clear' ? {} : sampleHeroAttack(t * dur, hitAt, dur);
    render(
      ctx,
      (dir, size) => {
        const pose = {
          dir: 'down',
          moving: false,
          stride: 0,
          phase: 0,
          time: clip.clock??t*dur,
          weapon, offhand:offhand(), heldArt:held,
          stage,heavyPower:clip.power,
          ...attack,
          aimAngle: clip.heading??((2 - views.indexOf(dir)) * Math.PI) / 4,
        };
        const single=!!player.single;
        const pursuit=clip.offset&&!solo?pursuitFrame(ctx,clip,clips,t,pose.aimAngle,size,single,sparring(),hit,camera?.value==='0',trail?.value==='0'):null;
        const zoom=pursuit?.zoom??size;
        const index = Number(picker?.value ?? 0);
        const rigAt = strike => {
          const turn=clip.turn?.(strike)??0;
          const view=turn?views[(views.indexOf(dir)-turn+8)%8]:dir;
          const frame=clip.motion?{...pose,strike,aimAngle:pose.aimAngle+turn*Math.PI/4,
            swordMotion:clip.motion(view,strike)}:pose;
          return weaponRig(bodies[index],cast[index-1]?.cell??0,frame,
            pursuit?.offset(strike)??{x:0,y:0},2.35*zoom);
        };
        const light=front=>{
          if(clip.breaker)breakLight(ctx,clip,attack.strike,pursuit?.offset(attack.strike)??{x:0,y:0},
            pose.aimAngle,zoom,front,hit);
          if(!clip.turn||stage!==1)attackLight(ctx,clip,attack.strike,live,history,zoom,front);
        };
        const live=rigAt(attack.strike);
        // Arena coordinates already include the current root displacement.
        const previousRoot=phase=>{
          const then=clip.offset(phase),now=clip.offset(attack.strike);
          const d=(then.x-now.x)*2.35/2.6;
          return {x:d*Math.cos(pose.aimAngle),y:d*Math.sin(pose.aimAngle)+(then.y-now.y)*2.35/2.6};
        };
        const historical=phase=>{
          if(!solo||!clip.offset)return rigAt(phase);
          const rig=rigAt(phase),{x,y}=previousRoot(phase);
          const shift=q=>({...q,x:q.x+x,y:q.y+y});
          return {...rig,layers:rig.layers.map(shift),echoes:rig.echoes.map(shift)};
        };
        if(clip.charging){
          drawSkin(ctx,live);
          if(trail.value==='0')chargeLight(ctx,live.tip??live.nearHand,zoom,clip.power,clip.color,clip.clock,clip.kind,pose.aimAngle);
          return;
        }
        const reverse=clip.kind==='sword'&&stage===1;
        let history;
        if((trail?.value==='0'||clip.flight) && clip.motion) {
          const key=[index,dir,size,stage,!!clip.heavy,pose.offhand,single,!!solo].join('/');
          if(!paths.has(key)){
            paths.set(key,Array.from({length:33},(_,i)=>{
              const phase=(i-16)/16*(i<16 ? -clip.trait.trailStart : clip.trait.trailEnd);
              const rig=rigAt(phase);
              const blade=clip.kind==='sword'&&rig.layers.find(l=>l.name==='far-blade');
              const len=blade&&(blade.part.tipLength??blade.part.pivotY)*blade.scaleY;
              const far=blade&&{x:blade.x+Math.sin(blade.rotation)*len,y:blade.y-Math.cos(blade.rotation)*len};
              return reverse?{phase,hand:rig.farHand,tip:far}:{phase,hand:rig.nearHand,tip:rig.tip,far};
            }));
          }
          history=paths.get(key);
          if(solo&&clip.offset&&!clip.flight){
            history=history.map(h=>{
              const {x,y}=previousRoot(h.phase);
              const shift=q=>({x:q.x+x,y:q.y+y});
              return {...h,tip:shift(h.tip),hand:shift(h.hand),far:h.far&&shift(h.far)};
            });
          }
          if(trail.value==='0'){
            afterimages(ctx,clip,attack.strike,historical);
            light(false);
          }
        } else if(trail?.value==='0') paintBladeTrail(ctx, live, '#ffd587');
        drawSkin(ctx, live);
        if(clip.shot&&!clip.shot.paint){
          const fired=rigAt(0);
          const path={16:{tip:fired.tip,hand:fired.nearHand}};
          clip.shot.paint=(pen,elapsed,fx)=>arrow(pen,path,clip,(elapsed+clip.hitAt)/clip.dur,pose.aimAngle,zoom,hit,fx);
        }else if(clip.flight&&!clip.shot)arrow(ctx,history,clip,t,pose.aimAngle,zoom,hit,trail.value==='0');
        if(history&&trail.value==='0'){
          shock(ctx,clip,t,pose.aimAngle,zoom*2.35/2.6,pursuit?.offset(attack.strike)??{x:0,y:0});
          light(true);
          pursuit?.flash(history[16]);
        }
        if (event?.flash && live.tip)
          impact(ctx, live.tip.x, live.tip.y, 28 * size, (event.tick - 11) / 6, '#ffb15a');
      },
      solo,
    );
  });
  player.drawBase = (ctx, dir, pose) => {
    const aimAngle = ((2 - views.indexOf(dir)) * Math.PI) / 4;
    const live=weaponRig(bodies[Number(picker?.value??0)], cast[Number(picker?.value??0)-1]?.cell??0, { dir: 'down', phase: 0, weapon, heldArt:held, offhand:offhand(), aimAngle, ...pose }, { x: 0, y: 0 }, 2.35);
    drawSkin(ctx,live);
    if(pose.airTarget&&trail?.value==='0'&&(branch.key==='single'||branch.key==='bow')){
      airLight(ctx,live.nearHand,{x:0,y:0},pose.jump,pose.aimAngle??aimAngle,pose.airTarget,branch.key==='bow',def.accent);
    }
  };
  const standard='当前游戏骨骼 · 实时渲染';
  player.source=keepBowOverlay?'原生弓动作 · 独立外观候选（仅工厂）':standard;
  player.dispose=()=>sound?.dispose();
  player.canGuard=!!slot;
  if(factory)player.heavy=()=>heavyStroke(def,branch.key,!!offhand());
  if(form||factory){
    const switchForm=()=>{
      paths.clear();
      const id=form?.value??'base';
      const chosen=factory?weaponForm(def,branch.key,id):templates[id];
      const chase=!!chosen?.steps[0].offset;
      if(result)result.parentElement.hidden=!chase;
      const next=chosen ? templateClips(chosen,def.speed,chase&&result?.value==='1') : original;
      if(factory)player.createTarget=()=>practiceTarget(sparring(),
        templateClips(chosen,def.speed),templateClips(chosen,def.speed,true),
        ()=>camera.value==='0',()=>trail.value==='0');
      if(factory&&slot)next.push({...original.at(-1),manual:true});
      player.setClips(next);
      player.source=keepBowOverlay?'原生弓动作 · 独立外观候选（仅工厂）':chosen ? '候选普攻 · 实时渲染' : standard;
      player.summary=chosen ? chosen.steps.map(s=>s.name).join(' → ')+
        (chase&&factory?' · 放大左或右查看对练':'')+' · 攻速 ×'+def.speed+(factory?' · 长按攻击蓄力，松手重击':'')+(factory?' · K 后按 J 跳击':'') : undefined;
    };
    form?.addEventListener('input',switchForm);
    result?.addEventListener('input',switchForm);
    if(form)form.value=d.id==='weapon'&&!d.offhand?branch.forms[0]:'base';
    switchForm();
  }
  return player;
}
async function scene(d, ui) {
  const layers = await Promise.all(
    d.layers.map(async (layer) => ({ ...layer, im: await image(layer.path.startsWith('/') ? layer.path : '/assets/ai/env/' + layer.path) })),
  );
  const select = ui.select('图层', d.builtin ? [d.name] : ['建筑', '灌木', '木桶', '木箱']);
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
export async function visual(d, ui, rows, outfit) {
  const base = '/source/' + d.run;
  if(d.preview?.kind==='wardrobe')return wardrobePlayer(ui,directions,d.preview);
  if(d.preview?.kind==='dialogue')return portraitPlayer(d,ui);
  if(d.preview?.kind==='hd')return hdPreview(d,ui,directions);
  if(d.preview?.kind==='portrait'&&/-(speak|think|surprise)$/.test(d.version))return portraitPlayer(d,ui);
  if (d.preview?.kind==='project') return projectPlayer(d,ui,loadRig,directions);
  if (['portrait','image'].includes(d.preview?.kind))
    return scene({...d,layers:[{path:d.preview.image,anchor:[270,298,265]}]},ui);
  if (d.id === 'actor' && d.builtin && d.value !== 'hero-sword')
    return officialActor(
      d,
      ui,
      (eight) => directions(ui, eight ? views : ['down', 'right', 'up', 'left']),
      views,
    );
  if (d.outfit && !d.outfit.available)
    return {
      source: '暂未实装',
      paint(ctx) {
        label(ctx, d.outfit.name + ' · 暂无实装资源', 270, 168);
      },
    };
  if (d.room) return roomPlayer(d,ui,rows);
  if (d.id === 'scene') return scene(d, ui);
  if (d.id === 'dress') return dress(ui, outfit);
  if (d.id === 'weapon' && d.twoHanded) return twoHandedPlayer(d, ui, directions);
  if(d.id==='weapon'&&d.value==='star_staff')return wandPlayer(d,ui,directions(ui));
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
  if (d.rig) return officialActor(
    { ...d, creature: true }, ui, (eight) => directions(ui, eight ? views : ['down', 'right', 'up', 'left']), views,
  );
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
