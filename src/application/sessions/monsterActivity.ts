import { present } from './battleFeedback';
import { sessionPort } from './ports';
import {
  COLOR,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  strongholdAnchorPos,
  type StrongholdId,
  type Monster,
} from '../../data';
import { createActivitySchedule, type createDecisionBatch, monsterTurn, eraserTurn } from '../../characters';

export const monsterActivityPort = sessionPort(
  ['world', 'flight', 'entities', 'simTick', 'player', 'rng', 'strongholds', 'story', 'monsters', 'mode', 'addToast',
    'saveNow', 'burst', 'setThought', 'updateEraser', 'monsterSuppressed', 'onFirstRespawn',
    'damagePlayer', 'damageAnchor'],
  [],
);

export function createMonsterActivity(
  session: ReturnType<typeof monsterActivityPort>,
  batch?: ReturnType<typeof createDecisionBatch>,
) {
  // ---------- 主世界魔物 ----------
  function monsterSuppressed(m: Readonly<Monster>): boolean {
    if (m.strongholdId) {
      const ss = session.strongholds[m.strongholdId as StrongholdId];
      if (ss?.captured) return true;
    }
    for (const def of STRONGHOLDS) {
      if (!session.strongholds[def.id]!.captured) continue;
      const pos = strongholdAnchorPos(def);
      if (Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS) return true;
    }
    return false;
  }

  const schedule = createActivitySchedule();
  function updateMonsters(elapsed: number): void {
    const p = session.player;
    if (!Number.isFinite(elapsed) || elapsed < 0) return;
    const enemies: readonly Readonly<Monster>[] = session.monsters;
    batch?.begin(session.simTick);
    for (let index = 0; index < enemies.length; index++) {
      const m = enemies[index];
      const urgent = m.role === 'tide' || m.role === 'boss' || m.dead ||
        m.castT > 0 || m.hurtT > 0 || m.attackT > 0 || (m.stunT ?? 0) > 0;
      // Throttle perception only. Patrol choices share a deterministic stream
      // with residents, so their decision ticks and collisions must stay exact.
      const perceive = schedule(m, p, elapsed, urgent, m.aggroR) !== null;
      const dt = elapsed;
      // Age presentation independently of perception, even after a claw wolf has stopped attacking.
      if ((urgent || m.flashT || m.wildReaction || m.eliteCancelAge !== undefined) &&
          !session.entities.advanceMonsterTimers(m, dt, 'world')) continue;
      if (m.role === 'tide') {
        if (!m.dead) session.updateEraser(m, dt);
        continue;
      }
      // 死亡倒计时、复活与压制写入全部交给 characters 怪物登记表命令，
      // 这里只读取冻结结果并触发剧情与特效。
      const maySuppress = m.dead ? m.respawnT <= dt : m.role !== 'guard';
      const suppressed = maySuppress && session.monsterSuppressed(m);
      if (m.dead || suppressed) {
        const life = session.entities.advanceMonsterLife(m, dt, suppressed, m.role !== 'guard');
        if (life?.outcome === 'respawned') {
          present(() => session.burst(life.x, life.y - 8, '#b58cff', 8));
          if (m.role === 'normal' || m.role === 'guard') session.onFirstRespawn(m);
        }
        if (life?.outcome === 'suppressed') present(() => session.burst(life.x, life.y - 8, '#7fe7ff', 6));
        if (life?.outcome !== 'active') continue;
      }
      if (session.entities.consumeMonsterStun(m, dt)) continue;
      const actions = session.entities.monsterActions(m);
      if (!actions) continue;
      if (!perceive && actions.advanceIdle(dt)) continue;
      const player = perceive && session.mode === 'play' ? p : null;
      const turn = batch ? batch.turn(index, actions, m, player, dt, samples, blocked)
        : monsterTurn(m, player, dt, samples, blocked);
      if (!turn || !actions.worldTurn(turn, session.world)) continue;
      const shots = turn.shots;
      if (shots?.length) {
        const volley = session.entities.spawnProjectiles(shots.length, index => ({
          ...shots[index]!, trail:0, owner:'enemy', kind:m.kind==='ruin_acolyte'?'shard':'orb', dmg:m.dmg,
        }), m);
        if (volley) { session.flight.append(...volley); actions.emitted(); }
      }
      if (turn.hit && (m.kind !== 'forest_wolf' || Math.hypot(m.x-m.targetX,m.y-m.targetY)<0.1))
        session.damagePlayer(m.dmg, m);
    }
    if (session.mode === 'play') batch?.submit(session.simTick, enemies, p, session.entities.monsterActions);
  }

  const samples = { behavior: () => session.rng.behavior() };
  const blocked = (x: number, y: number, r: number) => session.world.circleBlocked(x, y, r);

  /** 夜潮擦除团：无视玩家，直奔墨锚；贴身时才会擦到玩家 */
  function updateEraser(m: Readonly<Monster>, dt: number): void {
    const p = session.player;
    const id = m.strongholdId as StrongholdId | undefined;
    const st = id ? session.strongholds[id] : null;
    const def = id ? STRONGHOLD_BY_ID[id] : null;
    if (!st || !def || !st.captured) {
      session.entities.retireMonster(m);
      return;
    }
    if (session.entities.consumeMonsterStun(m, dt)) return;
    const actions = session.entities.monsterActions(m);
    if (!actions) return;
    const turn = eraserTurn(m, p, strongholdAnchorPos(def), dt);
    if (!turn || !actions.beginEraser(turn)) return;
    if (turn.touch) session.damagePlayer(m.dmg, m);
    if (!actions.finishEraser(turn, session.world)) return;
    if (turn.hitAnchor) session.damageAnchor(m);
  }

  function onFirstRespawn(m: Readonly<Monster>): void {
    if (!session.story.recordRespawn()) return;
    session.setThought('我怎么没被刷回去？', 3.6);
    present(() => session.addToast('镇民见怪不怪：「魔物嘛，过一会儿就刷新了。」', COLOR.text));
    present(() => session.burst(m.x, m.y - 8, '#b58cff', 12));
    session.saveNow();
  }

  return {
    monsterSuppressed,
    updateMonsters,
    updateEraser,
    onFirstRespawn,
  };
}
