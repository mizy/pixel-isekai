import { heavyPhase,heavyPower,heavyProfile } from '../../../src/data/index.ts';
import { templateClips } from './sword-templates.js';
import { weaponForm } from './weapon-moves.js';

// Freeze the selected windup without starting the hit clock, projectile or travel.
export function heavyStroke(def,branch,shield){
  const profile=heavyProfile(def.id,shield);
  const basic=weaponForm(def,branch,'base');
  const source=basic.steps[profile.stage];
  // A held attack starts from rest, never halfway through another combo.
  const keys=source.keys.slice();
  keys[0]=basic.steps[0].keys[0];
  keys[keys.length-1]=basic.steps.at(-1).keys.at(-1);
  const prepared={...source,keys,footwork(phase,body){
    const brace=Math.min(1,(1+phase)*2.5,(1-phase)*2);
    body.lift=body.rearLift=0;
    body.rearStride=-.13*brace;
    body.stride=(branch==='bow'?.28:phase<0?.44+.22*(1+phase):.66)*brace;
    body.y=Math.max(body.y,brace*(branch==='bow'?.06:.16));
    if(branch==='single'&&phase<0)body.pitch=Math.max(body.pitch,-.22);
  }};
  basic.steps[profile.stage]=prepared;
  const step=templateClips(basic,def.speed)[profile.stage];
  const power=elapsed=>heavyPower(profile,elapsed);
  function prepare(elapsed){
    const progress=Math.min(1,elapsed/profile.seconds);
    return {...step,charging:true,power:progress,phase:()=>heavyPhase(profile,elapsed)};
  }
  function release(elapsed){
    const force=power(elapsed);
    if(!force)return;
    const start=heavyPhase(profile,elapsed);
    const dur=step.dur+.1;
    const distance=step.distance*profile.step;
    const flight=step.flight/(1+.45*force);
    return {...step,heavy:true,power:force,name:profile.name,tier:force===1?2:1,last:true,
      dur,duration:(dur+step.trait.hold)/def.speed,distance,flight,recoil:step.recoil*profile.push,
      phase(t){
        const time=t*(dur+step.trait.hold);
        if(time<step.hitAt)return start*(1-time/step.hitAt);
        return Math.min(1,Math.max(0,(time-step.hitAt-step.trait.hold)/(dur-step.hitAt)));
      },
      offset(phase){
        const u=Math.max(0,Math.min(1,1-phase/start));
        return {x:distance*u*u*(3-2*u),y:0};
      }};
  }
  return {profile,prepare,release};
}
