import { canEquipShield,WEAPON_BY_ID } from '../../../src/data/index.ts';

const names={single:'单手剑',sword:'双刃',spear:'长枪',staff:'长棍',fist:'拳套',bow:'弓'};
export function weaponBranch(id){
  if(id==='star_staff')return {key:'wand',name:'魔杖',forms:['fire','frost']};
  const def=WEAPON_BY_ID[id];
  if(!def)return;
  const key=canEquipShield(id)?'single':def.family;
  return {key,name:names[key],forms:key==='single'?['pursuit','starfall','base']:['base']};
}
