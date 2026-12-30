import type { MonsterKind } from '../characters/actors';

type MonsterBase = Readonly<{
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  exp: number;
  aggroR: number;
  ink: number;
}>;

const bases = Object.freeze({
  thread_soldier: Object.freeze({name:'残线小卒',hp:32,dmg:9,speed:29,exp:20,aggroR:80,ink:2}),
  chroma_leech: Object.freeze({name:'猎色水蛭',hp:26,dmg:8,speed:34,exp:18,aggroR:82,ink:2}),
  broken_mask: Object.freeze({name:'破面幽灵',hp:23,dmg:7,speed:24,exp:20,aggroR:106,ink:2}),
  ink_moth: Object.freeze({name:'墨蛾',hp:16,dmg:6,speed:51,exp:14,aggroR:82,ink:1}),
  brush_imp: Object.freeze({name:'画笔小鬼',hp:20,dmg:8,speed:39,exp:16,aggroR:76,ink:1}),
  hourglass: Object.freeze({name:'沙漏怪',hp:25,dmg:8,speed:18,exp:17,aggroR:84,ink:2}),
  paper_crane: Object.freeze({name:'纸鹤',hp:16,dmg:6,speed:51,exp:14,aggroR:82,ink:1}),
  ruin_acolyte: Object.freeze({name:'遗迹石侍',hp:21,dmg:8,speed:24,exp:19,aggroR:110,ink:2}),
  cave_scorpion: Object.freeze({name:'洞穴蝎',hp:20,dmg:8,speed:39,exp:16,aggroR:76,ink:1}),
  joint_puppet: Object.freeze({name:'木偶',hp:26,dmg:8,speed:31,exp:18,aggroR:72,ink:2}),
  lantern_wisp: Object.freeze({name:'提灯幽灵',hp:21,dmg:8,speed:24,exp:19,aggroR:110,ink:2}),
  thorn_vine: Object.freeze({name:'荆棘藤兽',hp:25,dmg:8,speed:18,exp:17,aggroR:84,ink:2}),
  reed_serpent: Object.freeze({name:'芦苇水蛇',hp:20,dmg:8,speed:39,exp:16,aggroR:76,ink:1}),
  shell_beetle: Object.freeze({name:'甲壳虫',hp:30,dmg:9,speed:27,exp:20,aggroR:72,ink:2}),
  cave_bat: Object.freeze({name:'洞穴蝙蝠',hp:16,dmg:6,speed:51,exp:14,aggroR:82,ink:1}),
  bristle_boar: Object.freeze({name:'棘背野猪',hp:36,dmg:11,speed:34,exp:24,aggroR:88,ink:2}),
  spore_mushroom: Object.freeze({name:'菌帽行者',hp:22,dmg:7,speed:20,exp:14,aggroR:68,ink:1}),
  marsh_crab: Object.freeze({name:'沼泽蟹',hp:26,dmg:8,speed:31,exp:18,aggroR:72,ink:2}),
  forest_wolf: Object.freeze({ name: '森林灰狼', hp: 28, dmg: 10, speed: 47, exp: 22, aggroR: 96, ink: 2 }),
  slime: Object.freeze({ name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 }),
  goblin: Object.freeze({ name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 }),
  eraser: Object.freeze({ name: '擦除团', hp: 20, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 } as const),
  goblin_king: Object.freeze({ name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 }),
} as const satisfies Record<MonsterKind, MonsterBase>);

export function monsterBase<K extends MonsterKind>(kind: K): (typeof bases)[K] {
  return bases[kind];
}

// Impact begins on atlas column 9, after the two airborne frames.
// Remaining seconds at impact. The cast locks the target, a committed
// strike releases once at this boundary, then its landing pose finishes.
export const MONSTER_STRIKE = Object.freeze({ duration: .4, contact: .1, hurt: .24 });
export const WOLF_POUNCE = Object.freeze({
  kingCooldown: 1.95, windup: 0.8, animation: MONSTER_STRIKE.duration, landing: MONSTER_STRIKE.contact, reach: 58, radius: 14, recovery: 0.7, cooldown: 1.35,
});

// Shared physical radius and timing for overworld elite telegraphs.
export const ELITE_STRIKE = Object.freeze({ windup: 0.9, radius: 26, cooldown: 1.15, animation: MONSTER_STRIKE.duration });

