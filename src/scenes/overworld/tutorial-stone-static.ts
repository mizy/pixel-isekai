import type { EnvAssets } from '../../assets';

/** Optional original tutorial stone face, no new obstruction or state.
 * Called ONLY for the existing unerased stone; the original sketch marker
 * and old procedural stone remain the caller's exact fallback. */
export function drawTutorialStoneStatic(c:CanvasRenderingContext2D,env:EnvAssets|null):boolean{
 const sprite=env?.props['tutorial-stone-static-v1']?.[0];
 if(!env||!sprite||sprite.img.naturalWidth!==30*env.hdScale||sprite.img.naturalHeight!==23*env.hdScale)return false;
 c.save();c.imageSmoothingEnabled=false;c.drawImage(sprite.img,-15,-15,30,23);c.restore();return true;
}
