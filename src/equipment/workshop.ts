import { reforgeOptions, reforgeValue, isReforgeAction, SPEAR_ROLLS, type WeaponFinds, type WeaponCopy, type SpearInstance, type KitItem, tuneHunt, MAX_REFINE, EMPTY_KIT, KIT_COST, KIT_SIZE, KIT_STYLES, forgeQuality, forgeTraits, kitSwap, polish,
  type Kit, type KitAction, type KitStyle, type WeaponCopies } from '../data';

export function emptySlot(kit:Kit){
  for(let slot=1;slot<=KIT_SIZE;slot++)if(!kit.items.some(i=>i.slot===slot))return slot;
  return 0;
}

// The top 960 of 2400 ordinary buckets retain their relative weights.
function markedTraits(draw:()=>number){
  const sample=draw();
  if(!(sample>=0&&sample<1))throw new RangeError('Invalid boss roll');
  return forgeTraits((1440.5+Math.floor(sample*960))/2400);
}

export function bossKit(bag:Kit=EMPTY_KIT,style:KitStyle,draw:()=>number){
  const slot=emptySlot(bag);
  const marks=Math.min(KIT_COST.markLimit,bag.marks+(slot?1:2));
  const item=slot?{slot,style,rank:0,traits:markedTraits(draw)}:undefined;
  return {bag:{...bag,marks,items:item?[...bag.items,item]:bag.items},item,gain:marks-bag.marks};
}

type Update={bag:Kit;copies?:WeaponCopies;finds?:WeaponFinds;select?:number};
type Source={kit?:Kit;copies?:WeaponCopies;finds?:WeaponFinds;sheathed?:boolean};

function target(source:Source,slot:number):KitItem|SpearInstance|WeaponCopy|undefined{
  const {kit,finds,copies,sheathed}=source;
  if(slot!==7)return kit?.items.find(item=>item.slot===slot);
  if(sheathed)return;
  return copies?.items.find(item=>item.serial===copies.selected) ??
    finds?.instances?.find(item=>item.serial===finds.selectedSerial);
}

export const reforgeChoices=(source:Source,slot:number)=>reforgeOptions(target(source,slot));

function reforge(source:Source,slot:number,action:KitAction,draw:()=>number):Update|string{
  const {kit:bag=EMPTY_KIT,copies,finds}=source;
  const item=target(source,slot);
  if(item?.locked)return '请先解锁装备';
  const option=reforgeOptions(item).find(o=>o.action===action);
  if(!item||!option)return '没有可重铸的词条';
  const {key}=option;
  const value=reforgeValue(option,draw());
  if('slot' in item){
    const traits={...item.traits,[key]:value};
    return {bag:{...bag,items:bag.items.map(i=>i===item?{...item,traits}:i)}};
  }
  if('roll' in item && finds?.instances){
    const info=SPEAR_ROLLS.find(r=>r.id!=='fang' && (key==='haste'?r.speed:r.attack)===value)!;
    return {bag,finds:{...finds,instances:finds.instances.map(i=>i===item?{...item,roll:info.id}:i)}};
  }
  if('id' in item && copies){
    const result=item.hunt?{...item,hunt:{...item.hunt,[key]:value}}:
      {...item,traits:{...item.traits!,[key]:value}};
    return {bag,copies:{...copies,items:copies.items.map(i=>i===item?result:i)}};
  }
  return '装备状态已变化';
}
export function work(source:Source,selected:number,action:KitAction,draw:()=>number,marked:boolean):Update|string {
  if(action==='reforge'||isReforgeAction(action))return reforge(source,selected,action,draw);
  const {kit:bag=EMPTY_KIT,copies}=source;
  const style=KIT_STYLES.find(s=>s===action);
  if(style){
    const slot=emptySlot(bag);
    if(!slot)return '衣裤已满 · 请分解备用件';
    if(marked&&!bag.marks)return '击败野外首领获得印记';
    const traits=marked?markedTraits(draw):forgeTraits(draw());
    return {bag:{...bag,marks:bag.marks-Number(marked),items:[...bag.items,{slot,style,rank:0,traits}]},select:slot};
  }
  if(action==='temper'||action==='attack'||action==='haste'||action==='critical'||action==='finisher'){
    const weapon=copies?.items.find(w=>w.serial===copies.selected);
    if(!copies||!weapon?.hunt)return '请先装备猎装';
    if(weapon.locked)return '请先解锁武器';
    if(action==='temper'&&weapon.rank>=MAX_REFINE)return '强化已满';
    if(action!=='temper'&&!bag.marks)return '首领印记不足';
    const hunt=action==='temper'?weapon.hunt:tuneHunt(weapon.hunt,action);
    if(!hunt)return '只能淬炼未满的已有词条';
    const result={...weapon,hunt,rank:weapon.rank+Number(action==='temper')};
    return {bag:{...bag,marks:bag.marks-Number(action!=='temper')},
      copies:{...copies,items:copies.items.map(w=>w===weapon?result:w)}};
  }
  if(action==='weapon'){
    const weapon=copies?.items.find(w=>w.serial===copies.selected);
    if(!weapon?.traits||!copies)return '请先装备再铸铁剑或双刃';
    if(weapon.locked)return '请先解锁武器';
    if(forgeQuality(weapon.traits)==='传奇')return '已达传奇';
    if(!bag.marks)return '击败野外首领获得印记';
    const traits=polish(weapon.traits,draw());
    return {bag:{...bag,marks:bag.marks-1},copies:{...copies,items:copies.items.map(w=>w===weapon?{...w,traits}:w)}};
  }
  const item=bag.items.find(i=>i.slot===selected);
  if(!item)return '请先选择衣裤';
  const replace=(changes:Partial<typeof item>)=>({bag:{...bag,items:bag.items.map(i=>i===item?{...i,...changes}:i)}});
  if(action==='wear')return {bag:kitSwap(bag,item)};
  if(action==='lock')return replace({locked:item.locked?undefined:true});
  if(action==='upgrade'){
    if(item.rank>=2)return '强化已满';
    return replace({rank:item.rank+1});
  }
  if(item.locked)return '请先解锁衣裤';
  if(action==='polish'){
    if(forgeQuality(item.traits)==='传奇')return '已达传奇';
    if(!bag.marks)return '击败野外首领获得印记';
    const update=replace({traits:polish(item.traits,draw())});
    update.bag.marks--;
    return update;
  }
  if(action!=='salvage'||bag.armor===selected||bag.ring===selected)return '请先卸下衣裤';
  return {bag:{...bag,items:bag.items.filter(i=>i!==item)},select:0};
}
