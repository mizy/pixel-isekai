import type { SkinLayer } from './humanoid';

// Rotate linked segments around their authored pivots, including the short resident rigs.
export function bendArm(layers:SkinLayer[], arm:number, hand:number, upper:number, lower:number) {
  const shoulder=layers[arm], glove=layers[hand];
  const hd=shoulder.name.endsWith('Arm');
  const length=hd ? Math.hypot(glove.x-shoulder.x,glove.y-shoulder.y) :
    Math.hypot(glove.part.u-shoulder.part.u,glove.part.v-shoulder.part.v)*Math.abs(shoulder.scaleY);
  const forearm=(glove.part.height*(glove.name==='fist' ? .53 : hd ? .8 : 1)-glove.part.pivotY-(hd?0:3))*Math.abs(glove.scaleY);
  const elbow={x:shoulder.x-Math.sin(upper)*length,y:shoulder.y+Math.cos(upper)*length};
  const grip={x:elbow.x-Math.sin(lower)*forearm,y:elbow.y+Math.cos(lower)*forearm};
  layers[arm]={...shoulder,rotation:upper};
  layers[hand]={...glove,...elbow,rotation:lower};
  return {elbow,grip};
}
