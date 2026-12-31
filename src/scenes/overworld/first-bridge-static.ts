import type { EnvAssets } from '../../assets';

/** Optional static material only for the original trial bridge page sprite.
 * Original state/interaction/collision and paper marker remain caller-owned.
 * Coordinates are relative to the original sketch position. */
export function drawFirstBridgeStatic(c:CanvasRenderingContext2D,env:EnvAssets|null,done:boolean):boolean{
 const s=env?.props['first-bridge-static-'+(done?'restored':'broken')+'-v1']?.[0];
 if(!env||!s||s.img.naturalWidth!==74*env.hdScale||s.img.naturalHeight!==28*env.hdScale)return false;
 c.save();c.imageSmoothingEnabled=false;c.drawImage(s.img,-37,-14,74,28);c.restore();return true;
}
