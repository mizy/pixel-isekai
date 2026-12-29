import { combatSlots,type ActiveSkillId } from '../skills/catalog';
import { armorStyle,type KitAction,type Kit } from './kit';
import { isWeaponId,type WeaponId,type WeaponCopies,type WeaponFinds } from './weapons';
import { isHuntWeapon } from './hunt';

export type Loadout=Readonly<{
  weapon:WeaponId;serial?:number;armor?:number;ring?:number;skills:readonly ActiveSkillId[];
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
    const {weapon,serial,armor,ring}=entry;
    if(!isWeaponId(weapon)||!owned.includes(weapon))continue;
    if(serial!==undefined){
      if(weapon==='traveler_spear'?!bag.finds?.instances?.some(w=>w.serial===serial):
        !bag.copies?.items.some(w=>w.serial===serial&&w.id===weapon))continue;
    }else if(isHuntWeapon(weapon))continue;
    if(armor!==undefined&&!bag.kit?.items.some(i=>i.slot===armor&&armorStyle(i.style)))continue;
    if(ring!==undefined&&!bag.kit?.items.some(i=>i.slot===ring&&!armorStyle(i.style)))continue;
    const skills=combatSlots(entry.skills);
    if(skills.length!==entry.skills.length||skills.some((id,i)=>entry.skills[i]!==id))continue;
    out[key]=Object.freeze({weapon,serial,armor,ring,skills:Object.freeze(skills)});
  }
  if(out.A||out.B)return Object.freeze(out);
}

export type KitView = Readonly<{loadouts?:Loadouts;bag:Kit; selected:number; gel:number; pending?:KitAction}>;
