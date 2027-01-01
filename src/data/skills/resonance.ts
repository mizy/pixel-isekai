import { freezeData } from '../schemas/catalog';

export const patterns = freezeData({
  relay: {name:'鸣弦雷链',short:'雷链',color:'#ffe669',tone:'ember',icon:26,mp:5,cooldown:3,windup:.14,
    desc:'锁敌或就近起跳，逐跳72px，最多4敌',coat:'引针衣',legs:'越隙裤',
    top:'首击感电，定身0.5秒',bottom:'跳距增至100',pair:'多跳两次，末击+6'},
  rime: {name:'裂晶葬',short:'裂晶',color:'#82efff',tone:'silver',icon:27,mp:7,cooldown:5,windup:.23,
    desc:'冻住主敌，碎片炸周围40范围，已定身加5',coat:'凝露衣',legs:'霰雨裤',
    top:'冻结延长0.6秒',bottom:'碎片半径增至60',pair:'碎片也冻结1秒'},
  spindle: {name:'穿梭回刃',short:'回刃',color:'#bfffb4',tone:'ember',icon:28,mp:5,cooldown:3.6,windup:.1,
    desc:'贯穿直线折返，回程追击同路敌人',coat:'棱镜衣',legs:'踏风裤',
    top:'回程追伤由3升至7',bottom:'穿透距离140增至186',pair:'回程牵回16'},
  well: {name:'坠星井',short:'星井',color:'#d39afa',tone:'silver',icon:29,mp:8,cooldown:6,windup:.39,
    desc:'身周78内陨击，向心牵引18',coat:'陨铁衣',legs:'沉砂裤',
    top:'中心36内重压+7',bottom:'牵引增至32',pair:'聚怪后定身0.8秒'},
  halo: {name:'日蚀界',short:'蚀界',color:'#ffbc61',tone:'ember',icon:30,mp:4,cooldown:3,windup:.19,
    desc:'只斩45至92的外环，击退12',coat:'烛芯衣',legs:'逐日裤',
    top:'外沿75以外+8',bottom:'内半径缩至26',pair:'逆转环流，向内拉12'},
  compass: {name:'四方钉',short:'方钉',color:'#f9a8ba',tone:'silver',icon:31,mp:6,cooldown:4,windup:.16,
    desc:'沿四方射钉，轴线两侧10内命中',coat:'横纹衣',legs:'纵纹裤',
    top:'横向钉击退22',bottom:'纵向钉定身1秒',pair:'交点双钉+12'},
  huntstar: {name:'残灯索命',short:'索命',color:'#fa7973',tone:'ember',icon:32,mp:6,cooldown:4.6,windup:.26,
    desc:'130内追索生命最低两敌，残血再斩',coat:'赤契衣',legs:'寻踪裤',
    top:'生命≤16追加9伤',bottom:'多追索一名敌人',pair:'首敌追伤线升至28'},
  mirror: {name:'双生焰',short:'双焰',color:'#ff935f',tone:'silver',icon:33,mp:7,cooldown:5.2,windup:.28,
    desc:'主敌和其镜像点同时爆破，重合增伤',coat:'映火衣',legs:'对影裤',
    top:'镜像火伤+6',bottom:'双焰半径32升至48',pair:'重合区另加10'},
  swarm: {name:'蜂巢惊鸣',short:'惊鸣',color:'#ffd977',tone:'ember',icon:34,mp:6,cooldown:4.8,windup:.2,
    desc:'炸最密集的敌群，每多一敌+2，至多+8',coat:'群蜂衣',legs:'蜜蜡裤',
    top:'每名邻敌再+1',bottom:'蜂群半径36升至52',pair:'三敌起群体定身1秒'},
  sundial: {name:'逆时针',short:'逆时',color:'#8cfadb',tone:'silver',icon:35,mp:5,cooldown:4.2,windup:.12,
    desc:'近身脉冲，敌人越近推得越远',coat:'定摆衣',legs:'拨针裤',
    top:'正在蓄力的敌人+10',bottom:'外圈50以外定身0.6秒',pair:'推力转伤害，最多12'},

});
export type Pattern = keyof typeof patterns;
export const patternIds = Object.freeze(Object.keys(patterns) as Pattern[]);
export function isPattern(id:string):id is Pattern { return Object.hasOwn(patterns,id); }
export function patternMap<T>(value:(id:Pattern)=>T){
  return Object.fromEntries(patternIds.map(id=>[id,value(id)])) as Record<Pattern,T>;
}
export type Weave = `${Pattern}-coat` | `${Pattern}-trousers`;
export const weaves = freezeData(Object.fromEntries(patternIds.flatMap(skill=>{
  const p=patterns[skill];
  return (['coat','trousers'] as const).map(slot=>{
    const id=`${skill}-${slot}`;
    return [id,{id,slot,skill,name:slot==='coat'?p.coat:p.legs,
      effect:slot==='coat'?p.top:p.bottom,tone:p.tone}];
  });
})) as Record<Weave,{id:Weave;slot:'coat'|'trousers';skill:Pattern;name:string;effect:string;tone:'silver'|'ember'}>);
export function isWeave(id:string):id is Weave { return Object.hasOwn(weaves,id); }
