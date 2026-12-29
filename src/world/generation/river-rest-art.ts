import type { Building } from '../../data';
import type { EnvAssets } from '../../assets';
import { riverLifeGroundJob } from './river-life-art';
import type { DrawJob } from './townScenery';
import { RIVER_LODGE } from './river-rest';
import { tileToWorld } from './tiles';

type Painter=(c:CanvasRenderingContext2D,x:number,y:number)=>void;
function reedMat(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#78634a';c.fillRect(x-12,y-6,24,12);
  c.fillStyle='#c1ac75';c.fillRect(x-11,y-5,22,10);
  for(let i=-10;i<=9;i+=3){c.fillStyle='#e2c894';c.fillRect(x+i,y-4,2,8);}
  c.fillStyle='#76634e';c.fillRect(x-11,y-2,22,1);c.fillRect(x-11,y+2,22,1);
}
function splitWood(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#69503a';c.fillRect(x-10,y-4,20,8);
  for(let i=0;i<3;i++){
    const u=x-9+i*6;c.fillStyle='#a57a4e';c.fillRect(u,y-3,5,6);
    c.fillStyle='#d4b67c';c.fillRect(u+1,y-2,2,4);
    c.fillStyle='#684a38';c.fillRect(u+2,y-1,1,2);
  }
}
function dryingFish(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#715d43';c.fillRect(x-11,y-5,22,10);
  c.fillStyle='#b79665';c.fillRect(x-10,y-4,20,8);
  for(let i=0;i<3;i++){
    const u=x-8+i*6;c.fillStyle='#607f89';c.fillRect(u,y-2,5,4);
    c.fillRect(u-1,y-3,1,6);c.fillStyle='#b7d4ce';c.fillRect(u+1,y-1,3,1);
    c.fillStyle='#394b50';c.fillRect(u+3,y,1,1);
  }
}
export function addRiverRestScenery(jobs:DrawJob[],buildings:readonly Building[],env:EnvAssets|null=null){
  const p=RIVER_LODGE;
  if(!buildings.some(b=>b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th))return;
  const place=(tx:number,tz:number,draw:Painter,id:string)=>{
    const x=Math.round(tileToWorld(tx)),y=Math.round(tileToWorld(tz));
    const art=riverLifeGroundJob(env,id,x,y);if(art){jobs.push(art);return;}
    jobs.push({x0:x-13,x1:x+13,y0:y-7,y1:y+7,y,radius:0,ground:true,draw:c=>draw(c,x,y)});
  };
  // Flat, noninteractive board/mat/wood details, fully on the work pads.
  place(149,310.5,reedMat,'river-reed-mat');place(149,311,dryingFish,'river-drying-fish');
  place(175,300.5,reedMat,'river-reed-mat');place(175.4,301,splitWood,'river-split-wood');
  place(170,294,splitWood,'river-split-wood');place(172,294,reedMat,'river-reed-mat');
}
