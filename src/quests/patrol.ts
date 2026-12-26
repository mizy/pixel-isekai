import { ANCHOR_PATROL_REWARD_POINTS, STRONGHOLDS, TILE, strongholdAnchorPos, type StrongholdId } from '../data';
import { anchorPatrolStatus } from '../story';

type Point = Readonly<{ x: number; y: number }>;
type Location = Point & Readonly<{ label: string }>;
type Facts = Readonly<{
  stage: number;
  epilogue: boolean;
  rewarded: boolean;
  player: Point;
  captured: readonly StrongholdId[];
  mira: Point | null;
  tidesDefended: number;
  strongholdsLost: number;
}>;

function hint(player: Point, target: Location) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.round(Math.hypot(dx, dy) / TILE);
  if (distance <= 1) return target.label + ' · 附近';
  const directions = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];
  const direction = directions[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  return target.label + ' · ' + direction + distance + '格';
}

export function anchorPatrol(facts: Facts) {
  const owned = new Set(facts.captured);
  const captured = STRONGHOLDS.filter(def => owned.has(def.id)).length;
  const status = anchorPatrolStatus({ ...facts, captured });
  if (status === 'locked' || status === 'rewarded') return null;
  let target: Location | null = null;
  if (status === 'ready') {
    if (facts.mira) target = { ...facts.mira, label: '公会米拉' };
  } else {
    let best = Infinity;
    for (const def of STRONGHOLDS) {
      if (owned.has(def.id)) continue;
      const p = strongholdAnchorPos(def);
      const d = Math.hypot(facts.player.x - p.x, facts.player.y - p.y);
      if (d < best) {
        best = d;
        target = { ...p, label: def.name };
      }
    }
  }
  const title = '巡守委托 · ' + captured + '/' + STRONGHOLDS.length;
  const reward = ANCHOR_PATROL_REWARD_POINTS;
  const lines = status === 'ready'
    ? ['可选委托完成 · 回米拉领 ' + reward + ' 技能点。', target ? hint(facts.player, target) : '去晨星镇公会。']
    : ['可选 · 四锚落墨，回米拉领 ' + reward + ' 技能点。', target ? hint(facts.player, target) : '自由巡守未占墨锚。'];
  const progress = '守夜成功 ' + facts.tidesDefended + '\n丢失据点 ' + facts.strongholdsLost;
  return { status, target, view: { title, lines, progress } };
}
