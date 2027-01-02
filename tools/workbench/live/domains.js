import { effectSamples, skillPlayer } from './skills.js';
import { rooms } from './interiors.js';
import {
  ACTIVE_SKILLS,
  POIS,
  ST,
  WEAPONS,
  FIELD_BOSSES,
  hitProfile,
  attackPower,
  weaponStage,
  TILE,
} from '../../../src/data/index.ts';
import {planTownDialogue} from '../../../src/dialogue/index.ts';
import { routePlayer, pondPlayer } from './missions.js';
import { mainQuestView } from '../../../src/quests/index.ts';
import { loadEnvAssets } from '../../../src/assets/index.ts';
import { createWorld, drawPoiSprite, wildernessCampPoiArt } from '../../../src/world/index.ts';
import { label, surface, image } from './controls.js';

const mint = '#92f1cf',
  gold = '#ffc984';
const objects = {
  dungeon: '地牢',
  guild: '公会',
  smithy: '铁匠铺',
  house: '民居',
  tavern: '酒馆',
  tower: '星塔',
  herb_drying_shed: '晒药棚',
  wayside_freight_shed: '货棚',
  wayside_inn_blue: '驿站',
  anvil: '铁砧',
  barrel: '木桶',
  board: '告示牌',
  boulder: '岩石',
  bush: '灌木',
  crate: '木箱',
  fence: '围栏',
  fountain: '喷泉',
  grave: '墓碑',
  handcart: '手推车',
  lamp: '路灯',
  pillar: '石柱',
  portal: '传送门',
  sign: '路标',
  stall: '摊位',
  tree: '树木',
  well: '水井',
};
function questView(stage, done = false) {
  return mainQuestView({
    stage,
    hasSword: done,
    hasOutfit: done,
    hasFireball: done,
    coin: 0,
    kills: done ? 3 : 0,
    capturedCount: done ? 2 : 0,
    ink: 0,
    strongholdsLost: 0,
  });
}
export function domainRows(id, item, actors) {
  const add = (key, name, category, fields) => item(id, 'game-' + key, name, category, fields);
  switch (id) {
    case 'scene':
      return [...rooms(add).map(r=>({...r,cast:actors()})), ...__STUDIO_ENV__.map((path) => {
        const relative = path.replace(/^\/assets\/ai\/env\//,''),
          file = relative.split('/').at(-1), folder=relative.split('/').slice(-2)[0],
          key = file.split('.')[0],
          stem = key.replace(/_\d+$/, '');
        const name =
          (objects[stem] ?? stem) + (key === stem ? '' : ' ' + (Number(key.slice(stem.length + 1)) + 1));
        const legacy = ['buildings','props'].includes(folder);
        const group = {buildings:'建筑',props:'环境物件','morningstar-guild':'公会','morningstar-smithy':'铁匠铺',
          'star-tower':'魔法塔','moon-deer':'酒馆',modern:'现代房间'}[folder] ?? folder ?? '地表';
        return add(legacy ? key : path.slice(8).replaceAll('/','-'), name, group, {
          layers: [{ path, anchor: [270, 290, 245] }],
        });
      })];
    case 'map':
      return POIS.map((p) => add(p.id, p.name, p.area, { poi: p }));
    case 'quest':
      return [add('pond','月影池塘的名钉','支线任务',{side:'pond'}),
        add('traveler_forest','林缘旅人','第一章支线',{guide:'ranger'}),
        add('fishing_lake','湖边旧渔具','第一章支线',{guide:'lake_watcher'}),
        add('anchorPatrol','四锚巡守','第一章支线',{guide:'roland'}), ...Object.entries(ST).map(([key, stage]) =>
        add(key, questView(stage).title, '主线阶段', { stage }),
      )];
    case 'skill':
      return [
        ...ACTIVE_SKILLS.map((s) => add(s.id, s.name, '技能', { skill: s, cast: s.id==='fire' ? actors() : undefined })),
        ...effectSamples.map(([key,name,sample])=>item(id,'fx-'+key,name,'特效',{sample})),
      ];
    case 'balance':
      return WEAPONS.map((w) => add(w.id, w.name, '武器参数', { def: w }));
    case 'arena':
      return actors()
        .filter((r) => r.creature || r.cell === 0)
        .map((r) => add(r.value, r.name, '受击体 · ' + r.category, { target: r.value, kind: r.kind }));
    default:
      return [];
  }
}
function textLines(ctx, lines, y) {
  for (const line of lines.join('\n').split('\n')) {
    for (const part of line.match(/.{1,23}/gu) ?? []) {
      label(ctx, part, 270, y, 17);
      y += 26;
    }
  }
}
function mission(d, ui) {
  if (d.preview?.kind==='quest') return routePlayer(d,ui);
  if (d.side==='pond') return pondPlayer(ui);
  if(d.guide){
    const choices=d.guide==='ranger'?['尚未交谈','给药','指路','已休整']:
      d.guide==='lake_watcher'?['钓鱼前','钓鱼后']:['巡守中','可回报','已结清'];
    const step=ui.select('进度',choices);
    return {source:'游戏对话 · 只读预览',paint(ctx){
      const i=Number(step.value);
      const result=planTownDialogue(d.guide,{stage:ST.EPILOGUE,epilogue:true,
        captured:i?4:2,anchorPatrolRewarded:i===2,travelerUnopened:i===0,
        forestTraveler:[undefined,'helped','directed','rested'][i],lakeWatch:{fishing:i===1}});
      label(ctx,d.name,270,50,22,mint);
      textLines(ctx,d.guide==='lake_watcher'?result.lines.slice(1,3):result.lines.slice(-1),102);
    }};
  }
  let done = false;
  const button = ui.button('切换进度', () => {
    done = !done;
    button.textContent = done ? '恢复初始条件' : '切换进度';
  });
  return {
    source: '主线指引 · 游戏规则',
    paint(ctx) {
      const q = questView(d.stage, done);
      label(ctx, q.title, 270, 62, 24, mint);
      textLines(ctx, q.lines, 118);
      label(ctx, q.progress, 270, 302, 16, gold);
    },
  };
}
function timing({ skill: s }, ui) {
  const speed = ui.range('时间窗（秒）', 1, 12, Math.min(12, Math.max(1, Math.ceil(s.cooldown))));
  return {
    source: '施法时序 · 游戏参数',
    get duration() {
      return +speed.value;
    },
    paint(ctx, t) {
      label(ctx, s.name + '　·　消耗 ' + s.mp + ' MP', 270, 45, 21, s.color);
      const bands = [
        ['前摇', 0, s.windup],
        ['收招', s.windup, s.recover],
        ['冷却', 0, s.cooldown],
      ];
      bands.forEach(([name, start, len], i) => {
        const y = 83 + 42 * i;
        label(ctx, name + ' ' + len + 's', 68, y + 15, 14);
        ctx.fillStyle = '#344967';
        ctx.fillRect(124, y, 388, 17);
        ctx.fillStyle = [mint, gold, s.color][i];
        ctx.fillRect(
          124 + (388 * start) / this.duration,
          y,
          (388 * Math.max(0, Math.min(len, this.duration - start))) / this.duration,
          17,
        );
      });
      ctx.fillStyle = 'white';
      ctx.fillRect(124 + t * 388, 73, 2, 120);
      textLines(ctx, [s.desc, s.unlockHint ?? ''], 244);
    },
  };
}
function stats({ def: w }, ui) {
  const level = ui.range('等级', 1, 30, 1),
    rank = ui.range('剑术', 0, 5, 0);
  return {
    source: '武器基础参数 · 力量 0',
    paint(ctx) {
      label(
        ctx,
        'Lv.' +
          level.value +
          '　攻击力 ' +
          attackPower(+level.value, +rank.value, 0, w.atkBonus) +
          '　攻速 ×' +
          w.speed,
        270,
        54,
        21,
        mint,
      );
      for (let i = 0; i < 3; i++) {
        const s = weaponStage(w, i),
          y = 98 + i * 72;
        label(ctx, '第 ' + (i + 1) + ' 击', 65, y + 17, 16);
        ctx.fillStyle = '#36486c';
        ctx.fillRect(116, y, (320 * s.dur) / w.speed, 20);
        ctx.fillStyle = gold;
        ctx.fillRect(116 + (320 * s.hitAt) / w.speed, y - 4, 3, 28);
        label(
          ctx,
          (s.hitAt / w.speed).toFixed(2) + ' / ' + (s.dur / w.speed).toFixed(2) + ' s',
          440,
          y + 16,
          15,
        );
      }
      label(ctx, '命中时刻 / 动作时长', 270, 308, 15, gold);
    },
  };
}
async function mapWorld() {
  const [tiles, env, decor, lanes, guild, paving]=await Promise.all([
    image('/assets/ai/env/tileset.png'),
    loadEnvAssets('/assets/',{signal:new AbortController().signal,loadImage:path=>image(path),
      loadOptional:path=>image(path).catch(()=>null)}),
    ...['dawn-decor','lanes','guild','paving'].map(id=>image('/assets/web/'+id+'.webp')),
  ]);
  return {world:createWorld(tiles,env,{decor,lanes,guild,paving,roomArt:{}}),env};
}

export function mapPreview() {
  let pending;
  return async ({poi:p},ui)=>{
    pending ??= mapWorld().catch(e=>{pending=null;throw e});
    const {world,env}=await pending;
    const scale=ui.select('范围',['近景','远景']);
    const overlay=ui.select('图层',['实景','实景与碰撞','碰撞']);
    let previous,layer;
    return {
      source:p.area+' · 地表与布景',duration:8,
      paint(ctx,t){
        const k=scale.value==='0'?0.6:1.5;
        const width=540*k,height=340*k,left=p.tx*TILE+TILE/2-width/2,top=p.tz*TILE+TILE/2-height/2;
        if(overlay.value!=='2'){
          ctx.save();
          try {
            ctx.scale(1/k,1/k);
            world.drawStatic(ctx,left,top,width,height);
            world.drawMotion(ctx,left,top,t*8,false,width,height);
            const layers=world.scenery(ctx,left,top,0.7,[],width,height,t*8);
            const poi={y:height/2,draw:()=>drawPoiSprite(ctx,p.kind,width/2,height/2+8,false,t*8,wildernessCampPoiArt(env,p.id))};
            for(const l of [...layers,poi].sort((a,b)=>a.y-b.y))l.draw();
          } finally {ctx.restore()}
        }
        if(+overlay.value){
          if(previous!==k){
            previous=k;
            layer=surface(540,340);
            for(let y=0;y<340;y+=4)for(let x=0;x<540;x+=4){
              layer.fillStyle=world.circleBlocked(left+x*k,top+y*k,3)?'#be4f60':'#183a43';
              layer.fillRect(x,y,4,4);
            }
          }
          ctx.save();ctx.globalAlpha=overlay.value==='1'?0.42:1;ctx.drawImage(layer.canvas,0,0);ctx.restore();
        }
        ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.beginPath();ctx.arc(270,170,14,0,Math.PI*2);ctx.stroke();
        ctx.fillStyle='#081525dc';ctx.fillRect(0,306,540,34);
        label(ctx,p.name+' · '+p.verb+'　'+p.tx+', '+p.tz,270,329,16,gold);
      },
    };
  };
}
function profile({ target, kind }, ui) {
  const parts = hitProfile({
    kind: kind ?? target,
    fieldBoss: FIELD_BOSSES[target] ? target : undefined,
    wolfKing: target === 'wolf_king',
  });
  const h = ui.range('探测高度', 0, 50, 15),
    face = ui.select('投影', ['侧面', '正面']);
  return {
    source: '受击判定 · 剖面',
    paint(ctx) {
      ctx.fillStyle = '#667899';
      ctx.fillRect(30, 290, 480, 2);
      const touched = [];
      for (const part of parts) {
        const hit = Math.abs(+h.value - part.height) <= part.radius;
        if (hit) touched.push(part.part === 'head' ? '头部' : '身体');
        ctx.beginPath();
        ctx.arc(
          270 + 5 * (part[face.value === '0' ? 'forward' : 'side'] ?? 0),
          290 - 5 * part.height,
          5 * part.radius,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = hit ? '#ffcb8277' : '#8ef3cf44';
        ctx.fill();
        ctx.strokeStyle = hit ? gold : mint;
        ctx.stroke();
      }
      ctx.fillStyle = gold;
      ctx.fillRect(32, 290 - 5 * h.value, 476, 2);
      label(ctx, '高度 ' + h.value + '　·　' + ([...new Set(touched)].join(' / ') || '未相交'), 270, 323, 17);
    },
  };
}
export const domainPlayers = {
  map: mapPreview(),
  skill: (d,ui)=>skillPlayer(d,ui,timing),
  quest: mission,
  balance: stats,
  arena: profile,
};
