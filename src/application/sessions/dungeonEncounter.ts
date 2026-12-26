import {
  bossAction, bossMoveEffect, dungeonTurn, PHASE_RESET, phaseReinforcements,
  reinforcementPoint, stepBoss, stepCharge, volleyOrb,
} from '../../combat';
import type { Monster } from '../../data';
import { COLOR, H, PLACES, TILE, W } from '../../data';
import { createDungeon } from '../../world';
import { dirFromVec } from './rules';
import type { PlayState } from './state';

export function createDungeonEncounter(
  session: Pick<
    PlayState,
    | 'entities'
    | 'inDungeon'
    | 'dungeonReturnPos'
    | 'dungeon'
    | 'resetScene'
    | 'mode'
    | 'pickups'
    | 'projectiles'
    | 'conversation'
    | 'cutsceneFlash'
    | 'resetDungeonMonsters'
    | 'player'
    | 'motion'
    | 'bannerT'
    | 'fadeIn'
    | 'hintBarT'
    | 'cam'
    | 'addToast'
    | 'audio'
    | 'saveNow'
    | 'activeSlot'
    | 'leaveDungeon'
    | 'deathInDungeon'
    | 'camToPlayer'
    | 'createMonster'
    | 'updateBoss'
    | 'damagePlayer'
    | 'bossPhaseShift'
    | 'execBossMove'
    | 'burst'
    | 'rng'
    | 'addFloater'
    | 'glitchT'
    | 'story'
    | 'quests'
    | 'gainExp'
    | 'grantReward'
    | 'say'
    | 'bannerTitle'
    | 'bannerSub'
  >,
) {
  // ---------- 第四幕：腐朽地牢内部 / 哥布林王 ----------
  function enterDungeon(): void {
    if (session.inDungeon) return;
    session.dungeonReturnPos = { x: PLACES.dungeonReturn.tx * TILE + 8, y: PLACES.dungeonReturn.tz * TILE };
    const data = createDungeon();
    session.dungeon = {
      data,
      monsters: [],
      boss: null,
      bossStarted: false,
      bossDefeatedHere: false,
      entered: false,
    };
    session.inDungeon = true;
    session.resetScene();
    session.mode = 'play';
    session.pickups = [];
    session.projectiles = [];
    session.conversation.close();
    session.cutsceneFlash = false;
    session.resetDungeonMonsters();
    const p = session.player;
    session.motion.respawn(data.spawn);
    session.bannerT = 0;
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.cam.x = Math.max(0, Math.min(Math.max(0, data.width - W), p.x - W / 2));
    session.cam.y = Math.max(0, Math.min(Math.max(0, data.height - H), p.y - H / 2));
    session.addToast('腐朽地牢 · 入口大厅（走到入口石阶按 E 可离开）', COLOR.gold);
    session.addToast('深处传来锁链与低吼——哥布林王就在石廊尽头', COLOR.text);
    session.audio.play('quest');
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
        session.addToast('保存失败，请检查存储空间后在石阶重试', COLOR.red);
        return;
      }
    }
    session.leaveDungeon();
    if (showToast) session.addToast('你沿着石阶回到了地面', COLOR.cyan);
  }

  function leaveDungeon(): void {
    session.inDungeon = false;
    session.dungeon = null;
    session.deathInDungeon = false;
    session.resetScene();
    session.projectiles = [];
    session.pickups = [];
    session.conversation.close();
    session.motion.respawn(session.dungeonReturnPos, 'up');
    session.camToPlayer(true);
    session.mode = 'play';
    session.fadeIn = 0.7;
  }

  function resetDungeonMonsters(): void {
    const d = session.dungeon;
    if (!d) return;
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
    for (const m of d.monsters) {
      if (!session.entities.advanceMonsterTimers(m, dt, 'dungeon')) continue;
      if (session.entities.consumeMonsterStun(m, dt)) continue;
      if (m.role === 'boss') {
        session.updateBoss(m, dt, busy);
        continue;
      }
      const turn = dungeonTurn(m, p, dt, busy);
      m.attackCd = turn.attackCd;
      if (turn.kind === 'walk') {
        const { x, y } = m;
        d.data.moveWithCollision(m, turn.dx, turn.dy, 4.5);
        m.moving = Math.hypot(m.x - x, m.y - y) > 0.01;
        if (m.moving) {
          m.animT += dt * 1.2;
          m.dir = dirFromVec(turn.dx, turn.dy);
        }
      } else {
        m.moving = false;
        if (turn.kind === 'melee') {
          m.dir = dirFromVec(turn.dx, turn.dy);
          if (turn.attack) {
            m.attackT = turn.attack.duration;
            session.damagePlayer(turn.attack.damage, m);
          }
        }
      }
    }
    d.monsters = d.monsters.filter((m) => !m.dead);
    if (d.boss && d.boss.dead) d.boss = null;
  }

  function updateBoss(m: PlayState['monsters'][number], dt: number, busy: boolean): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    if (m.dead) return;
    const step = stepBoss(m, p, d.data.rooms[2]!.x, dt, busy);
    if (!step) {
      m.moving = false;
      return;
    }
    if (step.activate) {
      m.bossActive = true;
      d.bossStarted = true;
      d.entered = true;
      session.audio.play('hurt');
    }
    if (step.shifted) {
      m.bossPhase = step.phase;
      session.bossPhaseShift(m);
    }
    Object.assign(m, step.timers);
    if (step.kind === 'telegraph') {
      m.bossTelegraph = step.remaining;
      m.moving = false;
      if (step.execute) session.execBossMove(m);
      return;
    }
    if (step.kind === 'charge') {
      const charge = stepCharge(m, p, d.data.width, d.data.height, dt);
      Object.assign(m, charge.position);
      if (charge.damage !== null) {
        m.bossHitPlayer = true;
        session.damagePlayer(charge.damage, m);
      }
      session.burst(m.x, m.y - 10, '#c9b8ff', 2);
      if (charge.recovery) Object.assign(m, charge.recovery);
      return;
    }
    if (step.kind === 'busy') return;
    const action = bossAction(m, p, dt, step.needsRoll ? session.rng.behavior() : null);
    m.dir = dirFromVec(action.delta.dx, action.delta.dy);
    if (action.kind === 'windup') {
      Object.assign(m, action.move);
      const label = { slam: '重砸！', volley: '碎石弹幕！', charge: '冲锋！' };
      session.addFloater(m.x, m.y - 72, label[action.move.bossMove], '#ffb0b0');
    } else if (action.kind === 'walk') {
      d.data.moveWithCollision(m, action.dx, action.dy, 14);
      m.moving = true;
      m.animT += dt * 1.1;
    } else {
      m.moving = false;
      if (action.attack) {
        m.attackCd = action.attack.cooldown;
        m.attackT = action.attack.duration;
        session.damagePlayer(action.attack.damage, m);
      }
    }
  }

  function bossPhaseShift(m: PlayState['monsters'][number]): void {
    session.audio.play('hurt');
    session.burst(m.x, m.y - 20, '#ff7a5a', 22);
    session.glitchT = 0.5;
    const d = session.dungeon;
    if (d) {
      const adds = d.monsters.filter((mm) => !mm.dead && mm.role === 'summon').length;
      const want = phaseReinforcements(adds);
      for (let i = 0; i < want; i++) {
        const { x: sx, y: sy } = reinforcementPoint(d.data.bossSpawn, i, session.rng.behavior());
        const add = session.createMonster('goblin', sx, sy, 'summon', {
          name: '哥布林亲卫',
          hp: 20,
          dmg: 8,
          exp: 12,
          inkDrop: 1,
        });
        d.monsters.push(add);
        session.burst(sx, sy - 8, '#b58cff', 8);
      }
    }
    Object.assign(m, PHASE_RESET);
  }

  function execBossMove(m: PlayState['monsters'][number]): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    if (m.dead) return;
    const effect = bossMoveEffect(m.bossMove ?? null, m.bossPhase ?? 1, m, p);
    if (effect?.kind === 'slam') {
      session.burst(m.x, m.y - 8, '#ff9a5a', 18);
      session.glitchT = Math.max(session.glitchT, 0.35);
      session.audio.play('explode');
      if (effect.damage !== null) session.damagePlayer(effect.damage, m);
    } else if (effect?.kind === 'volley') {
      for (let i = 0; i < effect.count; i++) {
        const orb = volleyOrb(m, i, effect.count, session.rng.combat());
        session.projectiles.push(session.entities.projectile(orb));
      }
      session.audio.play('fireball');
    } else if (effect?.kind === 'charge') {
      m.bossChargeT = effect.duration;
      m.bossHitPlayer = false;
      session.audio.play('slash');
    }
    m.bossMove = null;
    m.bossTelegraph = 0;
  }

  function onBossDefeated(m: PlayState['monsters'][number]): void {
    const d = session.dungeon;
    if (!d || d.boss !== m || !session.entities.defeatMonster(m, true)) return;
    session.projectiles = [];
    d.boss = null;
    d.bossDefeatedHere = true;
    d.monsters = [];
    session.burst(m.x, m.y - 20, '#ffd27a', 36);
    session.burst(m.x, m.y - 20, '#7fe7ff', 24);
    session.audio.play('levelup');
    session.glitchT = 2.0;
    session.quests.defeat('boss', true);
    session.gainExp(m.exp);
    if (session.story.defeatBoss()) {
      const gained = session.grantReward({ coin: 60, ink: 20, potion: 2, crown: 1 });
      // Publish one completed reward and quest state before dialogue can yield to pagehide or autosave.
      session.story.finalizePage();
      session.quests.finishDungeon();
      session.addToast(`击败哥布林王！${gained}`, COLOR.gold);
      session.bannerT = 0;
      session.say(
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
          session.addToast('镇子定稿！世界边缘的裂隙在等你（西 / 北尽头）', COLOR.gold);
          session.audio.play('quest');
          session.saveNow();
        },
      );
    } else {
      const gained = session.grantReward({ coin: 20, ink: 5 });
      session.addToast(`哥布林王再次倒下（镇子早已定稿）· ${gained}`, COLOR.gold);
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
    bossPhaseShift,
    execBossMove,
    onBossDefeated,
  };
}
