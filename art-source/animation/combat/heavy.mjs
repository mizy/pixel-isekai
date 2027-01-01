import {plantFeet} from './weapon-footwork.mjs';
import {weaponForm} from './weapon-moves.mjs';
export function heavyForm(def,branch,profile){
  const basic=weaponForm(def,branch,'base');
  const source=basic.steps[profile.stage];
  // A held attack starts from rest, never halfway through another combo.
  const keys=source.keys.slice();
  keys[0]=basic.steps[0].keys[0];
  keys[keys.length-1]=basic.steps.at(-1).keys.at(-1);
  const prepared={...source,turn:undefined,keys,footwork(phase,body){
    const brace=Math.min(1,(1+phase)*2.5,(1-phase)*2);
    plantFeet(body,branch,phase,{distance:0,offset:()=>({x:0}),start:0,end:0,land:0});
    if(branch!=='bow'){
      const coil=Math.min(1,-Math.min(0,phase)*2.8)*brace;
      body.stride+=.19*brace;
      body.x-=.21*coil;
      body.pitch+=coil*(branch==='fist'?.3:-.17);
      body.y+=.15*coil;
    }
    body.y=Math.max(body.y,brace*(branch==='bow'?.1:.29));
    if(branch==='single'&&phase<0)body.pitch=Math.max(body.pitch,-.22);
  }};
  basic.steps[profile.stage]=prepared;
  basic.track=branch+'/heavy/'+profile.stage;
  return basic;
}
