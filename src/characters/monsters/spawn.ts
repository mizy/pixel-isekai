import type { Monster, MonsterKind, MonsterRole } from '../../data';
export const TIDE_WAVE_HP = 20;
export function spawnMonster(
  rng: { effects: () => number; behavior: () => number },
  kind: MonsterKind,
  px: number,
  py: number,
  role: MonsterRole = 'normal',
  over: Partial<Monster> = {},
): Monster {
  const stats: Record<
    MonsterKind,
    { name: string; hp: number; dmg: number; speed: number; exp: number; aggroR: number; ink: number }
  > = {
    slime: { name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 },
    goblin: { name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 },
    eraser: { name: '擦除团', hp: TIDE_WAVE_HP, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 },
    goblin_king: { name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 },
  };
  const st = stats[kind];
  const m: Monster = {
    kind,
    name: st.name,
    x: px,
    y: py,
    dir: 'down',
    moving: false,
    animT: rng.effects() * 3,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: rng.effects() * 4,
    hp: st.hp,
    maxHp: st.hp,
    dmg: st.dmg,
    speed: st.speed,
    exp: st.exp,
    aggroR: st.aggroR,
    attackCd: 0,
    homeX: px,
    homeY: py,
    dead: false,
    respawnT: 0,
    idleT: rng.behavior() * 2,
    targetX: px,
    targetY: py,
    role,
    stunT: 0,
    inkDrop: st.ink,
    ...over,
  };
  if (over.elite) {
    m.elite = true;
    m.hp = Math.round(m.hp * 2.6);
    m.maxHp = m.hp;
    m.dmg = Math.round(m.dmg * 1.4);
    m.exp = Math.round(m.exp * 3);
    m.aggroR += 16;
    m.inkDrop = (m.inkDrop ?? 1) + 3;
  }
  if (over.hp !== undefined) {
    m.hp = over.hp;
    m.maxHp = over.maxHp ?? over.hp;
  }
  if (kind === 'goblin_king') {
    m.bossPhase = 1;
    m.bossActT = 1.4;
    m.bossTelegraph = 0;
    m.bossMove = null;
    m.bossActive = false;
    m.bossSummoned = { p2: false, p3: false };
    m.bossChargeT = 0;
    m.attackCd = 0;
  }
  return m;
}
