import { freezeData } from '../schemas/catalog';
import { canEquipShield, WEAPON_BY_ID, type WeaponId } from './weapons';

// One deliberate stroke. A stage selects the existing authored body and hit shape.
export const HEAVY_HOLD=.22;
const profiles=freezeData({
  single:{name:'踏步下劈',stage:2,seconds:.72,ready:-.42,damage:1.32,push:1.25,step:1.25},
  shield:{name:'护盾进斩',stage:2,seconds:.62,ready:-.46,damage:1.22,push:1.42,step:.72},
  sword:{name:'双刃交剪',stage:2,seconds:.55,ready:-.48,damage:1.25,push:.85,step:1.15},
  spear:{name:'沉身贯刺',stage:1,seconds:.74,ready:-.4,damage:1.86,push:1.6,step:1.45},
  staff:{name:'转腰横扫',stage:0,seconds:.78,ready:-.46,damage:1.95,push:2.5,step:.75},
  fist:{name:'沉身上勾',stage:2,seconds:.56,ready:-.39,damage:1.35,push:1.1,step:1.15},
  bow:{name:'满弦劲射',stage:2,seconds:.86,ready:-.08,damage:1.35,push:0,step:0},
});
export function heavyProfile(id:WeaponId,shield=false){
  return canEquipShield(id)?profiles[shield?'shield':'single']:profiles[WEAPON_BY_ID[id].family];
}
export type HeavyProfile=ReturnType<typeof heavyProfile>;
export function heavyPhase(profile:HeavyProfile,elapsed:number){
  const u=Math.min(1,Math.max(0,elapsed/profile.seconds));
  return -1+(1+profile.ready)*u*(2-u);
}
export function heavyPower(profile:HeavyProfile,elapsed:number){
  return elapsed<HEAVY_HOLD?0:Math.min(1,elapsed/profile.seconds);
}
