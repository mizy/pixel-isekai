import { combatSlots,type ActiveSkillId } from '../skills/catalog';
import { armorStyle,type KitAction,type Kit } from './kit';
import { readOffhand,type Offhand,isHuntWeapon,isWeaponId,type WeaponId,type WeaponCopies,type WeaponFinds } from './weapons';

// The combat brush changes future casts only. Exploration has no dependency on equipment.
export const BRUSH_TONES=Object.freeze({
  neutral:Object.freeze({name:'均衡',level:1,barrier:0,stun:0}),
  shelter:Object.freeze({name:'护身',level:2,barrier:1.2,stun:-0.6}),
  bind:Object.freeze({name:'控场',level:4,barrier:-1.2,stun:0.6}),
});
export type BrushTone=keyof typeof BRUSH_TONES;
export const BRUSH_SKILLS=Object.freeze(Object.keys(BRUSH_TONES) as BrushTone[]);
export function brushAvailable(level:number,tone:BrushTone='neutral'){
  return level>=BRUSH_TONES[tone].level;
}
export function isBrushTone(id:unknown):id is BrushTone{
  return typeof id==='string'&&Object.hasOwn(BRUSH_TONES,id);
}
export function brushTiming(rank:number,tone:BrushTone='neutral'){
  const delta=BRUSH_TONES[tone];
  return {barrier:4+rank*.4+delta.barrier,stun:2.2+rank*.4+delta.stun};
}

export type Loadout=Readonly<{
  offhand?:Offhand;tone?:BrushTone;weapon:WeaponId;base?:true;serial?:number;armor?:number;ring?:number;skills:readonly ActiveSkillId[];
}>;
export type Loadouts=Readonly<Partial<Record<'A'|'B',Loadout>>>;
type Bag={kit?:Kit;copies?:WeaponCopies;finds?:WeaponFinds};
// Check membership on every change, including removal. A reused slot cannot rebind an old set.
export function readLoadouts(raw:unknown,owned:readonly WeaponId[],bag:Bag):Loadouts|undefined{
  if(!raw||typeof raw!=='object')return;
  const out:Partial<Record<'A'|'B',Loadout>>={};
  for(const key of ['A','B'] as const){
    const entry=(raw as Loadouts)[key];
    if(!entry||!Array.isArray(entry.skills))continue;
    const {weapon,serial,armor,ring,tone}=entry;
    if(tone!==undefined&&!isBrushTone(tone))continue;
    if(!isWeaponId(weapon)||!owned.includes(weapon))continue;
    if(entry.base!==undefined && (entry.base!==true || serial!==undefined))continue;
    if(serial!==undefined){
      if(weapon==='traveler_spear'?!bag.finds?.instances?.some(w=>w.serial===serial):
        !bag.copies?.items.some(w=>w.serial===serial&&w.id===weapon))continue;
    }else if(isHuntWeapon(weapon)&&entry.base!==true)continue;
    if(armor!==undefined&&!bag.kit?.items.some(i=>i.slot===armor&&armorStyle(i.style)))continue;
    if(ring!==undefined&&!bag.kit?.items.some(i=>i.slot===ring&&!armorStyle(i.style)))continue;
    const skills=combatSlots(entry.skills);
    if(skills.length!==entry.skills.length||skills.some((id,i)=>entry.skills[i]!==id))continue;
    out[key]=Object.freeze({...readOffhand(weapon,entry.offhand),...(tone&&{tone}),weapon,...(entry.base?{base:true as const}:{}),serial,armor,ring,skills:Object.freeze(skills)});
  }
  if(out.A||out.B)return Object.freeze(out);
}

export type KitView = Readonly<{reforge?:readonly import('./reforge').ReforgeOption[];tone?:BrushTone;loadouts?:Loadouts;bag:Kit; selected:number; gel:number; pending?:KitAction}>;
