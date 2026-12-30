import { TILE, VALLEY, type ValleyChoice } from '../../data';
import { drawText, paintFerryman } from '../../ui';
import type { EnvAssets } from '../../assets';
import { ferryVolumeSprite, paintFerryVolumeBody, paintFerryVolumeContact } from './valley-ferry-volume-art';

const center=(p:Readonly<{tx:number;tz:number}>)=>({x:(p.tx+.5)*TILE,y:(p.tz+.5)*TILE});
type Point=Readonly<{x:number;y:number}>;
function art(ctx:CanvasRenderingContext2D,x:number,y:number,color:string,w:number,h:number){
  ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);
}
// A worn, flat mural in the existing stone terrace. Only the chosen half
// regains coloured tesserae; the other is always the same faded stone.
// Everything is local to the dry inner court and below actors and labels.
const COURT_SLABS = [
  [-48,-22,18,12],[-28,-22,16,12],[12,-22,17,12],[31,-22,18,12],
  [-51,-8,21,11],[-28,-8,16,11],[12,-8,16,11],[30,-8,21,11],
  [-43,10,20,13],[-20,10,18,13],[2,10,18,13],[23,10,20,13],
  [-31,25,19,10],[-10,25,20,10],[12,25,19,10],
] as const;
const MURAL_FRAGMENTS = [
  [18,-18,4,3],[24,-18,5,3],[31,-15,4,3],[37,-12,5,3],
  [42,-8,3,4],[36,-4,5,3],[29,0,4,3],[21,2,5,3],
  [13,4,4,3],[9,8,5,3],
] as const;
const FADED_INLAY = ['#777c87','#92939a','#686e7c'] as const;
const LAMP_INLAY = ['#b68d63','#ddbd87','#947361'] as const;
const MEMORY_INLAY = ['#65949c','#94c8c6','#507d8b'] as const;
function paintFerryCourt(ctx:CanvasRenderingContext2D,x:number,y:number,choice:ValleyChoice|undefined){
  for(const [i,[dx,dy,w,h]] of COURT_SLABS.entries()){
    // Broken patches of pigment rubbed into the old pavement, not raised
    // stepping stones. Keep the original seams and worn texture visible.
    const pigment=i%3===1?'rgba(163,159,170,.20)':'rgba(151,152,168,.16)';
    art(ctx,x+dx+3,y+dy,pigment,w-7,2);
    art(ctx,x+dx,y+dy+2,pigment,w,h-5);
    art(ctx,x+dx+2,y+dy+h-3,pigment,w-6,3);
    if(i%3===0)art(ctx,x+dx+4,y+dy+5,'rgba(176,177,184,.22)',5,1);
  }
  for(const side of [-1,1] as const){
    const colors=side===-1&&choice==='lamp'?LAMP_INLAY:side===1&&choice==='memory'?MEMORY_INLAY:FADED_INLAY;
    for(const [i,[dx,dy,w,h]] of MURAL_FRAGMENTS.entries())
      art(ctx,x+(side===-1?-dx-w:dx),y+dy,colors[i%colors.length]!,w,h);
  }
}
// Two anchored dry-grass tufts on the existing open edge of the pigment court.
// They are ambient vegetation: low contrast, no marker, label or state.
const COURT_TUFTS = [[69,48,3,3],[75,47,11,7]] as const;
export function paintValleyCourtBreeze(ctx:CanvasRenderingContext2D,cam:Point,view:Point,time:number){
  for(const [i,[tx,tz,dx,dy]] of COURT_TUFTS.entries()){
    const x=tx*TILE+dx-cam.x,y=tz*TILE+dy-cam.y;
    if(x<-8||y<-8||x>view.x+8||y>view.y+8)continue;
    const sway=Math.round(Math.sin(time*2.6+i*1.8)*1.4);
    art(ctx,x-3,y,'rgba(52,77,59,.40)',7,1);
    art(ctx,x-1,y-4,'#667d5b',1,5);
    art(ctx,x-3+sway,y-6,'#81906a',1,3);
    art(ctx,x-2+sway,y-3,'#788763',1,3);
    art(ctx,x+2+sway,y-5,'#8b916e',1,3);
    art(ctx,x+1+sway,y-2,'#697c5f',1,2);
  }
}
const routeTexture=(env:EnvAssets|null|undefined,id:string)=>env?.props['valley-route-'+id]?.[0]?.img;
/** Existing real outcome only. The authored motif sits on the already dry
 * cobble approach at x67–68/z32–33, with no extra service or prompt. */
function paintOutcomeApproach(c:CanvasRenderingContext2D,cam:Point,view:Point,choice:ValleyChoice|undefined,env:EnvAssets|null|undefined){
 if(!choice)return;const img=routeTexture(env,choice==='lamp'?'lamp':'memory');if(!img)return;
 const x=67*TILE-cam.x,y=32*TILE-cam.y,w=2*TILE;if(x+w<0||y+w<0||x>view.x||y>view.y)return;
 c.save();c.imageSmoothingEnabled=false;c.globalAlpha=.88;c.drawImage(img,x,y,w,w);c.restore();
}
/** Sample the original lamp-glass texture. Its top/bottom remain anchored;
 * only a small vertical ripple changes the real flame pixels. */
