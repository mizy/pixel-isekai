import { airborneHeight,LAUNCH_TIME } from '../../../src/data/index.ts';
import { paintCreature } from '../../../src/animation/index.ts';
import { travel } from '../../../art-source/animation/combat/sword/advance.mjs';
function easeOut(u){return 1-(1-Math.max(0,Math.min(1,u)))**3}
export function target(c,part,age,test,skin,hit,t){
  const i=part.clip.kind?part.clip.reaction:part.clip.stage;
  const ms=[193,213,251,340][i];
  const launch=hit&&part.clip.kind==='fist'&&part.clip.last;
  const duration=launch?Math.max(1,part.clip.duration*1000*(1-part.clip.hitAt/(part.clip.dur+part.clip.trait.hold))):ms;
  const hurt=hit&&age>=0&&age<(test?duration:250);
  const delay=test?(part.release-part.contact)*.65:0;
  const u=hurt?Math.max(0,age-delay)/((test?duration:250)-delay):0;
  const force=test?Math.sin(Math.PI*Math.sqrt(u))**2:0;
  const push=test&&hit?part.distance+(part.clip.distance??travel[i])+(part.clip.recoil??travel[i+1]??20)*easeOut((age-delay)/ms):0;
  const x=hit?(part.clip.reach??74)+push:(test?201:136);
  c.save();c.translate(x,0);
  c.fillStyle='#070f20aa';c.beginPath();c.ellipse(0,0,21,3,0,0,Math.PI*2);c.fill();
  const lift=launch?airborneHeight({kind:skin.kind,launchT:LAUNCH_TIME*(1-u)}):i===1?13*force:0;
  c.translate(0,-lift);
  c.rotate([.22,-.11,.08,-.18][i]*force);
  c.scale(1,1+[0,.04,0,-.19][i]*force);
  paintCreature(c,skin,hurt?{clip:'hurt',dir:'left',frame:16*u}:
    {clip:'idle',dir:'left',frame:t/50%16},0,0,2.65,false,hurt&&age<38);
  c.restore();
}
export function contactFx(c,clip,tip,age){
  const i=clip.kind?clip.reaction:clip.stage;
  const f=age/(i===3?195:125);
  if(f<0||f>=1)return;
  c.save();c.translate(clip.kind?tip.x:Math.min(68,tip.x),tip.y);
  c.rotate([.65,-1.1,0,1.32][i]);c.globalCompositeOperation='lighter';
  if(clip.last){
    // Peripheral shock front with a clear center for the contact silhouette.
    const size=16+clip.tier*5;
    c.lineCap='round';
    for(let j=0;j<=clip.tier;j++){
      const u=Math.max(0,f-.09*j);
      if(!u)continue;
      c.globalAlpha=.75*(1-u)**2;
      c.lineWidth=(2-u)/(j+1);c.strokeStyle=j?clip.color:'#ffeec9';
      c.beginPath();c.ellipse(0,0,Math.sqrt(u)*size*.6,Math.sqrt(u)*size*1.5,0,-1.5,1.5);c.stroke();
    }
  }
  for(let n=0;n<(clip.kind?5+clip.tier*3+(clip.last?6:0):i===3?15:9);n++){
    c.save();c.rotate(Math.sin(7*n)*(i===2?.42:1.32)+(n%4===1?Math.PI:0));
    const x=Math.sqrt(f)*(14+n*1.7),r=(1-f)*(n%3?9:19);
    c.fillStyle=n%3?clip.color:'#fff4cc';c.globalAlpha=1-f;
    c.beginPath();c.moveTo(x-r*.6,0);c.lineTo(x,-r*.13);c.lineTo(x+r,0);c.lineTo(x,r*.13);c.fill();
    c.restore();
  }
  c.restore();
}
