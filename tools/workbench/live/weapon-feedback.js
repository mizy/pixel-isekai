import { AudioEngine } from '../../../src/audio/index.ts';
import { drawSkin } from '../../../src/animation/index.ts';
import { swordLight } from './sword-fx.js';

export function weaponSound(ui,family){
  const select=ui.select('音效',['关闭','开启'],'weaponAudio');
  let engine,previous,clock=-1;
  const dispose=()=>{engine?.dispose();engine=undefined;previous=undefined;clock=-1};
  select.oninput=()=>{
    dispose();
    if(select.value==='1'){
      engine=AudioEngine({storage:()=>null,openAudio:()=>new AudioContext()});
      engine.unlock();
    }
  };
  return {dispose,update(clip,t,hit,playing){
    if(!engine)return;
    const time=t*(clip.dur+(clip.trait?.hold??0));
    const start=previous!==clip||clock>time;
    if(playing&&clip.motion&&!document.hidden){
      if(start&&time<clip.hitAt)engine.battle({kind:'swing',family,stage:Math.min(2,clip.stage),windup:clip.hitAt});
      const impact=clip.hitAt+(clip.flight??0);
      if(hit&&(start||clock<impact)&&time>=impact)
        engine.battle({kind:'contact',material:'body',massive:false,heavy:clip.last,critical:false});
    }
    previous=clip;clock=time;
  }};
}

function line(c,a,b,width,color){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
}
export function arrow(c,history,clip,t,angle,size,hit,fx){
  const start=history[16].tip;
  const elapsed=t*clip.dur-clip.hitAt;
  const flight=elapsed/clip.flight;
  if(flight<0||hit&&flight>=1)return;
  const unit=size*2.35/2.6;
  const dx=Math.cos(angle),dy=Math.sin(angle);
  const origin=start;
  const at=d=>({x:origin.x+dx*d*unit,y:origin.y+dy*d*unit});
  const hand=history[16].hand;
  const lead=((start.x-hand.x)*dx+(start.y-hand.y)*dy)/unit;
  const length=Math.min(1.65,flight)*Math.max(8,(hit&&clip.range?clip.range-26:112)-lead);
  c.save();
  if(!hit&&flight>1)c.globalAlpha=Math.max(0,1-(flight-1)*2);
  if(fx&&flight>=0){
    c.globalCompositeOperation='lighter';
    line(c,at(length-38),at(length),unit*(clip.last?4:2),clip.color+'88');
    if(clip.last)for(const k of [-1,1]){
      const p=at(length-52);
      line(c,{x:p.x-dy*unit*k*5,y:p.y+dx*unit*k*5},at(length-7),unit,clip.color);
    }
  }
  line(c,at(length-32),at(length),unit*1.6,'#fff6ce');
  for(const k of [-1,1]){
    const point=at(length-6);
    line(c,at(length),{x:point.x-dy*k*3*unit,y:point.y+dx*k*3*unit},1.5*unit,clip.color);
  }
  c.restore();
}
export function attackLight(c,clip,phase,live,history,size,front){
  if(!clip.kind)return swordLight(c,clip,phase,live,history,size,front);
  if(clip.kind==='bow')return;
  if(clip.kind==='sword'&&clip.stage===1){
    const blade=live.layers.find(l=>l.name==='far-blade');
    if(!blade)return;
    const len=(blade.part.tipLength??blade.part.pivotY)*blade.scaleY;
    live={...live,nearHand:live.farHand,tip:{x:blade.x+Math.sin(blade.rotation)*len,y:blade.y-Math.cos(blade.rotation)*len}};
  }
  if(!front&&clip.kind==='sword'&&clip.stage!==1){
    const far=live.layers.find(l=>l.name==='far-blade');
    if(far&&Math.abs(phase)<.55){
      const len=(far.part.tipLength??far.part.pivotY)*far.scaleY;
      c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.5*(1-Math.abs(phase)/.55);
      const path=history.filter(h=>h.far&&h.phase<phase&&h.phase>phase-.56);
      c.beginPath();
      for(const {far:p} of path)c.lineTo(p.x,p.y);
      c.lineWidth=size*3;c.strokeStyle=clip.color;c.stroke();
      c.lineWidth=size;c.strokeStyle='#fffade';c.stroke();
      line(c,far,{x:far.x+Math.sin(far.rotation)*len,y:far.y-Math.cos(far.rotation)*len},3*size,clip.color);
      c.restore();
    }
  }
  if(clip.kind==='fist'){
    if(front||Math.abs(phase)>.5)return;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.76*(1-Math.abs(phase)*2);
    for(let i=-1;i<=1;i++){
      const p=history[8].hand;
      line(c,{x:p.x,y:p.y+i*6*size},live.tip,(i===0?3:1)*size,clip.color);
    }
    c.restore();return;
  }
  const trail=history.filter(k=>k.phase!==0);
  swordLight(c,clip,phase,live,trail,size*(.68+.14*clip.tier+(clip.last?.22:0)),front);
}
export function afterimages(c,clip,phase,rigAt){
  if(!clip.tier||phase<-.44||phase>.38)return;
  const count=clip.tier===2&&clip.last?3:clip.tier;
  for(let i=count;i>0;i--){
    c.save();c.globalAlpha=(1-Math.abs(phase)/.45)*.21/i;
    c.globalCompositeOperation='lighter';
    drawSkin(c,rigAt(Math.max(-1,phase-i*.14)));
    c.restore();
  }
}
