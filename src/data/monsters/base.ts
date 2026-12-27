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
  slime: Object.freeze({ name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 }),
  goblin: Object.freeze({ name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 }),
  eraser: Object.freeze({ name: '擦除团', hp: 20, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 } as const),
  goblin_king: Object.freeze({ name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 }),
} as const satisfies Record<MonsterKind, MonsterBase>);

export function monsterBase<K extends MonsterKind>(kind: K): (typeof bases)[K] {
  return bases[kind];
}

// Shared physical radius and timing for overworld elite telegraphs.
export const ELITE_STRIKE = Object.freeze({ windup: 0.9, radius: 26, cooldown: 1.15, animation: 0.4 });
