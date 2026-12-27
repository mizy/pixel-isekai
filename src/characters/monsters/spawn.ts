import { FIELD_BOSSES, monsterBase, type Monster, type MonsterKind, type MonsterRole } from '../../data';
export const TIDE_WAVE_HP = monsterBase('eraser').hp;
export function spawnMonster(
  rng: { effects: () => number; behavior: () => number },
  kind: MonsterKind,
  px: number,
  py: number,
  role: MonsterRole = 'normal',
  over: Partial<Monster> = {},
): Monster {
  const st = monsterBase(kind);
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
  if (kind === 'forest_wolf' && over.wolfKing) {
    m.hp = m.maxHp = 112;
    m.dmg = 16;
    m.secondPounce = false;
  }
  if (m.fieldBoss) {
    const spec = FIELD_BOSSES[m.fieldBoss];
    if (!m.elite || role !== 'normal' || spec.kind !== kind) throw new Error('Invalid field boss spawn');
    m.hp = m.maxHp = spec.hp;
    m.dmg = spec.damage;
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
