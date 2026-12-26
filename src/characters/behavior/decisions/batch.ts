import { createWorkerPool } from '../../../compute';
import type { Monster } from '../../../data';
import type { MonsterActions } from '../../monsters/actions';
import { monsterTurn, planTurn } from '../states/monster';
import { remaining } from '../../status/timers';

type Turn = Parameters<typeof monsterTurn>;
type Enrollment = MonsterActions | null;

// One proposal per step. Only identity-checked rows may shorten the exact CPU path.
export function createDecisionBatch(spawn?: () => Worker) {
  let pool: ReturnType<typeof createWorkerPool> | undefined;
  let disabled = !spawn && typeof Worker === 'undefined';
  let ticket: AbortController | undefined;
  let inputs = new Float64Array(0);
  const owners: Enrollment[] = [];
  let ready: Float64Array | undefined, active: Float64Array | undefined;
  let deadline = -1, accepted = 0;
  function cancel() {
    ticket?.abort();
    ticket = undefined;
    active = ready = undefined;
    owners.length = 0;
  }
  function begin(tick: number) {
    pool?.advance(tick);
    active = tick === deadline ? ready : undefined;
    ready = undefined;
    ticket = undefined;
  }
  function submit(tick: number, actors: readonly Monster[], player: Turn[1],
    identify: (actor: Monster) => Enrollment) {
    cancel();
    if (disabled || !player || actors.length < 256 || actors.length > 1024) return;
    try {
      pool ??= createWorkerPool(spawn ?? (() =>
        new Worker(new URL('./decision.worker.ts', import.meta.url), { type: 'module' })), 1, 1);
    } catch {
      disabled = true;
      return;
    }
    const count = actors.length;
    const length = count * 3 + 2;
    if (inputs.length < length) inputs = new Float64Array(length);
    inputs[0] = player.x;
    inputs[1] = player.y;
    for (let i = 0; i < count; i++) {
      const actor = actors[i];
      owners.push(identify(actor));
      inputs[2 + i * 3] = actor.x;
      inputs[3 + i * 3] = actor.y;
      inputs[4 + i * 3] = actor.aggroR;
    }
    const request = ticket = new AbortController();
    deadline = tick + 1;
    void pool.run('proximity', inputs.subarray(0, length), request.signal, deadline).then(output => {
      if (ticket === request && output.byteLength === count * 8) ready = new Float64Array(output);
    }, () => {});
  }
  function turn(i: number, owner: MonsterActions, actor: Turn[0], player: Turn[1], dt: number,
    random: Turn[3], blocked: Turn[4]) {
    const base = 2 + i * 3;
    const choice = active?.[i];
    if (choice === undefined || !Number.isFinite(choice) || owners[i] !== owner ||
        !player || !(player.invulnT < 1.5) || player.x !== inputs[0] || player.y !== inputs[1] ||
        actor.x !== inputs[base] || actor.y !== inputs[base + 1] || actor.aggroR !== inputs[base + 2])
      return monsterTurn(actor, player, dt, random, blocked);
    const target = { dx: player.x - actor.x, dy: player.y - actor.y, distance: choice };
    const squared = target.dx ** 2 + target.dy ** 2;
    // Reject malformed or ambiguous proposals, including the exact range boundary.
    const radius = actor.aggroR;
    const edge = radius * radius;
    if (!(radius > 0) || Math.abs(squared - edge) <= 1e-10 * edge ||
        Math.abs(squared - 289) < 1e-8 || (choice === -1 ? squared <= edge :
        squared >= edge || (choice === 0 ? squared >= 289 :
          choice <= 17 || squared <= 289 || choice !== Math.hypot(target.dx, target.dy))))
      return monsterTurn(actor, player, dt, random, blocked);
    accepted++;
    return planTurn(actor, player, dt, random, blocked, choice === -1 ? { kind: 'roam' } :
      choice === 0 ? { kind: 'face', target, hit: remaining(actor.attackCd, dt) <= 0 } :
        { kind: 'chase', target });
  }
  function dispose() {
    cancel();
    disabled = true;
    pool?.dispose();
    pool = undefined;
  }
  return Object.freeze({ begin, submit, turn, accepted: () => accepted, cancel, dispose });
}
