import { sessionPort } from './ports';
import { present } from './battleFeedback';
import { spawnBurst } from '../../effects';
import { strongholdIncome } from '../../world';
import {
  COLOR,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { ST } from '../../story';

export const strongholdsPort = sessionPort(
  ['chronicle','lowDetail', 'quest', 'day', 'occupation', 'entities', 'particles', 'floaters',
    'viewW', 'viewH', 'player', 'equipment', 'flags', 'hasAdventurerOutfit', 'rng',
    'toasts', 'pendingIncome', 'quests', 'strongholds', 'audio', 'addToast',
    'capturedStrongholds', 'burst', 'absTime', 'suppressAroundStronghold', 'grantReward', 'monsters'],
  [],
);

export function createStrongholds(
  session: ReturnType<typeof strongholdsPort>,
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

  // ---------- 第三幕：据点 / 墨 ----------
  function capturedStrongholds(): StrongholdId[] {
    return STRONGHOLDS.filter((s) => session.strongholds[s.id]!.captured).map((s) => s.id);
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
    if(!session.flags.firstPageFinalized)session.chronicle.midnight();
    present(() => session.addToast(`第 ${session.day} 天 · 画布翻开了新的一页`, COLOR.textDim));
  }

  function suppressAroundStronghold(id: StrongholdId): void {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[id]);
    for (const m of session.monsters) {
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
      bossDefeated: flags.bossDefeated,
    });
    if (silent) return;
    for (const stage of reached) {
      if (stage === ST.REPORT)
        present(() => session.addToast('行头齐了——回冒险者公会找米拉接「清剿魔物 3 只」委托', COLOR.cyan));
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
    updateStrongholdEconomy,
    onNewDay,
    suppressAroundStronghold,
    applyStrongholdOccupation,
    reconcileProgress,
  };
}
