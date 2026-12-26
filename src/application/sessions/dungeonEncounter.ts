import type { BossMove, Monster } from '../../data';
import { COLOR, H, PLACES, TILE, W } from '../../data';
import { ST } from '../../story';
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
    | 'dialogue'
    | 'cutsceneFlash'
    | 'resetDungeonMonsters'
    | 'player'
    | 'bannerT'
    | 'fadeIn'
    | 'hintBarT'
    | 'cam'
    | 'addToast'
    | 'audio'
    | 'saveNow'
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
    | 'flags'
    | 'quest'
    | 'gainExp'
    | 'grantReward'
    | 'say'
    | 'exitDungeon'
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
    session.dialogue = null;
    session.cutsceneFlash = false;
    session.resetDungeonMonsters();
    const p = session.player;
    p.x = data.spawn.x;
    p.y = data.spawn.y;
    p.dir = 'down';
    p.moving = false;
    p.invulnT = 2;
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
    session.leaveDungeon();
    if (showToast) session.addToast('你沿着石阶回到了地面', COLOR.cyan);
    session.saveNow();
  }

  function leaveDungeon(): void {
    session.inDungeon = false;
    session.dungeon = null;
    session.deathInDungeon = false;
    session.resetScene();
    session.projectiles = [];
    session.pickups = [];
    session.dialogue = null;
    const p = session.player;
    p.x = session.dungeonReturnPos.x;
    p.y = session.dungeonReturnPos.y;
    p.dir = 'up';
    p.moving = false;
    p.invulnT = 2;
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
      if (m.dead) continue;
      m.attackT = Math.max(0, m.attackT - dt);
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        if (m.role === 'boss') {
          m.bossTelegraph = 0;
          m.bossMove = null;
        }
        continue;
      }
      if (m.role === 'boss') {
        session.updateBoss(m, dt, busy);
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          d.data.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            session.damagePlayer(m.dmg, m);
          }
        }
      } else {
        m.moving = false;
      }
    }
    d.monsters = d.monsters.filter((m) => !m.dead);
    if (d.boss && d.boss.dead) d.boss = null;
  }

  function updateBoss(m: PlayState['monsters'][number], dt: number, busy: boolean): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    const dist = Math.hypot(p.x - m.x, p.y - m.y);
    if (!m.bossActive) {
      if (!busy && p.x > d.data.rooms[2]!.x + 16 && dist < 340) {
        m.bossActive = true;
        d.bossStarted = true;
        d.entered = true;
        session.audio.play('hurt');
      } else {
        m.moving = false;
        return;
      }
    }
    const ratio = m.hp / m.maxHp;
    const phase = m.bossPhase ?? 1;
    if (phase === 1 && ratio <= 0.66) {
      m.bossPhase = 2;
      session.bossPhaseShift(m);
    } else if (phase === 2 && ratio <= 0.33) {
      m.bossPhase = 3;
      session.bossPhaseShift(m);
    }
    const nowPhase = m.bossPhase ?? 1;
    m.attackCd = Math.max(0, m.attackCd - dt);
    m.bossActT = Math.max(0, (m.bossActT ?? 0) - dt);
    // 蓄力中
    if ((m.bossTelegraph ?? 0) > 0) {
      m.bossTelegraph = Math.max(0, (m.bossTelegraph ?? 0) - dt);
      m.moving = false;
      if (m.bossTelegraph <= 0) session.execBossMove(m);
      return;
    }
    // 冲锋中
    if ((m.bossChargeT ?? 0) > 0) {
      m.bossChargeT = (m.bossChargeT ?? 0) - dt;
      m.x = Math.max(34, Math.min(d.data.width - 34, m.x + (m.bossChargeX ?? 0) * dt));
      m.y = Math.max(34, Math.min(d.data.height - 34, m.y + (m.bossChargeY ?? 0) * dt));
      if (!m.bossHitPlayer && Math.hypot(p.x - m.x, p.y - m.y) < 23) {
        m.bossHitPlayer = true;
        session.damagePlayer(14, m);
      }
      session.burst(m.x, m.y - 10, '#c9b8ff', 2);
      if (m.bossChargeT <= 0) {
        m.bossMove = null;
        m.bossActT = nowPhase >= 3 ? 0.7 : 1.0;
      }
      return;
    }
    if (busy) return;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const dir = Math.hypot(dx, dy) || 1;
    m.dir = dirFromVec(dx, dy);
    if ((m.bossActT ?? 0) <= 0) {
      const roll = session.rng.behavior();
      if (dist < 54) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.2;
        m.moving = false;
        session.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 2 && dist >= 46 && roll < 0.45) {
        m.bossMove = 'volley';
        m.bossTelegraph = 0.5;
        m.bossActT = 1.5;
        m.moving = false;
        session.addFloater(m.x, m.y - 72, '碎石弹幕！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 3 && dist >= 64 && roll < 0.72) {
        m.bossMove = 'charge';
        m.bossTelegraph = 0.45;
        m.bossActT = 1.6;
        m.moving = false;
        m.bossChargeX = (dx / dir) * 190;
        m.bossChargeY = (dy / dir) * 190;
        session.addFloater(m.x, m.y - 72, '冲锋！', '#ffb0b0');
        return;
      }
      if (nowPhase === 1 && dist < 92 && roll < 0.55) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.3;
        m.moving = false;
        session.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
    }
    if (dist > 30) {
      const sp = m.speed + (nowPhase >= 3 ? 12 : nowPhase === 2 ? 5 : 0);
      const vx = (dx / dir) * sp * dt;
      const vy = (dy / dir) * sp * dt;
      d.data.moveWithCollision(m, vx, vy, 14);
      m.moving = true;
      m.animT += dt * 1.1;
    } else {
      m.moving = false;
      if (m.attackCd <= 0) {
        m.attackCd = 1.25;
        m.attackT = 0.4;
        session.damagePlayer(m.dmg, m);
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
      const want = Math.min(2, Math.max(0, 3 - adds));
      for (let i = 0; i < want; i++) {
        const sx = d.data.bossSpawn.x - 60 + i * 20 + Math.floor(session.rng.behavior() * 10);
        const sy = d.data.bossSpawn.y - 76 + i * 140;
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
    m.bossActT = 1.0;
    m.bossTelegraph = 0;
    m.bossMove = null;
  }

  function execBossMove(m: PlayState['monsters'][number]): void {
    const d = session.dungeon;
    if (!d) return;
    const p = session.player;
    const phase = m.bossPhase ?? 1;
    const move: BossMove = m.bossMove ?? null;
    if (move === 'slam') {
      const r = phase >= 3 ? 50 : 44;
      session.burst(m.x, m.y - 8, '#ff9a5a', 18);
      session.glitchT = Math.max(session.glitchT, 0.35);
      session.audio.play('explode');
      if (Math.hypot(p.x - m.x, p.y - m.y) < r + 4) session.damagePlayer(phase >= 3 ? 18 : 15, m);
    } else if (move === 'volley') {
      const n = phase >= 3 ? 12 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + session.rng.combat() * 0.2;
        session.projectiles.push(
          session.entities.projectile({
            x: m.x + Math.cos(a) * 16,
            y: m.y - 16 + Math.sin(a) * 16,
            vx: Math.cos(a) * 98,
            vy: Math.sin(a) * 98,
            life: 2.2,
            trail: 0,
            owner: 'enemy',
            kind: 'orb',
            dmg: 8,
          }),
        );
      }
      session.audio.play('fireball');
    } else if (move === 'charge') {
      m.bossChargeT = 0.42;
      m.bossHitPlayer = false;
      session.audio.play('slash');
    }
    m.bossMove = null;
    m.bossTelegraph = 0;
  }

  function onBossDefeated(m: PlayState['monsters'][number]): void {
    if (m.dead) return;
    m.dead = true;
    m.hp = 0;
    const d = session.dungeon;
    const first = !session.flags.bossDefeated;
    session.projectiles = [];
    if (d) {
      d.boss = null;
      d.bossDefeatedHere = true;
      d.monsters = [];
    }
    session.burst(m.x, m.y - 20, '#ffd27a', 36);
    session.burst(m.x, m.y - 20, '#7fe7ff', 24);
    session.audio.play('levelup');
    session.glitchT = 2.0;
    session.quest.totalKills++;
    session.gainExp(m.exp);
    if (first) {
      session.flags.bossDefeated = true;
      const gained = session.grantReward({ coin: 60, ink: 20, potion: 2, crown: 1 });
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
          session.flags.firstPageFinalized = true;
          session.exitDungeon(false);
          session.quest.stage = ST.FINALE;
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
