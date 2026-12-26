import { H, W, WORLD } from '../../data';
import type { PlayState } from './state';

export function createCamera(session: Pick<PlayState, 'player' | 'cam'>) {
  function camToPlayer(instant = false): void {
    const p = session.player;
    const tx = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (instant) {
      session.cam.x = tx;
      session.cam.y = ty;
    }
  }

  return { camToPlayer };
}

export function freezesWorld(mode: PlayState['mode']) {
  return mode === 'pause' || mode === 'help' || mode === 'panel' ||
    mode === 'forge' || mode === 'shop' || mode === 'anchor' || mode === 'slots';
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
    session.toasts = session.toasts.filter((t) => {
      t.t -= dt;
      return t.t > 0;
    });
    session.floaters = session.floaters.filter((f) => {
      f.life -= dt;
      f.y -= 12 * dt;
      return f.life > 0;
    });
  }

  return { setThought, updateEffectsInMenus };
}

export function createWorldAmbient(
  session: Pick<PlayState, 'particles' | 'arcFx' | 'shakeT' | 'shakeMag' | 'fadeIn' | 'glitchT'>,
) {
  function updateWorldAmbient(dt: number): void {
    session.particles.advance(dt);
    for (const a of session.arcFx) a.t -= dt;
    session.arcFx = session.arcFx.filter((a) => a.t > 0);
    if (session.shakeT > 0) {
      session.shakeT = Math.max(0, session.shakeT - dt);
      if (session.shakeT <= 0) session.shakeMag = 0;
    }
    if (session.fadeIn > 0) session.fadeIn = Math.max(0, session.fadeIn - dt * 1.8);
    if (session.glitchT > 0) session.glitchT = Math.max(0, session.glitchT - dt * 1.1);
  }

  return { updateWorldAmbient };
}
