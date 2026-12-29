import { decode } from '../../tools/replay/decoder.mjs';

// Side shots deliberately miss the locked center. Both trials keep identical
// combatants, initial feet, seed and clocks. Only the hero's stick changes.
export function creatureDuels(simulator, item) {
  const [dx,dy] = item.duelOffset ?? [-18,0];
  const play = (input) => simulator.run({
    seed: 13, map: 'open', seconds: 5,
    units: [
      { type:'hero', team:'A', ai:'dummy', at:[236+dx,150+dy], ...(input && {input}) },
      { type:item.simulationType, team:'B', at:[236,150] },
    ],
  }, { replay:true }).replay;
  if (item.kind !== 'ruin_acolyte') return {duel:play()};
  const distance = Math.hypot(dx,dy);
  if (!distance) throw Error('Invalid acolyte lock');
  const center = play();
  const duel = play([[10,dy/distance,-dx/distance],[34,0,0]]);
  checkShardPair(center,duel);
  return {center,duel};
}

export function checkShardPair(center,duel) {
  const control = decode(center), moved = decode(duel);
  const [hero,enemy] = control.seek(0);
  const lock = center.events.find(e=>e.kind==='lock' && e.actor===1 && e.target===0);
  const launch = center.events.find(e=>e.kind==='launch' && e.actor===1 && e.value==='shard');
  const hit = duel.events.find(e=>e.kind==='hit' && e.actor===1 && e.target===0);
  if (enemy.kind!=='ruin_acolyte' || !lock || !launch || lock.tick>=10 || launch.tick<=34 ||
      center.frames.length!==5*center.hz+1 || duel.frames.length!==center.frames.length)
    throw Error('Missing locked shard volley');
  const shots = center.frames[launch.tick].shots;
  if (shots.length!==2 || shots.some(s=>s[2]!=='shard'||s[3]!==1) ||
      JSON.stringify(shots)!==JSON.stringify(duel.frames[launch.tick].shots))
    throw Error('First locked shard trajectories differ');
  for(let tick=0;tick<center.frames.length;tick++){
    const [a] = control.seek(tick);
    if(a.x!==hero.x || a.y!==hero.y || a.hp!==hero.hp) throw Error('Unsafe acolyte center');
  }
  const [start,source] = moved.seek(0);
  if (start.x!==hero.x || start.y!==hero.y || start.hp!==hero.hp ||
      source.x!==enemy.x || source.y!==enemy.y || source.kind!==enemy.kind)
    throw Error('Mismatched shard trial');
  const next = center.events.find(e=>e.kind==='lock' && e.actor===1 && e.tick>launch.tick);
  if (!hit || hit.tick<=launch.tick || hit.tick>=(next?.tick??center.frames.length) ||
      !(hit.value>0) || moved.seek(hit.tick-1)[0].hp-moved.seek(hit.tick)[0].hp!==hit.value)
    throw Error('No hit in duel ruin_acolyte');
}
