import type { Monster } from '../../data';
import {
  INK_CAPTURE_COST,
  PLACES,
  STRONGHOLD_BY_ID,
  TILE,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { ST } from '../../story';
import type { QuestGuide } from '../../ui';

import type { PlayState } from './state';

export function createQuestGuide(
  session: Pick<
    PlayState,
    | 'player'
    | 'capturedStrongholds'
    | 'npcs'
    | 'quest'
    | 'equipment'
    | 'hasAdventurerOutfit'
    | 'flags'
    | 'monsters'
    | 'nearestAnchorPos'
    | 'tide'
    | 'strongholds'
    | 'items'
    | 'questTargetPos'
    | 'viewX'
    | 'viewY'
    | 'viewW'
    | 'portrait'
    | 'viewH'
  >,
) {
  function questTargetPos(): { x: number; y: number; label: string } | null {
    const p = session.player;
    const caps = session.capturedStrongholds();
    const npcAt = (id: string, label: string): { x: number; y: number; label: string } | null => {
      const n = session.npcs.find((nn) => nn.id === id);
      return n ? { x: n.x, y: n.y, label } : null;
    };
    switch (session.quest.stage) {
      case ST.WAKE:
        return npcAt('mira', '米拉');
      case ST.GEAR: {
        // 缺什么指什么：剑 → 格伦；衣服 → 莉莉；火球 → 露娜；齐了 → 米拉
        if (!session.equipment.sword) return npcAt('geln', '铁匠·格伦');
        if (!session.hasAdventurerOutfit()) return npcAt('lily', '杂货商·莉莉');
        if (!session.flags.fireLearned) return npcAt('luna', '学徒·露娜');
        return npcAt('mira', '米拉');
      }
      case ST.REPORT:
        return npcAt('mira', '米拉');
      case ST.CLEAR: {
        let best: Monster | null = null;
        let bestD = Infinity;
        for (const m of session.monsters) {
          if (m.dead || m.role === 'tide') continue;
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = m;
          }
        }
        if (best) return { x: best.x, y: best.y, label: '魔物' };
        return { x: PLACES.pondShore.tx * TILE, y: PLACES.pondShore.tz * TILE, label: '月影池塘' };
      }
      case ST.DUNGEON_DOOR:
        return {
          x: PLACES.dungeonDoor.tx * TILE + 8,
          y: PLACES.dungeonDoor.tz * TILE + 8,
          label: '地牢入口',
        };
      case ST.AILA:
        return npcAt('aila', '艾拉');
      case ST.ANCHORS:
        return session.nearestAnchorPos(true);
      case ST.WATCH: {
        if (session.tide.active && session.tide.strongholdId) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[session.tide.strongholdId]);
          return { ...pos, label: '守夜' };
        }
        // 下一次夜潮最可能光顾的已占据点
        let pick: StrongholdId | null = null;
        for (const id of caps) {
          if (!pick || session.strongholds[id]!.lastTideAbs < session.strongholds[pick]!.lastTideAbs)
            pick = id;
        }
        if (pick) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[pick]);
          return { ...pos, label: '守夜' };
        }
        return session.nearestAnchorPos(true);
      }
      case ST.DUNGEON: {
        if (caps.length < 2) return session.nearestAnchorPos(true);
        if (session.flags.tidesDefended < 1) {
          let pick: StrongholdId | null = null;
          for (const id of caps) {
            if (!pick || session.strongholds[id]!.lastTideAbs < session.strongholds[pick]!.lastTideAbs)
              pick = id;
          }
          if (pick) {
            const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[pick]);
            return { ...pos, label: '守夜' };
          }
          return session.nearestAnchorPos(true);
        }
        return {
          x: PLACES.dungeonDoor.tx * TILE + 8,
          y: PLACES.dungeonDoor.tz * TILE + 8,
          label: '地牢深处',
        };
      }
      case ST.FINALE: {
        const west = { x: PLACES.edgeWest.tx * TILE, y: PLACES.edgeWest.tz * TILE };
        const north = { x: PLACES.edgeNorth.tx * TILE, y: PLACES.edgeNorth.tz * TILE };
        const pick =
          Math.hypot(west.x - p.x, west.y - p.y) <= Math.hypot(north.x - p.x, north.y - p.y) ? west : north;
        return { x: pick.x, y: pick.y, label: '世界边缘' };
      }
      default:
        return null;
    }
  }

  function questView(): { title: string; lines: string[]; progress: string } {
    const s = session.quest.stage;
    const caps = session.capturedStrongholds().length;
    if (s === ST.WAKE) {
      return {
        title: '醒来于像素之中',
        lines: ['去西北边蓝顶的冒险者公会找米拉登记。', '只穿着冲锋衣，没剑、没魔法、没金币。'],
        progress: '主线 0 / 9',
      };
    }
    if (s === ST.GEAR) {
      const missing: string[] = [];
      if (!session.equipment.sword) missing.push('短剑→格伦（12 金）');
      if (!session.hasAdventurerOutfit()) missing.push('旧装→莉莉（8 金）');
      if (!session.flags.fireLearned) missing.push('火球→露娜（免费）');
      return {
        title: '置办行头',
        lines: missing.length
          ? [missing.slice(0, 2).join('\n'), missing[2] ?? '']
          : ['行头齐了，回公会找米拉。'],
        progress: `主线 1 / 9 · 金币 ${session.items.coin}`,
      };
    }
    if (s === ST.REPORT) {
      return {
        title: '接清剿委托',
        lines: ['回冒险者公会找米拉，接「清剿魔物 3 只」。', '米拉会给你 1 瓶回复药试用品（按 H 喝）。'],
        progress: '主线 2 / 9',
      };
    }
    if (s === ST.CLEAR) {
      return {
        title: '清剿魔物',
        lines: ['镇北池塘有史莱姆，西北遗迹有哥布林。', 'J 挥剑 · K 火球 · H 喝药\n魔物 17 秒后刷新。'],
        progress: `魔物 ${session.quest.kills}/3 · 主线 3 / 9`,
      };
    }
    if (s === ST.DUNGEON_DOOR) {
      return {
        title: '调查腐朽地牢',
        lines: ['去东边森林深处，调查腐朽地牢入口。'],
        progress: '主线 4 / 9',
      };
    }
    if (s === ST.AILA) {
      return {
        title: '拜访觉醒者',
        lines: ['去西北遗迹，拜访觉醒者·艾拉。'],
        progress: '主线 5 / 9',
      };
    }
    if (s === ST.ANCHORS) {
      return {
        title: '落墨定稿',
        lines: [
          `清掉据点守卫，在墨锚处落墨（墨 ${session.items.ink}/${INK_CAPTURE_COST}）。`,
          `已占 ${caps}/4 · 需占至少 2 处据点。`,
        ],
        progress: `据点 ${caps}/4 · 主线 6 / 9`,
      };
    }
    if (s === ST.WATCH) {
      let line1 = '夜潮 21/23/01/03 时\n守在墨锚旁清完擦除团。';
      if (session.tide.active && session.tide.strongholdId) {
        const def = STRONGHOLD_BY_ID[session.tide.strongholdId];
        line1 = `去${def.name}\n清完擦除团，守住墨锚。`;
      }
      return {
        title: '守夜',
        lines: [line1, '无人守夜时稳定度 -1。'],
        progress: `据点 ${caps}/4 · 守夜 ${session.flags.tidesDefended}/1 · 7 / 9`,
      };
    }
    if (s === ST.DUNGEON) {
      if (caps < 2) {
        return {
          title: '地牢深处',
          lines: ['地牢封印需要 2 处已落墨据点——先去重新落墨。', `当前据点 ${caps}/4。`],
          progress: `据点 ${caps}/4 · 主线 8 / 9`,
        };
      }
      if (session.flags.tidesDefended < 1) {
        return {
          title: '地牢深处',
          lines: [
            '封印还差一次守夜——夜里清完擦除团。',
            `已占 ${caps}/4 · 守夜成功 ${session.flags.tidesDefended}/1。`,
          ],
          progress: `据点 ${caps}/4 · 主线 8 / 9`,
        };
      }
      return {
        title: '地牢深处',
        lines: [
          '去森林尽头的腐朽地牢，击败哥布林王。',
          `封印已解 · 守夜 ${session.flags.tidesDefended} 次。`,
        ],
        progress: `据点 ${caps}/4 · 主线 8 / 9`,
      };
    }
    if (s === ST.FINALE) {
      return {
        title: '第 0 笔',
        lines: ['去西或北边的世界裂隙，写下第 0 笔。', '旧卷轴背面写着「第 0 笔：把它画完。」'],
        progress: '第一页已收笔 · 9 / 9',
      };
    }
    return {
      title: '后日谈 · 把这页继续养着',
      lines: ['自由占点、守夜、刷怪。夜里仍有擦除潮。', '「下一页」还在画布之外等着。'],
      progress: `已占 ${caps}/4 · 守夜成功 ${session.flags.tidesDefended} · 失守 ${session.flags.strongholdsLost}`,
    };
  }

  function buildGuide(): QuestGuide | null {
    const target = session.questTargetPos();
    if (!target) return null;
    const p = session.player;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    if (Math.hypot(dx, dy) < 26) return null;
    const sx = target.x - session.viewX;
    const sy = target.y - session.viewY;
    const onScreen =
      sx >= 20 &&
      sx <= session.viewW - (session.portrait ? 20 : 120) &&
      sy >= (session.portrait ? session.viewH * 0.225 : 72) &&
      sy <= session.viewH - (session.portrait ? 130 : 80);
    // 米拉头顶已经有惊叹号，竖屏不再叠画第二枚箭头。
    if (
      session.portrait &&
      onScreen &&
      (session.quest.stage === ST.WAKE || session.quest.stage === ST.REPORT)
    )
      return null;
    return {
      sx,
      sy,
      angle: Math.atan2(dy, dx),
      distTiles: Math.max(1, Math.round(Math.hypot(dx, dy) / TILE)),
      onScreen,
      color: '#ffd45a',
    };
  }
  return { questTargetPos, questView, buildGuide };
}
