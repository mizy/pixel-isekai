import { KING_TIMING, type Monster } from '../../data';

// The king rig has its own contact key (column 8). Unlike a field boss,
// his melee is immediate and his slam resolves when the telegraph expires.
type KingClock = Pick<Monster, 'attackT' | 'castT' | 'bossMove' | 'bossChargeT' | 'bossTelegraph' | 'bossSlamT'>;
export function kingAction<T extends KingClock>(m: Readonly<T>) {
  const warning = m.bossTelegraph ?? 0,
    slamT = m.bossSlamT ?? 0;
  let attackT = m.attackT,
    castT = m.castT;
  if (warning > 0 && m.bossMove === 'volley') {
    attackT = 0;
    castT = warning * 0.9;
  } else if (warning > 0 && m.bossMove) {
    attackT = warning > 0.44 ? 0.4 : 0.225 + Math.min(0.105, warning);
  } else if ((m.bossChargeT ?? 0) > 0) {
    attackT = 0.4;
  } else if (slamT > 0) {
    attackT = slamT * 0.88;
  } else if (attackT > 0) {
    attackT = Math.min(0.22, attackT * 0.55);
  } else return m;
  return { ...m, attackT, castT, bossTelegraph: warning };
}

export function paintHammer(c: CanvasRenderingContext2D, m: Readonly<Monster>, x: number, y: number) {
  if ((m.bossTelegraph ?? 0) > 0) return;
  const slamT = m.bossSlamT ?? 0,
    slam = slamT > 0;
  const t = slam ? 1 - slamT / KING_TIMING.slam : (KING_TIMING.melee - m.attackT) / 0.16;
  if (!(t >= 0 && t < 1) || (m.bossChargeT ?? 0) > 0) return;
  const side = m.dir === 'left' || m.dir === 'up' ? -1 : 1;
  c.save();
  c.translate(x, y);
  c.scale(side, 1);
  c.globalAlpha *= 1 - t;
  // A falling edge above the striking hand and chips kicked sideways by the head.
  if (t < 0.45) {
    for (let i = 0; i < 7; i++) {
      const h = (i + 1) / 7;
      c.fillStyle = i % 2 ? '#ff923a' : '#ffe899';
      c.fillRect(16 + h * 6, -10 - (1 - h) * (1 - t * 2) * 41, 1 + h * 3, 1 + (1 - t * 2) * 5);
    }
  }
  for (let i = 0; i < (slam ? 12 : 6); i++) {
    const sign = i % 2 ? 1 : -1;
    const dx = 20 + sign * (4 + t * (12 + i * 1.8));
    const dy = -3 - 4 * t * (1 - t) * (5 + (i % 5) * 3);
    c.fillStyle = i % 3 ? '#ffb348' : '#fff6b8';
    c.fillRect(dx, dy, 2 + (i % 3), 2);
  }
  c.restore();
}
