
export const WILD = Object.freeze({
  thread_soldier: Object.freeze({windup:0.7,reach:25,radius:28,rest:1.25}),
  chroma_leech: Object.freeze({windup:0.55,reach:34,radius:5,rest:1.2}),
  broken_mask: Object.freeze({windup:0.75,reach:90,radius:13,rest:1.6,speed:72,life:1.5}),
  ink_moth: Object.freeze({windup:0.6,reach:26,radius:11,spread:16,rest:1.1}),
  brush_imp: Object.freeze({windup:0.5,reach:25,radius:5,span:15,rest:1}),
  hourglass: Object.freeze({windup:0.9,reach:60,radius:24,inner:10,rest:1.4}),
  paper_crane: Object.freeze({windup:0.45,reach:42,radius:9,rest:1.1,wing:12}),
  ruin_acolyte: Object.freeze({windup:0.65,reach:84,radius:13,rest:1.5,speed:72,life:1.5,spread:19}),
  cave_scorpion: Object.freeze({windup:0.55,reach:24,radius:6,rest:1.15}),
  joint_puppet: Object.freeze({windup:0.8,reach:20,radius:24,rest:1.35}),
  lantern_wisp: Object.freeze({windup:0.85,reach:84,radius:13,rest:1.4,speed:68,life:1.5}),
  thorn_vine: Object.freeze({windup:0.7, reach:60, radius:13, rest:1.2}),
  reed_serpent: Object.freeze({windup:0.5, reach:36, radius:6, rest:0.95}),
  shell_beetle: Object.freeze({windup:0.6, reach:22, radius:26, rest:1.35}),
  cave_bat: Object.freeze({windup:0.45, reach:48, radius:11, rest:0.9}),
  bristle_boar: Object.freeze({windup:0.75, reach:52, radius:9, rest:1.15}),
  spore_mushroom: Object.freeze({windup:0.65, reach:26, radius:32, rest:1.3}),
  marsh_crab: Object.freeze({windup:0.5, reach:24, radius:30, rest:1}),
});
export type WildKind = keyof typeof WILD;
export function wildKind(kind:string): kind is WildKind {
  return Object.hasOwn(WILD,kind);
}
type Finish = 'landed' | 'emitted' | 'missed' | 'drained';
function recovery(clip: string, after: Finish = 'landed') {
  return Object.freeze({ clip, after });
}

// Optional follow-through only. Does not change reach, recovery or damage.
// Families with other triggers (e.g. boar crashes) have no generic landing.
const recoveries: Readonly<Partial<Record<WildKind, ReturnType<typeof recovery>>>> = Object.freeze({
  spore_mushroom: recovery('spore_deflate'),
  thorn_vine: recovery('vine_recoil'),
  reed_serpent: recovery('miss_recover', 'missed'),
  lantern_wisp: recovery('empty_lamp_sway', 'emitted'),
  paper_crane: recovery('glide_turn'),
  joint_puppet: recovery('untwist'),
  ruin_acolyte: recovery('cluster_return', 'emitted'),
  brush_imp: recovery('brush_return'),
  thread_soldier: recovery('shield_return'),
  chroma_leech: recovery('detach_suction', 'drained'),
  broken_mask: recovery('reassemble', 'emitted'),
  ink_moth: recovery('glide_fold'),
  hourglass: recovery('flip_settle'),
});

export function wildRecovery(kind: string) {
  return wildKind(kind) ? recoveries[kind] : undefined;
}

