
export const WILD = Object.freeze({
  cave_bat: Object.freeze({windup:0.45, reach:48, radius:11, rest:0.9}),
  bristle_boar: Object.freeze({windup:0.75, reach:52, radius:9, rest:1.15}),
  spore_mushroom: Object.freeze({windup:0.65, reach:26, radius:32, rest:1.3}),
  marsh_crab: Object.freeze({windup:0.5, reach:24, radius:30, rest:1}),
});
export type WildKind = keyof typeof WILD;
export function wildKind(kind:string): kind is WildKind {
  return Object.hasOwn(WILD,kind);
}
type Point = Readonly<{x:number;y:number}>;
type Lock = Point & Readonly<{targetX:number;targetY:number}>;
export function wildZone(kind:WildKind,m:Lock) {
  const {radius,reach}=WILD[kind];
  const dx=m.targetX-m.x, dy=m.targetY-m.y;
  const angle=Math.atan2(dy,dx);
  if(kind==='bristle_boar'){
    // Reconstruct the fixed starting point while traversing the locked lane.
    return {shape:'lane',x:m.targetX-reach*Math.cos(angle),y:m.targetY-reach*Math.sin(angle),
      radius,angle,length:reach} as const;
  }
  if(kind==='marsh_crab') return {shape:'fan',x:m.x,y:m.y,radius,angle,half:Math.PI/3} as const;
  return {shape:'disk',x:kind==='cave_bat'?m.targetX:m.x,y:kind==='cave_bat'?m.targetY:m.y,radius} as const;
}
export function wildContact(zone:ReturnType<typeof wildZone>,p:Point) {
  const dx=p.x-zone.x,dy=p.y-zone.y;
  if(zone.shape==='disk') return Math.hypot(dx,dy)<=zone.radius;
  const along=dx*Math.cos(zone.angle)+dy*Math.sin(zone.angle);
  if(zone.shape==='fan') return Math.hypot(dx,dy)<=zone.radius && along+1e-9>=Math.hypot(dx,dy)*Math.cos(zone.half);
  return along>=-1e-9 && along<=zone.length+1e-9 &&
    Math.abs(dy*Math.cos(zone.angle)-dx*Math.sin(zone.angle))<=zone.radius+1e-9;
}
