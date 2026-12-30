import { trialPort } from './sessions/trial';
import { sampleActorRig, drawSkin, type FramePose } from '../animation';
import { createQuestFixture } from '../quests';
import { createStoryFixture } from '../story';
import { createAccountFixture } from '../economy';
import type { Assets } from '../assets';
import type { Game } from './sessions/game';
import type { createSession } from './sessions/session';
import type { PressIntent } from '../input';

export function isPreviewHost(host: string) {
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(host) ||
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.localhost$/.test(host)
  );
}

export function localPreview() {
  const local = import.meta.env.DEV || isPreviewHost(location.hostname);
  return local
    ? { ...createAccountFixture(), ...createQuestFixture(), ...createStoryFixture() }
    : undefined;
}

export function exposePreview(
  current: () => {
    game: Game;
    runtime: ReturnType<typeof createSession<PressIntent>>;
    fixture: ReturnType<typeof localPreview>;
  },
  assets: Assets,
) {
  const host = window as unknown as { __pixelIsekai?: unknown };
  const preview = {
    get trial() {
      const { game, runtime, fixture }=current();
      if (!fixture) throw Error('Preview closed');
      return trialPort(game,runtime);
    },
    drawPose(c: CanvasRenderingContext2D, cell: number, pose: FramePose) {
      const live = assets.actors && sampleActorRig(assets.actors, cell, pose, { x: 82, y: 152 }, 3.22)?.live;
      if (!live) throw Error('No realtime binding for ' + cell);
      drawSkin(c, live);
      return live.joints;
    },
    get terrainBackend() { return current().runtime.region.backend(); },
    forecastStatistics: () => current().runtime.forecast.statistics(),
    forecastAccepted: () => current().runtime.forecast.accepted(),
    diagnostics: () => {
      const { game, runtime } = current();
      return Object.freeze({
        tick: game.simTick,
        droppedSteps: runtime.droppedSteps(),
        subscriptions: game.combatEvents.listenerCount(),
        peaks: game.entities.peaks(),
        inFlight: runtime.forecast.inFlight(),
        forecast: runtime.forecast.usage(),
        collision: game.collisionView(),
      });
    },
    game: new Proxy({} as Game, {
      get(_, key) {
        const { game: target, fixture } = current();
        if (!fixture) throw Error('Preview closed');
        if (key === 'dialogue' && target.dialogue) {
          const cursor = target.dialogue;
          // Art capture can seek the current line without mutating a live gameplay snapshot.
          return {
            lines: cursor.lines,
            get index() {
              return target.dialogue?.index ?? cursor.index;
            },
            set index(index: number) {
              target.conversation.seek(index, this.charT);
            },
            get charT() {
              return target.dialogue?.charT ?? cursor.charT;
            },
            set charT(time: number) {
              target.conversation.seek(this.index, time);
            },
          };
        }
        if (key === 'items' || key === 'flags' || key === 'quest') return fixture[key];
        const value = Reflect.get(target, key);
        if (typeof value !== 'function') return value;
        const scene = target.sceneGeneration();
        return (...args: unknown[]) => {
          if (target !== current().game || target.sceneGeneration() !== scene) return false;
          return Reflect.apply(value, target, args);
        };
      },
      set(_, key, value) {
        const { game: target, fixture } = current();
        if (!fixture) throw Error('Preview closed');
        if (key === 'flight') return false;
        if (key === 'pauseSel') return target.focus.select('pause', value);
        if (key === 'forgeSel') return target.focus.select('forge', value);
        if (key === 'titleSel') return target.focus.select('title', value);
        if (key === 'slotSel') return target.focus.select('slots', value);
        if (key === 'skillSel') return target.focus.select('skill', value);
        if (key === 'endingSel') return target.focus.select('ending', value);
        if (key === 'panelTab') return target.focus.select('panel', value);

        if (key === 'hours' || key === 'day') {
          target.worldClock.set(key === 'day' ? value : target.day, key === 'hours' ? value : target.hours);
          return true;
        }
        if (key === 'quest') fixture.quests.restore(value);
        else if (key === 'flags') fixture.story.restore(value);
        else if (key === 'items') fixture.replace(value);
        else return Reflect.set(target, key, value);
        return true;
      },
    }),
    assets,
    get world() { return current().game.world; },
  };
  host.__pixelIsekai = preview;
  return () => {
    if (host.__pixelIsekai === preview) delete host.__pixelIsekai;
  };
}