type Point = Readonly<{x:number;y:number}>;
type Lock = Point & Readonly<{targetX:number;targetY:number}>;
export function wildZone(kind:WildKind,m:Lock) {
  const {radius,reach}=WILD[kind];
  const dx=m.targetX-m.x, dy=m.targetY-m.y;
  const angle=Math.atan2(dy,dx);
  if(kind==='hourglass')return {shape:'ring',x:m.targetX,y:m.targetY,radius,inner:WILD.hourglass.inner} as const;
  if(kind==='ink_moth'){
    const {spread}=WILD.ink_moth;
    const centers=[-spread,spread].map(d=>({x:m.x-d*Math.sin(angle),y:m.y+d*Math.cos(angle)}));
    return {shape:'wings',x:m.x,y:m.y,radius,centers,extent:spread+radius} as const;
  }
  if(kind==='brush_imp'){
    const {span}=WILD.brush_imp;
    return {shape:'crossbar',x:m.x,y:m.y,radius,angle,span,near:reach-2*radius,far:reach} as const;
  }
  if(kind==='broken_mask'){
    const {speed,life}=WILD.broken_mask;
    const origins=[-Math.PI/6,0,Math.PI/6].map(offset=>({x:m.x,y:m.y-10,angle:angle+offset}));
    return {shape:'aim',x:m.x,y:m.y-10,radius,angle,length:speed*life,origins,speed,life} as const;
  }
  if(kind==='lantern_wisp'||kind==='ruin_acolyte'){
    const {speed,life}=WILD[kind];
    const offsets=kind==='lantern_wisp'?[0]:[-WILD.ruin_acolyte.spread,WILD.ruin_acolyte.spread];
    const origins=offsets.map(d=>({angle,x:m.x-d*Math.sin(angle),y:m.y-10+d*Math.cos(angle)}));
    return {shape:'aim',x:m.x,y:m.y-10,radius,angle,length:speed*life,origins,speed,life} as const;
  }
  if(kind==='reed_serpent'||kind==='chroma_leech') return {shape:'lane',x:m.x,y:m.y,radius,angle,length:reach} as const;
  if(kind==='bristle_boar'){
    // Reconstruct the fixed starting point while traversing the locked lane.
    return {shape:'lane',x:m.targetX-reach*Math.cos(angle),y:m.targetY-reach*Math.sin(angle),
      radius,angle,length:reach} as const;
  }
  if(kind==='thread_soldier')return {shape:'fan',x:m.x,y:m.y,radius,angle,half:Math.PI/4} as const;
  if(kind==='shell_beetle') return {shape:'fan',x:m.x,y:m.y,radius,angle,half:Math.PI/2} as const;
  if(kind==='marsh_crab'||kind==='joint_puppet') return {shape:'fan',x:m.x,y:m.y,radius,angle,half:Math.PI/3} as const;
  const locked=kind==='paper_crane'||kind==='cave_scorpion'||kind==='cave_bat'||kind==='thorn_vine';
  return {shape:'disk',x:locked?m.targetX:m.x,y:locked?m.targetY:m.y,radius} as const;
}
type Lane = Readonly<Point & {shape:'lane';angle:number;length:number;radius:number}>;
export function wildContact(zone:ReturnType<typeof wildZone>|Lane,p:Point) {
  const dx=p.x-zone.x,dy=p.y-zone.y;
  if(zone.shape==='aim')return false;
  if(zone.shape==='ring'){
    const d=Math.hypot(dx,dy);
    return d+1e-9>=zone.inner && d<=zone.radius+1e-9;
  }
  if(zone.shape==='wings')return zone.centers.some(c=>Math.hypot(p.x-c.x,p.y-c.y)<=zone.radius+1e-9);
  if(zone.shape==='disk') return Math.hypot(dx,dy)<=zone.radius+1e-9;
  const along=dx*Math.cos(zone.angle)+dy*Math.sin(zone.angle);
  if(zone.shape==='crossbar')return along+1e-9>=zone.near && along<=zone.far+1e-9 &&
    Math.abs(dy*Math.cos(zone.angle)-dx*Math.sin(zone.angle))<=zone.span+1e-9;
  if(zone.shape==='fan') return Math.hypot(dx,dy)<=zone.radius+1e-9 && along+1e-9>=Math.hypot(dx,dy)*Math.cos(zone.half);
  return along>=-1e-9 && along<=zone.length+1e-9 &&
    Math.abs(dy*Math.cos(zone.angle)-dx*Math.sin(zone.angle))<=zone.radius+1e-9;
}
