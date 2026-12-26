import { NIGHT_STEP as STEP, NIGHT_BASS as bass, NIGHT_MELODY as melody } from '../../data';

type Tone = (
  type: OscillatorType,
  frequency: number,
  duration: number,
  gain: number,
  time: number,
  output: GainNode | null,
) => void;

export function createMusicSchedule() {
  let musicOn = false,
    step = 0,
    nextNoteT = 0;
  function setMusic(on: boolean, context: AudioContext | null): void {
    musicOn = on;
    if (on && context) {
      const t = context.currentTime;
      if (nextNoteT < t) nextNoteT = t + 0.06;
    }
  }
  function updateMusic(ctx: AudioContext | null, gain: GainNode | null, tone: Tone): void {
    if (!ctx || !musicOn || ctx.state !== 'running') return;
    if (nextNoteT < ctx.currentTime - 1) nextNoteT = ctx.currentTime + 0.05;
    let guard = 0;
    while (nextNoteT < ctx.currentTime + 0.22 && guard++ < 8) {
      const t = nextNoteT;
      const i = step % melody.length;
      const m = melody[i]!;
      if (m >= 0) tone('triangle', 440 * 2 ** (m / 12), 0.2, 0.035, t, gain);
      const b = bass[i]!;
      if (b >= 0) tone('sine', 110 * 2 ** (b / 12), 0.42, 0.07, t, gain);
      step++;
      nextNoteT += STEP;
    }
  }

  return Object.freeze({ setMusic, updateMusic });
}
