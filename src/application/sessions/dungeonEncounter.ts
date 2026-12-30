import { sessionPort } from './ports';
import { present } from './battleFeedback';
import {
  bossAction, bossMoveEffect, dungeonTurn, PHASE_RESET, phaseReinforcements,
  reinforcementPoint, stepBoss, stepCharge, volleyOrb,
} from '../../combat';
import type { Monster } from '../../data';
import { COLOR, H, PLACES, TILE, W } from '../../data';
import { createDungeon } from '../../world';

export const dungeonEncounterPort = sessionPort(
  ['activeCollision','physics','assets', 'areas', 'inDungeon', 'dungeon', 'flight', 'drops', 'camera', 'conversation', 'entities', 'motion', 'player', 'projectiles', 'rng',
    'quests', 'story', 'resetScene', 'audio', 'createMonster', 'cam', 'addToast', 'activeSlot',
    'saveNow', 'leaveDungeon', 'burst', 'resetDungeonMonsters', 'camToPlayer', 'addFloater',
    'damagePlayer', 'grantReward', 'say', 'updateBoss', 'bossPhaseShift', 'execBossMove',
    'gainExp'],
  ['toasts', 'bannerT', 'bannerTitle', 'bannerSub',
    'hintBarT', 'glitchT', 'thought', 'cutsceneFlash', 'deathInDungeon', 'mode', 'fadeIn',
    'dungeonReturnPos'],
);

