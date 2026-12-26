import { monsterImpact, playerImpact, protectionFlags, type ImpactOptions } from '../../combat';
import type { Monster } from '../../data';
import { COLOR, STRONGHOLD_BY_ID, TILE, strongholdAnchorPos, type StrongholdId } from '../../data';
import { advanceQuest } from '../../quests';

import { createMonsterDrops, type DropContext } from './pickupRewards';
import type { PlayState } from './state';

export function createInjuryAndLoot(
  session: Pick<
    PlayState,
    | 'audio'
    | 'entities'
    | 'spawnSlashArc'
    | 'burst'
    | 'player'
    | 'motion'
    | 'vitals'
    | 'activeCollision'
    | 'onBossDefeated'
    | 'killMonster'
    | 'inDungeon'
    | 'nightTide'
    | 'activeTideErasers'
    | 'gainExp'
    | 'addInk'
    | 'resolveTide'
    | 'side'
    | 'quest'
    | 'strongholds'
    | 'story'
    | 'quests'
    | 'monsters'
    | 'saveNow'
    | 'mode'
    | 'skills'
    | 'deathT'
    | 'deathInDungeon'
    | 'conversation'
    | 'projectiles'
  > & DropContext,
) {
  const { addInk, dropRewards } = createMonsterDrops(session);

  function damageMonster(
    m: PlayState['monsters'][number],
    dmg: number,
    source: 'sword' | 'fire' | 'skill',
    opts: ImpactOptions = {},
  ): number | null {
    if (m.dead) return null;
    const receipt = session.entities.damageMonster(m, dmg);
    if (!receipt) return null;
    const impact = monsterImpact(m, session.player, source, opts, receipt.lethal);
    const { crit, color, scale, displacement } = impact;
    m.hurtT = impact.hurtT;
    m.flashT = impact.flashT;
    m.lastCrit = crit;
    session.audio.play(impact.sound);
    session.addFloater(
      m.x + (session.rng.effects() - 0.5) * 8,
      m.y - impact.textOffset,
      crit ? `-${dmg}!` : `-${dmg}`,
      color,
      { crit, scale },
    );
    session.spawnSlashArc(m.x, m.y - impact.arcOffset, 0, impact.radius, 0, impact.arcColor, color, 0.22, 'hit');
    session.burst(m.x, m.y - 10, impact.burstColor, impact.particles);
    if (crit) session.burst(m.x, m.y - 14, '#fff3b0', 6);
    if (displacement) session.activeCollision().moveWithCollision(m, displacement.dx, displacement.dy, 4.5);
    if (impact.stunT !== null) m.stunT = impact.stunT;
    if (impact.defeat === 'boss') session.onBossDefeated(m);
    if (impact.defeat === 'monster') session.killMonster(m);
    return dmg;
  }

  function killMonster(m: PlayState['monsters'][number]): void {
    const permanent =
      session.inDungeon ||
      Boolean(m.strongholdId && session.strongholds[m.strongholdId as StrongholdId]?.captured);
    if (!session.entities.defeatMonster(m, permanent)) return;
    session.burst(
      m.x,
      m.y - 10,
      m.kind === 'slime' ? '#7fe7a0' : m.kind === 'eraser' ? '#d9dcf0' : '#b8d47a',
      14,
    );
    const inDungeon = session.inDungeon;
    const role = m.role ?? 'normal';

    if (role === 'tide') {
      const outcome = session.nightTide.advance(0, session.activeTideErasers());
      session.gainExp(m.exp);
      session.addInk(m.inkDrop ?? 1, m.x, m.y);
      if (outcome === 'defended') session.resolveTide(true);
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
    session.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a');
    session.gainExp(m.exp);
    session.addInk(m.inkDrop ?? (m.kind === 'slime' ? 1 : 2), m.x, m.y);

    dropRewards(m, inDungeon);

    if (!inDungeon && (role === 'normal' || role === 'guard') && session.story.recordKill()) {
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
    const clear = session.quests.defeat(role, inDungeon);
    if (clear) {
      if (clear.reward) {
        const gained = session.grantReward(clear.reward);
        session.addToast(`清剿委托尾款结清 · ${gained}`, COLOR.gold);
        session.addToast('任务更新：去东边森林深处调查腐朽地牢入口', COLOR.cyan);
        session.audio.play('quest');
        session.saveNow();
      } else {
        session.addToast(`清剿魔物 ${clear.kills}/3`, COLOR.text);
      }
    }
    if (recovered) session.saveNow();
  }

  function damagePlayer(dmg: number, from: Monster | null): void {
    const p = session.player;
    if (session.mode !== 'play') return;
    const hit = session.vitals.damage(dmg, protectionFlags(p));
    if (!hit) return;
    const impact = playerImpact(p, session.skills.ward, from, hit);
    session.motion.receiveHit(impact.timers);
    if (impact.kind === 'barrier') {
      session.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
      session.burst(p.x, p.y - 12, '#c9b8ff', 12);
      session.audio.play('explode');
      return;
    }
    // v1.6 星辉护体（主动技能）：护盾层数挡下一次伤害
    if (impact.kind === 'starlight') {
      session.addFloater(p.x, p.y - 38, '星辉护盾抵消！', '#9be6ff');
      session.burst(p.x, p.y - 12, '#9be6ff', 14);
      session.audio.play('shield');
      return;
    }
    session.audio.play('hurt');
    session.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red);
    session.burst(p.x, p.y - 12, '#ff8b92', 6);
    if (impact.displacement) {
      const { dx, dy } = impact.displacement;
      session.motion.displace(session.activeCollision(), dx, dy);
    }
    if (impact.lethal) {
      session.mode = 'dead';
      session.deathT = 0;
      session.deathInDungeon = session.inDungeon;
      session.conversation.close();
      session.projectiles = [];
      session.audio.play('death');
      session.addToast('你被击倒了……', COLOR.red);
    }
  }
  return { damageMonster, addInk, killMonster, damagePlayer };
}
