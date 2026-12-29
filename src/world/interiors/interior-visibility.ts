/** Art-only player occlusion and label planning. No movement/state write. */
export type ArtPoint=Readonly<{x:number;y:number}>;
export type ArtRect=Readonly<{x:number;y:number;w:number;h:number}>;
export function artIntersection(a:ArtRect,b:ArtRect):ArtRect|null{
 const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),r=Math.min(a.x+a.w,b.x+b.w),d=Math.min(a.y+a.h,b.y+b.h);
 return x<r&&y<d?{x,y,w:r-x,h:d-y}:null;
}
export const interiorPlayerHead=(p:ArtPoint):ArtRect=>({x:p.x-11,y:p.y-33,w:22,h:29});
export const interiorPlayerSilhouette=(p:ArtPoint):ArtRect=>({x:p.x-11,y:p.y-34,w:22,h:37});
/** Only the intersecting upper furniture pixels may fade. The base itself
 * (including the entire collision footprint) and nearby props stay opaque. */
export function interiorOcclusionWindow(sprite:ArtRect,baseTop:number,feetY:number,p:ArtPoint):ArtRect|null{
 if(p.y>=feetY||baseTop<=sprite.y)return null;
 return artIntersection({...sprite,h:Math.min(sprite.h,baseTop-sprite.y)},interiorPlayerSilhouette(p));
}
/** Labels have a stable preferred location; a blocked label tries adjacent
 * positions in deterministic order without altering the actual target. */
export function interiorLabelPoint(preferred:ArtPoint,w:number,h:number,avoid:readonly ArtRect[],visible:ArtRect):ArtPoint|null{
 const candidates=[preferred];for(const d of [1,2,3])candidates.push({x:preferred.x-w/2-8*d,y:preferred.y},{x:preferred.x+w/2+8*d,y:preferred.y},{x:preferred.x,y:preferred.y-(h+6)*d},{x:preferred.x,y:preferred.y+(h+6)*d});
 for(const p of candidates){const r={x:p.x-w/2,y:p.y,w,h};if(r.x>=visible.x&&r.y>=visible.y&&r.x+r.w<=visible.x+visible.w&&r.y+r.h<=visible.y+visible.h&&!avoid.some(a=>artIntersection(a,r)))return p;}
 return null;
}
