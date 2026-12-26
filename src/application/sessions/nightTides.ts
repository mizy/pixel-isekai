import {
  COLOR,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  TIDE_DURATION,
  TIDE_HOURS,
  TILE,
  WORLD,
  YIELD_AMOUNT,
  YIELD_INTERVAL_HOURS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { advanceQuest } from '../../quests';
import { ST } from '../../story';
import { TIDE_WAVE_HP } from '../../characters';
import type { PlayState } from './state';

export function createNightTides(
  session: Pick<
    PlayState,
    | 'toasts'
    | 'floaters'
    | 'rng'
    | 'particles'
    | 'strongholds'
    | 'monsters'
    | 'absTime'
    | 'day'
    | 'grantReward'
    | 'pendingIncome'
    | 'audio'
    | 'addToast'
    | 'tide'
    | 'clearTideErasers'
    | 'nextTideAbs'
    | 'nextTideAbsTime'
    | 'activeTideErasers'
    | 'resolveTide'
    | 'capturedStrongholds'
    | 'startTide'
    | 'side'
    | 'waitingForPond'
    | 'spawnTideWave'
    | 'saveNow'
    | 'openNearWorld'
    | 'createMonster'
    | 'world'
    | 'burst'
    | 'addFloater'
    | 'glitchT'
    | 'flags'
    | 'quest'
    | 'equipment'
    | 'bannerT'
    | 'bannerTitle'
    | 'bannerSub'
    | 'loseStronghold'
    | 'reconcileProgress'
    | 'openSpawnPos'
    | 'createGuard'
    | 'suppressAroundStronghold'
    | 'hasAdventurerOutfit'
  >,
) {
  // ---------- 反馈工具 ----------
  function addToast(text: string, color: string = COLOR.text): void {
    const last = session.toasts[session.toasts.length - 1];
    if (last && last.text === text && last.t > 1.6) return;
    session.toasts.push({ text, t: 2.8, color });
    if (session.toasts.length > 4) session.toasts.shift();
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
    for (let i = 0; i < count; i++) {
      const ang = session.rng.effects() * Math.PI * 2;
      const sp = 16 + session.rng.effects() * 44;
      session.particles.spawn({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 12,
        life: 0.3 + session.rng.effects() * 0.35,
        maxLife: 0.65,
        color,
        size: session.rng.effects() < 0.3 ? 3 : 2,
        gravity: 40,
      });
    }
    session.particles.retain(140);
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
    const now = session.absTime();
    const base = (session.day - 1) * 24;
    let best = Infinity;
    for (let d = 0; d < 3; d++) {
      for (const h of TIDE_HOURS) {
        const t = base + d * 24 + h;
        if (t > now + 0.001 && t < best) best = t;
      }
    }
    return best === Infinity ? now + 2 : best;
  }

  function updateStrongholdEconomy(): void {
    const now = session.absTime();
    for (const def of STRONGHOLDS) {
      const st = session.strongholds[def.id]!;
      if (!st.captured) continue;
      if (st.nextYieldAbs <= 0) {
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        continue;
      }
      if (now >= st.nextYieldAbs) {
        const gained = session.grantReward(YIELD_AMOUNT[st.anchorLevel as 1 | 2]);
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        const pending = session.pendingIncome.find((msg) => msg.name === def.name && msg.gained === gained);
        if (pending) pending.count++;
        else session.pendingIncome.push({ name: def.name, gained, count: 1 });
        session.audio.play('coin');
      }
    }
  }

  function onNewDay(): void {
    session.addToast(`第 ${session.day} 天 · 画布翻开了新的一页`, COLOR.textDim);
  }

  function updateTides(dt: number): void {
    if (session.tide.active && session.tide.strongholdId) {
      const id = session.tide.strongholdId;
      const st = session.strongholds[id]!;
      if (!st.captured) {
        session.clearTideErasers();
        session.tide = {
          active: false,
          strongholdId: null,
          timeLeft: 0,
          waveTotal: 0,
          waveLeft: 0,
          damaged: false,
        };
        session.nextTideAbs = session.nextTideAbsTime();
        return;
      }
      session.tide.timeLeft = Math.max(0, session.tide.timeLeft - dt);
      session.tide.waveLeft = session.activeTideErasers();
      if (session.tide.waveLeft <= 0) {
        session.resolveTide(true);
        return;
      }
      if (session.tide.timeLeft <= 0) {
        session.resolveTide(false);
      }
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
    const ids = [...session.capturedStrongholds()];
    if (!ids.length) return;
    ids.sort((a, b) => {
      const d = session.strongholds[a]!.lastTideAbs - session.strongholds[b]!.lastTideAbs;
      if (Math.abs(d) > 0.01) return d;
      return session.strongholds[a]!.stability - session.strongholds[b]!.stability;
    });
    const id = session.waitingForPond() && ids.includes('pond') ? 'pond' : ids[0]!;
    const st = session.strongholds[id]!;
    const count = st.anchorLevel >= 2 ? 2 : 3;
    session.tide = {
      active: true,
      strongholdId: id,
      timeLeft: TIDE_DURATION,
      waveTotal: count,
      waveLeft: count,
      damaged: false,
    };
    st.lastTideAbs = session.absTime();
    session.nextTideAbs = session.nextTideAbsTime();
    session.spawnTideWave(id, count, false);
    session.audio.play('quest');
    session.audio.play('hurt');
    session.saveNow();
  }

  function spawnTideWave(id: StrongholdId, count: number, _banner: boolean): void {
    if (count <= 0) return;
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
      });
      m.homeX = anchor.x;
      m.homeY = anchor.y;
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
    session.burst(pos.x, pos.y - 12, '#ff7ad9', 10);
    session.addFloater(pos.x, pos.y - 36, '墨锚受损！', '#ff9ab0');
    if (!session.tide.damaged) {
      session.tide.damaged = true;
      st.stability = Math.max(0, st.stability - 1);
      session.addToast(
        `墨锚受损！${def.name} 稳定度 -1（${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}）`,
        COLOR.red,
      );
      session.audio.play('hurt');
      session.glitchT = Math.max(session.glitchT, 0.5);
      // 稳定度归零的失守判定放到夜潮结算时（守住并清完波次可恢复，不提前判负）
      session.saveNow();
    }
  }

  function clearTideErasers(): void {
    session.monsters = session.monsters.filter((m) => m.role !== 'tide');
  }

  function resolveTide(defended: boolean): void {
    const id = session.tide.strongholdId;
    if (!id) {
      session.tide = {
        active: false,
        strongholdId: null,
        timeLeft: 0,
        waveTotal: 0,
        waveLeft: 0,
        damaged: false,
      };
      session.nextTideAbs = session.nextTideAbsTime();
      return;
    }
    const def = STRONGHOLD_BY_ID[id];
    const st = session.strongholds[id]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const wasDamaged = session.tide.damaged;
    session.clearTideErasers();
    session.tide = {
      active: false,
      strongholdId: null,
      timeLeft: 0,
      waveTotal: 0,
      waveLeft: 0,
      damaged: false,
    };
    session.nextTideAbs = session.nextTideAbsTime();
    if (!st.captured) {
      session.saveNow();
      return;
    }
    if (defended) {
      session.flags.tidesDefended++;
      if (id === 'pond' && session.waitingForPond()) {
        session.side = advanceQuest(session.side, 'defendPond', session.quest.stage);
        if (session.side === 'lit') {
          session.equipment.boots = true;
          const gained = session.grantReward({ potion: 3 });
          session.addToast(`渡灯照亮归路 · 旅人靴（移速 +10%）· ${gained}`, COLOR.gold);
        } else if (session.side === 'engraved') {
          session.equipment.amulet = true;
          const gained = session.grantReward({ ink: 8 });
          session.addToast(`石碑记住小芦 · 星辉护符（回魔 +0.4）· ${gained}`, COLOR.gold);
        }
      }
      if (wasDamaged) st.stability = Math.min(maxStab, st.stability + 1);
      const gained = session.grantReward(st.anchorLevel >= 2 ? { ink: 4, coin: 8 } : { ink: 2, coin: 5 });
      session.bannerT = 3.0;
      session.bannerTitle = `守夜成功 · ${def.name}`;
      session.bannerSub = `墨锚稳定度 ${st.stability}/${maxStab} · 已守住 ${session.flags.tidesDefended} 次夜潮`;
      session.addToast(`守夜成功！${def.name} · ${gained}`, COLOR.cyan);
      session.audio.play('quest');
    } else {
      session.flags.tidesFailed++;
      if (!wasDamaged) st.stability = Math.max(0, st.stability - 1);
      session.bannerT = 3.2;
      session.bannerTitle = `夜潮未守 · ${def.name}`;
      session.bannerSub = `稳定度 -1（${st.stability}/${maxStab}）· 清完擦除团才能守住并恢复`;
      session.addToast(`夜潮未守：${def.name} 稳定度 -1（${st.stability}/${maxStab}）`, COLOR.red);
      session.audio.play('hurt');
      if (st.stability <= 0) session.loseStronghold(id);
    }
    session.reconcileProgress();
    session.saveNow();
  }

  /** 据点失守：回到未占领、可重新落墨；不丢等级 / 装备 / 主线进度 */
  function loseStronghold(id: StrongholdId): void {
    const st = session.strongholds[id]!;
    if (!st.captured) return;
    const def = STRONGHOLD_BY_ID[id];
    st.captured = false;
    st.stability = 0;
    st.nextYieldAbs = 0;
    session.flags.strongholdsLost++;
    session.clearTideErasers();
    if (session.tide.active && session.tide.strongholdId === id) {
      session.tide = {
        active: false,
        strongholdId: null,
        timeLeft: 0,
        waveTotal: 0,
        waveLeft: 0,
        damaged: false,
      };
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
        m.respawnT = 2 + session.rng.effects() * 3;
      }
    }
    session.burst(anchor.x, anchor.y - 8, '#ff7ad9', 22);
    session.glitchT = 1.2;
    session.bannerT = 3.4;
    session.bannerTitle = `${def.name} 失守`;
    session.bannerSub = '墨锚褪色 · 可重新落墨；等级、装备与主线进度不会丢失';
    session.addToast(`${def.name} 失守！稳定度归零——清掉守卫后可重新落墨`, COLOR.red);
    session.audio.play('death');
    session.reconcileProgress();
    session.saveNow();
  }

  function suppressAroundStronghold(id: StrongholdId): void {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[id]);
    for (const m of session.monsters) {
      if (m.role === 'tide') continue;
      const near = m.role === 'normal' && Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS;
      if (m.strongholdId === id || near) {
        if (!m.dead) session.burst(m.x, m.y - 8, '#7fe7ff', 6);
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
      }
    }
  }

  function applyStrongholdOccupation(): void {
    for (const def of STRONGHOLDS) {
      if (session.strongholds[def.id]!.captured) session.suppressAroundStronghold(def.id);
    }
  }

  function reconcileProgress(silent = false): void {
    const caps = session.capturedStrongholds().length;
    // 阶段 1 置办行头：短剑 + 旧冒险装（已换上）+ 火球术齐备 → 回公会找米拉接委托
    if (
      session.quest.stage === ST.GEAR &&
      session.equipment.sword &&
      session.hasAdventurerOutfit() &&
      session.flags.fireLearned
    ) {
      session.quest.stage = ST.REPORT;
      if (!silent) {
        session.addToast('行头齐了——回冒险者公会找米拉接「清剿魔物 3 只」委托', COLOR.cyan);
        session.audio.play('quest');
      }
    }
    if (session.quest.stage === ST.ANCHORS && caps >= 2) {
      session.quest.stage = ST.WATCH;
      if (!silent) {
        session.addToast('任务更新：守住一次夜潮（夜 21 / 23 / 01 / 03 时）', COLOR.cyan);
        session.audio.play('quest');
      }
    }
    if (session.quest.stage === ST.WATCH && session.flags.tidesDefended >= 1) {
      session.quest.stage = ST.DUNGEON;
      if (!silent) {
        session.addToast('任务更新：地牢封印已松动——去森林尽头进入腐朽地牢深处', COLOR.cyan);
        session.audio.play('quest');
      }
    }
    if (session.quest.stage === ST.DUNGEON && session.flags.bossDefeated) {
      session.quest.stage = ST.FINALE;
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