// Durations are simulation seconds. Impact starts with column 9 of 6–9.
export const FIELD_BOSSES = Object.freeze({
  faceless_puppet:Object.freeze({name:'无脸画偶',kind:'goblin',hp:156,damage:15,reach:120,windup:.7,recovery:1.35}),
  chroma_devourer:Object.freeze({name:'吞色巨兽',kind:'goblin',hp:212,damage:19,reach:130,windup:1,recovery:1.5}),
  unfinished_self:Object.freeze({name:'未完成的自己',kind:'goblin',hp:228,damage:20,reach:132,windup:.8,recovery:1.3}),
  broken_thread_knight: Object.freeze({ name:'残线骑士', kind:'goblin', hp:184, damage:18, reach:108, windup:0.65, recovery:1.25 }),
  slime_king: Object.freeze({ kind:'slime', hp:84, damage:11, reach:30, windup:0.8, recovery:1.2 }),
  moon_water_demon: Object.freeze({ kind:'slime', hp:124, damage:13, reach:64, windup:0.9, recovery:1.5 }),
  stone_guardian: Object.freeze({ kind:'goblin', hp:148, damage:15, reach:48, windup:1, recovery:1.4 }),
});
const tide = Object.freeze({ inner:0, outer:18, label:'镜潮 · 侧闪' });
const crush = Object.freeze({ inner:0, outer:36, label:'震地 · 出圈' });
const ring = Object.freeze({ inner:18, outer:54, label:'震环 · 入心或远离' });
const core = Object.freeze({ inner:0, outer:30, label:'重砸 · 后撤' });
type RadialBoss=Exclude<keyof typeof FIELD_BOSSES,'broken_thread_knight'>;
export function fieldStrike(id: RadialBoss, lockDistance: number) {
  if (id === 'moon_water_demon') return tide;
  if (id === 'slime_king') return crush;
  return lockDistance < ring.inner ? core : ring;
}

type Lock = Readonly<{ bossPhase?:number;imitation?:'拳'|'棍'|'剑'|'弓'; x:number; y:number; targetX:number; targetY:number }>;

// Both warning and impact use the original lock. Overlapping reflections hit only once.
export function fieldZones(id:RadialBoss, m:Lock) {
  const dx=m.targetX-m.x, dy=m.targetY-m.y;
  const late=m.bossPhase===2;
  if(id==='faceless_puppet'){
    if(m.imitation==='棍')return [{x:m.x,y:m.y,inner:0,outer:50,label:'仿扫 · 后撤'}];
    if(m.imitation==='拳')return [{x:m.x,y:m.y,inner:0,outer:28,label:'仿拳 · 后撤'}];
    return [{x:m.targetX,y:m.targetY,inner:0,outer:17,label:m.imitation==='弓'?'仿箭 · 侧移':'临摹 · 离开落点'}];
  }
  if(id==='chroma_devourer')return [{x:m.x,y:m.y,inner:late?16:26,outer:late?84:60,label:'吞色 · 躲入空心'}];
  if(id==='unfinished_self'){
    const ranged=m.imitation==='弓';
    const copy={x:ranged?m.targetX:m.x,y:ranged?m.targetY:m.y,inner:0,outer:ranged?18:m.imitation==='棍'?52:m.imitation==='拳'?25:38,label:'临摹 · 远离'};
    return late?[copy,{x:ranged?m.x:m.targetX,y:ranged?m.y:m.targetY,inner:0,outer:20,label:'墨痕'}]:[copy];
  }
  const zone=fieldStrike(id,Math.hypot(dx,dy));
  if (id !== 'moon_water_demon') return [{...zone,x:m.x,y:m.y}];
  const first={...zone,x:m.targetX,y:m.targetY};
  return dx || dy ? [first,{...zone,x:m.x-dx,y:m.y-dy}] : [first];
}

// A straight thrust from a planted stance. Both renderers and combat use the
// same oriented rectangle. The east-bank trial keeps the entire blade on dry land.
export function knightThrust(m:Lock) {
  const dx=m.targetX-m.x,dy=m.targetY-m.y;
  return {shape:'lane',x:m.x,y:m.y,angle:dx||dy?Math.atan2(dy,dx):Math.PI/2,
    length:FIELD_BOSSES.broken_thread_knight.reach,radius:10} as const;
}

// The AI, danger cue and evasive policy share the same locked world coordinates.
export function eliteZone(m:Readonly<{name?:string;x:number;y:number;targetX:number;targetY:number;eliteWindup?:number}>){
  if(m.name==='残线守卫')return {x:m.targetX,y:m.targetY,radius:15,label:'残线 · 侧移',cooldown:1.15};
  if(m.name==='山贼头目')return {x:m.targetX,y:m.targetY,radius:17,
    label:(m.eliteWindup??0)>.48?'虚晃 · 跟随':'落刀 · 离开',cooldown:1.25};
  if(m.name==='森林巨哥布林')return {x:m.x,y:m.y,radius:34,label:'重砸 · 后撤',cooldown:1.85};
  return {x:m.x,y:m.y,radius:ELITE_STRIKE.radius,label:'蓄力重击 · 闪避',cooldown:ELITE_STRIKE.cooldown};
}
