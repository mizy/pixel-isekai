import { socket } from './frame';
import { KIT_COST, KIT_STYLES, clothingName, armorStyle, forgeQuality, kitBonus, kitPiece, kitSwap,
  type KitAction, type KitView, type ForgeTraits } from '../../data';
import { cyan, dim, gold, white, type Paint } from '../inventory/paint';
import type { InventoryView, Rect } from '../inventory/view';

export const qualityColors=Object.freeze({普通:white,精良:'#90edb1',稀有:'#91caff',史诗:'#e9aaff',传奇:'#ffb44d'});
type Button={r:Rect;text:string;action:KitAction;disabled?:boolean};
type Hit=(r:Rect)=>boolean;
const cell=(i:number):Rect=>[12+i%3*56,151+Math.floor(i/3)*45,53,43];
const craft:Rect=Object.freeze([182,151,59,43] as const),weapon:Rect=Object.freeze([182,196,59,43] as const);
const confirm:Rect=Object.freeze([255,106,207,43] as const),cancel:Rect=Object.freeze([255,213,207,43] as const);
const normal:Rect=Object.freeze([255,106,101,44] as const);
const marked:Rect=Object.freeze([360,106,102,44] as const);
const recipe=(a:KitAction)=>KIT_STYLES.some(style=>a===style);
const actionRect=(i:number):Rect=>[255+(i%2)*105,165+Math.floor(i/2)*47,102,44];
const worn=(k:KitView)=>k.bag.armor===k.selected||k.bag.ring===k.selected;
const current=(k:KitView)=>k.bag.items.find(i=>i.slot===k.selected);
const visible=(k:KitView,v:InventoryView)=>k.bag.items.filter(i=>armorStyle(i.style)===(v.skillSel===1));
const name=(a:KitAction)=>a==='upgrade'?'强化':a==='salvage'?'分解':a==='polish'||a==='weapon'?'淬炼':'打造 '+(a==='wear'||a==='lock'?'':clothingName(a));
const price=(a:KitAction)=>a==='upgrade'?KIT_COST.upgrade+' 金 · 1 凝胶':a==='salvage'?'返还 1 凝胶，永久失去此件':
  a==='polish'||a==='weapon'?'消耗 1 印记 · 随机提升一项':KIT_COST.craft+' 金 · '+KIT_COST.gel+' 凝胶';
const tint=(t:ForgeTraits)=>qualityColors[forgeQuality(t)];
function buttons(k:KitView,v:InventoryView):Button[]{
  if(!k.selected)return KIT_STYLES.filter(style=>armorStyle(style)===(v.skillSel===1)).map((style,i)=>({action:style,r:actionRect(i),text:'铸 '+clothingName(style)}));
  if(k.selected===7)return [{action:'weapon',r:cancel,text:'淬炼武器 · 1 印记',
    disabled:!v.current?.traits||v.current.locked||forgeQuality(v.current.traits)==='传奇'}];
  const item=current(k);
  if(!item)return [];
  const on=worn(k);
  return [
    {action:'wear',r:[255,165,78,44],text:on?'卸下':'装备'},
    {action:'lock',r:[336,165,61,44],text:item.locked?'解锁':'锁定'},
    {action:'salvage',r:[400,165,62,44],text:'分解',disabled:item.locked||on},
    {action:'upgrade',r:actionRect(2),text:item.rank===2?'强化已满':'强化 · '+KIT_COST.upgrade+'金 1胶',disabled:item.rank===2},
    {action:'polish',r:actionRect(3),text:forgeQuality(item.traits)==='传奇'?'已达传奇':'淬炼 · 1印记',
      disabled:item.locked||forgeQuality(item.traits)==='传奇'},
  ];
}

export function kitClick(k:KitView,v:InventoryView,hit:Hit){
  const select=(slot:number)=>[{kind:'kitSelect' as const,slot}];
  if(hit(craft))return select(0);
  if(hit(weapon))return select(7);
  const list=visible(k,v);
  for(let i=0;i<list.length;i++)if(hit(cell(i)))return select(list[i].slot);
  if(k.pending&&recipe(k.pending)){
    if(hit(normal)||hit(marked)&&k.bag.marks>0)
      return [{kind:'kitWork' as const,action:k.pending,confirm:true,marked:hit(marked)}];
    return select(k.selected);
  }
  if(k.pending)return hit(confirm)?[{kind:'kitWork' as const,action:k.pending,confirm:true}]:select(k.selected);
  const b=buttons(k,v).find(b=>hit(b.r));
  return b&&!b.disabled?[{kind:'kitWork' as const,action:b.action,confirm:false}]:[];
}

