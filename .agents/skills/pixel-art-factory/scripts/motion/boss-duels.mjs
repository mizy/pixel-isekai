import { data as D, combat } from '../../../../../scripts/simulation/rules.mjs';
import { decode } from '../../../../../tools/replay/decoder.mjs';

// Recipes select a real initial situation. Only normal equipment, stick
// samples and the public human policy are inputs. The boss always runs native.
const weapons = Object.freeze({
  sword: 'apprentice_sword', fist: 'boxing_gloves', staff: 'oak_staff', bow: 'hunting_bow',
});
const secondForm = Object.freeze({
  phase2_sword: { weapon: weapons.sword, ai: 'human', offset: [0, 0] },
  phase2_staff: { weapon: weapons.staff, ai: 'human', offset: [20, 0] },
  phase2_bow: { weapon: weapons.bow, ai: 'aggressive', offset: [0, -18] },
  phase2_fist: { weapon: weapons.fist, ai: 'aggressive', offset: [0, -18] },
});
const cases = Object.freeze({
  stone_guardian: ['slam', 'ring'],
  goblin_king: ['phases'],
  faceless_puppet: Object.keys(weapons),
  chroma_devourer: ['ring', 'stagger', 'phase2'],
  unfinished_self: [...Object.keys(weapons), ...Object.keys(secondForm)],
});

export function validateDuelCase({ kind, duelCase, duelOffset, duelAfterLock }) {
  if (duelCase === undefined) return;
  if (typeof kind !== 'string' || !Object.hasOwn(cases, kind) || !cases[kind].includes(duelCase) ||
      duelOffset !== undefined || duelAfterLock !== undefined) throw Error('Invalid duelCase for ' + kind);
}

export function bossDuel(sim, item) {
  validateDuelCase(item);
  const {kind, duelCase: mode} = item;
  if (item.duelOffset !== undefined || !Object.hasOwn(cases,kind)) return;
  const player = { type: 'hero', team: 'A', ai: 'dummy', level: 8 };
  const boss = { type: kind, team: 'B', at: [236, 150] };
  const spec = { seed: 13, map: 'open', seconds: 5, units: [player, boss] };
  if (kind === 'stone_guardian') {
    if (!mode) return;
    player.at = [236 - (mode === 'slam' ? 17 : 18), 150];
  } else if (kind === 'goblin_king') {
    if (!mode) return;
    // Enough space and time for both volleys, a confirmed charge and a late slam.
    spec.seed = 57;
    spec.seconds = 26;
    Object.assign(player, { at: [86,150], ai: 'human', skillSlots: 'auto', weapon: weapons.bow });
  } else {
    const key = Object.keys(D.STUDIO).find(k => D.STUDIO[k].boss === kind);
    const trial = D.STUDIO[key], start = D.studioChallenge(key);
    const gallery = key === 'gallery';
    spec.map = 'studio-' + key;
    boss.at = [trial.x, trial.y];
    // Start in range of the actual challenge prompt and step into reach
    // after the lock for short weapons. Never relocate either actor mid-cast.
    player.at = gallery ? [start.x + 20, start.y] : [start.x, start.y - 18];
    player.weapon = weapons[mode ?? 'sword'] ?? weapons.sword;
    const second = mode === 'phase2' ? secondForm.phase2_bow : secondForm[mode];
    if (second) {
      // Continuous melee interrupts the sword and staff windups. Let a
      // human-policy fighter circle and commit on its own opening.
      const {ai, weapon, offset} = second;
      Object.assign(player,{ai, weapon, at:[start.x+offset[0],start.y+offset[1]]});
      spec.seconds = 12;
    } else if (mode === 'stagger') {
      player.rewrite = 1;
      spec.seconds = 8;
    } else if (gallery && (mode === 'fist' || mode === 'staff')) {
      player.input = [[2,1,0],[55,0,0]];
    } else if (key === 'finale' && mode !== 'bow') {
      player.input = [[3,0,-1],[50,0,0]];
    }
    if (Math.hypot(player.at[0] - start.x, player.at[1] - start.y) >= start.radius)
      throw Error('Outside studio challenge');
  }
  const { replay } = sim.run(spec, {replay:true});
  checkBossDuel(replay, item);
  return replay;
}

