import { creatureSkin, type Assets } from '../../assets';
import type { Monster } from '../../data';
import type { SceneSnapshot } from '../../scenes';

// One paper double per gallery visit. Copy the final feet before the pool can
// recycle the actor. No retained monster, timer callback or save field.
export function createPaperExit(sprites: Assets['sprites']) {
  const clip = sprites && creatureSkin(sprites, 'faceless_puppet')?.rig.clips
    .find(c => c.id === 'false_dissolve' && !c.loop);
  const fps = clip?.fps ?? 28;
  const frames = clip?.frames ?? 17;
  let start: Readonly<Pick<Monster,'x'|'y'|'dir'> & {time:number}> | undefined;
  function begin(m: Readonly<Monster>, time:number) {
    if (start || !m.echo || !m.dead) return;
    start = { x:m.x, y:m.y, dir:m.dir, time };
  }
  function read(time:number): SceneSnapshot['paperExit'] {
    if (!start) return;
    const elapsed = (time - start.time) * fps;
    if (!(elapsed >= 0 && elapsed < frames)) return;
    const {x,y,dir} = start;
    const t = elapsed / frames;
    return Object.freeze({ x,y,dir, clip:'false_dissolve', frame:Math.min(frames-1,elapsed),
      alpha:.48 * (1 - t*t*(3-2*t)) });
  }
  return Object.freeze({begin,read});
}
