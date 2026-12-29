import { journal as j } from '../inventory/journal';
import { socket } from './frame';
import { isReforgeAction, REFORGE_COST, reforgeText, BRUSH_TONES,type BrushTone,HUNT_CAPACITY,WEAPON_BY_ID, ACTIVE_SKILL_BY_ID, HUNT_TUNES, tuneHunt, type HuntTune, KIT_COST, KIT_STYLES, clothingName, armorStyle, forgeQuality, kitBonus, kitPiece, kitSwap,
  type KitAction, type KitView, type ForgeTraits } from '../../data';
import { teal, muted, accent, ink, type Paint } from '../inventory/paint';
import type { InventoryView, Rect } from '../inventory/view';

export const qualityColors=j.quality;
type Button={r:Rect;text:string;action:KitAction;disabled?:boolean};
type Hit=(r:Rect)=>boolean;
const cell=(i:number):Rect=>[12+i%3*56,110+Math.floor(i/3)*60,53,58];
const rollConfirm:Rect=Object.freeze([360,213,102,43] as const),rollCancel:Rect=Object.freeze([255,213,101,43] as const);
const extra:Rect=Object.freeze([255,160,207,44] as const);
const optionRect=(i:number):Rect=>[255+i%2*105,106+Math.floor(i/2)*50,102,44];
function drawReforge(p:Paint,k:KitView,who:string) {
  const opts=k.reforge??[],current=opts.find(o=>o.action===k.pending);
  p.label('重铸 · '+who,260,56,12,accent);
  p.label(REFORGE_COST.coin+' 金 + '+REFORGE_COST.gel+' 凝胶 · 只重掷一条',260,78,10,ink);
  if(current){
    const o=current;
    const left=reforgeText(o,o.low),right=reforgeText(o,o.high);
    const band=o.high-o.low===o.step?left+' 或 '+right:left+' ~ '+right;
    p.button(rollConfirm,'确认重铸');
    p.button(rollCancel,'返回');
    p.label(o.label+' '+reforgeText(o,o.value)+' → '+band,260,118,11,teal);
    p.label('可能不变或降低 · 品质与强化保留',260,148,10,j.loss);
    p.label('其他词条、编号与配装不变',260,172,10,muted);
  }else{
    opts.forEach((o,i)=>p.button(optionRect(i),o.label+' '+reforgeText(o,o.value)));
    p.button(cancel,'返回');
  }
}
const craft:Rect=Object.freeze([182,110,59,58] as const),weapon:Rect=Object.freeze([182,170,59,58] as const);
const confirm:Rect=Object.freeze([255,106,207,43] as const),cancel:Rect=Object.freeze([255,213,207,43] as const);
const normal:Rect=Object.freeze([255,106,101,44] as const);
const marked:Rect=Object.freeze([360,106,102,44] as const);
const recipe=(a:KitAction)=>KIT_STYLES.some(style=>a===style);
const actionRect=(i:number):Rect=>[255+(i%2)*105,165+Math.floor(i/2)*47,102,44];
const worn=(k:KitView)=>k.bag.armor===k.selected||k.bag.ring===k.selected;
const current=(k:KitView)=>k.bag.items.find(i=>i.slot===k.selected);
const visible=(k:KitView,v:InventoryView)=>k.bag.items.filter(i=>armorStyle(i.style)===(v.skillSel===1));
const tune=(a:KitAction):a is HuntTune=>Object.hasOwn(HUNT_TUNES,a);
const tones=Object.keys(BRUSH_TONES) as BrushTone[];
const toneRect=(i:number):Rect=>[255+70*i,52,67,44];
const sets={saveA:'保存 A',saveB:'保存 B',useA:'穿戴 A',useB:'穿戴 B'} as const;
const setAction=(a:KitAction):a is keyof typeof sets=>Object.hasOwn(sets,a);
const name=(a:KitAction)=>isReforgeAction(a)||a==='reforge'?'重铸':setAction(a)?sets[a]:tune(a)?'淬炼'+HUNT_TUNES[a]:a==='upgrade'||a==='temper'?'强化':a==='salvage'?'分解':a==='polish'||a==='weapon'?'淬炼':'打造 '+(a==='wear'||a==='lock'?'':clothingName(a));
const price=(a:KitAction)=>setAction(a)?(a.startsWith('save')?'覆盖本组 · 装备、三技能与画笔':'替换当前搭配 · 技能冷却保留'):tune(a)?'消耗 1 印记 · 其他词条不变':a==='upgrade'||a==='temper'?KIT_COST.upgrade+' 金 · 1 凝胶':a==='salvage'?'返还 1 凝胶，永久失去此件':
  a==='polish'||a==='weapon'?'消耗 1 印记 · 随机提升一项':KIT_COST.craft+' 金 · '+KIT_COST.gel+' 凝胶';
