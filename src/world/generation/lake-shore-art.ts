import type { DrawJob } from './townScenery';
import { tileToWorld } from './tiles';
import type { Building } from '../../data';
import type { EnvAssets } from '../../assets';
import { lakeLifeGroundJob } from './lake-life-art';
import { LAKE_VILLAGE_EXTENSIONS } from './lake-village-extension';

// Low woven fishing nets laid flat, rope coils and drying fish suggest an
// inhabited shore without collision, a new market, or a new interaction.
function net(c:CanvasRenderingContext2D,x:number,y:number):void {
  c.fillStyle='rgba(28,30,43,.27)';c.fillRect(x-11,y-5,24,14);
  c.fillStyle='#615943';c.fillRect(x-12,y-6,23,12);
  c.fillStyle='#cfb88a';c.fillRect(x-11,y-5,21,10);
  c.strokeStyle='#8f7953';c.lineWidth=1;
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(x-11,y-4+i*3);c.lineTo(x+9,y-4+i*3);c.stroke();
  }
  for(let i=0;i<7;i++){
    c.beginPath();c.moveTo(x-10+i*3,y-5);c.lineTo(x-10+i*3,y+4);c.stroke();
  }
  c.fillStyle='#ead9aa';c.fillRect(x-12,y-6,24,1);c.fillRect(x-12,y+5,24,1);
  for(const dx of [-13,11]){c.fillStyle='#65553c';c.fillRect(x+dx,y-7,2,14);}
}
function coils(c:CanvasRenderingContext2D,x:number,y:number):void {
  c.fillStyle='rgba(28,30,43,.28)';c.fillRect(x-7,y-4,16,9);
  c.strokeStyle='#aa8653';c.lineWidth=2;c.strokeRect(x-7,y-4,10,8);c.strokeRect(x-4,y-2,4,4);
  c.strokeStyle='#e3ca86';c.lineWidth=1;c.beginPath();c.moveTo(x+2,y+3);c.lineTo(x+6,y+5);c.lineTo(x+11,y+4);c.stroke();
}
function fry(c:CanvasRenderingContext2D,x:number,y:number):void {
  // Shallow board with three drying fish; physically low, clear of the path.
  c.fillStyle='rgba(28,30,43,.25)';c.fillRect(x-10,y-5,22,11);
  c.fillStyle='#795537';c.fillRect(x-10,y-6,21,10);c.fillStyle='#b18a57';c.fillRect(x-9,y-5,19,8);
  for(let i=0;i<3;i++){
    const u=x-7+6*i;
    c.fillStyle='#567e8f';c.fillRect(u,y-3,4,5);c.fillRect(u-1,y-4,2,2);
    c.fillStyle='#d3d7bd';c.fillRect(u,y-2,3,2);c.fillStyle='#34475a';c.fillRect(u+1,y-3,1,1);
  }
}

export function addLakeShoreScenery(jobs: DrawJob[],env:EnvAssets|null=null): void {
  function groundJob(tx:number,tz:number,id:string,draw:(c:CanvasRenderingContext2D,x:number,y:number)=>void) {
    const x=tileToWorld(tx), y=tileToWorld(tz);
    const authored=lakeLifeGroundJob(env,id,x,y);if(authored){jobs.push(authored);return;}
    jobs.push({x0:x-16,x1:x+16,y0:y-9,y1:y+9,y,radius:0,draw:c=>draw(c,x,y)});
  }
  // Set back from the walking strip and fishing interaction, on the landward
  // edge. The sprites are ground-level, so characters visibly step over them.
  groundJob(204.0,69.7,'flat-fishing-net',net);
  groundJob(203.8,70.4,'rope-and-floats',coils);
  groundJob(205.4,70.0,'fish-drying-tray',fry);
}

export function addLakeVillageWorkScenery(jobs: DrawJob[], buildings: readonly Building[],env:EnvAssets|null=null): void {
  // If the transactional structure placement failed, do not create a fake workyard.
  if (!LAKE_VILLAGE_EXTENSIONS.every(p => buildings.some(b=>b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz)))return;
  const place = (tx:number,tz:number,id:string,draw:(c:CanvasRenderingContext2D,x:number,y:number)=>void) => {
    const x=tileToWorld(tx),y=tileToWorld(tz);
    const authored=lakeLifeGroundJob(env,id,x,y);if(authored){jobs.push(authored);return;}
    jobs.push({x0:x-16,x1:x+16,y0:y-9,y1:y+9,y,radius:0,ground:true,draw:c=>draw(c,x,y)});
  };
  // Off the through lane, flat nets and ropes suggest local fishing work.
  place(222.0,78.6,'flat-fishing-net',net);
  place(223.5,78.9,'rope-and-floats',coils);
  place(232.0,79.0,'fish-drying-tray',fry);
  place(233.3,78.8,'covered-fish-basket',net);
}
