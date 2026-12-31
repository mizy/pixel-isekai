import type { EnvAssets } from '../../assets';

/** Optional authored static footprint for the original 84×88 vine/cave.
 * The existing page state owns selection, collision, spending and reward;
 * the original procedural art remains the exact missing texture fallback. */
export function drawForestVineStatic(c:CanvasRenderingContext2D,env:EnvAssets|null,opened:boolean,claimed:boolean):boolean{
 const sprite=env?.props['forest-vine-static-'+(opened?'open':'closed')+'-v3']?.[0];
 if(!env||!sprite||sprite.img.naturalWidth!==84*env.hdScale||sprite.img.naturalHeight!==88*env.hdScale)return false;
 c.save();c.imageSmoothingEnabled=false;
 c.drawImage(sprite.img,4158,2608,84,88);
 // Preserve the original, separately state-driven brush reward marker.
 if(opened){c.fillStyle=claimed?'#8f7e86':'#ffd564';c.fillRect(4193,2627,14,10);}
 c.restore();return true;
}
