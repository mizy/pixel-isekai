import type { MonsterKind } from '../characters/actors';

type MonsterBase = Readonly<{
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  exp: number;
  aggroR: number;
  ink: number;
}>;

const bases = Object.freeze({
  forest_wolf: Object.freeze({ name: '森林灰狼', hp: 28, dmg: 10, speed: 47, exp: 22, aggroR: 96, ink: 2 }),
  slime: Object.freeze({ name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 }),
  goblin: Object.freeze({ name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 }),
  eraser: Object.freeze({ name: '擦除团', hp: 20, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 } as const),
  goblin_king: Object.freeze({ name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 }),
} as const satisfies Record<MonsterKind, MonsterBase>);

export function monsterBase<K extends MonsterKind>(kind: K): (typeof bases)[K] {
  return bases[kind];
}

// Impact begins on atlas column 9, after the two airborne frames.
export const WOLF_POUNCE = Object.freeze({
  kingCooldown: 1.95, windup: 0.8, animation: 0.4, landing: 0.1, reach: 58, radius: 14, recovery: 0.7, cooldown: 1.35,
});

// Shared physical radius and timing for overworld elite telegraphs.
export const ELITE_STRIKE = Object.freeze({ windup: 0.9, radius: 26, cooldown: 1.15, animation: 0.4 });