export function createDungeonEncounter(
  session: ReturnType<typeof dungeonEncounterPort>,
) {
  function bossActions(m: Readonly<Monster>) {
    if (!session.dungeon?.monsters.includes(m)) return null;
    const actions = session.entities.monsterActions(m);
    return actions?.bossActions();
  }

  // ---------- 第四幕：腐朽地牢内部 / 哥布林王 ----------
  function enterDungeon(): void {
    if (session.areas.id() !== 'world') return;
    const data = createDungeon(session.assets.env);
    if (!session.entities.canSpawnMonsters(data.monsterSpawns.length + 1)) return;
    session.dungeonReturnPos = { x: PLACES.dungeonReturn.tx * TILE + 8, y: PLACES.dungeonReturn.tz * TILE };
    if (!session.areas.enterDungeon({
      data,
      monsters: [],
      boss: null,
      bossStarted: false,
      bossDefeatedHere: false,
      entered: false,
    })) return;
    session.resetScene();
    session.mode = 'play';
    session.drops.clear();
    session.flight.clear();
    session.conversation.close();
    session.cutsceneFlash = false;
    session.resetDungeonMonsters();
    const p = session.player;
    session.motion.respawn(data.spawn);
    session.bannerT = 0;
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.camera.move(Math.max(0, Math.min(Math.max(0, data.width - W), p.x - W / 2)), Math.max(0, Math.min(Math.max(0, data.height - H), p.y - H / 2)));
    session.toasts = [];
    session.thought = null;
    present(() => session.addToast('深处传来锁链与低吼——哥布林王就在石廊尽头', COLOR.text));
    present(() => session.audio.play('quest'));
    session.saveNow();
  }

  function exitDungeon(showToast = true): void {
    if (!session.inDungeon || !session.dungeon) return;
    if (session.activeSlot !== null) {
      // collectSave 在地牢内已取出口坐标，朝向仍取玩家当前值。
      const facing = session.player.dir;
      session.motion.face('up');
      if (!session.saveNow()) {
        session.motion.face(facing);
        present(() => session.addToast('保存失败，请检查存储空间后在石阶重试', COLOR.red));
        return;
      }
    }
    session.leaveDungeon();
    if (showToast) present(() => session.addToast('你沿着石阶回到了地面', COLOR.cyan));
  }

  function leaveDungeon(): void {
    session.toasts = [];
    for (const m of session.dungeon?.monsters ?? []) session.entities.releaseMonster(m);
    session.areas.leave('dungeon');
    session.deathInDungeon = false;
    session.resetScene();
    session.flight.clear();
    session.drops.clear();
    session.conversation.close();
    session.motion.respawn(session.dungeonReturnPos, 'up');
    session.camToPlayer(true);
    session.mode = 'play';
    session.fadeIn = 0.7;
  }

  function resetDungeonMonsters(): void {
    const d = session.dungeon;
    if (!d) return;
    if (!session.entities.canSpawnMonsters(d.data.monsterSpawns.length + 1, d.monsters)) return;
    for (const m of d.monsters) session.entities.releaseMonster(m);
    d.monsters = [];
    d.boss = null;
    d.bossStarted = false;
    d.bossDefeatedHere = false;
    d.entered = false;
    for (const sp of d.data.monsterSpawns) {
      const over: Partial<Monster> = { role: 'dungeon' };
      if (sp.name) over.name = sp.name;
      if (sp.hp !== undefined) over.hp = sp.hp;
      if (sp.dmg !== undefined) over.dmg = sp.dmg;
      if (sp.speed !== undefined) over.speed = sp.speed;
      if (sp.exp !== undefined) over.exp = sp.exp;
      if (sp.ink !== undefined) over.inkDrop = sp.ink;
      d.monsters.push(session.createMonster(sp.kind, sp.x, sp.y, 'dungeon', over));
    }
    const boss = session.createMonster('goblin_king', d.data.bossSpawn.x, d.data.bossSpawn.y, 'boss', {
      name: '哥布林王',
      hp: 260,
      dmg: 16,
      speed: 44,
      exp: 120,
      inkDrop: 15,
    });
    d.boss = boss;
    d.monsters.push(boss);
  }

  function updateDungeonMonsters(dt: number): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    const busy = session.mode !== 'play';
    const enemies: readonly Readonly<Monster>[] = d.monsters;
    for (const m of enemies) {
      if (!session.entities.advanceMonsterTimers(m, dt, 'dungeon')) continue;
      if (session.entities.consumeMonsterStun(m, dt)) continue;
      if (m.role === 'boss') {
        session.updateBoss(m, dt, busy);
        continue;
      }
      const turn = dungeonTurn(m, p, dt, busy);
      if (!session.entities.monsterActions(m)?.dungeonTurn(turn, dt, d.data)) continue;
      if (turn.attack) session.damagePlayer(turn.attack.damage, m);
    }
    d.monsters = d.monsters.filter((m) => !m.dead);
    if (d.boss && d.boss.dead) d.boss = null;
  }

  // Either crossing the chamber threshold or a settled hostile hit starts the same encounter.
  // A ranged player may open the fight from the corridor; damage can never accrue to a dormant boss.
  function engageBoss(m: Readonly<Monster>): boolean {
    const d = session.dungeon;
    if (!d || d.boss !== m || m.dead || m.hp <= 0) return false;
    const boss = bossActions(m);
    if (!boss) return false;
    if (m.bossActive) return true;
    if (!boss.activate()) return false;
    d.bossStarted = true;
    d.entered = true;
    present(() => session.audio.play('hurt'));
    return true;
  }

  function updateBoss(m: Readonly<Monster>, dt: number, busy: boolean): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    const boss = bossActions(m);
    if (!boss || !Number.isFinite(dt) || dt < 0) return;
    const step = stepBoss(m, p, d.data.rooms[2]!.x, dt, busy);
    if (!step) {
      boss.stop();
      return;
    }
    // Leave an expired telegraph pending until the whole volley fits.
    if (step.kind === 'telegraph' && step.execute && m.bossMove === 'volley') {
      const effect = bossMoveEffect(m.bossMove, step.phase, m, p);
      if (effect?.kind === 'volley' && session.entities.canSpawnProjectiles?.(effect.count) === false) return;
    }
    if (step.shifted && !canReinforce(d.monsters)) return;
    if (step.activate && !engageBoss(m)) return;
    if (step.shifted) {
      if (!boss.shift(step.phase)) return;
      session.bossPhaseShift(m);
    }
    if (!boss.timers(step.timers)) return;
    if (step.kind === 'telegraph') {
      if (!boss.telegraph(step.remaining)) return;
      if (step.execute) session.execBossMove(m);
      return;
    }
    if (step.kind === 'charge') {
      const previous={x:m.x,y:m.y};
      const charge = stepCharge(m, p, d.data.width, d.data.height, dt);
      if (!boss.charge(charge.position, charge.damage !== null)) return;
      session.physics?.charge(previous,charge.position,dt,{owner:-1},session.activeCollision().isSolidAt);
      if (charge.damage !== null) {
        session.damagePlayer(charge.damage, m);
      }
      present(() => session.burst(m.x, m.y - 10, '#c9b8ff', 2));
      if (charge.recovery) boss.recover(charge.recovery.bossActT);
      return;
    }
    if (step.kind === 'busy') return;
    const action = bossAction(m, p, dt, step.needsRoll ? session.rng.behavior() : null);
    if (!boss.act(action, dt, d.data)) return;
    if (action.kind === 'windup') {
      const label = { slam: '重砸！', volley: '碎石弹幕！', charge: '冲锋！' };
      present(() => session.addFloater(m.x, m.y - 72, label[action.move.bossMove], '#ffb0b0'));
    } else if (action.attack) {
      session.damagePlayer(action.attack.damage, m);
    }
  }

  function reinforcementCount(monsters: readonly Monster[]) {
    return phaseReinforcements(monsters.filter(m => !m.dead && m.role === 'summon').length);
  }

  function canReinforce(monsters: readonly Monster[]) {
    return session.entities.canSpawnMonsters?.(reinforcementCount(monsters)) !== false;
  }

  function bossPhaseShift(m: Readonly<Monster>): void {
    const boss = bossActions(m);
    const d = session.dungeon;
    if (!boss || !d || !canReinforce(d.monsters)) return;
    const want = reinforcementCount(d.monsters);
    const adds: Monster[] = [];
    for (let i = 0; i < want; i++) {
      const { x, y } = reinforcementPoint(d.data.bossSpawn, i, session.rng.behavior());
      adds.push(session.createMonster('goblin', x, y, 'summon', {
        name: '哥布林亲卫', hp: 20, dmg: 8, exp: 12, inkDrop: 1,
      }));
    }
    d.monsters.push(...adds);
    boss.resetPhase(PHASE_RESET.bossActT, adds.length);
    session.glitchT = 0.5;
    present(() => session.audio.play('hurt'));
    present(() => session.burst(m.x, m.y - 20, '#ff7a5a', 22));
    for (const add of adds) present(() => session.burst(add.x, add.y - 8, '#b58cff', 8));
  }

  function execBossMove(m: Readonly<Monster>): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    const boss = bossActions(m);
    if (!boss) return;
    const effect = bossMoveEffect(m.bossMove ?? null, m.bossPhase ?? 1, m, p);
    if (effect?.kind === 'slam') {
      if (effect.damage !== null) session.damagePlayer(effect.damage, m);
      present(() => session.burst(m.x, m.y - 8, '#ff9a5a', 18));
      session.glitchT = Math.max(session.glitchT, 0.35);
      present(() => session.audio.play('explode'));
    } else if (effect?.kind === 'volley') {
      const make = (i: number) => volleyOrb(m, i, effect.count, session.rng.combat());
      const batch = session.entities.spawnProjectiles
        ? session.entities.spawnProjectiles(effect.count, make, m)
        : Array.from({ length: effect.count }, (_, i) => session.entities.projectile(make(i)));
      if (!batch) return;
      session.flight.append(...batch);
      boss.finishMove();
      present(() => session.audio.play('fireball'));
      return;
    } else if (effect?.kind === 'charge') {
      if (!boss.startCharge(effect.duration)) return;
      present(() => session.audio.play('slash'));
    }
    boss.finishMove();
  }

  function onBossDefeated(m: Readonly<Monster>): void {
    const d = session.dungeon;
    if (!d || d.boss !== m || !session.entities.defeatMonster(m, true)) return;
    session.flight.clear();
    d.boss = null;
    d.bossDefeatedHere = true;
    d.monsters = [];
    session.glitchT = 2.0;
    session.quests.defeat('boss', true);
    const first = session.story.defeatBoss();
    const gained = session.grantReward(first ? { coin: 60, ink: 20, potion: 2, crown: 1 } : { coin: 20, ink: 5 });
    if (first) {
      session.story.finalizePage();
      session.quests.finishDungeon();
    }
    session.gainExp(m.exp);
    present(() => session.burst(m.x, m.y - 20, '#ffd27a', 36));
    present(() => session.burst(m.x, m.y - 20, '#7fe7ff', 24));
    present(() => session.audio.play('levelup'));
    if (first) {
      present(() => session.addToast(`击败哥布林王！${gained}`, COLOR.gold));
      session.bannerT = 0;
      present(() => session.say(
        '第一页',
        12,
        [
          '哥布林王轰然倒下。地牢深处的紫色符文，一块接一块地熄灭了。',
          '你听见画布外传来轻轻的一声——像是有人终于落下了一笔。',
          '同一时刻，晨星镇的灯不再闪烁，森林里的魔物也停在了原地，仿佛在等一个结局。',
          '【镇子定稿 · 停掉重置】镇子与森林，不再一遍遍回到开头。',
          '但第一页还没收笔——去世界边缘写下「第 0 笔」，给这一页一个结局，才好翻到下一页。',
        ],
        () => {
          session.leaveDungeon();
          session.bannerT = 4.2;
          session.bannerTitle = '镇子定稿 · 去写下第 0 笔';
          session.bannerSub = '不再每天回到开头 · 第 0 笔会收笔这一页、翻到下一页';
          session.saveNow();
          present(() => session.addToast('镇子定稿！世界边缘的裂隙在等你（西 / 北尽头）', COLOR.gold));
          present(() => session.audio.play('quest'));
        },
      ));
    } else {
      present(() => session.addToast(`哥布林王再次倒下（镇子早已定稿）· ${gained}`, COLOR.gold));
      session.saveNow();
    }
  }
  return {
    enterDungeon,
    exitDungeon,
    leaveDungeon,
    resetDungeonMonsters,
    updateDungeonMonsters,
    updateBoss,
    engageBoss,
    bossPhaseShift,
    execBossMove,
    onBossDefeated,
  };
}
