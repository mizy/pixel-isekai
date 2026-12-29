import type { BattleSound } from '../../data';

interface Voice {
  tone(
    type: OscillatorType,
    from: number,
    seconds: number,
    gain: number,
    at: number,
    dest: null,
    to: number,
  ): void;
  hiss(seconds: number, gain: number, filter: BiquadFilterType, from: number, to: number, at: number): void;
}

// One transport per AudioEngine. Sound variation never consumes a gameplay random number.
export function createBattleMix() {
  let nextSwing = 0,
    nextContact = 0,
    count = 0;
  function reset() {
    nextSwing = nextContact = count = 0;
  }
  function play(voice: Voice, cue: BattleSound, now: number) {
    const ratio = [1, 0.962, 1.034, 0.986, 1.018][count % 5];
    if (cue.kind === 'swing') {
      if (now < nextSwing) return;
      nextSwing = now + 0.052;
      const heavy = cue.stage === 2;
      const speed = cue.family === 'fist' ? 1.24 : cue.family === 'staff' ? 0.72 : 1;
      const length = Math.min(0.22, Math.max(0.046, cue.windup));
      const t = now + Math.max(0, length - 0.108);
      voice.hiss(length, 0.11, 'bandpass', 460, 2450 * ratio * speed, now);
      voice.hiss(
        heavy ? 0.19 : 0.125,
        heavy ? 0.31 : 0.21,
        'bandpass',
        3100 * ratio * speed,
        heavy ? 180 : 410,
        t,
      );
      if (cue.family === 'bow') voice.tone('triangle', 480 * ratio, 0.095, 0.08, now + length, null, 130);
      else voice.tone('sine', (heavy ? 230 : 380) * ratio * speed, 0.095, 0.05, t, null, 90);
    } else {
      if (now < nextContact) return;
      nextContact = now + 0.044;
      const force = cue.heavy || cue.critical;
      const weight = cue.massive ? 0.76 : 1;
      // Transient, low-end body, and the struck surface decay on separate envelopes.
      voice.hiss(0.055, 0.34, 'highpass', 2500 * ratio, 650, now);
      voice.tone(
        'sine',
        (force ? 205 : 255) * weight * ratio,
        force ? 0.185 : 0.112,
        force ? 0.32 : 0.22,
        now,
        null,
        force ? 43 : 76,
      );
      if (cue.material === 'fur') {
        voice.hiss(0.132, 0.28, 'lowpass', 1850 * ratio, 210, now + 0.006);
        voice.tone('triangle', 310 * weight * ratio, 0.13, 0.085, now + 0.018, null, 110 * weight);
        voice.hiss(0.16, 0.085, 'bandpass', 720 * weight, 290, now + 0.028);
      } else if (cue.material === 'metal' || cue.material === 'stone') {
        voice.tone('triangle', (cue.material === 'metal' ? 1430 : 530) * ratio, 0.16, 0.075, now, null, 360);
        voice.hiss(0.085, 0.18, 'bandpass', 3150, 480, now + 0.017);
      } else if (cue.material === 'gel') voice.tone('sine', 160, 0.092, 0.1, now + 0.02, null, 530 * ratio);
      else voice.hiss(0.094, 0.21, 'lowpass', 1400, 160, now + 0.01);
      if (cue.critical) voice.hiss(0.18, 0.16, 'bandpass', 4700, 1500, now + 0.008);
    }
    count++;
  }
  return { play, reset };
}
