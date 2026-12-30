import { data, kingLane, levels, wardRanks, range } from '../../../../scripts/balance/runtime.mjs';

export function pounceTrial(level, ward, dodge = 0, hz = 60) {
  const lane = kingLane(level,ward);
  const {wolf,player} = lane;
  const locks = [], impacts = [];
  let decision;
  try {
    for (let frame=0;frame<4*hz;frame++) {
      const {castT,attackT} = wolf;
      const hp = player.hp;
      const contact = lane.step(1/hz);
      if (!castT && wolf.castT) {
        locks.push(frame);
        if (dodge >= locks.length) lane.shift(locks.length === 1 ? 21 : -21);
      }
      if (attackT > data.WOLF_POUNCE.landing && wolf.attackT <= data.WOLF_POUNCE.landing) {
        impacts.push({frame,contact,loss:hp-player.hp,protection:player.invulnT});
      }
      if (attackT && !wolf.attackT && !decision) decision = {frame,remaining:player.invulnT};
      if (wolf.attackCd && !wolf.attackT && !wolf.castT && decision) {
        return {level,ward,dodge,hz,locks,impacts,decision,rest:frame,cd:wolf.attackCd};
      }
    }
    throw Error('Incomplete wolf sequence');
  } finally { lane.dispose(); }
}

export function wardMatrix() {
  return range(levels).slice(1).flatMap(level =>
    wardRanks(level).flatMap(ward =>
      [0,1,2].map(dodge => pounceTrial(level,ward,dodge))));
}
