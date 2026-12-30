import type { EnvAssets } from '../../assets';

const sizes = Object.freeze({
  'lamp-faded':[14,36,-7,-31], 'lamp-lit':[14,36,-7,-31],
  'boat-faded':[40,20,-20,-14], 'boat-restored':[40,20,-20,-14],
  'flag-faded':[9,6,0,0],
} as const);
type FerryVolumeId=keyof typeof sizes;

/** Optional native textures. Reject a malformed cell and leave the original
 * artwork fallback active rather than shifting its physical anchor. */
export function ferryVolumeSprite(env:EnvAssets|null|undefined,id:FerryVolumeId){
  const sprite=env?.props['valley-ferry-volume-'+id]?.[0], [w,h,ox,oy]=sizes[id];
  if(!sprite||sprite.img.naturalWidth!==w*3||sprite.img.naturalHeight!==h*3||sprite.ox!==ox||sprite.oy!==oy)return;
  return {img:sprite.img,w,h,ox,oy};
}

export function paintFerryVolumeBody(c:CanvasRenderingContext2D,sprite:NonNullable<ReturnType<typeof ferryVolumeSprite>>,x:number,y:number){
  c.save();c.imageSmoothingEnabled=false;c.drawImage(sprite.img,Math.round(x+sprite.ox),Math.round(y+sprite.oy),sprite.w,sprite.h);c.restore();
}

/** Ground contact only: short soft plinth/hull shade, not a roof-size cast
 * silhouette. The original world interaction points and floor stay intact. */
export function paintFerryVolumeContact(c:CanvasRenderingContext2D,x:number,y:number,kind:'lamp'|'boat'){
  const [rx,ry,dy,opacity]=kind==='lamp'?[6,2.8,3,.32]:[19,3.5,4,.30];
  c.save();c.translate(Math.round(x)+1,Math.round(y)+dy);c.scale(rx,ry);
  const shadow=c.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,'rgba(22,28,44,'+opacity+')');
  shadow.addColorStop(.55,'rgba(22,28,44,'+opacity*.55+')');
  shadow.addColorStop(1,'rgba(22,28,44,0)');
  c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore();
}
