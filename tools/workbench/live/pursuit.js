import { target,contactFx } from '../../art/one-hand/feedback.js';
import { creatureSkin,loadCreatureSheets } from '../../../src/assets/index.ts';
import { image } from './controls.js';

export async function sparringPartner(kind='goblin'){
  const sheets=await loadCreatureSheets('/assets/',path=>image(path),kind);
  return creatureSkin(sheets,kind);
}

// Rebuild stage and recoil from the selected segment, so seeking never adds movement.
export function pursuitFrame(ctx,clip,clips,t,angle,size,single,skin,hit,camera){
  const before=single?[]:clips.slice(0,clip.stage);
  const distance=before.reduce((n,c)=>n+c.distance,0);
  const length=single?clip.distance:clips.reduce((n,c)=>n+(c.distance??0),0);
  const dx=Math.cos(angle),dy=Math.sin(angle);
  const duel=size===2&&Math.abs(dy)<.001&&skin;
  const long=clip.kind==='spear'||clip.kind==='staff';
  const zoom=long?(size===1 ? .52 : duel?1.66:1.26):(size===1 ? .71 : duel?1.85:1.56);
  const scale=2.35*zoom/2.6;
  const middle=duel?(hit?length+clip.reach+20:201)/2:length/2;
  ctx.translate(-middle*scale*dx,size===1?-18:-64);
  ctx.translate(0,-middle*scale*dy);
  const offset=phase=>{
    const p=clip.offset(phase);
    return {x:(distance+p.x)*dx*scale,y:((distance+p.x)*dy+p.y)*scale};
  };
  const reach=(distance+clip.offset(clip.phase(t)).x)*scale;
  const ground={x:reach*dx,y:reach*dy};
  ctx.fillStyle='#060d1f70';
  ctx.beginPath();ctx.ellipse(ground.x,ground.y,19*scale,3*scale,0,0,Math.PI*2);ctx.fill();
  // Recover the authored millisecond clock regardless of equipment attack speed.
  const time=t*(clip.dur+clip.trait.hold)*1000/.86;
  const age=time-(clip.hitAt+(clip.flight??0))*1000/.86;
  if(camera&&hit&&size===2&&age>=0&&age<110){
    const kick=(clip.last?4:1.4)*(1+clip.tier*.27)*Math.cos(age*.14)*(1-age/110)**2;
    ctx.translate(-dx*kick,-dy*kick+(clip.reaction===3?kick:0));
  }
  if(duel){
    const previous=before.at(-1);
    const prior=age<0&&previous;
    const active=prior?previous:clip;
    const part={clip:active,distance:distance-(prior?active.distance:0),
      contact:0,release:active.trait.hold*1000/.86};
    const elapsed=prior?time+(active.dur-active.hitAt-(active.flight??0)+active.trait.hold)*1000/.86:age;
    ctx.save();ctx.scale(dx*scale,scale);
    target(ctx,part,elapsed,true,skin,hit,time+before.reduce((n,c)=>n+(c.dur+c.trait.hold)*1000/.86,0));
    ctx.restore();
  }
  return {offset,zoom,flash(rig){
    const tip=clip.flight?{x:rig.hand.x+dx*112*scale,y:rig.hand.y+dy*112*scale}:rig.tip;
    if(!hit||age<0||!tip)return;
    ctx.save();ctx.translate(tip.x,tip.y);ctx.rotate(angle);ctx.scale(scale,scale);
    contactFx(ctx,clip,{x:0,y:0},age);ctx.restore();
  }};
}
