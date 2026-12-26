import type { Interactable } from '../../data';
import { COLOR, TILE } from '../../data';
import { gainExperience } from '../../progression';
import { COMBO_BASE, COMBO_WINDOW, SWORD_BASE_DMG, dirFromVec, townRoutes } from './rules';
import type { PlayState } from './state';

export function createNpcActivity(
  session: Pick<
    PlayState,
    | 'player'
    | 'weaponDef'
    | 'faceLock'
    | 'audio'
    | 'equipment'
    | 'skills'
    | 'items'
    | 'addToast'
    | 'addFloater'
    | 'burst'
    | 'skillPoints'
    | 'interactables'
    | 'npcs'
    | 'rng'
    | 'pickNpcTarget'
    | 'world'
    | 'hours'
  >,
) {
  /** 开始 3 段连击的当前段（第 3 段收招更重：长前摇/大范围/击退/踉跄） */
  function startSwing(): void {
    const p = session.player;
    const def = session.weaponDef();
    if (!def) return;
    const stage = Math.max(0, Math.min(2, p.comboNext));
    const base = COMBO_BASE[stage]!;
    p.attackStage = stage;
    p.attackDur = base.dur / def.speed;
    p.attackHitAt = base.hitAt / def.speed;
    p.attackElapsed = 0;
    p.attackT = p.attackDur;
    p.attackHitDone = false;
    p.attackCd = Math.max(0.16, p.attackDur * 0.9);
    p.comboNext = (stage + 1) % 3;
    p.comboT = COMBO_WINDOW + (stage === 2 ? 0.08 : 0);
    p.recoverT = 0;
    session.faceLock();
    session.audio.play(stage === 0 ? 'swing1' : stage === 1 ? 'swing2' : 'swing3');
  }

  function swordDamage(): number {
    const def = session.weaponDef();
    if (!session.equipment.sword || !def) return 0;
    return (
      SWORD_BASE_DMG + def.atkBonus + Math.floor((session.player.level - 1) / 2) + session.skills.slash * 2
    );
  }

  function fireballDamage(): number {
    return 7 + Math.floor((session.player.level - 1) / 2) + session.skills.fire * 2;
  }

  function drinkPotion(): void {
    const p = session.player;
    if (session.items.potion <= 0) {
      session.addToast('行囊里没有回复药水了', COLOR.textDim);
      return;
    }
    if (p.hp >= p.maxHp) {
      session.addToast('生命已满，不需要喝药', COLOR.textDim);
      return;
    }
    session.items.potion--;
    p.hp = Math.min(p.maxHp, p.hp + 40);
    session.addFloater(p.x, p.y - 34, '+40', COLOR.green);
    session.addToast('饮下回复药水：生命 +40', COLOR.green);
    session.burst(p.x, p.y - 14, '#ff9aa6', 8);
    session.audio.play('potion');
  }

  function gainExp(amount: number): void {
    const p = session.player;
    const previous = p.level;
    Object.assign(p, gainExperience(p, amount));
    for (let level = previous + 1; level <= p.level; level++) {
      session.skillPoints++;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      const extra = level === 2 ? ' · 被动「星辉护体」觉醒' : '';
      session.addToast(`觉醒度提升！Lv.${level} · 获得 1 技能点（行囊「技能」页加点）${extra}`, COLOR.gold);
      session.burst(p.x, p.y - 14, '#ffec9a', 20);
      session.audio.play('levelup');
    }
  }

  function findInteractable(): Interactable | null {
    const p = session.player;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of session.interactables) {
      if (it.kind === 'herb' && !it.herbActive) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d <= it.r + 4 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  function updateNpcs(dt: number): void {
    const p = session.player;
    for (const n of session.npcs) {
      n.attackT = 0;
      n.castT = 0;
      n.hurtT = Math.max(0, n.hurtT - dt);
      n.flashT = Math.max(0, n.flashT - dt);
      const near = Math.hypot(p.x - n.x, p.y - n.y) < 48;
      if (!n.wander) {
        n.moving = false;
        n.animT = 0;
        if (near) n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (near && Math.hypot(p.x - n.x, p.y - n.y) < 26) {
        n.moving = false;
        n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (n.waitT > 0) {
        n.waitT -= dt;
        n.moving = false;
        continue;
      }
      const tdx = n.targetX - n.x;
      const tdy = n.targetY - n.y;
      const dist = Math.hypot(tdx, tdy);
      if (dist < 3) {
        n.waitT = 1.2 + session.rng.behavior() * 2.6;
        session.pickNpcTarget(n);
        continue;
      }
      const vx = (tdx / dist) * n.speed * dt;
      const vy = (tdy / dist) * n.speed * dt;
      const bx = n.x;
      const by = n.y;
      session.world.moveWithCollision(n, vx, vy, 4);
      const moved = Math.hypot(n.x - bx, n.y - by);
      if (moved < 0.01) {
        if (townRoutes[n.id]) {
          n.moving = false;
          n.waitT = 0.2;
          continue;
        }
        session.pickNpcTarget(n);
        n.waitT = 0.4;
        continue;
      }
      n.moving = true;
      n.animT += moved / 18;
      n.dir = dirFromVec(vx, vy);
    }
  }

  function pickNpcTarget(n: PlayState['npcs'][number]): void {
    const route = townRoutes[n.id];
    if (route) {
      const { leave, returnAt, stops } = route;
      const goOut =
        leave === returnAt
          ? Math.floor(session.hours) % 2 === 0
          : leave < returnAt
            ? session.hours >= leave && session.hours < returnAt
            : session.hours >= leave || session.hours < returnAt;
      const current = n.routeIndex ?? 0;
      const next = Math.max(0, Math.min(stops.length, current + (goOut ? 1 : -1)));
      n.routeIndex = next;
      n.targetX = next ? stops[next - 1][0] * TILE + TILE / 2 : n.homeX;
      n.targetY = next ? stops[next - 1][1] * TILE + TILE / 2 : n.homeY;
      n.waitT = next === current ? 1 : 0.15;
      n.moving = false;
      return;
    }
    for (let i = 0; i < 10; i++) {
      const ang = session.rng.behavior() * Math.PI * 2;
      const dist = 10 + session.rng.behavior() * n.range;
      const tx = n.homeX + Math.cos(ang) * dist;
      const ty = n.homeY + Math.sin(ang) * dist;
      if (!session.world.circleBlocked(tx, ty, 5)) {
        n.targetX = tx;
        n.targetY = ty;
        return;
      }
    }
    n.targetX = n.homeX;
    n.targetY = n.homeY;
  }
  return {
    startSwing,
    swordDamage,
    fireballDamage,
    drinkPotion,
    gainExp,
    findInteractable,
    updateNpcs,
    pickNpcTarget,
  };
}
