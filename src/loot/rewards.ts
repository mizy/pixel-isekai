// 魔物掉落表（v1.5）：普通怪以素材为主，只有少数怪会直接掉金币；素材卖给行商换金币。
// 纯函数 + 传入 rng，便于试玩脚本用固定种子统计掉落率。
import type { MonsterKind, MonsterRole } from '../data';

export type DropKind = 'coin' | 'herb' | 'gel' | 'ear';

export interface Drop {
  kind: DropKind;
  amount: number;
}

export interface DropSubject {
  kind: MonsterKind;
  role?: MonsterRole;
  elite?: boolean;
}

export function rollMonsterDrops(subject: DropSubject, rng: () => number): Drop[] {
  const drops: Drop[] = [];
  const add = (kind: DropKind, amount: number): void => {
    drops.push({ kind, amount });
  };
  const { kind, role, elite } = subject;

  if (kind === 'eraser' || kind === 'goblin_king') return drops;

  if (kind === 'cave_bat' || kind === 'bristle_boar' || kind === 'spore_mushroom' || kind === 'marsh_crab') {
    if (kind === 'spore_mushroom' || kind === 'marsh_crab') add('herb',1);
    if (rng() < 0.35) add('coin',kind === 'bristle_boar' ? 4 : 2);
    return drops;
  }
  if (kind === 'forest_wolf') {
    if (elite) {
      add('herb', 2);
      add('coin', 6);
      return drops;
    }
    add('herb', 1);
    if (rng() < 0.2) add('coin', 3);
    return drops;
  }
  if (elite) {
    // 精英 / 头目：必掉 2–3 份素材 + 较高概率直接掉金币
    const material: DropKind = kind === 'slime' ? 'gel' : 'ear';
    add(material, 2);
    if (rng() < 0.6) add(material, 1);
    if (rng() < 0.35) add('coin', 6 + Math.floor(rng() * 5));
    if (rng() < 0.25) add('herb', 1);
  } else if (kind === 'slime') {
    // 史莱姆：主要掉凝胶，少量月光草；约 8% 直接掉金币
    if (rng() < 0.9) add('gel', 1);
    if (rng() < 0.35) add('gel', 1);
    if (rng() < 0.08) add('coin', 2 + Math.floor(rng() * 3));
    if (rng() < 0.12) add('herb', 1);
  } else if (kind === 'goblin') {
    // 哥布林：主要掉耳朵，少量月光草；约 12% 直接掉金币
    if (rng() < 0.9) add('ear', 1);
    if (rng() < 0.3) add('ear', 1);
    if (rng() < 0.12) add('coin', 3 + Math.floor(rng() * 4));
    if (rng() < 0.1) add('herb', 1);
  }

  // 据点守卫：比普通怪多一份素材，偶尔带点金币
  if (role === 'guard' && !elite) {
    const material: DropKind = kind === 'slime' ? 'gel' : 'ear';
    add(material, 1);
    if (rng() < 0.2) add('coin', 2 + Math.floor(rng() * 4));
  }

  return drops;
}