function paintLampGlass(c:CanvasRenderingContext2D,env:EnvAssets|null|undefined,x:number,y:number,time:number,w=10,h=8){
 const img=routeTexture(env,'lamp-glass');if(!img||img.naturalWidth!==30||img.naturalHeight!==24)return false;
 const split=h*(4+Math.round(Math.sin(time*5.2)))/8;c.save();c.imageSmoothingEnabled=false;
 c.drawImage(img,0,0,30,12,x,y,w,split);c.drawImage(img,0,12,30,12,x,y+split,w,h-split);c.restore();return true;
}
/** Original blue cloth sampled in small strips; cloth edge follows a phase,
 * not a rectangle height or generated fake sparkle. */
function paintMemoryFlag(c:CanvasRenderingContext2D,env:EnvAssets|null|undefined,x:number,y:number,time:number){
 const img=routeTexture(env,'memory-cloth');if(!img||img.naturalWidth!==27||img.naturalHeight!==18)return false;
 c.save();c.imageSmoothingEnabled=false;
 for(let i=0;i<9;i+=3){const dy=Math.round(Math.sin(time*3+i*.42)*(i/8)*1.5);c.drawImage(img,i*3,0,9,18,x+i,y+dy,3,6);}
 c.restore();return true;
}
export function paintValleyStory(ctx:CanvasRenderingContext2D,cam:Point,view:Point,choice:ValleyChoice|undefined,time:number,bridgeRestored:boolean,env?:EnvAssets|null){
  const local=(p:Readonly<{tx:number;tz:number}>)=>{const v=center(p);return {x:v.x-cam.x,y:v.y-cam.y}};
  const visible=(p:Point,r=75)=>p.x>-r&&p.y>-r&&p.x<view.x+r&&p.y<view.y+r;
  const clue=local(VALLEY.clue),ferry=local(VALLEY.destination),lamp=local(VALLEY.lamp),memory=local(VALLEY.memory);
  ctx.save();
  paintOutcomeApproach(ctx,cam,view,choice,env);
  const heads=[VALLEY.bridgeWest,VALLEY.bridgeEast] as const;
  const distance=(point:(typeof heads)[number])=>{
    const h=local(point);return Math.hypot(h.x-view.x/2,h.y-view.y/2);
  };
  const labelHead=distance(heads[0])<=distance(heads[1])?heads[0]:heads[1];
  for(const [point,dir] of [[VALLEY.bridgeWest,1],[VALLEY.bridgeEast,-1]] as const){
    const head=local(point);
    if(!visible(head))continue;
    if(!bridgeRestored){
      // Broken wooden remnants and chalk only on the banks; there is no false
      // walkway painted over the colliding water.
      for(const k of [0,1,2])art(ctx,head.x+dir*(10+k*5)-2,head.y-2+(k%2)*5,'#c4b9a0',4,3);
      if(point===labelHead)drawText(ctx,'残线 · 补绘北桥',head.x,head.y-32,9,'#e3e9dc','center',700);
    }else{
      if(point===labelHead)drawText(ctx,'北桥 · 已补绘',head.x,head.y-32,9,'#d7f1e0','center',700);
    }
  }
  if(visible(clue)){
    const {x,y}=clue;
    art(ctx,x-8,y-3,'#283446',16,9);
    art(ctx,x-7,y-9,'#a8b5b6',14,12);
    art(ctx,x-4,y-6,'#e1e7d8',8,2);art(ctx,x-4,y-2,'#e1e7d8',5,1);
    drawText(ctx,'雨洗残稿',x,y-25,9,'#e4e9dd','center',700);
  }
  if(visible(ferry,110)){
    const {x,y}=ferry;
    paintFerryCourt(ctx,x,y,choice);
    paintFerryman(ctx,x,y);
    drawText(ctx,choice?'摆渡人':'！ 摆渡人',x,y-42,10,choice?'#dbefdf':'#f5d579','center',800);
  }
  if(visible(lamp)){
    const {x,y}=lamp,lit=choice==='lamp';
    const native=ferryVolumeSprite(env,lit?'lamp-lit':'lamp-faded');
    if(native)paintFerryVolumeContact(ctx,x,y,'lamp');
    if(lit){
      const cy=y-(native?20:16);
      const glow=ctx.createRadialGradient(x,cy,1,x,cy,39);
      glow.addColorStop(0,'rgba(255,203,105,.72)');glow.addColorStop(1,'rgba(255,203,105,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-40,y-56,80,80);
    }
    if(native){
      paintFerryVolumeBody(ctx,native,x,y);
      // Original source flame texture, restricted to the actual central
      // glass pane of the new native lantern. Never animate geometry.
      if(lit)paintLampGlass(ctx,env,Math.round(x)-1,Math.round(y)-21.33,time,2.33,3.33);
    }else{
    art(ctx,x-2,y-15,'#544d51',4,18);art(ctx,x-1,y-14,lit?'#b18b61':'#77808a',1,14);
    art(ctx,x-7,y+1,'#514858',14,4);art(ctx,x-5,y+1,'#85828a',10,1);
    art(ctx,x-7,y-27,lit?'#b47e4e':'#5d6876',14,12);
    art(ctx,x-5,y-25,lit?'#fff2b0':'#9ba5ac',10,8);
    art(ctx,x-1,y-25,lit?'#e6a65f':'#687582',2,8);
    // Only the restored lamp's existing glass gets a small living wick.
    // Keep the original halo, footprint, label and choice semantics fixed.
    if(lit)paintLampGlass(ctx,env,x-5,y-25,time); // no geometric animated fallback
    art(ctx,x-8,y-29,'#5b5364',16,3);art(ctx,x-5,y-31,'#787382',10,2);
    art(ctx,x-6,y-15,'#625965',12,2);
    }
    if(lit)drawText(ctx,'灯下休息',x,y-40,9,'#ffe4a0','center',700);
    else if(!choice)drawText(ctx,'灯的轮廓',x,y-40,9,'#aab7c2','center');
  }
  if(visible(memory)){
    const {x,y}=memory,restored=choice==='memory';
    const blue=restored?'#78cbd7':'#596875',hull=restored?'#b28b64':'#626979';
    const rim=restored?'#d3aa79':'#8b929a',keel=restored?'#6f594c':'#505968';
    const mast=restored?'#725c53':'#686f7b';
    const native=ferryVolumeSprite(env,restored?'boat-restored':'boat-faded');
    if(native){
      paintFerryVolumeContact(ctx,x,y,'boat');
      paintFerryVolumeBody(ctx,native,x,y);
    }else{
    art(ctx,x-17,y-5,keel,34,4);art(ctx,x-15,y-3,hull,30,6);
    art(ctx,x-12,y+3,keel,24,3);art(ctx,x-13,y-4,rim,26,2);
    art(ctx,x-10,y,rim,19,1);art(ctx,x-5,y+1,keel,2,2);
    art(ctx,x-9,y-23,mast,2,18);art(ctx,x+8,y-23,mast,2,18);
    }
    const flags=native?[[x-10.8,y-12.8],[x+10,y-12.8]]:[[x-7,y-23],[x+10,y-23]];
    const faded=native?ferryVolumeSprite(env,'flag-faded'):undefined;
    for(const [i,[fx,fy]] of flags.entries()){
      if(restored&&paintMemoryFlag(ctx,env,fx,fy,time+i*.55))continue;
      if(!restored&&faded){paintFerryVolumeBody(ctx,faded,fx,fy);continue;}
      // Historical static fallback only, never a geometric animation.
      art(ctx,fx,fy,blue,9,5);art(ctx,fx+1,fy+1,restored?'#c2e8e8':'#87929d',6,1);
    }
    if(restored){
      for(const [dx,dy] of [[-24,8],[-16,11],[10,13],[24,10],[-25,-9],[27,-7]]){
        art(ctx,x+dx,y+dy,'#4d755c',2,4);art(ctx,x+dx-1,y+dy-2,'#83e0dd',4,3);
      }
      drawText(ctx,'渡口记忆 · 已复色',x,y-37,9,'#b7f8f3','center',700);
    }else if(!choice)drawText(ctx,'褪色的渡船',x,y-37,9,'#aab7c2','center');
  }
  paintValleyCourtBreeze(ctx,cam,view,time);
  ctx.restore();
}

export function paintKnightApproach(ctx:CanvasRenderingContext2D,cam:Point,view:Point,
  layers?:readonly [HTMLImageElement,HTMLImageElement],time=0,lowDetail=false){
  const local=(p:typeof VALLEY.knight)=>{
    const origin=center(p);
    return {x:origin.x-cam.x,y:origin.y-cam.y};
  };
  const {x,y}=local(VALLEY.knightBanner);
  const ferry=local(VALLEY.destination);
  const labelFits=(x:number,y:number)=>x>=36&&x<=view.x-36&&y>=4&&y<=view.y-16;
  ctx.save();
  if(x>=-8&&x<=view.x+8&&y>=0&&y<=view.y+24){
    if(layers){
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(.25,.25);
      ctx.drawImage(layers[0],-27.5,-93);
      ctx.translate(17,-57.5);
      if(!lowDetail)ctx.rotate(Math.sin(time*2*Math.PI/2.4)*Math.PI/20);
      ctx.drawImage(layers[1],-5.3,-5.5);
      ctx.restore();
    }else{
    art(ctx,x-3,y-18,'#34405c',6,19);
    art(ctx,x-1,y-16,'#e2faff',2,16);
    art(ctx,x-8,y-18,'#edbc75',16,3);
    art(ctx,x-1,y-24,'#c87a68',3,6);
    }
  }
  if(labelFits(x,y-40))
    drawText(ctx,'断剑 · 挑战',x,y-40,10,'#ffe3ae','center',800);
  else if(labelFits(ferry.x+36,ferry.y+49))
    drawText(ctx,'东南 ↓ 挑战',ferry.x+36,ferry.y+49,9,'#ffe3ae','center',700);
  ctx.restore();
}
