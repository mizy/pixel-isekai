// 程序化 8-bit 音频：WebAudio 合成音效 + 循环 BGM（无外部素材、无网络请求）
export type SfxName =
  | 'slash'
  | 'hit'
  | 'hurt'
  | 'fireball'
  | 'explode'
  | 'potion'
  | 'pickup'
  | 'coin'
  | 'levelup'
  | 'dialog'
  | 'menu'
  | 'death'
  | 'reset'
  | 'trade'
  | 'quest'
  | 'scroll'
  // v1.6 战斗手感：三段斩击 / 重击 / 暴击 / 跳斩 / 落地 / 护盾 / 疾冲 / 锁定
  | 'swing1'
  | 'swing2'
  | 'swing3'
  | 'heavy'
  | 'crit'
  | 'jump'
  | 'land'
  | 'shield'
  | 'dash'
  | 'lock';

const STORE_KEY = 'pixel-isekai-audio';

export type AudioEngine = ReturnType<typeof AudioEngine>;
export function AudioEngine() {
  const self = {
    ctx: null as AudioContext | null,
    master: null as GainNode | null,
    musicGain: null as GainNode | null,
    sfxGain: null as GainNode | null,
    noiseBuf: null as AudioBuffer | null,
    musicOn: false,
    step: 0,
    nextNoteT: 0,
    enabled: true,
    get isEnabled(): boolean {
      return this.enabled;
    },
    toggle(): boolean {
      this.enabled = !this.enabled;
      try {
        window.localStorage.setItem(STORE_KEY, this.enabled ? 'on' : 'off');
      } catch {
        /* localStorage 不可用时仅本次生效 */
      }
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(this.enabled ? 0.9 : 0, this.ctx.currentTime, 0.02);
      }
      return this.enabled;
    },
    unlock(): void {
      try {
        if (this.ctx) {
          if (this.ctx.state === 'suspended') void this.ctx.resume();
          return;
        }
        const Ctor: typeof AudioContext | undefined =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = this.enabled ? 0.9 : 0;
        master.connect(ctx.destination);
        const music = ctx.createGain();
        music.gain.value = 0.55;
        music.connect(master);
        const sfx = ctx.createGain();
        sfx.gain.value = 0.9;
        sfx.connect(master);
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
        this.master = master;
        this.musicGain = music;
        this.sfxGain = sfx;
        this.noiseBuf = buf;
        if (ctx.state === 'suspended') void ctx.resume();
      } catch {
        this.ctx = null;
      }
    },
    setMusic(on: boolean): void {
      this.musicOn = on;
      if (on && this.ctx) {
        const t = this.ctx.currentTime;
        if (this.nextNoteT < t) this.nextNoteT = t + 0.06;
      }
    },
    updateMusic(): void {
      const ctx = this.ctx;
      if (!ctx || !this.musicOn || ctx.state !== 'running') return;
      if (this.nextNoteT < ctx.currentTime - 1) this.nextNoteT = ctx.currentTime + 0.05;
      const STEP = 0.26;
      // 夜色五声音阶（A 小调五声），16 步循环
      const melody = [0, 4, 7, 4, 9, 7, 4, 2, 0, 4, 7, 12, 9, 7, 4, 2];
      const bass = [0, -1, -1, -1, -5, -1, -1, -1, -3, -1, -1, -1, -5, -1, -1, -1];
      let guard = 0;
      while (this.nextNoteT < ctx.currentTime + 0.22 && guard++ < 8) {
        const t = this.nextNoteT;
        const i = this.step % 16;
        const m = melody[i]!;
        if (m >= 0) this.tone('triangle', 440 * 2 ** (m / 12), 0.2, 0.035, t, this.musicGain);
        const b = bass[i]!;
        if (b >= 0) this.tone('sine', 110 * 2 ** (b / 12), 0.42, 0.07, t, this.musicGain);
        this.step++;
        this.nextNoteT += STEP;
      }
    },
    tone(
      type: OscillatorType,
      freq: number,
      dur: number,
      gain: number,
      at?: number,
      dest?: GainNode | null,
      sweepTo?: number,
    ): void {
      const ctx = this.ctx;
      if (!ctx) return;
      const t = at ?? ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (sweepTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest ?? this.sfxGain ?? ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    },
    hiss(dur: number, gain: number, filterType: BiquadFilterType, f0: number, f1: number, at?: number): void {
      const ctx = this.ctx;
      if (!ctx || !this.noiseBuf) return;
      const t = at ?? ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(f0, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain ?? ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    },
    play(name: SfxName): void {
      const ctx = this.ctx;
      if (!ctx || !this.enabled || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      switch (name) {
        case 'slash':
          this.hiss(0.12, 0.22, 'bandpass', 2200, 500, t);
          this.tone('triangle', 720, 0.08, 0.05, t, undefined, 320);
          break;
        case 'hit':
          this.tone('square', 190, 0.09, 0.16, t, undefined, 80);
          this.hiss(0.07, 0.16, 'lowpass', 1600, 300, t);
          break;
        case 'hurt':
          this.tone('sawtooth', 260, 0.2, 0.16, t, undefined, 90);
          break;
        case 'fireball':
          this.hiss(0.22, 0.18, 'bandpass', 700, 2400, t);
          this.tone('triangle', 520, 0.22, 0.1, t, undefined, 210);
          break;
        case 'explode':
          this.hiss(0.28, 0.24, 'lowpass', 1400, 180, t);
          this.tone('square', 110, 0.16, 0.12, t, undefined, 45);
          break;
        case 'potion':
          this.tone('sine', 520, 0.08, 0.12, t);
          this.tone('sine', 700, 0.08, 0.12, t + 0.08);
          this.tone('sine', 940, 0.14, 0.12, t + 0.16);
          break;
        case 'pickup':
          this.tone('square', 660, 0.06, 0.08, t);
          this.tone('square', 990, 0.08, 0.08, t + 0.06);
          break;
        case 'coin':
          this.tone('square', 988, 0.05, 0.07, t);
          this.tone('square', 1319, 0.1, 0.07, t + 0.05);
          break;
        case 'levelup':
          [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, 0.16, 0.09, t + i * 0.1));
          break;
        case 'dialog':
          this.tone('square', 560, 0.04, 0.045, t, undefined, 500);
          break;
        case 'menu':
          this.tone('square', 660, 0.04, 0.05, t);
          break;
        case 'trade':
          this.tone('square', 740, 0.05, 0.07, t);
          this.tone('square', 988, 0.09, 0.07, t + 0.06);
          break;
        case 'quest':
          [660, 880, 1175].forEach((f, i) => this.tone('triangle', f, 0.14, 0.1, t + i * 0.09));
          break;
        case 'scroll':
          this.hiss(0.22, 0.1, 'highpass', 1200, 3000, t);
          this.tone('sine', 660, 0.18, 0.06, t + 0.08, undefined, 880);
          break;
        case 'death':
          this.tone('sawtooth', 320, 0.5, 0.15, t, undefined, 60);
          this.hiss(0.4, 0.12, 'lowpass', 900, 120, t);
          break;
        case 'reset':
          this.tone('triangle', 220, 0.35, 0.1, t, undefined, 660);
          break;
        case 'swing1':
          this.hiss(0.1, 0.16, 'bandpass', 1800, 600, t);
          this.tone('triangle', 620, 0.06, 0.045, t, undefined, 300);
          break;
        case 'swing2':
          this.hiss(0.11, 0.19, 'bandpass', 2300, 700, t);
          this.tone('triangle', 760, 0.07, 0.05, t, undefined, 360);
          break;
        case 'swing3':
          this.hiss(0.2, 0.26, 'bandpass', 1600, 260, t);
          this.tone('sawtooth', 340, 0.16, 0.07, t, undefined, 120);
          break;
        case 'heavy':
          this.tone('square', 150, 0.14, 0.2, t, undefined, 55);
          this.hiss(0.12, 0.2, 'lowpass', 1100, 180, t);
          break;
        case 'crit':
          this.tone('square', 1040, 0.06, 0.09, t);
          this.tone('square', 1560, 0.1, 0.07, t + 0.05);
          this.hiss(0.08, 0.12, 'highpass', 2600, 4200, t);
          break;
        case 'jump':
          this.tone('triangle', 300, 0.16, 0.09, t, undefined, 760);
          this.hiss(0.14, 0.1, 'highpass', 900, 2200, t);
          break;
        case 'land':
          this.tone('square', 120, 0.16, 0.18, t, undefined, 48);
          this.hiss(0.18, 0.2, 'lowpass', 1200, 160, t);
          break;
        case 'shield':
          this.tone('sine', 520, 0.18, 0.09, t, undefined, 1040);
          this.tone('triangle', 780, 0.24, 0.07, t + 0.04, undefined, 1560);
          break;
        case 'dash':
          this.hiss(0.16, 0.16, 'bandpass', 900, 3200, t);
          this.tone('triangle', 880, 0.12, 0.05, t, undefined, 220);
          break;
        case 'lock':
          this.tone('sine', 1320, 0.04, 0.035, t);
          this.tone('sine', 1760, 0.05, 0.03, t + 0.04);
          break;
      }
    },
  };

  try {
    self.enabled = window.localStorage.getItem(STORE_KEY) !== 'off';
  } catch {
    self.enabled = true;
  }

  return Object.freeze({
    toggle: self.toggle.bind(self),
    unlock: self.unlock.bind(self),
    setMusic: self.setMusic.bind(self),
    updateMusic: self.updateMusic.bind(self),
    play: self.play.bind(self),
    get isEnabled() {
      return self.isEnabled;
    },
    dispose() {
      const ctx = self.ctx;
      self.ctx = null;
      if (ctx && ctx.state !== 'closed') void ctx.close();
    },
  });
}