const tint=(t:ForgeTraits)=>qualityColors[forgeQuality(t)];
function buttons(k:KitView,v:InventoryView):Button[]{
  if(k.selected===8)return (['saveA','saveB','useA','useB'] as const).map((action,i)=>({
    action,r:actionRect(i),text:sets[action],disabled:i>=2&&!k.loadouts?.[i===2?'A':'B']}));
  if(!k.selected)return KIT_STYLES.filter(style=>armorStyle(style)===(v.skillSel===1)).map((style,i)=>({action:style,r:actionRect(i),text:'铸 '+clothingName(style)}));
  if(k.selected===7&&v.current?.hunt){
    const w=v.current,h=w.hunt!,rank=w.huntRank??0;
    return [{action:'temper',r:normal,text:rank>=2?'强化已满':'强化 +1',disabled:w.locked||rank>=2},
      {action:'reforge',r:marked,text:'重铸词条',disabled:!k.reforge?.length},
      ...(Object.keys(HUNT_TUNES) as HuntTune[]).map((key,i)=>{
        const next=tuneHunt(h,key);
        return {action:key,r:actionRect(i),text:HUNT_TUNES[key]+' '+(next?h[key]+' → '+next[key]:h[key]?'已满':'无'),
          disabled:!next||w.locked||!k.bag.marks};
      })];
  }
  if(k.selected===7)return [
    {action:'reforge',r:extra,text:'重铸词条',disabled:!k.reforge?.length},
    {action:'weapon',r:cancel,text:'淬炼武器 · 1 印记',
    disabled:!v.current?.traits||v.current.locked||forgeQuality(v.current.traits)==='传奇'}];
  const item=current(k);
  if(!item)return [];
  const on=worn(k);
  return [
    {action:'wear',r:[255,165,78,44],text:on?'卸下':'装备'},
    {action:'lock',r:[336,165,61,44],text:item.locked?'解锁':'锁定'},
    {action:'salvage',r:[400,165,62,44],text:'分解',disabled:item.locked||on},
    {action:'upgrade',r:actionRect(2),text:item.rank===2?'强化已满':'强化 · '+KIT_COST.upgrade+'金 1胶',disabled:item.rank===2},
    {action:'polish',r:actionRect(3),text:forgeQuality(item.traits)==='传奇'?'已达传奇':k.reforge?.length?'淬炼 / 重铸':'淬炼 · 1印记',
      disabled:item.locked||forgeQuality(item.traits)==='传奇'},
  ];
}

export function kitClick(k:KitView,v:InventoryView,hit:Hit){
  const select=(slot:number)=>[{kind:'kitSelect' as const,slot}];
  if(hit(craft))return select(0);
  if(k.selected===0&&!k.pending&&hit(actionRect(2)))return select(8);
  if(k.selected===0&&!k.pending&&hit(actionRect(3)))return select(9);
  if(hit(weapon))return select(7);
  const list=visible(k,v);
  for(let i=0;i<list.length;i++)if(hit(cell(i)))return select(list[i].slot);
  if(k.pending&&isReforgeAction(k.pending)){
    if(hit(rollConfirm))return [{kind:'kitWork' as const,action:k.pending,confirm:true}];
    if(hit(rollCancel))return [{kind:'kitWork' as const,action:'reforge' as const,confirm:false}];
    return select(k.selected);
  }
  if(k.pending==='reforge'){
    const choice=k.reforge?.find((_,i)=>hit(optionRect(i)));
    return choice?[{kind:'kitWork' as const,action:choice.action,confirm:false}]:select(k.selected);
  }
  if(k.pending==='polish'&&k.reforge?.length&&hit(extra)){
    return [{kind:'kitWork' as const,action:'reforge' as const,confirm:false}];
  }
  if(k.pending&&recipe(k.pending)){
    if(hit(normal)||hit(marked)&&k.bag.marks>0)
      return [{kind:'kitWork' as const,action:k.pending,confirm:true,marked:hit(marked)}];
    return select(k.selected);
  }
  if(k.pending)return hit(confirm)?[{kind:'kitWork' as const,action:k.pending,confirm:true}]:select(k.selected);
  if(k.selected===8){
    const tone=tones.find((_,i)=>hit(toneRect(i)));
    if(tone)return tone===(k.tone??'neutral')?[]:[{kind:'brushTone' as const,tone}];
  }
  const b=buttons(k,v).find(b=>hit(b.r));
  return b&&!b.disabled?[{kind:'kitWork' as const,action:b.action,confirm:false}]:[];
}

