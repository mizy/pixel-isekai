import type { Pickup } from '../../data';
import {
  COLOR,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { ITEM_LIMITS, type Inventory } from '../../inventory';
import { ITEM_NAME, dirFromVec } from './rules';
import type { PlayState } from './state';

export function createMonsterActivity(
  session: Pick<
    PlayState,
    | 'strongholds'
    | 'player'
    | 'monsters'
    | 'updateEraser'
    | 'monsterSuppressed'
    | 'burst'
    | 'flags'
    | 'onFirstRespawn'
    | 'mode'
    | 'world'
    | 'damagePlayer'
    | 'rng'
    | 'damageAnchor'
    | 'setThought'
    | 'addToast'
    | 'saveNow'
    | 'pickups'
    | 'collectPickup'
    | 'items'
    | 'grantReward'
    | 'addFloater'
    | 'quest'
    | 'audio'
  >,
) {
  // ---------- 主世界魔物 ----------
  function monsterSuppressed(m: PlayState['monsters'][number]): boolean {
    if (m.strongholdId) {
      const ss = session.strongholds[m.strongholdId as StrongholdId];
      if (ss?.captured) return true;
    }
    for (const def of STRONGHOLDS) {
      if (!session.strongholds[def.id]!.captured) continue;
      const pos = strongholdAnchorPos(def);
      if (Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS) return true;
    }
    return false;
  }

  function updateMonsters(dt: number): void {
    const p = session.player;
    for (const m of session.monsters) {
      m.attackT = Math.max(0, m.attackT - dt);
      m.castT = 0;
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if (m.role === 'tide') {
        if (!m.dead) session.updateEraser(m, dt);
        continue;
      }
      if (m.dead) {
        if (m.respawnT === Infinity) continue;
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          if (session.monsterSuppressed(m)) {
            m.respawnT = Infinity;
            continue;
          }
          m.dead = false;
          m.hp = m.maxHp;
          m.x = m.homeX;
          m.y = m.homeY;
          m.moving = false;
          m.flashT = 0.25;
          m.attackCd = 0.6;
          m.stunT = 0;
          session.burst(m.x, m.y - 8, '#b58cff', 8);
          if (
            session.flags.firstKill &&
            !session.flags.firstRespawnSeen &&
            (m.role === 'normal' || m.role === 'guard')
          ) {
            session.onFirstRespawn(m);
          }
        }
        continue;
      }
      if (m.role !== 'guard' && session.monsterSuppressed(m)) {
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
        session.burst(m.x, m.y - 8, '#7fe7ff', 6);
        continue;
      }
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.idleT -= dt;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      const busy = session.mode !== 'play';
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          session.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            session.damagePlayer(m.dmg, m);
          }
        }
      } else {
        if (m.idleT <= 0) {
          m.idleT = 1.6 + session.rng.behavior() * 2.4;
          const ang = session.rng.behavior() * Math.PI * 2;
          const r = session.rng.effects() * 26;
          const tx = m.homeX + Math.cos(ang) * r;
          const ty = m.homeY + Math.sin(ang) * r;
          if (!session.world.circleBlocked(tx, ty, 5)) {
            m.targetX = tx;
            m.targetY = ty;
          }
        }
        const tdx = m.targetX - m.x;
        const tdy = m.targetY - m.y;
        const td = Math.hypot(tdx, tdy);
        if (td > 3) {
          const vx = (tdx / td) * m.speed * 0.4 * dt;
          const vy = (tdy / td) * m.speed * 0.4 * dt;
          const bx = m.x;
          const by = m.y;
          session.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
        }
      }
    }
  }

  /** 夜潮擦除团：无视玩家，直奔墨锚；贴身时才会擦到玩家 */
  function updateEraser(m: PlayState['monsters'][number], dt: number): void {
    const p = session.player;
    const id = m.strongholdId as StrongholdId | undefined;
    const st = id ? session.strongholds[id] : null;
    const def = id ? STRONGHOLD_BY_ID[id] : null;
    if (!st || !def || !st.captured) {
      m.dead = true;
      m.respawnT = Infinity;
      return;
    }
    if ((m.stunT ?? 0) > 0) {
      m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
      m.moving = false;
      return;
    }
    m.attackCd = Math.max(0, m.attackCd - dt);
    const anchor = strongholdAnchorPos(def);
    const dx = anchor.x - m.x;
    const dy = anchor.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (Math.hypot(p.x - m.x, p.y - m.y) < 15 && m.attackCd <= 0) {
      m.attackT = 0.35;
      m.attackCd = 1.3;
      session.damagePlayer(m.dmg, m);
    }
    if (dist > 22) {
      const vx = (dx / dist) * m.speed * dt;
      const vy = (dy / dist) * m.speed * dt;
      const bx = m.x;
      const by = m.y;
      session.world.moveWithCollision(m, vx, vy, 4.5);
      m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
      if (m.moving) {
        m.animT += dt * 1.4;
        m.dir = dirFromVec(vx, vy);
      }
    } else {
      m.moving = false;
      m.dir = dirFromVec(dx, dy);
      if (m.attackCd <= 0) {
        m.attackT = 0.4;
        m.attackCd = 1.25;
        session.damageAnchor(m);
      }
    }
  }

  function onFirstRespawn(m: PlayState['monsters'][number]): void {
    session.flags.firstRespawnSeen = true;
    session.setThought('我怎么没被刷回去？', 3.6);
    session.addToast('镇民见怪不怪：「魔物嘛，过一会儿就刷新了。」', COLOR.text);
    session.burst(m.x, m.y - 8, '#b58cff', 12);
    session.saveNow();
  }

  function updatePickups(dt: number): void {
    const p = session.player;
    for (const pk of session.pickups) {
      pk.life -= dt;
      pk.bob += dt * 4;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 18) {
        pk.life = 0;
        session.collectPickup(pk);
      }
    }
    session.pickups = session.pickups.filter((pk) => pk.life > 0);
  }

  // 免费奖励逐项按剩余空间入包，反馈实际数量。付费操作由 quoteAction 整笔校验。
  function grantReward(reward: Partial<Inventory>): string {
    const summary: string[] = [];
    for (const key of Object.keys(reward) as (keyof Inventory)[]) {
      const amount = reward[key]!;
      if (!Number.isSafeInteger(amount) || amount <= 0) continue;
      const received = Math.min(amount, ITEM_LIMITS[key] - session.items[key]);
      session.items[key] += received;
      const overflow = received < amount ? `（已满，${amount - received} 未收下）` : '';
      summary.push(`${ITEM_NAME[key]} +${received}${overflow}`);
    }
    return summary.join(' · ');
  }

  function collectPickup(pk: Pickup): void {
    const herbs = session.items.herb;
    const gained = session.grantReward({ [pk.kind]: pk.amount });
    if (pk.kind === 'coin' || pk.kind === 'ink') {
      session.addFloater(pk.x, pk.y - 4, gained, pk.kind === 'coin' ? COLOR.gold : '#b9b2ff');
    } else {
      if (pk.kind === 'herb') session.quest.herbsPicked += session.items.herb - herbs;
      session.addToast(gained, pk.kind === 'gel' ? '#9af0a0' : pk.kind === 'ear' ? '#a6d474' : COLOR.green);
    }
    session.audio.play(pk.kind === 'coin' ? 'coin' : 'pickup');
  }
  return {
    monsterSuppressed,
    updateMonsters,
    updateEraser,
    onFirstRespawn,
    updatePickups,
    grantReward,
    collectPickup,
  };
}
