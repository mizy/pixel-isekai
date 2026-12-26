import { sessionPort } from './ports';
import { present } from './battleFeedback';
import { spawnBurst } from '../../effects';
import { nextTideTime, strongholdIncome, tideExpiryImpact } from '../../world';
import {
  COLOR,
  FERRY_REWARDS,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  TILE,
  WORLD,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { ST } from '../../story';
import { TIDE_WAVE_HP } from '../../characters';
import type { PlayState } from './state';

export const nightTidesPort = sessionPort(
  ['lowDetail', 'quest', 'day', 'tide', 'occupation', 'world', 'entities', 'particles',
    'floaters', 'viewW', 'viewH', 'player', 'equipment', 'flags', 'hasAdventurerOutfit', 'rng',
    'gear', 'toasts', 'pendingIncome', 'quests', 'strongholds', 'nightTide', 'story', 'audio',
    'openSpawnPos', 'createMonster', 'createGuard', 'addToast', 'saveNow', 'side',
    'spawnTideWave', 'reconcileProgress', 'capturedStrongholds', 'burst', 'absTime',
    'waitingForPond', 'nextTideAbsTime', 'startTide', 'suppressAroundStronghold', 'addFloater',
    'activeTideErasers', 'resolveTide', 'grantReward', 'clearTideErasers', 'openNearWorld',
    'loseStronghold'],
  ['bannerT', 'bannerTitle', 'bannerSub', 'glitchT', 'nextTideAbs', 'monsters'],
);

export function createNightTides(
  session: ReturnType<typeof nightTidesPort>,
) {
  // ---------- 反馈工具 ----------
  function addToast(text: string, color: string = COLOR.text): void {
    if (session.toasts.some(t=>t.text===text)) return;
    session.toasts.push({ text, t: 2.8, color });
    if (session.toasts.length > 8) session.toasts.splice(1,1);
  }

  function addFloater(
    x: number,
    y: number,
    text: string,
    color: string,
    opts: { crit?: boolean; scale?: number } = {},
  ): void {
    session.floaters.push({
      x,
      y,
      text,
      color,
      life: opts.crit ? 1.05 : 0.9,
      maxLife: opts.crit ? 1.05 : 0.9,
      crit: opts.crit,
      scale: opts.scale,
    });
    if (session.floaters.length > 24) session.floaters.shift();
  }

  function burst(x: number, y: number, color: string, count: number): void {
    const distant = Math.abs(x - session.player.x) > session.viewW / 2 ||
      Math.abs(y - session.player.y) > session.viewH / 2;
    spawnBurst(session.particles, () => session.rng.effects(), x, y, color, count, distant, session.lowDetail);
  }

  // ---------- 第三幕：据点 / 墨 / 夜潮系统 ----------
  function capturedStrongholds(): StrongholdId[] {
    return STRONGHOLDS.filter((s) => session.strongholds[s.id]!.captured).map((s) => s.id);
  }

  function activeTideErasers(): number {
    let n = 0;
    for (const m of session.monsters) if (!m.dead && m.role === 'tide') n++;
    return n;
  }

  /** 严格晚于当前时刻的下一个夜潮绝对时刻（每夜 21 / 23 / 01 / 03 时） */
  function nextTideAbsTime(): number {
    return nextTideTime(session.day, session.absTime());
  }

  function updateStrongholdEconomy(): void {
    const now = session.absTime();
    for (const def of STRONGHOLDS) {
      const st = session.strongholds[def.id]!;
      const plan = strongholdIncome(st, now);
      if (!plan) continue;
      if (!plan.reward) {
        session.occupation.schedule(def.id, plan.nextYieldAbs);
        continue;
      }
      const gained = session.grantReward(plan.reward);
      session.occupation.schedule(def.id, plan.nextYieldAbs);
      const pending = session.pendingIncome.find((msg) => msg.name === def.name && msg.gained === gained);
      if (pending) pending.count++;
      else session.pendingIncome.push({ name: def.name, gained, count: 1 });
      present(() => session.audio.play('coin'));
    }
  }

  function onNewDay(): void {
    present(() => session.addToast(`第 ${session.day} 天 · 画布翻开了新的一页`, COLOR.textDim));
  }

  function updateTides(dt: number): void {
    if (session.tide.active && session.tide.strongholdId) {
      const id = session.tide.strongholdId;
      const st = session.strongholds[id]!;
      if (!st.captured) {
        session.clearTideErasers();
        session.nightTide.reset();
        session.nextTideAbs = session.nextTideAbsTime();
        return;
      }
      const outcome = session.nightTide.advance(dt, session.activeTideErasers());
      if (outcome === 'defended' || outcome === 'expired') session.resolveTide(outcome === 'defended');
      return;
    }
    // 未进行夜潮：到点才触发（没有据点则直接跳过该时段；离线不结算）
    if (session.absTime() >= session.nextTideAbs - 0.0001) {
      if (session.capturedStrongholds().length > 0) session.startTide();
      else session.nextTideAbs = session.nextTideAbsTime();
    }
  }

  function waitingForPond(): boolean {
    return session.side === 'light' || session.side === 'stone';
  }

  function startTide(): void {
    const wave = session.nightTide.start(
      session.capturedStrongholds(),
      session.strongholds,
      session.waitingForPond(),
      session.entities.canSpawnMonsters,
    );
    if (!wave) return;
    const { id, count } = wave;
    session.occupation.tide(id, session.absTime());
    session.nextTideAbs = session.nextTideAbsTime();
    session.spawnTideWave(id, count, false);
    present(() => session.audio.play('quest'));
    present(() => session.audio.play('hurt'));
    session.saveNow();
  }

  function spawnTideWave(id: StrongholdId, count: number, _banner: boolean): void {
    if (count <= 0 || !session.entities.canSpawnMonsters(count)) return;
    const def = STRONGHOLD_BY_ID[id];
    const anchor = strongholdAnchorPos(def);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.6;
      const pos = session.openNearWorld(anchor.x + Math.cos(ang) * 84, anchor.y + Math.sin(ang) * 78);
      const m = session.createMonster('eraser', pos.x, pos.y, 'tide', {
        strongholdId: id,
        hp: TIDE_WAVE_HP + (session.day - 1) * 2,
        inkDrop: 1,
        attackCd: 3.4,
        homeX: anchor.x,
        homeY: anchor.y,
      });
      session.monsters.push(m);
    }
  }

  function openNearWorld(x: number, y: number): { x: number; y: number } {
    for (let i = 0; i < 14; i++) {
      const a = i * 0.52;
      const r = i === 0 ? 0 : 12 + i * 5;
      const nx = Math.max(24, Math.min(WORLD - 24, x + Math.cos(a) * r));
      const ny = Math.max(24, Math.min(WORLD - 24, y + Math.sin(a) * r));
      const kind = session.world.tileKindAt(Math.floor(nx / TILE), Math.floor(ny / TILE));
      if (!session.world.circleBlocked(nx, ny, 5) && kind !== 'water' && kind !== 'void')
        return { x: nx, y: ny };
    }
    return { x: Math.max(24, Math.min(WORLD - 24, x)), y: Math.max(24, Math.min(WORLD - 24, y)) };
  }

  function damageAnchor(m: PlayState['monsters'][number]): void {
    const id = m.strongholdId as StrongholdId | undefined;
    if (!id || !session.tide.active || session.tide.strongholdId !== id) return;
    const def = STRONGHOLD_BY_ID[id];
    const st = session.strongholds[id]!;
    const pos = strongholdAnchorPos(def);
    present(() => session.burst(pos.x, pos.y - 12, '#ff7ad9', 10));
    present(() => session.addFloater(pos.x, pos.y - 36, '墨锚受损！', '#ff9ab0'));
    if (session.nightTide.damage(id)) {
      session.occupation.adjust(id, -1);
      present(() => session.addToast(
        `墨锚受损！${def.name} 稳定度 -1（${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}）`,
        COLOR.red,
      ));
      present(() => session.audio.play('hurt'));
      session.glitchT = Math.max(session.glitchT, 0.5);
      // 稳定度归零的失守判定放到夜潮结算时（守住并清完波次可恢复，不提前判负）
      session.saveNow();
    }
  }

  function clearTideErasers(): void {
    session.monsters = session.monsters.filter((m) => {
      if (m.role !== 'tide') return true;
      session.entities.releaseMonster(m);
      return false;
    });
  }

  function resolveTide(defended: boolean): void {
    const id = session.tide.strongholdId;
    if (!id) {
      session.nightTide.reset();
      session.nextTideAbs = session.nextTideAbsTime();
      return;
    }
    const def = STRONGHOLD_BY_ID[id];
    const st = session.strongholds[id]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const wasDamaged = session.tide.damaged;
    const expiry = tideExpiryImpact(st.stability, wasDamaged);
    // A lost anchor needs a whole guard wave. Leave the expired tide pending
    // until the pool has room, before modifying stability, flags or saves.
    if (!defended && st.captured && expiry.lost &&
        !canReplaceTide(def.guardCount)) return;
    session.clearTideErasers();
    session.nightTide.reset();
    session.nextTideAbs = session.nextTideAbsTime();
    if (!st.captured) {
      session.saveNow();
      return;
    }
    if (defended) {
      session.story.defendTide();
      if (id === 'pond' && session.quests.advanceSide('defendPond')) {
        if (session.side === 'lit') {
          session.gear.grantAccessory('boots');
          const gained = session.grantReward(FERRY_REWARDS.light);
          present(() => session.addToast(`渡灯照亮归路 · 旅人靴（移速 +10%）· ${gained}`, COLOR.gold));
        } else if (session.side === 'engraved') {
          session.gear.grantAccessory('amulet');
          const gained = session.grantReward(FERRY_REWARDS.stone);
          present(() => session.addToast(`石碑记住小芦 · 星辉护符（回魔 +0.4）· ${gained}`, COLOR.gold));
        }
      }
      if (wasDamaged) session.occupation.adjust(id, 1);
      const gained = session.grantReward(st.anchorLevel >= 2 ? { ink: 4, coin: 8 } : { ink: 2, coin: 5 });
      session.bannerT = 3.0;
      session.bannerTitle = `守夜成功 · ${def.name}`;
      session.bannerSub = `墨锚稳定度 ${st.stability}/${maxStab} · 已守住 ${session.flags.tidesDefended} 次夜潮`;
      present(() => session.addToast(`守夜成功！${def.name} · ${gained}`, COLOR.cyan));
      present(() => session.audio.play('quest'));
    } else {
      session.story.failTide();
      if (expiry.additionalLoss) session.occupation.adjust(id, -1);
      session.bannerT = 3.2;
      session.bannerTitle = `夜潮未守 · ${def.name}`;
      const loss = wasDamaged
        ? `此前已受损（${st.stability}/${maxStab}），结算不再扣`
        : `稳定度 -1（${st.stability}/${maxStab}）`;
      session.bannerSub = `${loss} · 清完擦除团才能守住并恢复`;
      present(() => session.addToast(`夜潮未守：${def.name} ${loss}`, COLOR.red));
      present(() => session.audio.play('hurt'));
      if (st.stability <= 0) session.loseStronghold(id);
    }
    session.reconcileProgress();
    session.saveNow();
  }

  function canReplaceTide(count: number): boolean {
    return session.entities.canSpawnMonsters(count, session.monsters.filter(m => m.role === 'tide'));
  }

  /** 据点失守：回到未占领、可重新落墨；不丢等级 / 装备 / 主线进度 */
  function loseStronghold(id: StrongholdId): void {
    const st = session.strongholds[id]!;
    if (!st.captured) return;
    const def = STRONGHOLD_BY_ID[id];
    if (!canReplaceTide(def.guardCount)) return;
    session.occupation.lose(id);
    session.story.loseStronghold();
    session.clearTideErasers();
    if (session.tide.active && session.tide.strongholdId === id) {
      session.nightTide.reset();
    }
    session.nextTideAbs = session.nextTideAbsTime();
    for (let i = 0; i < def.guardCount; i++) {
      const off = def.guardOffsets[i] ?? [0, 1.2];
      const pos = session.openSpawnPos(def.tx + off[0], def.tz + off[1]);
      session.monsters.push(session.createGuard(def, pos.x, pos.y));
    }
    const anchor = strongholdAnchorPos(def);
    for (const m of session.monsters) {
      if (
        m.dead &&
        m.respawnT === Infinity &&
        m.role === 'normal' &&
        Math.hypot(m.homeX - anchor.x, m.homeY - anchor.y) < SUPPRESS_RADIUS
      ) {
        session.entities.resumeMonsterRespawn(m, 2 + session.rng.behavior() * 3);
      }
    }
    present(() => session.burst(anchor.x, anchor.y - 8, '#ff7ad9', 22));
    session.glitchT = 1.2;
    session.bannerT = 3.4;
    session.bannerTitle = `${def.name} 失守`;
    session.bannerSub = '墨锚褪色 · 可重新落墨；等级、装备与主线进度不会丢失';
    present(() => session.addToast(`${def.name} 失守！稳定度归零——清掉守卫后可重新落墨`, COLOR.red));
    present(() => session.audio.play('death'));
    session.reconcileProgress();
    session.saveNow();
  }

  function suppressAroundStronghold(id: StrongholdId): void {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[id]);
    for (const m of session.monsters) {
      if (m.role === 'tide') continue;
      const near = m.role === 'normal' && Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS;
      if (m.strongholdId === id || near) {
        if (session.entities.suppressMonster(m)) present(() => session.burst(m.x, m.y - 8, '#7fe7ff', 6));
      }
    }
  }

  function applyStrongholdOccupation(): void {
    for (const def of STRONGHOLDS) {
      if (session.strongholds[def.id]!.captured) session.suppressAroundStronghold(def.id);
    }
  }

  function reconcileProgress(silent = false): void {
    const flags = session.flags;
    const reached = session.quests.reconcile({
      captured: session.capturedStrongholds().length,
      sword: session.equipment.sword,
      outfit: session.quest.stage === ST.GEAR && session.equipment.sword && session.hasAdventurerOutfit(),
      fireLearned: flags.fireLearned satisfies boolean,
      tidesDefended: flags.tidesDefended,
      bossDefeated: flags.bossDefeated,
    });
    if (silent) return;
    for (const stage of reached) {
      if (stage === ST.REPORT)
        present(() => session.addToast('行头齐了——回冒险者公会找米拉接「清剿魔物 3 只」委托', COLOR.cyan));
      else if (stage === ST.WATCH)
        present(() => session.addToast('任务更新：守住一次夜潮（夜 21 / 23 / 01 / 03 时）', COLOR.cyan));
      else if (stage === ST.DUNGEON)
        present(() => session.addToast('任务更新：地牢封印已松动——去森林尽头进入腐朽地牢深处', COLOR.cyan));
      else continue;
      present(() => session.audio.play('quest'));
    }
  }
  return {
    addToast,
    addFloater,
    burst,
    capturedStrongholds,
    activeTideErasers,
    nextTideAbsTime,
    updateStrongholdEconomy,
    onNewDay,
    updateTides,
    waitingForPond,
    startTide,
    spawnTideWave,
    openNearWorld,
    damageAnchor,
    clearTideErasers,
    resolveTide,
    loseStronghold,
    suppressAroundStronghold,
    applyStrongholdOccupation,
    reconcileProgress,
  };
}
