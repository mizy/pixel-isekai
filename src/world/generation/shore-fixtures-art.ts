// Tiny, grounded remnants on two real shoreline routes. These are decorative
// low objects, never new collision, a bridge span, a gate, or an interaction.
import { TILE,type Building } from '../../data';
import { T } from './tiles';
import type { DrawJob } from './townScenery';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const center=(t:number)=>t*TILE+TILE/2;
const grass=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER;
const dirt=(t:number)=>t===T.DIRT||t===T.DIRT_DARK;
const wet=(t:number)=>t===T.WATER||t===T.WATER_DEEP;
const free=(q:Input,x:number,z:number)=>!q.query.circleBlocked(center(x),center(z),6);

/** Originally open north lane: a tiny tie peg on the grass verge rather than
 * a fence across the road. Keep the base fixed; only the loose rope tip moves. */
export function lakeNorthTiePeg(input:Input,buildings:readonly Building[]):DrawJob|null{
 const tx=236,tz=67;
 if(!buildings.some(b=>b.kind==='house'&&b.tx===229&&b.tz===71&&b.tw===6&&b.th===5))return null;
 if(!grass(input.getG(tx,tz))||!dirt(input.getG(tx,tz+1))||!free(input,tx,tz)||!free(input,tx,tz+1))return null;
 const x=center(tx),y=center(tz);
 return {x0:x-5,x1:x+7,y0:y-5,y1:y+3,y,radius:0,ground:true,motion:'town',
  draw(c,t){
   c.save();
   c.fillStyle='rgba(36,45,34,.25)';c.fillRect(x-5,y,11,2);
   c.fillStyle='#5f513e';c.fillRect(x-2,y-4,3,5);
   c.fillStyle='#9a825c';c.fillRect(x-2,y-4,2,1);
   c.fillStyle='#816b4d';c.fillRect(x-2,y-2,3,1);
   c.fillStyle='#9a865d';c.fillRect(x,y-1,4,2);
   c.fillStyle='#b6a174';c.fillRect(x+3,y,2,1);
   const sway=Math.round(Math.sin(t*Math.PI/2));
   c.fillRect(x+5,y+sway,1,1);
   c.restore();
  }};
}

/** Two weathered, low cut ends of former wooden rails on the EXISTING five-
 * tile creek bridge. Each is inset into its own deck edge adjacent to real
 * blocked water; no continuous rail, bridge repair or new walkway. */
export function creekRailEndJobs(input:Input):readonly DrawJob[]{
 const out:DrawJob[]=[];
 for(const [tx,tz,edge] of [[121,70,-1],[125,71,1]] as const){
  if(input.getG(tx,tz)!==T.BRIDGE||!wet(input.getG(tx,tz+edge))||!free(input,tx,tz))continue;
  if(!input.query.circleBlocked(center(tx),center(tz+edge),6))continue;
  const x=center(tx),y=tz*TILE+(edge===-1?3:13);
  out.push({x0:x-4,x1:x+5,y0:y-2,y1:y+2,y,radius:0,ground:true,
   draw(c){
    c.save();
    c.fillStyle='rgba(48,42,34,.35)';c.fillRect(x-4,y,9,2);
    c.fillStyle='#6d5b43';c.fillRect(x-3,y-1,7,2);
    c.fillStyle='#897557';c.fillRect(x-2,y-2,4,1);
    c.fillStyle='#a48a63';c.fillRect(x-1,y-2,2,1);
    c.fillStyle='#59684d';c.fillRect(x+2,y,2,1);
    c.restore();
   }});
 }
 return out;
}
