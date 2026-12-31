import { Game } from './game';
import { createSession } from './session';
import { releaseAll } from './cleanup';
import { playerStep } from '../simulation-steps/player';
import { step } from '../clocks/clock';
import { Input, type PressIntent } from '../../input';
import { ACTIVE_SKILL_IDS } from '../../data';
import { createMemorySlots, parseSaveJson } from '../../saves';
import type { Assets } from '../../assets';

type Runtime = ReturnType<typeof createSession<PressIntent>>;
type Buttons = Readonly<{
  axis?: readonly [number, number];
  down?: readonly string[];
  up?: readonly string[];
}>;

function sample(g: Game) {
  const p = g.player;
  const w = g.gear.wielded();
  const line = g.dialogue?.lines[g.dialogue.index] ?? g.prologue?.arrival?.caption() ?? g.prologue?.dialogueReadout;
  const actors = Object.fromEntries(
    g.activeMonsters().map((m) => [
      'monster/' + g.monsterId(m),
      {
        kind: m.kind,
        hp: m.hp,
        dead: m.dead,
        x: m.x,
        y: m.y,
        dir: m.dir,
        attackT: m.attackT,
        castT: m.castT,
        stunT: m.stunT,
        phase: m.bossPhase,
        move: m.bossMove,
        targetX: m.targetX,
        targetY: m.targetY,
      },
    ]),
  );
  return {
    mode: g.mode,
    checkpoint: g.prologue?.arrival?.state.checkpoint ?? g.prologue?.phase ?? null,
    sceneSeconds: g.prologue?.arrival?.state.t ?? g.prologue?.transT ?? null,
    line: line?.text ?? null,
    speaker: line?.speaker ?? null,
    area: g.areas.id(),
    room: g.valley?.studio?.room.key ?? null,
    quest: { ...g.quest },
    flags: { ...g.flags },
    items: { ...g.items },
    side: g.side,
    pages: g.pages.save(),
    dialogue: g.dialogue?.index ?? null,
    day: g.day,
    hours: g.hours,
    actors: {
      hero: {
        x: p.x,
        y: p.y,
        hp: p.hp,
        mp: p.mp,
        level: p.level,
        exp: p.exp,
        dir: p.dir,
        attackT: p.attackT,
        castT: p.castT,
        invulnT: p.invulnT,
        barrierT: p.barrierT,
        combo: p.comboNext,
        shield: g.actions.shield,
        weapon: g.weaponDef()?.id ?? null,
        ...(g.weaponDef() && g.equipment.offhand && {offhand:g.equipment.offhand}),
        serial: w?.serial ?? null,
        slots: [...g.skillSlots],
        cooldowns: Object.fromEntries(ACTIVE_SKILL_IDS.map((id) => [id, g.cooldowns.remaining(id)])),
      },
      ...actors,
    },
    shots: g.projectiles.map(({ kind, x, y, vx, vy, life }) => ({ kind, x, y, vx, vy, life })),
  };
}

// The local browser probe uses the live game. A trial owns a separate clock and in-memory slots.
export function trialPort(game: Game, runtime: Runtime) {
  const input = game.input;
  function check() {
    if (!game.saveImport.active()) throw Error('Closed trial');
  }
  const update = playerStep(input, (dt) => game.update(dt));
  return Object.freeze({
    read() {
      check();
      return sample(game);
    },
    advance(buttons: Buttons = {}) {
      check();
      if (buttons.up) input.releaseVirtual(...buttons.up);
      if (buttons.axis) input.setAxis(...buttons.axis);
      if (buttons.down) input.pressVirtual(...buttons.down);
      const before = game.simTick;
      runtime.advance(step, update);
      if (game.simTick !== before + 1) throw Error('Expected exactly one game tick');
      return sample(game);
    },
  });
}

export type TrialCue = 'canvas' | 'awaken' | 'recognize';

export function restoreTrial(game: Game, text: string, cue?: TrialCue) {
  const parsed = parseSaveJson(text);
  if (!parsed.ok) throw Error(parsed.error);
  const data = parsed.data;
  game.slots = createMemorySlots(data);
  if (!game.loadSlot(data.slot)) throw Error(game.slotMsg || 'Trial load failed');
  if (!cue) return;
  const scene = game.prologue;
  if (!scene) throw Error('Expected a prologue checkpoint');
  if (cue === 'canvas' && !scene.arrival) {
    scene.introT = 0;
    scene.interact('canvas');
    scene.canvasBeat = 2;
    scene.startTransition(false);
  } else if (scene.arrival?.state.checkpoint === 'fall' && (cue === 'awaken' || cue === 'recognize')) {
    scene.arrival.state.t = cue === 'awaken' ? 6 : 21;
  } else throw Error('Invalid trial cue');
}

export function createAdventureTrial(
  text: string,
  seed: number,
  assets: Assets,
  ctx: CanvasRenderingContext2D,
  cue?: TrialCue,
) {
  const runtime = createSession<PressIntent>(seed, 192 * 1024);
  const input = Input(runtime.enqueue);
  let game: Game | undefined;
  let closed = false;
  function dispose() {
    if (closed) return;
    closed = true;
    releaseAll(
      'Trial cleanup failed',
      () => game?.dispose(),
      () => game?.audio.dispose(),
      runtime.dispose,
    );
  }
  try {
    game = Game(assets, ctx, input, runtime);
    restoreTrial(game, text, cue);
    const port = trialPort(game, runtime);
    function check() {
      if (closed) throw Error('Closed trial');
    }
    return Object.freeze({
      read() {
        check();
        return port.read();
      },
      advance(buttons?: Buttons) {
        check();
        return port.advance(buttons);
      },
      dispose,
    });
  } catch (error) {
    dispose();
    throw error;
  }
}