export function drawKit(p:Paint,k:KitView,v:InventoryView){
  const {bag,selected,pending}=k;
  const total=kitBonus(bag);
  const list=visible(k,v);
  p.label('衣裤 '+bag.items.length+'/6',13,135,10,gold);
  p.label('凝胶 '+k.gel+'   印记 '+bag.marks,239,135,10,dim,'right');
  for(let i=0;i<6;i++){
    const rect=cell(i),[x,y]=rect;
    const item=list[i];
    socket(p,rect,item?.slot===selected,item?tint(item.traits):undefined);
    if(!item){
      const free=i-list.length<6-bag.items.length;
      if(free){
        p.fill(x+23,y+21,7,1,'#38506a');
        p.fill(x+26,y+18,1,7,'#38506a');
      }else p.label(v.skillSel===1?'裤子':'衣服',x+26,y+15,9,'#7085a1','center');
      continue;
    }
    const active=bag.armor===item.slot||bag.ring===item.slot;
    p.icon(armorStyle(item.style)?12:14,x+14,y+2,1.5,clothingName(item.style));
    p.label(clothingName(item.style)+'+'+item.rank,x+26,y+28,9,tint(item.traits),'center');
    if(active)p.label('✓',x+4,y+3,10,cyan);
    if(item.locked)p.label('锁',x+39,y+3,9,gold);
  }
  p.button(craft,'打造');
  p.button(weapon,'淬武');
  p.label('银鬃 '+total.silver+'/2  普攻 +2',13,244,10,total.silver===2?gold:dim);
  p.label('星火 '+total.ember+'/2  火球 +3',239,244,10,total.ember===2?gold:dim,'right');
  const item=current(k);
  if(pending){
    const who=item?clothingName(item.style)+' #'+selected:selected===7?v.current?.name:'';
    p.label(name(pending)+' '+(who??''),260,61,13,gold);
    p.label(price(pending),260,84,11,white);
    if(recipe(pending)){
      p.button(normal,'常规打造');
      p.button(marked,'加 1 印记',bag.marks>0);
      p.label('加印保底稀有 · 传奇 2.5%',260,165,11,cyan);
      p.label('野外首领掉落印记',260,185,10,dim);
    }else{
      p.button(confirm,'确认'+name(pending));
      p.label(pending==='salvage'?'强化和词条不会返还':'保存后生效',260,168,11,dim);
    }
    p.button(cancel,'返回');
    return;
  }
  if(selected===7){
    const w=v.current;
    p.label('首领印记 · 淬武',260,60,14,gold);
    p.label(w?.traits?w.name+' #'+w.serial+' · '+forgeQuality(w.traits):'先装备再铸铁剑或双刃',260,84,12,white);
    if(w?.traits)p.label('攻+'+w.traits.attack+'  速+'+w.traits.haste/100+'  暴+'+w.traits.critical+'%',260,105,11,tint(w.traits));
    p.label('击败野外首领获得印记',260,127,11,dim);
    p.label('每次提升一项，满值后升传奇',260,147,11,cyan);
    p.label(w?.locked?'请先解锁武器':'传奇铁剑第三击 +4，双刃第二击 +3',260,169,10,gold);
  }else if(!selected){
    p.label('随身锻造 · '+(v.skillSel===1?'衣服':'裤子'),260,59,13,gold);
    p.label('每件 '+KIT_COST.craft+' 金 + '+KIT_COST.gel+' 凝胶 · 随机五级',260,83,11,white);
    p.label('衣服加防御，裤子加普攻，同套激活',260,104,10,cyan);
    p.label('普10%  精50%  稀30%  史9%  传1%',260,124,10,dim);
    p.label('野外首领掉稀有以上衣裤与印记',260,143,10,dim);
  }else if(item){
    const stats=kitPiece(item),next=kitBonus(kitSwap(bag,item));
    const color=tint(item.traits);
    socket(p,[256,56,39,39],false,color);
    p.icon(armorStyle(item.style)?12:14,259,59,2,clothingName(item.style));
    p.label(clothingName(item.style)+' +'+item.rank,302,57,14,color);
    p.label(forgeQuality(item.traits)+' · '+(worn(k)?'已穿戴':'可穿戴'),458,60,10,color,'right');
    p.label('攻+'+stats.attack+'  防+'+stats.guard+'  火+'+stats.spell+'  蓝+'+(stats.mana/10)+'/秒',302,80,10,white);
    p.label((worn(k)?'卸下':'穿上')+'后',258,103,10,gold);
    p.label('衣裤加成 · 含套装',458,103,10,dim,'right');
    const stat=(x:number,y:number,title:string,a:number,b:number)=>{
      p.fill(x,y,101,19,'#192c44');
      p.label(title,x+4,y+3,10,dim);
      p.label(a+' → '+b,x+96,y+3,11,b>a?'#8dedb0':b<a?'#ff9b8d':white,'right');
    };
    stat(255,119,'普攻',total.attack,next.attack);
    stat(360,119,'防御',total.guard,next.guard);
    stat(255,141,'火球',total.spell,next.spell);
    stat(360,141,'回蓝',total.mana,next.mana);
  }else p.lines('空位 · 点打造选择套装，或击败野外首领。',74,4,12);
  for(const b of buttons(k,v))p.button(b.r,b.text,!b.disabled);
}
