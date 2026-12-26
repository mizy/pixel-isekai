import {
  COLOR,
  FORTIFY_COST,
  H,
  INK_CAPTURE_COST,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPLY_COOLDOWN_HOURS,
  W,
  WORLD,
  YIELD_INTERVAL_HOURS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { quoteAction } from '../../economy';
import type { AnchorView } from '../../ui';
import * as UI from '../../ui';
import { RECAPTURE_STAGE } from './rules';
import type { PlayState } from './state';

export function createAnchorActions(
  session: Pick<
    PlayState,
    | 'day'
    | 'hours'
    | 'anchorId'
    | 'strongholds'
    | 'absTime'
    | 'anchorMsg'
    | 'anchorTeleport'
    | 'mode'
    | 'player'
    | 'audio'
    | 'world'
    | 'openSpawnPos'
    | 'monsters'
    | 'supplyWait'
    | 'economy'
    | 'teleportTargets'
    | 'items'
    | 'waitingForPond'
    | 'tide'
    | 'input'
    | 'pressed'
    | 'doTeleport'
    | 'repairStronghold'
    | 'anchorRowAction'
    | 'anchorPrimary'
    | 'anchorSupply'
    | 'anchorView'
    | 'nextTideAbsTime'
    | 'bannerT'
    | 'toasts'
    | 'startTide'
    | 'cam'
    | 'glitchT'
    | 'burst'
    | 'addToast'
    | 'markExplored'
    | 'saveNow'
    | 'fortifyStronghold'
    | 'captureStronghold'
    | 'quest'
    | 'flags'
    | 'capturedStrongholds'
    | 'skillPoints'
    | 'suppressAroundStronghold'
    | 'bannerTitle'
    | 'bannerSub'
    | 'reconcileProgress'
    | 'transact'
  >,
) {
  // ---------- 墨锚面板（落墨 / 加固 / 修补 / 补给） ----------
  function absTime(): number {
    return (session.day - 1) * 24 + session.hours;
  }

  function supplyWait(): number {
    const id = session.anchorId;
    if (!id) return 0;
    return Math.max(0, session.strongholds[id]!.supplyReadyAbs - session.absTime());
  }

  function openAnchor(id: StrongholdId): void {
    session.anchorId = id;
    session.anchorMsg = '';
    session.anchorTeleport = false;
    session.mode = 'anchor';
    session.player.moving = false;
    session.audio.play('dialog');
  }

  /** 墨锚传送目的地（v1.4）：晨星镇广场 + 其他已落墨据点 */
  function teleportTargets(id: StrongholdId): { key: string; label: string; x: number; y: number }[] {
    const out: { key: string; label: string; x: number; y: number }[] = [
      { key: '1', label: '晨星镇广场', x: session.world.playerSpawn.x, y: session.world.playerSpawn.y },
    ];
    for (const d of STRONGHOLDS) {
      if (d.id === id || !session.strongholds[d.id]?.captured) continue;
      const pos = session.openSpawnPos(d.tx, d.tz + 1.6);
      out.push({ key: String(out.length + 1), label: `墨锚·${d.name}`, x: pos.x, y: pos.y });
    }
    return out.slice(0, 4);
  }

  function anchorView(): AnchorView {
    const id = session.anchorId ?? 'camp';
    const def = STRONGHOLD_BY_ID[id];
    const st = session.strongholds[id]!;
    const guardsLeft = session.monsters.filter(
      (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
    ).length;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const captured = st.captured;
    const wait = session.supplyWait();
    const goldRepair = quoteAction(session.economy(id), { kind: 'repair', material: false });
    const patch = quoteAction(session.economy(id), { kind: 'repair', material: true });
    let rows: AnchorView['rows'][number][];
    if (captured && session.anchorTeleport) {
      rows = session
        .teleportTargets(id)
        .map((t) => ({ key: t.key, label: t.label, cost: '免费', disabled: false }));
      if (rows.length < 4)
        rows.push({ key: String(rows.length + 1), label: '返回', cost: 'Esc', disabled: false });
    } else if (captured) {
      rows = [
        {
          key: '1',
          label: st.anchorLevel >= 2 ? '加固墨锚（已满级）' : '加固墨锚',
          cost: st.anchorLevel >= 2 ? '—' : `${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`,
          disabled:
            st.anchorLevel >= 2 ||
            session.items.coin < FORTIFY_COST.coin ||
            session.items.ink < FORTIFY_COST.ink,
        },
        {
          key: '2',
          label: '修补稳定度 +1',
          cost: `${goldRepair.cost.coin} 金币`,
          disabled: !!goldRepair.error,
        },
        {
          key: '3',
          label: '补给休整（回满生命与魔力）',
          cost: st.anchorLevel < 2 ? '需加固' : wait > 0 ? `约 ${Math.ceil(wait * 14)} 秒` : '免费',
          disabled: st.anchorLevel < 2 || wait > 0,
        },
        {
          key: '4',
          label: '墨锚传送（回镇 / 其他据点）',
          cost: '免费',
          disabled: false,
        },
        {
          key: '5',
          label: '素材修补 +1',
          cost: `凝胶 ${patch.cost.gel} + 哥布林耳 ${patch.cost.ear}`,
          disabled: !!patch.error,
        },
      ];
      if (id === 'pond' && session.waitingForPond() && !session.tide.active) {
        rows.push({ key: '6', label: '守至下一波夜潮', cost: '推进时钟', disabled: false });
      }
    } else {
      rows = [
        {
          key: '1',
          label: '落墨定稿',
          cost: `墨 ×${INK_CAPTURE_COST}`,
          disabled: guardsLeft > 0 || session.items.ink < INK_CAPTURE_COST,
        },
        { key: '2', label: '离开', cost: 'Esc', disabled: false },
      ];
    }
    return {
      name: def.name,
      blurb: def.blurb,
      captured,
      ink: session.items.ink,
      guardsLeft,
      guardTotal: def.guardCount,
      cost: INK_CAPTURE_COST,
      stability: st.stability,
      maxStability: maxStab,
      anchorLevel: st.anchorLevel,
      canUpgrade: st.anchorLevel < 2,
      canRepair: st.stability < maxStab,
      supplyWaitSec: wait * 14,
      rows,
      msg: session.anchorMsg || (session.anchorTeleport ? '选择传送目的地（免费）· Esc 返回' : ''),
      touch: session.input.touchMode,
    };
  }

  function updateAnchor(): void {
    const id = session.anchorId;
    if (!id) {
      session.mode = 'play';
      return;
    }
    if (session.pressed('escape') || session.pressed('e') || session.pressed('p')) {
      if (session.anchorTeleport) {
        session.anchorTeleport = false;
        session.anchorMsg = '';
        session.audio.play('menu');
        return;
      }
      session.mode = 'play';
      session.anchorMsg = '';
      session.audio.play('menu');
      return;
    }
    const captured = session.strongholds[id]!.captured;
    const targets = captured && session.anchorTeleport ? session.teleportTargets(id) : [];
    if (session.anchorTeleport) {
      for (let i = 0; i < targets.length; i++) {
        if (session.pressed(String(i + 1))) {
          session.doTeleport(targets[i]!);
          return;
        }
      }
      if (targets.length < 4 && session.pressed(String(targets.length + 1))) {
        session.anchorTeleport = false;
        session.anchorMsg = '';
        session.audio.play('menu');
        return;
      }
    } else if (captured && session.pressed('5')) session.repairStronghold(id, true);
    else if (captured && session.pressed('6')) session.anchorRowAction(id, 5);
    else if (session.pressed('1')) session.anchorPrimary(id);
    else if (session.pressed('2')) {
      if (captured) session.repairStronghold(id);
      else {
        session.mode = 'play';
        session.anchorMsg = '';
        session.audio.play('menu');
        return;
      }
    } else if (session.pressed('3')) session.anchorSupply(id);
    else if (captured && session.pressed('4')) {
      session.anchorTeleport = true;
      session.anchorMsg = '';
      session.audio.play('dialog');
      return;
    }
    const click = session.input.takeClick();
    if (!click) return;
    const A = UI.ANCHOR_UI;
    const rows = session.anchorView().rows;
    for (let i = 0; i < rows.length; i++) {
      const ry = A.rowY0 + i * A.rowStep;
      if (click.x >= A.rowX && click.x <= A.rowX + A.rowW && click.y >= ry && click.y <= ry + A.rowH) {
        session.anchorRowAction(id, i);
        return;
      }
    }
    if (click.x < A.px || click.x > A.px + A.pw || click.y < A.py || click.y > A.py + A.ph) {
      session.mode = 'play';
      session.anchorMsg = '';
      session.audio.play('menu');
    }
  }

  function anchorRowAction(id: StrongholdId, i: number): void {
    const captured = session.strongholds[id]!.captured;
    if (session.anchorTeleport) {
      const targets = session.teleportTargets(id);
      if (i < targets.length) {
        session.doTeleport(targets[i]!);
        return;
      }
      session.anchorTeleport = false;
      session.anchorMsg = '';
      session.audio.play('menu');
      return;
    }
    if (i === 4 && captured) session.repairStronghold(id, true);
    else if (i === 5 && captured && id === 'pond' && session.waitingForPond() && !session.tide.active) {
      const next = session.nextTideAbsTime();
      session.day = Math.floor(next / 24) + 1;
      session.hours = next % 24;
      session.mode = 'play';
      // 主动守夜会跳过数小时，收起上一轮的占领或失守提示。
      session.bannerT = 0;
      session.toasts = [];
      session.startTide();
    } else if (i === 0) session.anchorPrimary(id);
    else if (i === 1) {
      if (captured) session.repairStronghold(id);
      else {
        session.mode = 'play';
        session.anchorMsg = '';
        session.audio.play('menu');
      }
    } else if (i === 2) session.anchorSupply(id);
    else if (i === 3 && captured) {
      session.anchorTeleport = true;
      session.anchorMsg = '';
      session.audio.play('dialog');
    }
  }

  function doTeleport(t: { label: string; x: number; y: number }): void {
    const p = session.player;
    p.x = t.x;
    p.y = t.y;
    p.moving = false;
    session.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    session.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    session.glitchT = 0.6;
    session.burst(p.x, p.y - 10, '#7fe7ff', 22);
    session.burst(p.x, p.y - 10, '#b9b2ff', 14);
    session.addToast(`墨锚传送：抵达 ${t.label}`, COLOR.cyan);
    session.audio.play('scroll');
    session.anchorTeleport = false;
    session.anchorMsg = '';
    session.mode = 'play';
    session.markExplored();
    session.saveNow();
  }

  function anchorPrimary(id: StrongholdId): void {
    if (session.strongholds[id]!.captured) session.fortifyStronghold(id);
    else session.captureStronghold(id);
  }

  function captureStronghold(id: StrongholdId): void {
    if (session.strongholds[id].captured || session.quest.stage < RECAPTURE_STAGE) return;
    const def = STRONGHOLD_BY_ID[id];
    const st = session.strongholds[id]!;
    const guardsLeft = session.monsters.filter(
      (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
    ).length;
    if (guardsLeft > 0) {
      session.anchorMsg = `附近还有 ${guardsLeft} 名守卫，先清掉它们再落墨。`;
      session.audio.play('menu');
      return;
    }
    if (session.items.ink < INK_CAPTURE_COST) {
      session.anchorMsg = `墨不足（需要 ${INK_CAPTURE_COST}，现有 ${session.items.ink}）——清怪、委托与守夜都能得到墨。`;
      session.audio.play('menu');
      return;
    }
    const firstEver = session.flags.strongholdsLost === 0 && session.capturedStrongholds().length === 0;
    session.items.ink -= INK_CAPTURE_COST;
    st.captured = true;
    st.stability = STABILITY_MAX[st.anchorLevel as 1 | 2];
    st.nextYieldAbs = session.absTime() + YIELD_INTERVAL_HOURS;
    st.supplyReadyAbs = 0;
    if (firstEver) session.skillPoints += 1;
    session.suppressAroundStronghold(id);
    const pos = strongholdAnchorPos(def);
    session.burst(pos.x, pos.y - 8, '#7fe7ff', 26);
    session.burst(pos.x, pos.y - 8, '#b9b2ff', 16);
    session.anchorMsg = `落墨定稿！${def.name} 已成为据点。${firstEver ? '获得 1 技能点。' : ''}`;
    session.bannerT = 3.2;
    session.bannerTitle = `落墨定稿 · ${def.name}`;
    session.bannerSub = `据点 ${session.capturedStrongholds().length}/${STRONGHOLDS.length} · 每 ${YIELD_INTERVAL_HOURS} 小时产出墨与金币`;
    session.audio.play('quest');
    session.glitchT = 0.5;
    session.reconcileProgress();
    session.saveNow();
  }

  function fortifyStronghold(id: StrongholdId): void {
    const st = session.strongholds[id]!;
    const def = STRONGHOLD_BY_ID[id];
    if (st.anchorLevel >= 2) {
      session.anchorMsg = '墨锚已经加固到最高等级。';
      session.audio.play('menu');
      return;
    }
    if (session.items.coin < FORTIFY_COST.coin || session.items.ink < FORTIFY_COST.ink) {
      session.anchorMsg = `材料不足：加固需要 ${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`;
      session.audio.play('menu');
      return;
    }
    session.items.coin -= FORTIFY_COST.coin;
    session.items.ink -= FORTIFY_COST.ink;
    st.anchorLevel = 2;
    st.stability = STABILITY_MAX[2];
    const pos = strongholdAnchorPos(def);
    session.burst(pos.x, pos.y - 6, '#ffe89a', 24);
    session.anchorMsg = '墨锚加固完成：稳定度上限 5、夜潮擦除团 3→2，并开启补给点。';
    session.addToast(`${def.name}：墨锚加固完成（补给点已开启）`, COLOR.gold);
    session.bannerT = 2.6;
    session.bannerTitle = `墨锚加固 · ${def.name}`;
    session.bannerSub = '稳定度上限 5 · 夜潮减弱 · 解锁补给休整';
    session.audio.play('levelup');
    session.saveNow();
  }

  function repairStronghold(id: StrongholdId, material = false): void {
    session.anchorMsg = session.transact({ kind: 'repair', material }, id);
  }

  function anchorSupply(id: StrongholdId): void {
    const st = session.strongholds[id]!;
    if (!st.captured) return;
    if (st.anchorLevel < 2) {
      session.anchorMsg = '加固墨锚后才会开启补给点。';
      session.audio.play('menu');
      return;
    }
    if (session.absTime() < st.supplyReadyAbs) {
      session.anchorMsg = `补给点还在整理（约 ${Math.ceil((st.supplyReadyAbs - session.absTime()) * 14)} 秒）`;
      session.audio.play('menu');
      return;
    }
    const p = session.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    st.supplyReadyAbs = session.absTime() + SUPPLY_COOLDOWN_HOURS;
    session.anchorMsg = '在补给点休整：生命与魔力已回满。';
    session.audio.play('potion');
    session.burst(p.x, p.y - 12, '#ffe89a', 12);
    session.saveNow();
  }
  return {
    absTime,
    supplyWait,
    openAnchor,
    teleportTargets,
    anchorView,
    updateAnchor,
    anchorRowAction,
    doTeleport,
    anchorPrimary,
    captureStronghold,
    fortifyStronghold,
    repairStronghold,
    anchorSupply,
  };
}
