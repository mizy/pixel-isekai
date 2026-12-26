import { sessionPort } from './ports';
import { present, type DamageListener } from './battleFeedback';
import { monsterImpact, playerImpact, protectionFlags, type ImpactOptions } from '../../combat';
import type { Monster } from '../../data';
import { COLOR, STRONGHOLD_BY_ID, TILE, strongholdAnchorPos, type StrongholdId } from '../../data';
import type { createAdvancement } from './advancement';

import { createMonsterDrops, type DropContext } from './pickupRewards';
import type { PlayState } from './state';

export const injuryAndLootPort = sessionPort(
  ['flight', 'conversation', 'entities', 'motion', 'player', 'projectiles', 'inDungeon',
    'skills', 'quests', 'strongholds', 'nightTide', 'story', 'audio', 'monsters', 'saveNow',
    'vitals', 'side', 'burst', 'spawnSlashArc', 'activeCollision', 'onBossDefeated',
    'killMonster', 'activeTideErasers', 'resolveTide', 'drops', 'addToast', 'addFloater',
    'grantReward', 'rng', 'gainExp', 'addInk'],
  ['deathT', 'deathInDungeon', 'mode'],
);

export function createInjuryAndLoot(
  session: Pick<
    PlayState,
    | 'flight'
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
    | 'resolveTide'
    | 'side'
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
  > & DropContext & ReturnType<typeof createAdvancement> & Pick<ReturnType<typeof createMonsterDrops>, 'addInk'>,
) {
  const { addInk, dropRewards } = createMonsterDrops(session);

  let listeners: Set<DamageListener> | null = null;
  const onDamage = (listener: DamageListener) => {
    const scene = listeners;
    scene?.add(listener);
    return () => { scene?.delete(listener); };
  };
  const offDamage = (listener: DamageListener) => { listeners?.delete(listener); };
  let cleanup: (() => void)[] = [];
  function resetDamageFeedback(active: boolean) {
    for (const off of cleanup) off();
    listeners?.clear();
    listeners = active ? new Set() : null;
    cleanup = active ? [
      onDamage(e => session.audio.play(e.sound)),
      onDamage(({ x, y, textOffset, dmg, color, crit, scale }) => session.addFloater(
        x + (session.rng.effects() - 0.5) * 8, y - textOffset,
        crit ? `-${dmg}!` : `-${dmg}`, color, { crit, scale },
      )),
      onDamage(e => session.spawnSlashArc(
        e.x, e.y - e.arcOffset, 0, e.radius, 0, e.arcColor, e.color, 0.22, 'hit',
      )),
      onDamage(e => session.burst(e.x, e.y - 10, e.burstColor, e.particles)),
      onDamage(e => { if (e.crit) session.burst(e.x, e.y - 14, '#fff3b0', 6); }),
    ] : [];
  }
  resetDamageFeedback(true);

  function damageMonster(
    m: Readonly<Monster>,
    dmg: number,
    source: 'sword' | 'fire' | 'ice' | 'skill',
    opts: ImpactOptions = {},
  ): number | null {
    if (m.dead) return null;
    const receipt = session.entities.damageMonster(m, dmg, 'impact');
    if (!receipt) return null;
    const impact = monsterImpact(m, session.player, source, opts, receipt.lethal);
    const { displacement } = impact;
    if (!receipt.receiveHit(impact)) return null;
    const { x, y } = m;
    const scene = listeners;
    const collision = displacement ? session.activeCollision() : null;
    if (!receipt.finishHit(displacement, impact.stunT, collision)) return null;
    if (impact.defeat === 'boss') session.onBossDefeated(m);
    if (impact.defeat === 'monster') session.killMonster(m);
    if (scene === listeners && scene) {
      const { displacement: _, defeat, stunT, hurtT, flashT, ...style } = impact;
      const event = Object.freeze({ x, y, dmg, source, ...style });
      for (const listener of [...scene]) {
        if (scene.has(listener)) present(() => listener(event));
      }
    }
    return dmg;
  }

  function killMonster(m: Readonly<Monster>): void {
    const permanent =
      session.inDungeon ||
      Boolean(m.strongholdId && session.strongholds[m.strongholdId as StrongholdId]?.captured);
    if (!session.entities.defeatMonster(m, permanent)) return;
    const effects: Array<() => void> = [];
    const defer = (effect: () => void) => { effects.push(effect); };
    defer(() => session.burst(
      m.x,
      m.y - 10,
      m.kind === 'slime' ? '#7fe7a0' : m.kind === 'eraser' ? '#d9dcf0' : '#b8d47a',
      14,
    ));
    const inDungeon = session.inDungeon;
    const role = m.role ?? 'normal';

    if (role === 'tide') {
      const outcome = session.nightTide.advance(0, session.activeTideErasers());
      session.gainExp(m.exp, defer);
      session.addInk(m.inkDrop ?? 1, m.x, m.y, defer);
      if (outcome === 'defended') session.resolveTide(true);
      effects.forEach(present);
      return;
    }

    const shore = strongholdAnchorPos(STRONGHOLD_BY_ID.pond);
    const recovered =
      !inDungeon &&
      session.side === 'hunt' &&
      m.kind === 'slime' &&
      Math.hypot(m.x - shore.x, m.y - shore.y) < 26 * TILE;
    if (recovered) {
      session.quests.advanceSide('slime');
      defer(() => session.addToast('拾回名钉上的最后一横 · 回镇东北熔炉选灯或碑', COLOR.gold));
    }
    defer(() => session.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a'));
    session.gainExp(m.exp, defer);
    session.addInk(m.inkDrop ?? (m.kind === 'slime' ? 1 : 2), m.x, m.y, defer);

    dropRewards(m, inDungeon, defer);

    if (!inDungeon && (role === 'normal' || role === 'guard') && session.story.recordKill()) {
      defer(() => session.addToast('魔物倒下后会在 17 秒后，于原地一格一格重新拼合……', COLOR.text));
    }
    if (!inDungeon && role === 'guard' && m.strongholdId) {
      const id = m.strongholdId as StrongholdId;
      const left = session.monsters.filter(
        (mm) => !mm.dead && mm.role === 'guard' && mm.strongholdId === id,
      ).length;
      if (left === 0)
        defer(() => session.addToast(`「${STRONGHOLD_BY_ID[id].name}」的守卫已清除——去墨锚处落墨定稿`, COLOR.cyan));
    }

    // 主线：清剿 3 只（仅主世界普通/守卫魔物计入）——委托由米拉在阶段 3 正式派发
    const clear = session.quests.defeat(role, inDungeon);
    if (clear) {
      if (clear.reward) {
        const gained = session.grantReward(clear.reward);
        defer(() => session.addToast(`清剿委托尾款结清 · ${gained}`, COLOR.gold));
        defer(() => session.addToast('任务更新：去东边森林深处调查腐朽地牢入口', COLOR.cyan));
        defer(() => session.audio.play('quest'));
        session.saveNow();
      } else {
        defer(() => session.addToast(`清剿魔物 ${clear.kills}/3`, COLOR.text));
      }
    }
    if (recovered) session.saveNow();
    effects.forEach(present);
  }

  function damagePlayer(dmg: number, from: Monster | null): void {
    const p = session.player;
    if (session.mode !== 'play') return;
    const hit = session.vitals.damage(dmg, protectionFlags(p));
    if (!hit) return;
    const impact = playerImpact(p, session.skills.ward, from, hit);
    session.motion.receiveHit(impact.timers);
    if (impact.kind === 'barrier') {
      present(() => session.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff'));
      present(() => session.burst(p.x, p.y - 12, '#c9b8ff', 12));
      present(() => session.audio.play('explode'));
      return;
    }
    // v1.6 星辉护体（主动技能）：护盾层数挡下一次伤害
    if (impact.kind === 'starlight') {
      present(() => session.addFloater(p.x, p.y - 38, '星辉护盾抵消！', '#9be6ff'));
      present(() => session.burst(p.x, p.y - 12, '#9be6ff', 14));
      present(() => session.audio.play('shield'));
      return;
    }
    if (impact.displacement) {
      const { dx, dy } = impact.displacement;
      session.motion.displace(session.activeCollision(), dx, dy);
    }
    if (impact.lethal) {
      session.mode = 'dead';
      session.deathT = 0;
      session.deathInDungeon = session.inDungeon;
      session.conversation.close();
      session.flight.clear();
    }
    present(() => session.audio.play('hurt'));
    present(() => session.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red));
    present(() => session.burst(p.x, p.y - 12, '#ff8b92', 6));
    if (impact.lethal) {
      present(() => session.audio.play('death'));
      present(() => session.addToast('你被击倒了……', COLOR.red));
    }
  }
  return { onDamage, offDamage, resetDamageFeedback, damageMonster, addInk, killMonster, damagePlayer };
}
