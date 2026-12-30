import { receiveStrike } from './receiveStrike';
import { sessionPort } from './ports';
import { present, contactFeedback, weaponFlourish, hammerContact, hurtFeedback, type DamageListener } from './battleFeedback';
import { resolveMonsterHit, type ImpactOptions } from '../../combat';
import type { Monster } from '../../data';
import { contactSurface, armorStyle, pickHuntWeapon, WEAPON_BY_ID, huntQuality, kitBonus, SPEAR_SALVAGE, SPELL_EFFECTS, COLOR, STRONGHOLD_BY_ID, TILE, strongholdAnchorPos, type StrongholdId } from '../../data';
import type { createAdvancement } from './advancement';

import { createMonsterDrops, type DropContext } from './pickupRewards';
import type { PlayState } from './state';

export const injuryAndLootPort = sessionPort(
  ['progression','actions','activeMonsters', 'gear', 'pages', 'valley', 'settleValleyGuard', 'particles', 'flight', 'conversation', 'entities', 'motion', 'player', 'projectiles', 'inDungeon',
    'skills', 'quests', 'strongholds', 'nightTide', 'story', 'audio', 'monsters', 'saveNow',
    'vitals', 'side', 'burst', 'addShake', 'spawnSlashArc', 'activeCollision', 'engageBoss', 'onBossDefeated',
    'killMonster', 'activeTideErasers', 'resolveTide', 'drops', 'addToast', 'addFloater',
    'grantReward', 'rng', 'gainExp', 'addInk'],
  ['deathT', 'deathInDungeon', 'mode'],
);

