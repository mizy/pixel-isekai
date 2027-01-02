import type { FramePose } from '../transitions/action';
import type { SkinLayer } from './humanoid';
import type { Point } from './pose';

// The HD idle has both boots on one vertical. Plant the rear foot, open the
// lead knee and rotate the shoulder line around the pelvis. The studio's
// authored steps already solve the legs against travelling foot targets.
export function dualStance(layers:SkinLayer[],p:FramePose,feet:Point,phase:number,side:boolean){
  const torso=layers.find(l=>l.name==='body');
  if(!torso||p.swordMotion||p.kick!==undefined||p.defense||p.dash)return;
  const blend=p.jump===undefined?1:Math.max(0,1-Math.min(p.jump,1-p.jump)/.25);
  if(blend<=0)return;
  const original=blend<1?layers.slice():undefined;
  const sign=p.dir==='left'?-1:1;
  const thighRoot=layers.find(l=>l.name==='near');
  const unit=thighRoot ? Math.abs(feet.y-thighRoot.y)/165 : Math.abs(torso.scaleY);
  const load=Math.sin(Math.PI*Math.min(1,phase+1));
  const push=Math.max(0,1-Math.abs(phase)*1.8)**2;
  const breath=p.strike===undefined?Math.sin((p.time??0)*3.8):0;
  const drop=unit*(24+7*load+6*push+2*breath);
  const lean=side?sign*(.15-.16*load+.08*push+.018*breath):0;
  const shift=side?sign*unit*(3-17*load+17*push):0;
  const hipY=feet.y-unit*165;
  for(const [i,l] of layers.entries()){
    if(l.name==='near'||l.name==='far'||l.name.endsWith('Boot'))continue;
    const x=l.x-feet.x,y=l.y-hipY;
    layers[i]={...l,x:feet.x+shift+x*Math.cos(lean)-y*Math.sin(lean),
      y:hipY+drop+x*Math.sin(lean)+y*Math.cos(lean),
      rotation:l.rotation+lean*(l.name==='head'?.32:l.name==='scarf'?-.65:1)};
  }
  for(const key of ['near','far']){
    const hip=layers.findIndex(l=>l.name===key),boot=layers.findIndex(l=>l.name===key+'Boot');
    if(hip<0)continue;
    const thigh=layers[hip],front=key==='near';
    const x=thigh.x+shift,y=thigh.y+drop;
    const dx=feet.x+sign*unit*(front?58+22*push:-65)-x;
    const dy=feet.y-y;
    if(boot<0){
      const turn=(front?-1:1)*.21;
      layers[hip]={...thigh,x,y,rotation:turn,scaleY:thigh.scaleY*dy/((feet.y-thigh.y)*Math.cos(turn))};
      continue;
    }
    const shin=layers[boot];
    const upper=77.5*unit,lower=87*unit;
    const knee=Math.acos(Math.max(-1,Math.min(1,(dx*dx+dy*dy-upper*upper-lower*lower)/(2*upper*lower))));
    const angle=-Math.atan2(dx,dy)-sign*Math.atan2(lower*Math.sin(knee),upper+lower*Math.cos(knee));
    const bend=angle+sign*knee;
    const kx=x-upper*Math.sin(angle),ky=y+upper*Math.cos(angle);
    const sole=lower*Math.cos(bend)+unit*Math.max(37*sign*Math.sin(bend),-16.5*sign*Math.sin(bend));
    layers[hip]={...thigh,x,y,rotation:angle};
    layers[boot]={...shin,x:kx,y:ky,rotation:bend,scaleY:shin.scaleY*(feet.y-ky)/sole};
  }
  if(original)for(const [i,l] of layers.entries()){
    const a=original[i];
    const w=blend*blend*(3-2*blend);
    layers[i]={...l,x:a.x+(l.x-a.x)*w,y:a.y+(l.y-a.y)*w,
      rotation:a.rotation+(l.rotation-a.rotation)*w,scaleY:a.scaleY+(l.scaleY-a.scaleY)*w};
  }
}
