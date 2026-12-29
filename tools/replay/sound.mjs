import { AudioEngine } from '../../src/audio/index.ts';
import { webDevices } from '../../src/platform/index.ts';
import { WEAPON_BY_ID, weaponStage, contactSurface } from '../../src/data/index.ts';

// Build an index once. The player passes only intervals played forward, never seeks.
export function battleCues(data, reader) {
  const events = new Map(),
    last = new Map();
  const recorded = data.keys?.includes('attackElapsed');
  for (const e of data.events) {
    const attacker = data.roster[e.actor];
    let cue;
    if (recorded) {
      if (e.kind === 'battle') cue = { ...e.value, actor: e.actor, tick: e.tick };
      else if (
        e.kind === 'sound' &&
        [
          'dash',
          'jump',
          'land',
          'shield',
          'fireball',
          'explode',
          'scroll',
          'heavy',
          'swing3',
          'hit',
          'crit',
          'slash',
          'hurt',
          'death',
        ].includes(e.value)
      )
        cue = { kind: 'sfx', name: e.value };
      else continue;
    } else if (e.kind === 'swing') {
      const weapon = Object.hasOwn(WEAPON_BY_ID, attacker.weapon) && WEAPON_BY_ID[attacker.weapon];
      if (!weapon) continue;
      const stage = weaponStage(weapon, e.value);
      last.set(e.actor, e);
      cue = {
        actor: e.actor,
        tick: e.tick,
        kind: 'swing',
        stage: e.value,
        family: weapon.family,
        windup: stage.hitAt / weapon.speed,
      };
    } else if (e.kind === 'hit' || e.kind === 'crit') {
      const target = data.roster[e.target],
        move = last.get(e.actor);
      cue = {
        kind: 'contact',
        ...contactSurface(target),
        heavy: !!(
          attacker.wolfKing ||
          attacker.fieldBoss ||
          attacker.kind === 'goblin_king' ||
          (move?.value === 2 && e.tick - move.tick < data.hz * 0.6)
        ),
        critical: e.kind === 'crit',
      };
    } else continue;
    if (!events.has(e.tick)) events.set(e.tick, []);
    events.get(e.tick).push(cue);
  }
  return (previous, tick, play, rate = 1) => {
    let swing, hit;
    for (let i = previous + 1; i <= tick; i++)
      for (const cue of events.get(i) ?? []) {
        if (cue.kind === 'sfx') play(cue);
        else if (cue.kind === 'swing') swing = cue;
        else if (!hit || cue.critical || (!hit.critical && cue.heavy)) hit = cue;
      }
    if (swing) {
      const { actor, tick: start, ...sound } = swing;
      const windup = recorded ? sound.windup : reader?.seek(start)[actor]?.hitAt || sound.windup;
      play({ ...sound, windup: windup / rate });
    }
    if (hit) play(hit);
  };
}

export function replayAudio(button) {
  const devices = webDevices();
  const engine = AudioEngine({ openAudio: devices.openAudio, storage: () => null });
  const visibility = () => engine.setHidden(document.hidden);
  document.addEventListener('visibilitychange', visibility);
  function update() {
    button.setAttribute('aria-pressed', String(engine.isEnabled));
    button.setAttribute('aria-label', engine.isEnabled ? '关闭战斗音效' : '开启战斗音效');
  }
  button.onclick = () => {
    engine.stopScene();
    if (engine.toggle()) engine.unlock();
    update();
  };
  update();
  return {
    resume() {
      if (engine.isEnabled) engine.unlock();
    },
    stop: engine.stopScene,
    play(cue) {
      if (cue.kind === 'sfx') engine.play(cue.name);
      else engine.battle(cue);
    },
    dispose() {
      document.removeEventListener('visibilitychange', visibility);
      button.onclick = null;
      engine.dispose();
    },
  };
}