export function drawKit(p:Paint,k:KitView,v:InventoryView){
  const {bag,selected,pending}=k;
  const total=kitBonus(bag);
  const list=visible(k,v);
  p.label('衣裤 '+bag.items.length+'/6',13,94,10,accent);
  p.label('凝胶 '+k.gel+'   印记 '+bag.marks,239,94,10,muted,'right');
  for(let i=0;i<6;i++){
    const rect=cell(i),[x,y]=rect;
    const item=list[i];
    socket(p,rect,item?.slot===selected,item?tint(item.traits):undefined);
    if(!item){
      const free=i-list.length<6-bag.items.length;
      if(free){
        p.fill(x+23,y+28,7,1,muted);
        p.fill(x+26,y+25,1,7,muted);
      }else p.label(v.skillSel===1?'裤子':'衣服',x+26,y+23,9,muted,'center');
      continue;
    }
    const active=bag.armor===item.slot||bag.ring===item.slot;
    p.icon(armorStyle(item.style)?12:14,x+10,y+5,2,clothingName(item.style));
    p.label(clothingName(item.style)+'+'+item.rank,x+26,y+40,9,tint(item.traits),'center');
    if(active)p.label('✓',x+4,y+3,10,teal);
    if(item.locked)p.label('锁',x+39,y+3,9,accent);
  }
  p.button(craft,'打造');
  p.button(weapon,'养武');
  p.label('银鬃 '+total.silver+'/2  普攻 +2',13,244,10,total.silver===2?accent:muted);
  p.label('星火 '+total.ember+'/2  火球 +3',239,244,10,total.ember===2?accent:muted,'right');
  const item=current(k);
  if(pending){
    const who=item?clothingName(item.style)+' #'+selected:selected===7?v.current?.name:'';
    if(pending==='reforge'||isReforgeAction(pending)){
      const serial=selected===7?' #'+v.current?.serial:'';
      drawReforge(p,k,(who??'')+serial);
      return;
    }
    p.label(name(pending)+' '+(who??''),260,61,13,accent);
    p.label(price(pending),260,84,11,ink);
    if(recipe(pending)){
      p.button(normal,'常规打造');
      p.button(marked,'加 1 印记',bag.marks>0);
      p.label('加印保底稀有 · 传奇 2.5%',260,165,11,teal);
      p.label('野外首领掉落印记',260,185,10,muted);
    }else{
      p.button(confirm,'确认'+name(pending));
      if((pending==='useA'||pending==='useB')&&v.sheathed){
        const set=k.loadouts?.[pending==='useA'?'A':'B'];
        if(set)p.label('将重新装备 '+WEAPON_BY_ID[set.weapon].name+(set.serial?' #'+set.serial:''),260,165,11,teal);
      }else if(tune(pending)&&v.current?.hunt){
        const h=v.current.hunt;
        p.label(HUNT_TUNES[pending]+' '+h[pending]+' → '+tuneHunt(h,pending)?.[pending],260,168,11,teal);
      }else if(pending==='temper'||pending==='upgrade'){
        const rank=item?.rank??v.current?.huntRank??0;
        p.label('强化 +'+rank+' → +'+(rank+1)+' / 2',260,161,11,teal);
        const effect=pending==='temper'?'攻击 +1':item&&armorStyle(item.style)?'防御 +1 · 生命上限 +4':'攻击 +1 · 移速 +1% · 幸运 +1';
        p.label(effect,260,181,10,ink);
      }else if(pending==='polish'&&k.reforge?.length)p.button(extra,'改为重铸 · 选一条');
      else if(pending==='salvage'){
        const sets=(['A','B'] as const).filter(key=>{
          const plan=k.loadouts?.[key];return plan?.armor===selected||plan?.ring===selected;
        });
        p.label('强化和词条不会返还',260,161,11,muted);
        if(sets.length)p.label('同时移除配装 '+sets.join('、'),260,185,10,j.loss);
      }else p.label('保存后生效',260,168,11,muted);
    }
    p.button(cancel,'返回');
    return;
  }
  if(selected===9){
    p.label('猎装来源 · 先取得学徒短剑',260,60,12,accent);
    [
      '狼王 / 史莱姆王 / 残线骑士  ·  拳套',
      '石像守护者  ·  长棍',
      '月影水妖  ·  弓',
      '以上首胜、复战必掉  ·  精良至传奇',
      '一章其他野外精英  ·  20% 普通至传奇',
      '史莱姆掉凝胶  ·  哥布林掉耳朵',
      '衣裤每件 '+KIT_COST.craft+' 金 + '+KIT_COST.gel+' 凝胶',
      '猎装 '+HUNT_CAPACITY+' 格 + 1 首领专位',
      '满栏不替换  ·  先分解备用猎装再战',
      '点左侧打造返回',
    ].forEach((t,i)=>p.label(t,260,83+17*i,10,i<3?ink:i===7?teal:muted));
    return;
  }
  if(selected===8){
    const tone=k.tone??'neutral',delta=BRUSH_TONES[tone];
    tones.forEach((t,i)=>p.button(toneRect(i),(t===tone?'✓ ':'')+BRUSH_TONES[t].name));
    const signed=(n:number)=>(n>0?'+':'')+n+'s';
    p.label(tone==='neutral'?'画笔 · 标准屏障与定身':'画笔 · 屏障'+signed(delta.barrier)+'  定身'+signed(delta.stun),260,97,10,teal);
    for(const [i,id] of (['A','B'] as const).entries()){
      const plan=k.loadouts?.[id];
      p.label(id+' '+(plan?BRUSH_TONES[plan.tone??'neutral'].name+' '+WEAPON_BY_ID[plan.weapon].name+(plan.serial?' #'+plan.serial:'')+' · 衣'+(plan.armor??'–')+' 裤'+(plan.ring??'–'):'未保存或装备缺失'),260,110+27*i,10,ink);
      if(plan)p.label(plan.skills.map(k=>ACTIVE_SKILL_BY_ID[k].name).join(' / '),260,122+27*i,9,muted);
    }
  }else if(selected===7){
    const w=v.current;
    if(w?.hunt){
      p.label(w.name+' +'+(w.huntRank??0)+'  #'+w.serial,260,60,13,accent);
      p.label(w.locked?'请先解锁武器':'定向淬炼 · 每项 1 印记',260,85,11,teal);
      for(const b of buttons(k,v))p.button(b.r,b.text,!b.disabled);
      return;
    }
    p.label('武器养成',260,57,13,accent);
    if(w?.honor)p.label('铁砧强化 +'+w.honor.rank+'/2',458,59,10,muted,'right');
    p.label(w?.serial?w.name+' #'+w.serial:'先装备有编号的武器',260,80,12,ink);
    if(w?.traits){
      p.label(forgeQuality(w.traits)+' · 攻+'+w.traits.attack+'  速+'+w.traits.haste+'%  暴+'+w.traits.critical+'%',260,103,11,tint(w.traits));
      p.label(w.locked?'请先解锁武器':'淬炼随机提升一项，满值后升传奇',260,128,10,teal);
    }else{
      p.label('长枪可重铸锋锐或疾风的数值',260,104,10,muted);
      p.label(w?.locked?'请先解锁武器':'狼牙与基础款保留原属性',260,128,10,teal);
    }
  }else if(!selected){
    p.button(actionRect(2),'配装 A / B');
    p.button(actionRect(3),'掉落来源');
    p.label('随身锻造 · '+(v.skillSel===1?'衣服':'裤子'),260,59,13,accent);
    p.label('每件 '+KIT_COST.craft+' 金 + '+KIT_COST.gel+' 凝胶 · 随机五级',260,83,11,ink);
    p.label('衣加生命防御，裤加攻击、移速与幸运',260,104,10,teal);
    p.label('普10%  精50%  稀30%  史9%  传1%',260,124,10,muted);
    p.label('野外首领掉稀有以上衣裤与印记',260,143,10,muted);
  }else if(item){
    const stats=kitPiece(item),next=kitBonus(kitSwap(bag,item));
    const before=v.worn??total,after=v.swap??next;
    const color=tint(item.traits);
    socket(p,[256,56,39,39],false,color);
    p.icon(armorStyle(item.style)?12:14,259,59,2,clothingName(item.style));
    p.label(clothingName(item.style)+' +'+item.rank,302,57,14,color);
    p.label(forgeQuality(item.traits)+' · '+(worn(k)?'已穿戴':'可穿戴'),458,60,10,color,'right');
    p.label('攻+'+stats.attack+'  防+'+stats.guard+'  火+'+stats.spell+'  蓝+'+(stats.mana/10)+'/秒',302,80,10,ink);
    p.label((worn(k)?'卸下':'穿上')+'后',258,103,10,accent);
    const extra=armorStyle(item.style)?'生命上限 '+before.hp+' → '+after.hp:
      '移速 +'+(v.worn?.speed??total.luck)+'→+'+(v.swap?.speed??next.luck)+'%   幸运 '+before.luck+'→'+after.luck;
    p.label(extra,458,103,10,muted,'right');
    const stat=(x:number,y:number,title:string,a:number,b:number)=>{
      p.fill(x,y,101,19,j.wash);
      p.label(title,x+4,y+3,10,muted);
      p.label(a+' → '+b,x+96,y+3,11,b>a?j.gain:b<a?j.loss:ink,'right');
    };
    stat(255,119,'普攻',before.attack,after.attack);
    stat(360,119,'防御',before.guard,after.guard);
    stat(255,141,'火球',before.spell,after.spell);
    stat(360,141,'回蓝',before.mana,after.mana);
  }else p.lines('空位 · 点打造选择套装，或击败野外首领。',74,4,12);
  for(const b of buttons(k,v))p.button(b.r,b.text,!b.disabled);
}
