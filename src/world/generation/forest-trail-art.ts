import type { DrawJob } from './townScenery';
import type { EnvAssets } from '../../assets';
import { forestLifeGroundJob } from './forest-life-art';
import { tileToWorld } from './tiles';

type Painter = (c: CanvasRenderingContext2D, x: number, y: number) => void;

// All remnants are lying flat (no opaque collision-less walls or furniture).
function bedroll(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = '#392c35'; c.fillRect(x-11,y-6,24,14);
  c.fillStyle = '#856444'; c.fillRect(x-12,y-7,22,12);
  c.fillStyle = '#c5a16a'; c.fillRect(x-11,y-6,20,10);
  c.fillStyle = '#53767a'; c.fillRect(x-9,y-5,16,8);
  c.fillStyle = '#75a19a'; c.fillRect(x-8,y-5,14,2);
  c.fillStyle = '#e4ce99'; c.fillRect(x-7,y-4,2,7); c.fillRect(x+5,y-4,2,7);
  c.fillStyle = '#705842'; c.fillRect(x+8,y-6,4,11);
  c.fillStyle = '#aba17c'; c.fillRect(x+9,y-5,2,8);
}
function chart(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = '#5b4938'; c.fillRect(x-9,y-6,19,11);
  c.fillStyle = '#d4b67d'; c.fillRect(x-8,y-5,17,9);
  c.fillStyle = '#eed8a0'; c.fillRect(x-7,y-4,14,7);
  c.fillStyle = '#9b7e51'; c.fillRect(x-1,y-4,1,7);
  c.fillStyle = '#77918a'; c.fillRect(x-6,y-1,5,2); c.fillRect(x+1,y+1,4,1);
  c.fillStyle = '#a6503d'; c.fillRect(x+3,y-3,2,2);
  c.fillStyle = '#75503c'; c.fillRect(x-11,y-3,2,6);
}
function pouch(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = '#4a342d'; c.fillRect(x-7,y-4,14,8);
  c.fillStyle = '#a97948'; c.fillRect(x-6,y-3,11,6);
  c.fillStyle = '#d6ad75'; c.fillRect(x-5,y-3,8,2);
  c.fillStyle = '#5e4833'; c.fillRect(x+2,y-3,2,6);
  c.fillStyle = '#e0c391'; c.fillRect(x+4,y-1,3,1);
  c.fillStyle = '#785847'; c.fillRect(x-8,y+2,3,2);
}
function prints(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = '#624836';
  for (const [dx,dy] of [[-4,-6],[3,0],[-3,6]]) {
    c.fillRect(x+dx,y+dy,2,3);
    c.fillStyle = '#9b7950'; c.fillRect(x+dx,y+dy,2,1);
    c.fillStyle = '#624836';
  }
}
function trailMark(c: CanvasRenderingContext2D, x: number, y: number) {
  // Three pale chips set in the earth pointing down the footpath, not a HUD.
  c.fillStyle = '#705d43'; c.fillRect(x-8,y-3,16,7);
  c.fillStyle = '#b3a47b'; c.fillRect(x-6,y-3,4,2); c.fillRect(x+2,y-3,4,2);
  c.fillRect(x-2,y+1,4,2);
  c.fillStyle = '#dbcb99'; c.fillRect(x-6,y-3,3,1); c.fillRect(x+2,y-3,3,1); c.fillRect(x-2,y+1,3,1);
}
function oldArrow(c: CanvasRenderingContext2D, x: number, y: number) {
  // Discarded fletching resting on the dirt; no pickup or weapon.
  for (const dy of [-2,3]) {
    c.fillStyle = '#574237'; c.fillRect(x-8,y+dy,16,2);
    c.fillStyle = '#b58e57'; c.fillRect(x-6,y+dy,12,1);
    c.fillStyle = '#8baba5'; c.fillRect(x+6,y+dy-1,3,3);
    c.fillStyle = '#bf7751'; c.fillRect(x-8,y+dy-1,3,3);
  }
}

export function addForestTrailScenery(jobs: DrawJob[],env:EnvAssets|null=null): void {
  const place = (tx: number, tz: number, draw: Painter,id:string,alpha=1) => {
    const x = Math.round(tileToWorld(tx)), y = Math.round(tileToWorld(tz));
    const art=forestLifeGroundJob(env,id,x,y,alpha);if(art){jobs.push(art);return;}
    jobs.push({x0:x-16,x1:x+16,y0:y-8,y1:y+10,y,radius:0,ground:true,draw:c=>draw(c,x,y)});
  };
  place(259.5,163.8,trailMark,'trail-stones',.55);
  place(260.2,165.3,prints,'mud-footprints',.65);
  place(259.8,166.5,prints,'mud-footprints',.42);
  place(260.2,168.7,bedroll,'worn-leather-mat');
  place(258.2,167.15,chart,'weathered-map',.88);
  place(259.2,169.0,pouch,'flat-rag',.82);
  // Old hunter trail's existing elbow, away from the Wolf King encounter.
  place(288.25,180.1,oldArrow,'trail-stones',.61);
  place(289.1,180.7,pouch,'flat-rag',.72);
  place(292.05,182.2,prints,'mud-footprints',.32);
}