export function createInjuryAndLoot(
  session: Pick<
    PlayState,
    | 'actions'
    | 'progression'
    | 'gear'
    | 'particles'
    | 'pages'
    | 'valley'
    | 'settleValleyGuard'
    | 'flight'
    | 'audio'
    | 'entities'
    | 'addShake'
    | 'spawnSlashArc'
    | 'burst'
    | 'player'
    | 'motion'
    | 'vitals'
    | 'activeMonsters'
    | 'activeCollision'
    | 'engageBoss'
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
  > & Pick<PlayState, 'rng'> & DropContext & ReturnType<typeof createAdvancement> & Pick<ReturnType<typeof createMonsterDrops>, 'addInk'>,
  enqueue?: (command: () => void) => void,
  hitNotifying = () => false,
) {
  const { addInk, dropRewards } = createMonsterDrops(session);

  let notifying = false;
  let listeners: Map<DamageListener, symbol> | null = null;
  const subscribe = (scene: typeof listeners) => (listener: DamageListener) => {
    if (scene !== listeners) return () => {};
    const token = scene?.get(listener) ?? Symbol();
    scene?.set(listener, token);
    return () => { if (scene?.get(listener) === token) scene.delete(listener); };
  };
  let onDamage = subscribe(null);
  let offDamage = (_listener: DamageListener) => {};
  let cleanup: (() => void)[] = [];
  function resetDamageFeedback(active: boolean) {
    for (const off of cleanup) off();
    listeners?.clear();
    listeners = active ? new Map() : null;
    const scene = listeners;
    onDamage = subscribe(scene);
    offDamage = listener => { scene?.delete(listener); };
    cleanup = active ? [
      onDamage(e => {
        const {audio}=contactFeedback(e);
        if (typeof audio!=='string' && session.audio.battle) session.audio.battle(audio);
        else session.audio.play(e.sound);
      }),
      onDamage(({ x, y, textOffset, dmg, color, crit, scale }) => session.addFloater(
        x + (session.rng.effects() - 0.5) * 8, y - textOffset,
        crit ? `-${dmg}!` : `-${dmg}`, color, { crit, scale },
      )),
      onDamage(e => {
        const {arc:a}=contactFeedback(e);
        session.spawnSlashArc(a.x, a.y, a.angle, a.radius, a.sweep, a.color, a.accent, a.maxT, a.kind);
      }),
      onDamage(e => {
        if (!e.flourish) return;
        for (const a of e.flourish.arcs)
          session.spawnSlashArc(a.x, a.y, a.angle, a.radius, a.sweep, a.color, a.accent, a.maxT, a.kind, a.reverse);
        if (e.flourish.first) {
          const { name, serial, color } = e.flourish;
          session.addFloater(e.x, e.y - 65, '「' + name + '」', color);
          session.addToast('武器 #' + serial + ' 获名「' + name + '」', color);
        }
      }),
      onDamage(e => session.burst(e.physical?.point.x ?? e.x, e.physical ? e.physical.point.y - e.physical.point.z : e.y - 10, e.burstColor, e.particles)),
      onDamage(e => { if ((e.source === 'fire' || e.source === 'ice') && SPELL_EFFECTS[e.source].impact.frost) session.particles?.frost(e.x, e.y - 10); }),
      onDamage(e => { if (e.crit) session.burst(e.x, e.y - 14, '#fff3b0', 6); }),
    ] : [];
  }
  resetDamageFeedback(true);

  function damageMonster(
    m: Readonly<Monster>,
    dmg: number,
    source: import('../../combat').DamageSource,
    opts: ImpactOptions & {practice?:import('../../progression').PracticeAction} = {},
  ): number | 'queued' | null {
    const scene = listeners;
    if (!scene || m.dead || !Number.isFinite(dmg) || dmg <= 0 ||
        !Number.isFinite(opts.stun ?? 0) || !Number.isFinite(opts.kb ?? 0) ||
        session.entities.monsterTracked?.(m) === false) return null;
    if (notifying || hitNotifying()) {
      const enrollment = session.entities.monsterActions(m);
      const copy = { ...opts };
      if (!enrollment || !enqueue) return null;
      enqueue(() => {
        if (scene === listeners && enrollment === session.entities.monsterActions(m) && session.activeMonsters().includes(m))
          damageMonster(m, dmg, source, copy);
      });
      return 'queued';
    }
    if (source === 'sword') dmg += session.pages?.relics.setBonus() ?? 0;
    const { x, y } = m;
    const { amount, impact } = resolveMonsterHit(m, session.player, source, dmg, opts);
    dmg = amount;
    const collision = impact.displacement ? session.activeCollision() : null;
    if (!session.entities.damageMonster(m, dmg, { ...impact, collision, ...(opts.launch && {launch:true}) })) return null;
    if (opts.practice) session.progression?.training.credit(opts.practice);
    const proof = source === 'sword' && opts.practice && dmg > 0
      ? session.actions?.weaponContact?.(opts.practice, m, !!impact.defeat) : undefined;
    const earned = proof?.first && session.gear.awardWeapon(proof.item, proof.deed);
    const flourish = proof && (!proof.first || earned) ? weaponFlourish(proof, session.player, x, y) : undefined;
    if (source === 'sword' && !impact.defeat) session.pages?.relics.queue(m, dmg);
    const note = impact.defeat && !session.valley ? session.pages?.observe(m.kind) : undefined;
    if (impact.defeat === 'boss') session.onBossDefeated(m);
    else if (session.inDungeon && m.role === 'boss' && !m.bossActive) session.engageBoss(m);
    if (impact.defeat === 'monster') session.killMonster(m);
    if (scene === listeners && scene) {
      if (earned) session.saveNow();
      if (note) present(() => session.addToast('画册收录 · ' + note));
      const { displacement: _, defeat, stunT, hurtT, flashT, ...style } = impact;
      const event = Object.freeze({ x, y, dmg, source, ...(opts.physical && {physical:opts.physical}), ...(flourish && {flourish}), surface:Object.freeze(contactSurface(m)), ...style });
      notifying = true;
      try {
        for (const [listener, token] of [...scene]) {
          if (scene.get(listener) === token) present(() => listener(event));
        }
      } finally {
        notifying = false;
      }
    }
    return dmg;
  }

  function killMonster(m: Readonly<Monster>): void {
    if(session.valley){session.settleValleyGuard(m);return;}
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
    const relic=session.pages?.relics.drop(!!m.elite,session.rng.loot);
    if(relic)defer(()=>{
      session.burst(m.x,m.y-10,'#ffe79a',32);
      session.addFloater(m.x,m.y-56,'★ '+relic,'#ffe79a');
      session.addToast('自动佩戴 · '+relic);
    });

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
    const pool = m.fieldBoss === 'slime_king' || m.fieldBoss === 'moon_water_demon' ? 'wind'
      : m.fieldBoss === 'stone_guardian' ? 'edge'
      : m.wolfKing ? 'wolfKing' : 'elite';
    const find = m.elite && !inDungeon ? session.gear.collectSpear(session.rng.loot, pool, pool === 'elite' ? 'elite' : 'boss') : undefined;
    const full = !find && m.elite && !inDungeon && session.gear.spearFull();
    // Only these pools guarantee a duplicate-eligible ordinary spear. Never remove an owned item.
    const salvage = full && (pool === 'wind' || pool === 'edge') &&
      session.gear.read().ownedWeapons.includes('apprentice_sword');
    if (salvage) {
      const gained = session.grantReward(SPEAR_SALVAGE);
      defer(() => session.addToast('枪栏已满 · 新掉落分解 · ' + gained, COLOR.gold));
    } else if (full) defer(() => session.addToast('长枪栏已满 · 未收取新长枪', COLOR.gold));
    if (find) defer(() => session.addToast((m.wolfKing ? '狼王拾取 · ' : m.fieldBoss ? m.name + ' · ' : '精英掉落 · ') + find.name + ' · 行囊查看', COLOR.gold));
    if (m.kind === 'forest_wolf' && m.elite && !m.wolfKing)
      defer(() => session.addToast('北偏东有银鬃狼王 · 连闪两次', COLOR.cyan));
    const bossKit = m.elite && !inDungeon && pool !== 'elite' && session.gear.read().ownedWeapons.includes('apprentice_sword');
    if (bossKit) {
      const style = m.fieldBoss === 'moon_water_demon' ? '银鬃戒' : pool === 'wind' ? '星火戒' : pool === 'edge' ? '星火甲' : '银鬃甲';
      const reward = session.gear.collectKit(style,session.rng.forge);
      defer(()=>session.addToast(reward+' · 装备→'+(armorStyle(style)?'衣服':'裤子'),COLOR.gold));
    }
    const hunt=session.rng.hunt;
    const eligible=m.elite && !inDungeon && session.gear.read().ownedWeapons.includes('apprentice_sword');
    let collected=false;
    if(eligible && (bossKit || hunt()<.2)) {
      const id=!bossKit ? pickHuntWeapon(hunt())
        : m.fieldBoss==='moon_water_demon'?'hunting_bow'
        : m.fieldBoss==='stone_guardian'?'oak_staff':'boxing_gloves';
      const item=session.gear.collectHunt(id,bossKit?'boss':'elite',hunt);
      if(item?.hunt) {
        collected=true;
        const quality=huntQuality(item.hunt);
        const color=quality==='传奇'?'#ffb44d':quality==='史诗'?'#e9aaff':quality==='稀有'?'#91caff':quality==='精良'?'#90edb1':COLOR.text;
        const name=quality+' · '+WEAPON_BY_ID[id].name+' #'+item.serial;
        defer(()=>session.addFloater(m.x,m.y-70,name,color));
        defer(()=>session.addToast(name+' · 行囊比较',color));
      } else defer(()=>session.addToast('猎装栏已满 · 请分解备用猎装后再挑战',COLOR.gold));
    }
    if (recovered || find || salvage || bossKit || collected) session.saveNow();
    effects.forEach(present);
  }

  function damagePlayer(dmg: number, from: Monster | null): void {
    const p = session.player;
    if (session.mode !== 'play') return;
    const result = receiveStrike(session, dmg, from, kitBonus(session.gear?.read().equipment.kit).guard, damageMonster);
    if (!result || result.kind === 'parry') return;
    const { impact } = result;
    dmg = result.dmg;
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
    if(impact.lethal){
      const past=session.pages?.rewind();
      if(past){
        session.motion.respawn(past);
        session.vitals.heal(past.hp);
        present(()=>session.addToast('回忆指环 · 回到三秒前'));
        return;
      }
    }
    if(from)session.pages?.relics.queue(from,dmg,true);
    session.pages?.hurt();
    if (impact.displacement) {
      const { dx, dy } = impact.displacement;
      session.motion.displace(session.activeCollision(), dx, dy);
    }
    if (from?.kind === 'goblin_king') {
      const { arc: a, shake } = hammerContact(from, p);
      present(() => session.spawnSlashArc(a.x, a.y, a.angle, a.radius, a.sweep, a.color, a.accent, a.maxT, a.kind));
      present(() => session.addShake(shake.magnitude, shake.seconds, shake.angle));
    }
    if (impact.lethal) {
      session.particles?.stopCharge?.();
      session.progression?.training.clear();
      session.mode = 'dead';
      session.deathT = 0;
      session.deathInDungeon = session.inDungeon;
      session.conversation.close();
      session.flight.clear();
    }
    present(() => {
      if (!session.audio.battle) return session.audio.play('hurt');
      const heavy = from ? contactSurface(from).massive : false;
      session.audio.battle(hurtFeedback(heavy));
    });
    present(() => session.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red));
    present(() => session.burst(p.x, p.y - 12, '#ff8b92', 6));
    if (impact.lethal) {
      present(() => session.audio.play('death'));
      present(() => session.addToast('你被击倒了……', COLOR.red));
    }
  }
  return { notifying: () => notifying || hitNotifying(), get onDamage() { return onDamage; }, get offDamage() { return offDamage; }, resetDamageFeedback, damageMonster, addInk, killMonster, damagePlayer };
}
