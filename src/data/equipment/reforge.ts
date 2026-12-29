import { HUNT_LIMITS, HUNT_TUNES, type HuntRoll, type HuntTune } from './hunt';
import { SPEAR_ROLLS, forgeQuality, type ForgeTraits, type SpearRoll } from './weapons';

// The material price is paid by the existing inventory transaction, never by these queries.
export const REFORGE_COST=Object.freeze({coin:4,gel:1});
export type ReforgeAction=`reroll:${HuntTune}`;
export function isReforgeAction(action:string):action is ReforgeAction {
  return action.startsWith('reroll:') && Object.hasOwn(HUNT_LIMITS,action.slice(7));
}
export type ReforgeOption=Readonly<{
  action:ReforgeAction; key:HuntTune; label:string;
  value:number; low:number; high:number; step:number; scale:number; unit:string;
}>;
type Piece=Readonly<{style?:string; traits?:ForgeTraits; hunt?:HuntRoll; roll?:SpearRoll; locked?:true}>;

export function reforgeOptions(piece?:Piece):readonly ReforgeOption[] {
  if(!piece||piece.locked)return Object.freeze([]);
  const out:ReforgeOption[]=[];
  function add(key:HuntTune,label:string,value:number,low:number,high:number,step=1){
    const scale=!piece?.style?1:key==='critical'?30:key==='haste'?4:1;
    const unit=piece?.style?(key==='critical'?'/秒':''):key==='attack'?'':'%';
    if(value>0)out.push(Object.freeze({scale,unit,action:`reroll:${key}`,key,label,value,low,high,step}));
  }
  if(piece.hunt){
    for(const key of Object.keys(HUNT_LIMITS) as HuntTune[]){
      add(key,HUNT_TUNES[key],piece.hunt[key],HUNT_LIMITS[key][0],HUNT_LIMITS[key][1]);
    }
  }else if(piece.traits && forgeQuality(piece.traits)!=='传奇'){
    add('attack','攻击',piece.traits.attack,1,2);
    add('haste',piece.style?'火球':'攻速',piece.traits.haste,4,8,4);
    add('critical',piece.style?'回蓝':'暴击',piece.traits.critical,3,6,3);
  }else if(piece.roll && piece.roll!=='fang'){
    const mod=SPEAR_ROLLS.find(r=>r.id===piece.roll);
    if(mod?.attack)add('attack','锋锐',mod.attack,1,3);
    if(mod?.speed)add('haste','疾风',mod.speed,6,18,6);
  }
  return Object.freeze(out);
}

export function reforgeText(option:ReforgeOption,value=option.value) {
  return String(value/option.scale)+option.unit;
}

export function reforgeValue(option:ReforgeOption,sample:number) {
  if(!(sample>=0&&sample<1))throw new RangeError('Invalid reforge draw');
  const {low,high,step}=option;
  return low+step*Math.floor(sample*(1+(high-low)/step));
}