// Verify committed facts independently of the skin. A guard's damage,
// cancelled telegraph or missing second lock cannot pass an action review.
export function checkBossDuel(replay, {kind, duelCase: mode}) {
  validateDuelCase({kind,duelCase:mode});
  const {seek} = decode(replay);
  const [hero, boss] = seek(0);
  if (D.creatureId(boss) !== kind || boss.hp !== boss.maxHp || boss.policy !== 'native')
    throw Error('Invalid initial boss ' + kind);
  // Only real hit-stop suspends the shared clock. The combatants in
  // second-form bouts can hit back, unlike stationary safety controls.
  let clock = 0;
  for (const [tick,frame] of replay.frames.entries()) {
    if (tick && !seek(tick-1).some(actor => actor.freeze > 0)) clock++;
    if (frame.clock !== clock) throw Error('Wrong encounter clock');
  }
  const events = replay.events.filter(e => e.actor === 1);
  const hits = events.filter(e => e.target === 0 && e.kind === 'hit' && e.value > 0 &&
    e.tick > 0 && seek(e.tick - 1)[0].hp > seek(e.tick)[0].hp);
  if (!hits.length) throw Error('No hit in duel ' + kind);
  if (kind === 'goblin_king') {
    const launches = events.filter(e => e.kind === 'launch');
    for (const phase of [2, 3]) {
      const summon = events.some(e => e.kind === 'summon' && seek(e.tick)[1].bossPhase === phase &&
        seek(e.tick)[1].wildReaction === 'summon' && seek(e.tick)[e.target]?.hp > 0);
      const volley = launches.some(e => {
        const b = seek(e.tick)[1];
        return b.bossPhase === phase && b.wildReaction === 'volley_attack' &&
          launches.filter(v => v.tick === e.tick).length === combat.bossMoveEffect('volley',phase,b,hero).count;
      });
      if (!summon || !volley) throw Error('Unverified reinforcements or volley ' + phase);
    }
    if (!hits.some(e => seek(e.tick)[1].bossSlamT === D.KING_TIMING.slam) ||
        !hits.some(e => seek(e.tick)[1].bossChargeT > 0) ||
        !replay.frames.some((_,i) => seek(i)[1].wildReaction === 'charge_stop'))
      throw Error('Expected slam, charge hit and stop');
    return;
  }
  const first = seek(hits[0].tick)[1];
  if (kind === 'stone_guardian') {
    const ring = D.fieldZones(kind, first)[0].inner > 0;
    if (ring !== (mode === 'ring')) throw Error('Wrong stone lock');
    return;
  }
  const key = Object.keys(D.STUDIO).find(k => D.STUDIO[k].boss === kind);
  const trial = D.STUDIO[key], start = D.studioChallenge(key);
  if (replay.map.name !== 'studio-' + key || boss.x !== trial.x || boss.y !== trial.y ||
      Math.hypot(hero.x-start.x,hero.y-start.y) >= start.radius)
    throw Error('Wrong studio encounter');
  if (kind !== 'chroma_devourer') {
    const weapon = secondForm[mode]?.weapon ?? weapons[mode ?? 'sword'];
    if (hero.weapon !== weapon || first.imitation !== D.imitationStance(weapon))
      throw Error('Wrong weapon imitation');
  }
  if (kind === 'faceless_puppet') {
    const added = events.filter(e => e.kind === 'echo');
    const e = added[0];
    if (added.length !== 1 || !D.finishedPuppetStroke(kind,seek(e.tick-1)[1].attackT,seek(e.tick)[1].attackT) ||
        !seek(e.tick)[e.target]?.echo) throw Error('Missing paper double');
  }
  if (mode === 'phase2' || secondForm[mode]) {
    if (!events.some(e => e.kind === 'lock' && seek(e.tick)[1].bossPhase === 1) ||
        !events.some(e => e.kind === 'lock' && seek(e.tick)[1].bossPhase === 2 &&
          seek(e.tick)[1].hp * 2 <= boss.maxHp) ||
        !hits.some(e => seek(e.tick)[1].bossPhase === 2)) throw Error('Missing second phase hit');
  }
  if (mode === 'stagger' && !replay.frames.some((_,tick) => tick < hits[0].tick &&
      seek(tick)[1].wildReaction === 'stagger' && seek(tick)[1].stunT > 0))
    throw Error('Missing rewrite opening');
}
