import { connectedTiles } from '../navigation/reachability';
import { TILE, POIS, PLACES, STRONGHOLDS } from '../../data';
import { NS, T, hash2, tileToWorld } from './tiles';
import type { spawns } from './spawns';
import active from './chapter-one.json';

const kinds = ['river','ridge','grove','road','lane','meadow','garden','reclaim'] as const;
type Feature = Readonly<{
  id: string;
  kind: typeof kinds[number];
  radius: number;
  path: readonly (readonly [number,number])[];
}>;
export type MapPlan = Readonly<{
  schema: 1;
  region: 'morningstar';
  seed: number;
  name: string;
  features: readonly Feature[];
}>;

export function readMapPlan(input: unknown): MapPlan {
  const p = input as MapPlan;
  if (p?.schema !== 1 || p.region !== 'morningstar' || typeof p.name !== 'string' ||
      !p.name.trim() || p.name.length > 60 || !Number.isSafeInteger(p.seed) ||
      !Array.isArray(p.features) || p.features.length > 256) throw Error('地图配方头无效');
  const seen = new Set<string>();
  let cost=0;
  const features = p.features.map((f:Feature) => {
    if (typeof f?.id !== 'string' || !/^[a-z][a-z0-9-]{0,47}$/.test(f.id) || seen.has(f.id) ||
        !kinds.includes(f.kind) || !Number.isFinite(f.radius) || f.radius<0 || f.radius>40 ||
        (['river','ridge'].includes(f.kind) && f.radius<.75) ||
        !Array.isArray(f.path) || !f.path.length || f.path.length>128) throw Error('地图操作无效 '+f?.id);
    seen.add(f.id);
    const path=f.path.map((point:readonly [number,number],i:number)=>{
      if(!Array.isArray(point)||point.length!==2||!point.every(n=>Number.isInteger(n)&&n>=4&&n<NS-4))
        throw Error(f.id+' 坐标越界');
      const [x,z]=f.path[Math.max(0,i-1)]!;
      cost+=(Math.abs(point[0]-x)+2*f.radius+5)*(Math.abs(point[1]-z)+2*f.radius+5);
      return Object.freeze([point[0],point[1]] as const);
    });
    return Object.freeze({id:f.id,kind:f.kind,radius:f.radius,path:Object.freeze(path)});
  });
  if(cost>5000000)throw Error('地图操作范围过大');
  return Object.freeze({schema:1,region:p.region,seed:p.seed,name:p.name,features:Object.freeze(features)});
}
export const chapterOnePlan=readMapPlan(active);

