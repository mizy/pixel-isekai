import {heavyForm} from '../../../art-source/animation/combat/heavy.mjs';
import { heavyPhase,heavyPower,weaponStage,heavyProfile } from '../../../src/data/index.ts';
import { chargedReach } from '../../../src/combat/index.ts';
import { templateClips } from './sword-templates.js';

// Freeze the selected windup without starting the hit clock, projectile or travel.
export function heavyStroke(def,branch,shield){
  const profile=heavyProfile(def.id,shield);
  const basic=heavyForm(def,branch,profile);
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
    const distance=step.distance*profile.step*(.85+.35*force);
    const pierce=branch==='bow';
    const wave=branch==='single'&&!shield;
    const shape=pierce||wave?chargedReach(pierce?'pierce':'wave',force,44*weaponStage(def,profile.stage).reach*def.reach):undefined;
    const flight=pierce?.155:step.flight/(1+.45*force);
    return {...step,heavy:true,power:force,name:profile.name,tier:force===1?2:1,last:true,
      pierce,wave,dot:shape?.dot,width:shape?.thrustWidth??0,reach:shape?.range??step.reach,
      radius:0,dur,duration:(dur+step.trait.hold)/def.speed,distance,flight,recoil:step.recoil*profile.push*(1+.6*force),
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
