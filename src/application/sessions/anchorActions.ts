import { sessionPort } from './ports';
import {
  COLOR,
  FERRY_REWARDS,
  FORTIFY_COST,
  H,
  INK_CAPTURE_COST,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPLY_COOLDOWN_HOURS,
  W,
  WORLD,
  YIELD_AMOUNT,
  YIELD_INTERVAL_HOURS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import type { AnchorView } from '../../ui';
import * as UI from '../../ui';
import { RECAPTURE_STAGE } from './rules';

export const anchorActionsPort = sessionPort(
  ['pages', 'quest', 'occupation', 'camera', 'world', 'motion', 'player', 'flags', 'worldClock',
    'inventory', 'progression', 'strongholds', 'audio', 'monsters', 'openSpawnPos', 'cam',
    'input', 'addToast', 'pressed', 'saveNow', 'vitals', 'items', 'markExplored',
    'reconcileProgress', 'capturedStrongholds', 'burst', 'absTime', 'supplyWait',
    'teleportTargets', 'quests', 'side', 'gear', 'grantReward', 'doTeleport',
    'anchorRowAction', 'anchorPrimary', 'anchorSupply', 'anchorView',
    'fortifyStronghold', 'captureStronghold', 'suppressAroundStronghold'],
  ['toasts', 'bannerT', 'bannerTitle', 'bannerSub', 'glitchT', 'anchorId', 'anchorMsg',
    'anchorTeleport', 'mode'],
);

export function createAnchorActions(
  session: ReturnType<typeof anchorActionsPort>,
) {
  // ---------- 墨锚面板（落墨 / 加固 / 补给） ----------
  function absTime(): number {
    return session.worldClock.absolute();
  }

  function supplyWait(): number {
    const id = session.anchorId;
    if (!id) return 0;
    return Math.max(0, session.strongholds[id]!.supplyReadyAbs - session.absTime());
  }

  function settlePond(id: StrongholdId): boolean {
    if (id !== 'pond' || !session.strongholds.pond.captured) return false;
    const branch = session.side;
    if (branch !== 'light' && branch !== 'stone') return false;
    if (!session.quests.advanceSide('placePond')) return false;
    const light = branch === 'light';
    session.gear.grantAccessory(light ? 'boots' : 'amulet');
    const gained = session.grantReward(FERRY_REWARDS[branch]);
    session.anchorMsg = (light ? '渡灯照亮归路 · 旅人靴' : '石碑记住小芦 · 星辉护符') + ' · ' + gained;
    return true;
  }

  function openAnchor(id: StrongholdId): void {
    session.anchorId = id;
    session.anchorMsg = '';
    session.anchorTeleport = false;
    session.mode = 'anchor';
    session.motion.stop();
    if (settlePond(id)) session.saveNow();
    session.audio.play('dialog');
  }

  /** 墨锚传送目的地（v1.4）：晨星镇广场 + 其他已落墨据点 */
  function teleportTargets(id: StrongholdId): { key: string; label: string; x: number; y: number; strongholdId?: StrongholdId }[] {
    const out: { key: string; label: string; x: number; y: number; strongholdId?: StrongholdId }[] = [
      { key: '1', label: '晨星镇广场', x: session.world.playerSpawn.x, y: session.world.playerSpawn.y },
    ];
    for (const d of STRONGHOLDS) {
      if (d.id === id || !session.strongholds[d.id]?.captured) continue;
      const pos = session.openSpawnPos(d.tx, d.tz + 1.6);
      out.push({ key: String(out.length + 1), label: `墨锚·${d.name}`, x: pos.x, y: pos.y, strongholdId: d.id });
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
    const captured = st.captured;
    const wait = session.supplyWait();
    let rows: AnchorView['rows'][number][];
    if (captured && session.anchorTeleport) {
      rows = session
        .teleportTargets(id)
        .map((t) => {
          const dest = t.strongholdId && session.strongholds[t.strongholdId];
          return { key: t.key, label: t.label, cost: '免费', disabled: false, detail: dest?.anchorLevel === 2 ? '已加固' : '' };
        });
      if (rows.length < 4)
        rows.push({ key: String(rows.length + 1), label: '返回', cost: 'Esc', disabled: false });
    } else if (captured) {
      rows = [
        {
          key: '1',
          label: st.anchorLevel >= 2 ? '加固墨锚（已满级）' : '加固墨锚',
          cost: st.anchorLevel >= 2 ? '—' : `${FORTIFY_COST.coin} 铜币 + ${FORTIFY_COST.ink} 墨`,
          disabled:
            st.anchorLevel >= 2 ||
            session.items.coin < FORTIFY_COST.coin ||
            session.items.ink < FORTIFY_COST.ink,
        },
        {
          key: '2',
          label: '补给休整（回满生命与魔力）',
          cost: st.anchorLevel < 2 ? '需加固' : wait > 0 ? `约 ${Math.ceil(wait * 14)} 秒` : '免费',
          disabled: st.anchorLevel < 2 || wait > 0,
        },
        {
          key: '3',
          label: '墨锚传送（回镇 / 其他据点）',
          cost: '免费',
          disabled: false,
        },
      ];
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
    const level = st.anchorLevel >= 2 ? 2 : 1;
    const yields = YIELD_AMOUNT[level];
    const resources = `持有 · 铜币 ${session.items.coin} · 墨 ${session.items.ink}`;
    const benefit = level === 1
      ? `加固：每${YIELD_INTERVAL_HOURS}游戏小时墨${YIELD_AMOUNT[1].ink}→${YIELD_AMOUNT[2].ink} 金${YIELD_AMOUNT[1].coin}→${YIELD_AMOUNT[2].coin} · 免费补给`
      : `已加固 · 每 ${YIELD_INTERVAL_HOURS} 游戏小时产墨 ${yields.ink} 铜币 ${yields.coin} · 免费补给`;
    const decision = captured ? (session.anchorTeleport
      ? ['免费传送至已占领墨锚或晨星镇', '加固后的据点可免费补给']
      : [resources, benefit]) : undefined;
    return {
      name: def.name,
      blurb: def.blurb,
      captured,
      ink: session.items.ink,
      guardsLeft,
      guardTotal: def.guardCount,
      cost: INK_CAPTURE_COST,
      anchorLevel: st.anchorLevel,
      canUpgrade: st.anchorLevel < 2,
      supplyWaitSec: wait * 14,
      rows,
      decision,
      msg: session.anchorMsg || (session.anchorTeleport ? (session.input.touchMode ? '点击目的地（免费）· 点面板外离开' : '选择传送目的地（免费）· Esc 返回') : ''),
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
    for (let i = 0; i < 4; i++) {
      if (session.pressed(String(i + 1))) {
        if (i < session.anchorView().rows.length) session.anchorRowAction(id, i);
        return;
      }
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
    if (i === 0) session.anchorPrimary(id);
    else if (i === 1) {
      if (captured) session.anchorSupply(id);
      else {
        session.mode = 'play';
        session.anchorMsg = '';
        session.audio.play('menu');
      }
    } else if (i === 2 && captured) {
      session.anchorTeleport = true;
      session.anchorMsg = '';
      session.audio.play('dialog');
    }
  }

  function doTeleport(t: { label: string; x: number; y: number }): void {
    const p = session.player;
    session.pages.clear();
    session.motion.teleport(t);
    session.camera.move(Math.max(0, Math.min(WORLD - W, p.x - W / 2)), Math.max(0, Math.min(WORLD - H, p.y - H / 2)));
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
    const guardsLeft = session.monsters.filter(
      (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
    ).length;
    if (guardsLeft > 0) {
      session.anchorMsg = `附近还有 ${guardsLeft} 名守卫，先清掉它们再落墨。`;
      session.audio.play('menu');
      return;
    }
    if (session.items.ink < INK_CAPTURE_COST) {
      session.anchorMsg = `墨不足（需要 ${INK_CAPTURE_COST}，现有 ${session.items.ink}）——清怪、委托和据点产出都能得到墨。`;
      session.audio.play('menu');
      return;
    }
    const firstEver = session.flags.strongholdsLost === 0 && session.capturedStrongholds().length === 0;
    if (!session.inventory.spend({ ink: INK_CAPTURE_COST })) return;
    session.occupation.capture(id, session.absTime() + YIELD_INTERVAL_HOURS);
    if (firstEver) session.progression.grantPoints(1);
    session.suppressAroundStronghold(id);
    const pos = strongholdAnchorPos(def);
    session.burst(pos.x, pos.y - 8, '#7fe7ff', 26);
    session.burst(pos.x, pos.y - 8, '#b9b2ff', 16);
    session.anchorMsg = `落墨定稿！${def.name} 已成为据点。${firstEver ? '获得 1 技能点。' : ''}`;
    session.bannerT = 3.2;
    session.bannerTitle = `落墨定稿 · ${def.name}`;
    session.bannerSub = `据点 ${session.capturedStrongholds().length}/${STRONGHOLDS.length} · 每 ${YIELD_INTERVAL_HOURS} 小时产出墨与铜币`;
    session.audio.play('quest');
    session.glitchT = 0.5;
    settlePond(id);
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
      session.anchorMsg = `材料不足：加固需要 ${FORTIFY_COST.coin} 铜币 + ${FORTIFY_COST.ink} 墨`;
      session.audio.play('menu');
      return;
    }
    if (!session.inventory.spend(FORTIFY_COST)) return;
    session.occupation.fortify(id);
    const pos = strongholdAnchorPos(def);
    session.burst(pos.x, pos.y - 6, '#ffe89a', 24);
    session.anchorMsg = '墨锚加固完成：产出提高，开启补给点。';
    session.addToast(`${def.name}：墨锚加固完成（补给点已开启）`, COLOR.gold);
    session.bannerT = 2.6;
    session.bannerTitle = `墨锚加固 · ${def.name}`;
    session.bannerSub = '据点产出提高 · 解锁补给休整';
    session.audio.play('levelup');
    session.saveNow();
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
    session.vitals.refill();
    session.occupation.supply(id, session.absTime() + SUPPLY_COOLDOWN_HOURS);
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
    anchorSupply,
  };
}