// Rasterise the distance to the entire polyline before painting. Shared vertices never get two banks.
function stroke(f:Feature, visit:(x:number,z:number,distance:number)=>void) {
  const field=new Map<number,number>();
  const r=Math.ceil(f.radius)+2;
  f.path.forEach(([x,z],i)=>{
    const [a,b]=f.path[Math.max(0,i-1)]!, dx=x-a,dz=z-b;
    for(let v=Math.max(4,Math.min(z,b)-r);v<=Math.min(NS-5,Math.max(z,b)+r);v++){
      for(let u=Math.max(4,Math.min(x,a)-r);u<=Math.min(NS-5,Math.max(x,a)+r);u++){
        const t=Math.min(1,Math.max(0,((u-a)*dx+(v-b)*dz)/(dx*dx+dz*dz||1)));
        const d=Math.hypot(u-a-t*dx,v-b-t*dz);
        const index=v*NS+u;
        if(d<=r && d<(field.get(index)??Infinity))field.set(index,d);
      }
    }
  });
  for(const [i,d] of field)visit(i%NS,Math.floor(i/NS),d);
}
type Layout=ReturnType<typeof spawns>;
export function shapeRegion(ctx:Layout,plan:MapPlan) {
  const {ground,solid,props,objectInteractables,monsterSpawns,npcSpawns,lamps}=ctx;
  const heights=new Uint8Array(NS*NS);
  if(!plan.features.length)return heights;
  const protectedCells=new Set<number>();
  for(const p of [PLACES.spawn,PLACES.dungeonReturn,...POIS,...STRONGHOLDS,...monsterSpawns,...npcSpawns]){
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
      protectedCells.add((Math.floor(p.tz)+dz)*NS+Math.floor(p.tx)+dx);
  }
  for(const p of objectInteractables)protectedCells.add(Math.floor(p.y/TILE)*NS+Math.floor(p.x/TILE));
  const trees=new Map<number,number>();
  props.forEach((p,i)=>{if(p.kind==='tree')trees.set(Math.floor(p.y/TILE)*NS+Math.floor(p.x/TILE),i)});
  const removed=new Set<number>();
  const wet=(g:number)=>g===T.WATER||g===T.WATER_DEEP;
  const road=(g:number)=>g>=T.DIRT&&g<=T.STONE_DARK;
  const grass=(g:number)=>g<=T.FOREST||g===T.FLOWERS;
  for(const f of plan.features)stroke(f,(x,z,d)=>{
    const i=z*NS+x, g=ground[i]!, tree=trees.get(i), r=f.radius;
    const noise=hash2(x+plan.seed,z);
    const wave=Math.sin(x*.35+z*.13)+Math.cos(z*.27-x*.19)+.45*Math.sin(z*.63+x*.52);
    const free=!solid[i]||tree!==undefined;
    if(f.kind==='grove'){
      if(!free||!grass(g)||protectedCells.has(i)||d>r+wave*1.4)return;
      const density=Math.min(1,Math.max(0,(r-d+2)/(r+2)+.15*wave));
      if(noise<density*.94)ground[i]=T.FOREST;
      if(tree===undefined&&hash2(z+plan.seed,x*3)<density*.155){
        trees.set(i,props.length);
        props.push({kind:'tree',x:tileToWorld(x)+Math.round(noise*6-3),y:tileToWorld(z)+4,r:6+Math.floor(noise*4)});
        solid[i]=1;
      }
      return;
    }
    if(f.kind==='reclaim'){
      if(d<=r&&(wet(g)||g===T.SAND)){
        ground[i]=T.GRASS;solid[i]=0;
      }
      return;
    }
    if(f.kind==='meadow'){
      if(d<=r&&free&&(grass(g)||road(g)))ground[i]=T.GRASS;
      else return;
    }else if(f.kind==='garden'){
      if(d<=r&&!solid[i]&&grass(g))ground[i]=(x+z)%5?T.HERB_CROP:T.HERB_SOIL;
      return;
    }else if(f.kind==='ridge'){
      const height=1-d/r+.105*wave+.05*(noise-.5);
      if(height<=0||(!heights[i]&&(!free||!grass(g)))||protectedCells.has(i))return;
      heights[i]=Math.max(heights[i]!,Math.min(255,Math.ceil(210*height)));
      ground[i]=T.STONE_DARK;
      solid[i]=1;
    }else if(f.kind==='river'){
      if(d>r){
        if(d<r+1.3+.4*wave&&grass(g)&&!solid[i])ground[i]=T.SAND;
        return;
      }
      if(g===T.BRIDGE||(!free&&!wet(g)&&!heights[i]))return;
      if(road(g)&&!heights[i]){ground[i]=T.BRIDGE;solid[i]=0}
      else{
        ground[i]=d<=r*.56||g===T.WATER_DEEP?T.WATER_DEEP:T.WATER;
        solid[i]=1;
      }
      heights[i]=0;
    }else{
      const pass=heights[i]!>0&&heights[i]!<=52;
      if(d>r||(!free&&!wet(g)&&!pass)||g===T.BRIDGE)return;
      if(!grass(g)&&!road(g)&&!wet(g)&&g!==T.SAND&&g!==T.RUIN_FLOOR)return;
      heights[i]=0;
      ground[i]=wet(g)?T.BRIDGE:f.kind==='lane'?T.COBBLE:T.DIRT;
      solid[i]=0;
    }
    if(tree!==undefined){
      removed.add(tree);trees.delete(i);
      if(!heights[i]&&!wet(ground[i]!))solid[i]=0;
    }
  });
  // An eroded ridge edge may survive on the far side of a channel. Keep only
  // masses containing authored control points. Audit still checks each full axis.
  if(plan.features.some(f=>f.kind==='ridge')){
    const masses=connectedTiles(heights.map(v=>Number(v===0)),NS);
    const anchored=new Set<number>();
    for(const f of plan.features)if(f.kind==='ridge')
      for(const [x,z] of f.path)anchored.add(masses[z*NS+x]!);
    for(let i=0;i<heights.length;i++){
      if(!heights[i]||anchored.has(masses[i]!))continue;
      heights[i]=0;
      ground[i]=T.GRASS;
      solid[i]=0;
    }
  }
  // Dense thickets can surround a grass cell. Open only a tree leading back to
  // the main component. Structures, riverbanks and ridge cells stay protected.
  if(plan.features.some(f=>f.kind==='grove')){
    const labels=connectedTiles(solid,NS);
    const main=labels[PLACES.spawn.tz*NS+PLACES.spawn.tx];
    const next=[-1,1,-NS,NS];
    const joined=new Set<number>();
    for(const [i,tree] of trees){
      if(!next.some(d=>labels[i+d]===main))continue;
      const other=next.map(d=>labels[i+d]!).filter(n=>n&&n!==main&&!joined.has(n));
      if(other.length){
        other.forEach(n=>joined.add(n));solid[i]=0;removed.add(tree);
      }
    }
  }
  if(removed.size){
    const keep=props.filter((_,i)=>!removed.has(i));
    props.length=0;
    for(const p of keep)props.push(p);
  }
  // Do not leave former roadside lamps in the middle of a new stream or cliff.
  for(let i=lamps.length-1;i>=0;i--){
    const l=lamps[i]!,cell=Math.floor(l.y/TILE)*NS+Math.floor(l.x/TILE);
    if(heights[cell]||wet(ground[cell]!))lamps.splice(i,1);
  }
  return heights;
}
