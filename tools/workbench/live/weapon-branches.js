import { TEMPLATES, TEMPLATE_IDS, TEMPLATE_DEFAULTS } from '../../../art-source/weapons/swords/two-handed.mjs';
import { templates,formName } from './sword-templates.js';
import { canEquipShield,WEAPON_BY_ID } from '../../../src/data/index.ts';

const names={single:'单手剑',sword:'双刃',polearm:'长兵器',fist:'拳套',bow:'弓'};
export function weaponBranch(id){
  if(Object.hasOwn(TEMPLATE_DEFAULTS,id))return {key:'two-handed',name:'双手刀剑',
    forms:[TEMPLATE_IDS.heavy,TEMPLATE_IDS.wind],twoHanded:true,defaultForm:TEMPLATE_DEFAULTS[id]};
  if(id==='star_staff')return {key:'wand',name:'魔杖',forms:['neutral','fire','frost']};
  const def=WEAPON_BY_ID[id];
  if(!def)return;
  const key=canEquipShield(id)?'single':
    def.family==='spear'||def.family==='staff'?'polearm':def.family;
  return {key,name:names[key],forms:key==='single'?[...Object.keys(templates),'base']:['base']};
}

export const weaponFormName=id=>TEMPLATES[id]?.name??formName(id);
