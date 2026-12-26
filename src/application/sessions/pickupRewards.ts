import { sessionPort } from './ports';
import { present } from './battleFeedback';
import { COLOR, type Monster, type Pickup } from '../../data';
import type { Inventory } from '../../inventory';
import { rollMonsterDrops } from '../../loot';
import { ITEM_NAME } from './rules';
import type { PlayState } from './state';

export type PickupContext = Pick<PlayState, 'pickups' | 'addFloater' | 'addToast'> & {
  readonly player: Pick<PlayState['player'], 'x' | 'y'>;
  readonly inventory: Pick<PlayState['inventory'], 'grant'>;
  readonly quests: Pick<PlayState['quests'], 'gatherHerbs'>;
  readonly audio: Pick<PlayState['audio'], 'play'>;
};

type Receipt = ReturnType<PickupContext['inventory']['grant']>;

function describeReward(receipt: Receipt): string {
  return receipt
    .map(({ item, received, overflow }) => {
      const extra = overflow ? `（已满，${overflow} 未收下）` : '';
      return `${ITEM_NAME[item]} +${received}${extra}`;
    })
    .join(' · ');
}

export const pickupRewardsPort = sessionPort(
  ['addToast', 'addFloater', 'player', 'inventory', 'quests', 'audio'],
  ['pickups'],
);

export function createPickupRewards(session: PickupContext) {
  function grantReward(reward: Partial<Inventory>): string {
    return describeReward(session.inventory.grant(reward));
  }

  function collectPickup(candidate: Readonly<Pickup>): void {
    // 切图或重开后，同一坐标的新掉落物也不能替旧引用领取。
    const pk = session.pickups.find(item => item === candidate);
    if (!pk || !Number.isFinite(pk.life) || pk.life <= 0) return;
    const receipt = session.inventory.grant({ [pk.kind]: pk.amount });
    const entry = receipt[0];
    if (!entry) return;
    pk.life = 0;
    const gained = describeReward(receipt);
    if (pk.kind === 'coin' || pk.kind === 'ink') {
      present(() => session.addFloater(pk.x, pk.y - 4, gained, pk.kind === 'coin' ? COLOR.gold : '#b9b2ff'));
    } else {
      if (pk.kind === 'herb' && entry.received > 0) session.quests.gatherHerbs(entry.received);
      present(() => session.addToast(gained, pk.kind === 'gel' ? '#9af0a0' : pk.kind === 'ear' ? '#a6d474' : COLOR.green));
    }
    present(() => session.audio.play(pk.kind === 'coin' ? 'coin' : 'pickup'));
  }

  function updatePickups(dt: number): void {
    if (!Number.isFinite(dt) || dt < 0) return;
    const p = session.player;
    for (const pk of session.pickups) {
      pk.life -= dt;
      if (pk.life <= 0) continue;
      pk.bob += dt * 4;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 18) collectPickup(pk);
    }
    session.pickups = session.pickups.filter((pk) => Number.isFinite(pk.life) && pk.life > 0);
  }

  return { updatePickups, grantReward, collectPickup };
}

export type DropContext = Pick<PlayState, 'pickups' | 'grantReward' | 'addFloater' | 'addToast'> & {
  readonly rng: Pick<PlayState['rng'], 'loot' | 'effects'>;
};

export function createMonsterDrops(session: DropContext) {
  function addInk(amount: number, x: number, y: number, defer = present): void {
    const gained = session.grantReward({ ink: amount });
    if (gained) defer(() => session.addFloater(x, y - 28, gained, '#b9b2ff'));
  }

  function dropRewards(m: Pick<Monster, 'x' | 'y' | 'role' | 'kind' | 'elite'>, inDungeon: boolean, defer = present): void {
    const role = m.role ?? 'normal';
    // 掉落（v1.5）：以素材为主，少数怪才直接掉金币；素材可在行商处卖出换金币
    const drops = rollMonsterDrops({ kind: m.kind, role, elite: m.elite === true }, session.rng.loot);
    const dropOffsets: [number, number][] = [
      [7, 0],
      [-7, 4],
      [0, -6],
      [0, 6],
    ];
    drops.forEach((d, i) => {
      const [dx, dy] = dropOffsets[i % dropOffsets.length]!;
      session.pickups.push({
        x: m.x + dx,
        y: m.y + dy,
        kind: d.kind,
        amount: d.amount,
        life: 40,
        bob: session.rng.effects() * 6,
      });
    });
    if (inDungeon && session.rng.loot() < 0.34) {
      const gained = session.grantReward({ potion: 1 });
      defer(() => session.addToast(gained, '#9af0a0'));
    }
  }

  return { addInk, dropRewards };
}
