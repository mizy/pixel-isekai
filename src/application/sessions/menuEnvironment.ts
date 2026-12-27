import { H, W } from '../../data';
import type { PlayState } from './state';

// Keep the order of overlapping effects and reuse the same session list.
function compact<T>(list: T[], keep: (value: T) => boolean) {
  let end = 0;
  for (let i = 0; i < list.length; i++) if (keep(list[i])) list[end++] = list[i];
  list.length = end;
}

export function createCamera(session: Pick<PlayState, 'player' | 'camera' | 'areas'>) {
  function camToPlayer(instant = false): void {
    const p = session.player;
    const {width,height}=session.areas.bounds();
    const tx = Math.max(0, Math.min(width - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(height - H, p.y - H / 2));
    if (instant) {
      session.camera.move(tx, ty);
    }
  }

  return { camToPlayer };
}

export function freezesWorld(mode: PlayState['mode']) {
  return mode === 'pause' || mode === 'help' || mode === 'panel' ||
    mode === 'forge' || mode === 'shop' || mode === 'anchor' || mode === 'slots' || mode === 'fishing' || mode === 'traveler_choice' || mode === 'valley_gate' || mode === 'valley_choice';
}

export function createMenuEnvironment(
  session: Pick<
    PlayState,
    | 'thought'
    | 'panelMsgT'
    | 'panelMsg'
    | 'reviveFxT'
    | 'mode'
    | 'toasts'
    | 'floaters'
  >,
) {
  function setThought(text: string, t = 3): void {
    session.thought = { text, t };
  }

  function updateEffectsInMenus(dt: number): void {
    if (session.panelMsgT > 0) {
      session.panelMsgT -= dt;
      if (session.panelMsgT <= 0) session.panelMsg = null;
    }
    if (session.thought) {
      session.thought.t -= dt;
      if (session.thought.t <= 0) session.thought = null;
    }
    if (freezesWorld(session.mode)) return;
    if (session.reviveFxT > 0) session.reviveFxT = Math.max(0, session.reviveFxT - dt);
    compact(session.toasts, (t) => {
      if (t === session.toasts[0] && !session.thought) t.t -= dt;
      return t.t > 0;
    });
    compact(session.floaters, (f) => {
      f.life -= dt;
      f.y -= 12 * dt;
      return f.life > 0;
    });
  }

  return { setThought, updateEffectsInMenus };
}

export function createWorldAmbient(
  session: Pick<PlayState, 'particles' | 'arcFx' | 'camera' | 'fadeIn' | 'glitchT'>,
) {
  function updateWorldAmbient(dt: number): void {
    session.particles.advance(dt);
    for (const a of session.arcFx) a.t -= dt;
    compact(session.arcFx, (a) => a.t > 0);
    session.camera.advance(dt);
    if (session.fadeIn > 0) session.fadeIn = Math.max(0, session.fadeIn - dt * 1.8);
    if (session.glitchT > 0) session.glitchT = Math.max(0, session.glitchT - dt * 1.1);
  }

  return { updateWorldAmbient };
}
