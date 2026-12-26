import assert from 'node:assert/strict';

function sound(AudioEngine, kind) {
  let starts = 0;
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} };
  const node = () => ({
    gain: param, frequency: param, Q: param, connect() { return this; }, start() { starts++; }, stop() {},
  });
  const audio = AudioEngine({ openAudio: () => ({
    state: 'running', currentTime: 0, sampleRate: 80, createGain: node, createOscillator: node,
    createBufferSource: node, createBiquadFilter: node, close: async () => {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(40) }),
  }) });
  try {
    audio.unlock();
    audio.play(kind);
    assert(starts > 0, 'missing fireball sound');
  } finally { audio.dispose(); }
}

export function validateFire({ data: d, combat, animation, audio, characters, effects }) {
  const skill = d.ACTIVE_SKILLS.find(s => s.id === 'fire');
  assert(skill && d.ACTIVE_SKILL_RANK_KEY.fire === 'fire', 'fire rank');
  assert.equal(combat.skillCooldownDuration(skill.id, 1), skill.cooldown, 'fire cooldown');
  const kind = d.projectileKind({ owner: 'player' });
  assert.equal(kind, 'fireball');
  const shot = { kind, owner: 'player', x: 0, y: 0, vx: 1, vy: 0, life: 1, trail: 0 };
  const step = combat.stepFlight(shot, skill.windup, null);
  assert(step.trailTick && step.to.x > 0 && step.life > 0, 'fireball flight');
  const actors = characters.createCharacters(1);
  const target = actors.spawn(10, 0, 0);
  const battle = combat.createCombat({ identify: id => id.slot, tick: () => 1, damage: actors.applyDamage });
  let hp;
  const record = () => { hp = actors.health(target); };
  battle.events.onFireHit(record);
  try {
    battle.resolveFire(shot, target, actors.position(target), 1);
    assert.equal(hp, 9, 'fire hit state');
  } finally {
    battle.events.offFireHit(record);
    battle.destroy();
  }
  assert.equal(animation.sampleHeroCast(d.ACTION_SAMPLING.releaseSeconds), d.ACTION_SAMPLING.castWindup);
  sound(audio.AudioEngine, kind);
  let draws = 0;
  effects.paintProjectiles({
    save() {}, restore() {}, translate() {}, rotate() {}, fillRect() { draws++; },
    createRadialGradient: () => ({ addColorStop() {} }),
  }, [shot], 1, 0, 0, false);
  assert(draws >= d.PROJECTILE_TRAIL.segments, 'fireball trail');
}
