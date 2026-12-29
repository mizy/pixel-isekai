import type { Building } from '../../data';
import type { EnvAssets } from '../../assets';
import { farmRoadGroundJob } from './farm-road-life';
import type { DrawJob } from './townScenery';
import { FARMSTEAD_HOUSES } from './farmstead';
import { tileToWorld } from './tiles';

type Painter=(c:CanvasRenderingContext2D,x:number,y:number)=>void;
function dryingMat(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#625347';c.fillRect(x-10,y-5,20,10);
  c.fillStyle='#ae8b63';c.fillRect(x-9,y-5,18,9);
  for(let i=0;i<4;i++){
    c.fillStyle='#d8b982';c.fillRect(x-8+i*4,y-4,3,7);
    c.fillStyle='#a47d4d';c.fillRect(x-8+i*4,y-1,3,1);
  }
}
function husks(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#6a5040';c.fillRect(x-9,y-3,19,7);
  c.fillStyle='#b68f51';c.fillRect(x-8,y-4,16,6);
  for(const dx of [-7,-3,1,5]){
    c.fillStyle='#e4cb88';c.fillRect(x+dx,y-3,3,2);
    c.fillStyle='#907247';c.fillRect(x+dx,y,3,1);
  }
}
function cloth(c:CanvasRenderingContext2D,x:number,y:number){
  c.fillStyle='#6a5a4c';c.fillRect(x-8,y-4,16,8);
  c.fillStyle='#a9b094';c.fillRect(x-7,y-4,14,7);
  c.fillStyle='#d5d3ae';c.fillRect(x-6,y-3,12,2);
  c.fillStyle='#697e70';c.fillRect(x-1,y-2,2,5);
}
export function addFarmsteadScenery(jobs:DrawJob[],buildings:readonly Building[],env:EnvAssets|null=null):void{
  if(!FARMSTEAD_HOUSES.every(p=>buildings.some(b=>b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th)))return;
  const place=(tx:number,tz:number,id:string,draw:Painter)=>{
    const x=Math.round(tileToWorld(tx)),y=Math.round(tileToWorld(tz));
    const authored=farmRoadGroundJob(env,id,x,y);if(authored){jobs.push(authored);return;}
    jobs.push({x0:x-12,x1:x+12,y0:y-6,y1:y+6,y,radius:0,ground:true,draw:c=>draw(c,x,y)});
  };
  // Flat grain drying traces, never new pickup or invisible obstacles.
  place(209.7,143,'woven-grain-mat',dryingMat);place(213.1,143,'winnowing-basket',husks);
  place(226.7,143,'sage-drying-cloth',cloth);place(230.0,143,'rolled-grain-mat',dryingMat);
}
