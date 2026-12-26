import type { Monster } from '../../data';
import { COLOR, STRONGHOLD_BY_ID, TILE, strongholdAnchorPos, type StrongholdId } from '../../data';
import { rollMonsterDrops } from '../../loot';
import { advanceQuest } from '../../quests';
import { ST } from '../../story';

import type { PlayState } from './state';

export function createInjuryAndLoot(
  session: Pick<
    PlayState,
    | 'audio'
    | 'addFloater'
    | 'rng'
    | 'spawnSlashArc'
    | 'burst'
    | 'player'
    | 'activeCollision'
    | 'onBossDefeated'
    | 'killMonster'
    | 'grantReward'
    | 'inDungeon'
    | 'tide'
    | 'activeTideErasers'
    | 'gainExp'
    | 'addInk'
    | 'resolveTide'
    | 'side'
    | 'quest'
    | 'addToast'
    | 'pickups'
    | 'strongholds'
    | 'flags'
    | 'monsters'
    | 'saveNow'
    | 'mode'
    | 'skills'
    | 'deathT'
    | 'deathInDungeon'
    | 'dialogue'
    | 'projectiles'
  >,
) {
  function damageMonster(
    m: PlayState['monsters'][number],
    dmg: number,
    source: 'sword' | 'fire' | 'skill',
    opts: { crit?: boolean; kb?: number; stun?: number; heavy?: boolean; color?: string } = {},
  ): number | null {
    if (m.dead) return null;
    const crit = opts.crit === true;
    m.hp -= dmg;
    m.hurtT = 0.24;
    m.flashT = crit ? 0.2 : 0.16;
    m.lastCrit = crit;
    session.audio.play(crit ? 'crit' : opts.heavy ? 'heavy' : 'hit');
    const color = crit
      ? '#ffe45c'
      : source === 'fire'
        ? '#ffb066'
        : source === 'skill'
          ? (opts.color ?? '#dffcff')
          : '#ffffff';
    session.addFloater(
      m.x + (session.rng.effects() - 0.5) * 8,
      m.y - (m.kind === 'goblin_king' ? 66 : 34),
      crit ? `-${dmg}!` : `-${dmg}`,
      color,
      { crit, scale: crit ? 1.3 : opts.heavy ? 1.15 : 1 },
    );
    session.spawnSlashArc(
      m.x,
      m.y - (m.kind === 'goblin_king' ? 30 : 11),
      0,
      crit ? 25 : opts.heavy ? 21 : 14,
      0,
      source === 'fire' ? '#ff932e' : crit ? '#ffdb44' : '#68dfff',
      color,
      0.22,
      'hit',
    );
    const hitColor = m.kind === 'slime' ? '#9af0a0' : m.kind === 'eraser' ? '#d9dcf0' : '#c0e08a';
    session.burst(m.x, m.y - 10, hitColor, crit ? 10 : opts.heavy ? 9 : 5);
    if (crit) session.burst(m.x, m.y - 14, '#fff3b0', 6);
    if (m.kind !== 'goblin_king') {
      const p = session.player;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const kb = m.role === 'tide' ? Math.min(6, opts.kb ?? 4) : (opts.kb ?? 7);
      session.activeCollision().moveWithCollision(m, (dx / d) * kb, (dy / d) * kb, 4.5);
      if (opts.stun && opts.stun > 0) m.stunT = Math.max(m.stunT ?? 0, opts.stun);
    }
    if (m.hp <= 0) {
      if (m.role === 'boss') session.onBossDefeated(m);
      else session.killMonster(m);
    }
    return dmg;
  }

  function addInk(amount: number, x: number, y: number): void {
    const gained = session.grantReward({ ink: amount });
    if (gained) session.addFloater(x, y - 28, gained, '#b9b2ff');
  }

  function killMonster(m: PlayState['monsters'][number]): void {
    m.dead = true;
    m.hp = 0;
    session.burst(
      m.x,
      m.y - 10,
      m.kind === 'slime' ? '#7fe7a0' : m.kind === 'eraser' ? '#d9dcf0' : '#b8d47a',
      14,
    );
    const inDungeon = session.inDungeon;
    const role = m.role ?? 'normal';

    if (role === 'tide') {
      m.respawnT = Infinity;
      session.tide.waveLeft = session.activeTideErasers();
      session.gainExp(m.exp);
      session.addInk(m.inkDrop ?? 1, m.x, m.y);
      if (session.tide.active && session.activeTideErasers() === 0) session.resolveTide(true);
      return;
    }

    const shore = strongholdAnchorPos(STRONGHOLD_BY_ID.pond);
    const recovered =
      !inDungeon &&
      session.side === 'hunt' &&
      m.kind === 'slime' &&
      Math.hypot(m.x - shore.x, m.y - shore.y) < 26 * TILE;
    if (recovered) {
      session.side = advanceQuest(session.side, 'slime', session.quest.stage);
      session.addToast('拾回名钉上的最后一横 · 回镇东北熔炉选灯或碑', COLOR.gold);
    }
    session.quest.totalKills++;
    session.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a');
    session.gainExp(m.exp);
    session.addInk(m.inkDrop ?? (m.kind === 'slime' ? 1 : 2), m.x, m.y);

    // 掉落（v1.5）：以素材为主，少数怪才直接掉金币；素材可在行商处卖出换金币
    const drops = rollMonsterDrops({ kind: m.kind, role, elite: m.elite === true }, session.rng.loot);
    const dropOffsets: [number, number][] = [
      [7, 0],
      [-7, 4],
      [0, -6],
      [0, 6],
    ];
    drops.forEach((d, i) => {
      const [dx, dy] = dropOffsets[i % dropOffsets.length]!;
      session.pickups.push({
        x: m.x + dx,
        y: m.y + dy,
        kind: d.kind,
        amount: d.amount,
        life: 40,
        bob: session.rng.effects() * 6,
      });
    });
    if (inDungeon && session.rng.loot() < 0.34) {
      const gained = session.grantReward({ potion: 1 });
      session.addToast(gained, '#9af0a0');
    }

    // 重生规则：地牢不回、已占据点内不回、守卫 12s、普通 17s（一格一格拼合）
    if (inDungeon) {
      m.respawnT = Infinity;
    } else if (m.strongholdId && session.strongholds[m.strongholdId as StrongholdId]?.captured) {
      m.respawnT = Infinity;
    } else if (role === 'guard') {
      m.respawnT = 12;
    } else {
      m.respawnT = 17;
    }

    if (!inDungeon && !session.flags.firstKill && (role === 'normal' || role === 'guard')) {
      session.flags.firstKill = true;
      session.addToast('魔物倒下后会在 17 秒后，于原地一格一格重新拼合……', COLOR.text);
    }
    if (!inDungeon && role === 'guard' && m.strongholdId) {
      const id = m.strongholdId as StrongholdId;
      const left = session.monsters.filter(
        (mm) => !mm.dead && mm.role === 'guard' && mm.strongholdId === id,
      ).length;
      if (left === 0)
        session.addToast(`「${STRONGHOLD_BY_ID[id].name}」的守卫已清除——去墨锚处落墨定稿`, COLOR.cyan);
    }

    // 主线：清剿 3 只（仅主世界普通/守卫魔物计入）——委托由米拉在阶段 3 正式派发
    if (!inDungeon && session.quest.stage === ST.CLEAR && (role === 'normal' || role === 'guard')) {
      session.quest.kills++;
      if (session.quest.kills >= 3) {
        session.quest.stage = ST.DUNGEON_DOOR;
        const gained = session.grantReward({ coin: 20, ink: 10 });
        session.addToast(`清剿委托尾款结清 · ${gained}`, COLOR.gold);
        session.addToast('任务更新：去东边森林深处调查腐朽地牢入口', COLOR.cyan);
        session.audio.play('quest');
        session.saveNow();
      } else {
        session.addToast(`清剿魔物 ${session.quest.kills}/3`, COLOR.text);
      }
    }
    if (recovered) session.saveNow();
  }

  function damagePlayer(dmg: number, from: Monster | null): void {
    const p = session.player;
    if (p.invulnT > 0 || session.mode !== 'play') return;
    // 像素改写：一格像素屏障挡下这一次伤害
    if (p.barrierT > 0) {
      p.barrierT = 0;
      p.invulnT = Math.max(p.invulnT, 0.7);
      session.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
      session.burst(p.x, p.y - 12, '#c9b8ff', 12);
      session.audio.play('explode');
      return;
    }
    // v1.6 星辉护体（主动技能）：护盾层数挡下一次伤害
    if (p.starlightT > 0 && p.starlightCharges > 0) {
      p.starlightCharges--;
      if (p.starlightCharges <= 0) p.starlightT = 0;
      p.invulnT = Math.max(p.invulnT, 0.8);
      session.addFloater(p.x, p.y - 38, '星辉护盾抵消！', '#9be6ff');
      session.burst(p.x, p.y - 12, '#9be6ff', 14);
      session.audio.play('shield');
      return;
    }
    p.hp = Math.max(0, p.hp - dmg);
    // Lv.2 被动「星辉余韵」+0.3s；每点再 +0.25s
    p.invulnT = (p.level >= 2 ? 1.25 : 0.95) + session.skills.ward * 0.25;
    p.hurtT = 0.26;
    p.flashT = 0.16;
    session.audio.play('hurt');
    session.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red);
    session.burst(p.x, p.y - 12, '#ff8b92', 6);
    if (from) {
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      session.activeCollision().moveWithCollision(p, (dx / d) * 9, (dy / d) * 9, 5);
    }
    if (p.hp <= 0) {
      session.mode = 'dead';
      session.deathT = 0;
      session.deathInDungeon = session.inDungeon;
      session.dialogue = null;
      session.projectiles = [];
      session.audio.play('death');
      session.addToast('你被击倒了……', COLOR.red);
    }
  }
  return { damageMonster, addInk, killMonster, damagePlayer };
}
