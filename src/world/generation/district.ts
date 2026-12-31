import plans from './district.json';
import { createWorldSpace,type SpacePlan,type SpaceGate } from './spaces';

export function districtRoom(id:string){
  if(!Object.hasOwn(plans,id))return;
  const {plan,gates}=plans[id as keyof typeof plans];
  const space=createWorldSpace(plan as unknown as SpacePlan,gates as unknown as SpaceGate[]);
  const doors=plan.placed.flatMap(p=>'entry' in p&&p.entry?[Object.freeze({name:p.label,x:p.entry[0]*16+8,y:p.entry[1]*16+8})]:[]);
  return Object.freeze({...space,doors:Object.freeze(doors),label:'label' in plan?plan.label:'山麓街'});
}
