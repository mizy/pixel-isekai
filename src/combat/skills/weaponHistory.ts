import { MAX_REFINE, type Monster, type WeaponDeed, type Wielded } from '../../data';

type Swing = {
  item: Wielded;
  struck: Set<Monster>;
  slewElite: boolean;
  shown: boolean;
};
type Result = Readonly<{ item: Wielded; deed: WeaponDeed; first: boolean }>;
const COUNTER_SECONDS = 1;

// One owner per combatant. The same short-lived key travels with every hit of a swing or volley.
export function weaponHistory(current: () => Wielded | undefined, enrollment: (m: Monster) => object | null) {
  let attacks = new WeakMap<object, Swing>();
  let counter: { life: symbol; enemy: object; left: number } | undefined;

  function start(key: object, stage: number) {
    const item = current();
    if (!item || item.rank !== MAX_REFINE || attacks.has(key)) return;
    const spear = item.id === 'traveler_spear';
    if (spear ? stage !== 0 && stage !== 1 : stage !== 2) return;
    attacks.set(key, { item, struck: new Set(), slewElite: false, shown: false });
  }

  function parried(m: Monster) {
    const item = current();
    const enemy = enrollment(m);
    counter = item?.id === 'traveler_spear' && item.rank === MAX_REFINE && enemy
      ? { life: item.life, enemy, left: COUNTER_SECONDS } : undefined;
  }

  function contact(key: object, target: Monster, defeated: boolean): Result | undefined {
    const swing = attacks.get(key);
    if (!swing || swing.shown || swing.struck.has(target)) return;
    const item = current();
    if (!item || item.life !== swing.item.life || item.rank !== MAX_REFINE) return;
    swing.struck.add(target);
    const boss = !!(target.wolfKing || target.fieldBoss || target.role === 'boss' || target.kind === 'goblin_king');
    const elite = boss || !!target.elite;
    swing.slewElite ||= defeated && elite;
    let deed: WeaponDeed | undefined;
    if (item.id !== 'traveler_spear') {
      if (item.deed || swing.slewElite) deed = 'finish';
    } else {
      // A parry belongs to this attacker and this item. Shield damage itself is never a thrust.
      if (counter && counter.life === item.life && counter.enemy === enrollment(target)) {
        counter = undefined;
        if (item.deed === 'riposte' || (!item.deed && defeated && boss)) deed = 'riposte';
      }
      // The elite can be first or second in the target iteration order.
      if (!deed && swing.struck.size >= 2 && (item.deed === 'pierce' || (!item.deed && swing.slewElite)))
        deed = 'pierce';
    }
    if (!deed) return;
    swing.shown = true;
    return Object.freeze({ item, deed, first: !item.deed });
  }

  return Object.freeze({
    start, parried, contact,
    advance(dt: number) {
      if (counter && ((counter.left -= dt) < 1e-9 || current()?.life !== counter.life)) counter = undefined;
    },
    clear() {
      attacks = new WeakMap();
      counter = undefined;
    },
  });
}
