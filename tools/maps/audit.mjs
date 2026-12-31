import {routeSegments} from './route-segments.mjs';
// All queries are in tile centres, with the same five-pixel body as playerStep.
export function survey(world,plan,{MAP_TILES:n,TILE,PLACES,STRONGHOLDS,WORLD_PROPS,BODIES,townRoutes},connectedTiles) {
  const count=n*n,block=new Uint8Array(count),water=new Uint8Array(count),height=new Uint8Array(count);
  const surfaces=new Uint8Array(count),kinds=[],center=x=>(x+.5)*TILE,at=(x,z)=>Math.floor(z)*n+Math.floor(x);
  for(let i=0;i<count;i++){
    const x=i%n,z=Math.floor(i/n);
    block[i]=Number(world.circleBlocked(center(x),center(z),5));
    surfaces[i]=world.surfaceAt(x,z);
    kinds[i]=world.tileKindAt(x,z);
    water[i]=Number(kinds[i]==='water'||kinds[i]==='bridge');
    height[i]=world.reliefAt(x,z);
  }
  const labels=connectedTiles(block,n),wet=connectedTiles(water.map(v=>1-v),n);
  const rock=connectedTiles(height.map(v=>Number(!v)),n);
  const spawn=labels[at(PLACES.spawn.tx,PLACES.spawn.tz)];
  const errors=[],warnings=[];
  const flag=(list,message,x,z)=>list.push({message,x:Math.floor(x),z:Math.floor(z)});
  const near=(x,z,r)=>{
    const size=Math.ceil(r/TILE);
    for(let j=-size;j<=size;j++)for(let i=-size;i<=size;i++){
      const u=Math.floor(x/TILE)+i,v=Math.floor(z/TILE)+j;
      if(Math.hypot(x-center(u),z-center(v))<=r && labels[at(u,v)]===spawn)return true;
    }
    return false;
  };
  if(!spawn)flag(errors,'出生点阻挡',PLACES.spawn.tx,PLACES.spawn.tz);
  for(const o of world.objectInteractables){
    if(!near(o.x,o.y,o.r))flag(errors,'交互不可达 · '+o.id,o.x/TILE,o.y/TILE);
  }
  for(const p of [...world.npcSpawns,...world.monsterSpawns,...STRONGHOLDS]){
    if(labels[at(p.tx,p.tz)]!==spawn)flag(errors,'锚点不可达 · '+(p.name??p.id??p.kind),p.tx,p.tz);
  }
  for(const b of world.buildings){
    const x=Math.floor(b.doorX/TILE),z=Math.floor(b.doorY/TILE);
    if(!spawn||labels[at(x,z)]!==spawn)flag(errors,'门前不可达 · '+b.kind,x,z);
    for(let u=b.tx;u<b.tx+b.tw;u++)for(let v=b.tz;v<b.tz+b.th;v++){
      if(water[at(u,v)]||height[at(u,v)])flag(errors,'建筑压在水面或山岩上',u,v);
    }
  }
  const patrols=routeSegments(world,townRoutes,TILE,'full');
  for(const {id,blockedAt} of patrols){
    if(blockedAt)flag(errors,'巡逻路线阻挡 · '+id,blockedAt.x/TILE,blockedAt.y/TILE);
  }
  for(const o of WORLD_PROPS){
    if(world.circleBlocked(o.x,o.y,BODIES[o.kind].radius))
      flag(errors,'物件与地形重叠 · '+o.kind,o.x/TILE,o.y/TILE);
  }
  // Established approach and lateral dodge space for the lakeshore encounter.
  const boss=world.monsterSpawns.find(p=>p.fieldBoss==='moon_water_demon');
  if(boss){
    const clear=(x,z)=>!world.circleBlocked(center(x),center(z),6);
    const {tx,tz}=boss;
    for(let x=tx;x<=PLACES.pondShore.tx;x++)if(!clear(x,68))flag(errors,'湖岸通道',x,68);
    for(let z=tz;z<=68;z++)if(!clear(tx,z))flag(errors,'湖西通道',tx,z);
    for(let d=-3;d<=3;d++)if(!clear(tx+d,tz)||!clear(tx,tz+d))
      flag(errors,'水妖侧闪空间',tx,tz);
  }
  for(const x of [128,188])for(let z=131;z<=183;z++){
    const gate=z>=160&&z<=162;
    if(gate?labels[at(x,z)]!==spawn:!block[at(x,z)])flag(errors,'东西墙或门洞异常',x,z);
  }
  for(const z of [131,183])for(let x=128;x<=188;x++){
    const gate=x>=158&&x<=160;
    if(gate?labels[at(x,z)]!==spawn:!block[at(x,z)])flag(errors,'南北墙或门洞异常',x,z);
  }
  const road=new Set(['cobble','stone','dirt','bridge']);
  const roads=connectedTiles(block.map((v,i)=>Number(v||!road.has(kinds[i]))),n);
  // This chapter has one open river basin. The old millpond within the walls is independent.
  const mouth=plan.features.find(f=>f.id==='west-river');
  const basin=mouth&&wet[at(...mouth.path[0])];
  for(const f of plan.features){
    if(!['ridge','river','road','lane'].includes(f.kind))continue;
    const group=f.kind==='ridge'?rock:f.kind==='river'?wet:roads;
    const expected=group[at(...f.path[0])];
    if(mouth&&group===wet&&expected!==basin)flag(errors,'未汇入月影河 · '+f.id,...f.path[0]);
    for(const [j,[x,z]] of f.path.entries()){
      const [a,b]=f.path[Math.max(j-1,0)],length=Math.max(1,Math.abs(x-a),Math.abs(z-b));
      let broken=false;
      for(let k=0;k<=length;k++){
        const u=Math.round(a+(x-a)*k/length),v=Math.round(b+(z-b)*k/length),i=at(u,v);
        if(!expected||group[i]!==expected||(group===roads&&labels[i]!==spawn)){
          flag(errors,'轴线断开 · '+f.id,u,v);broken=true;break;
        }
      }
      if(broken)break;
    }
  }
  const islands=new Map();
  let accessible=0,blocked=0;
  for(let i=0;i<count;i++){
    if(!labels[i])blocked++;
    else if(labels[i]===spawn)accessible++;
    else if(!islands.has(labels[i]))islands.set(labels[i],{i,count:1});
    else islands.get(labels[i]).count++;
  }
  for(const {i,count} of [...islands.values()].sort((a,b)=>b.count-a.count))
    flag(warnings,'出生点不连通 · '+count+' 格',i%n,i/n);
  const report={patrols:patrols.length,buildings:world.buildings.length,interactions:world.objectInteractables.length,accessible,blocked,isolated:count-accessible-blocked,errors,warnings,
    waterBodies:new Set(wet.filter(Boolean)).size,ranges:new Set(rock.filter(Boolean)).size};
  return {labels,wet,rock,height,kinds,surfaces,spawn,report};
}
export function changes(before,after){
  return before.labels.map((v,i)=>Number(before.surfaces[i]!==after.surfaces[i]||
    Boolean(v)!==Boolean(after.labels[i])||before.height[i]!==after.height[i]));
}
