import type { BattleSound } from '../../data';
import { createBattleMix } from './battle';
import { createScore, type MusicScene } from '../music/score';
import mixConfig from '../mix.json';
import {audioClips} from '../ambience/clips';
import { createNoiseBed } from '../ambience/noise';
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
  | 'stomach'
  | 'arrival'
  | 'land'
  | 'shield'
  | 'dash'
  | 'lock';

const STORE_KEY = 'pixel-isekai-audio';

export type AudioEngine = ReturnType<typeof AudioEngine>;
export interface AudioDevices {
  storage(): Pick<Storage, 'getItem' | 'setItem'> | null;
  previewOutput?: AudioNode;
  openAudio(): AudioContext | null;
}
export function AudioEngine(devices?: AudioDevices) {
  const mix = createBattleMix();
  const music = createScore();
  const volume = (id:keyof typeof mixConfig.effects) => devices?.previewOutput ? 1 : mixConfig.effects[id].volume/100;
  // One lookup per event. Selecting a shared sound never chains through another event.
  function source(id:keyof typeof mixConfig.effects){
    return devices?.previewOutput ? id : mixConfig.effects[id].source;
  }
  let level = 1;
  const sceneSources = new Set<AudioScheduledSourceNode>();
  function track(source: AudioScheduledSourceNode) {
    sceneSources.add(source);
    source.onended = () => { sceneSources.delete(source); };
  }
  const ambience=audioClips();
  let crowd:AudioBufferSourceNode|undefined;
  function stopScene() {
    crowd=undefined;
    mix.reset();
    for (const source of sceneSources) {
      source.onended = null;
      try { source.stop(); } catch { /* already ended */ }
      source.disconnect?.();
    }
    sceneSources.clear();
  }
  let disposed = false;
  let hidden = false;
  const self = {
    ctx: null as AudioContext | null,
    master: null as GainNode | null,
    musicGain: null as GainNode | null,
    sfxGain: null as GainNode | null,
    noiseBuf: null as AudioBuffer | null,
    enabled: true,
    get isEnabled(): boolean {
      return this.enabled;
    },
    toggle(): boolean {
      this.enabled = !this.enabled;
      try {
        devices?.storage()?.setItem(STORE_KEY, this.enabled ? 'on' : 'off');
      } catch {
        /* localStorage 不可用时仅本次生效 */
      }
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(this.enabled && !hidden ? 0.9 : 0, this.ctx.currentTime, 0.02);
      }
      return this.enabled;
    },
    unlock(): void {
      if (disposed || hidden) return;
      try {
        if (this.ctx) {
          if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
          return;
        }
        const ctx = devices?.openAudio();
        if (!ctx) return;
        const master = ctx.createGain();
        master.gain.value = this.enabled && !hidden ? 0.9 : 0;
        master.connect(devices?.previewOutput ?? ctx.destination);
        const music = ctx.createGain();
        music.gain.value = 0.55;
        music.connect(master);
        const sfx = ctx.createGain();
        sfx.gain.value = 0.9;
        sfx.connect(master);
        const buf = createNoiseBed(ctx);
        this.ctx = ctx;
        this.master = master;
        this.musicGain = music;
        this.sfxGain = sfx;
        this.noiseBuf = buf;
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      } catch {
        this.ctx = null;
      }
    },
    setMusic(on: boolean) {
      music.setMusic(on);
    },
    updateMusic(scene:MusicScene='dungeon',preview?:keyof typeof mixConfig.tracks) {
      if (!hidden && self.enabled) music.update(self.ctx, self.musicGain, tone, scene, preview);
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
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * (dest ? 1 : level)), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest ?? this.sfxGain ?? ctx.destination);
      osc.start(t);
      if (!dest || dest !== this.musicGain) track(osc);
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
      g.gain.setValueAtTime(gain * level, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain ?? ctx.destination);
      src.start(t);
      track(src);
      src.stop(t + dur + 0.02);
    },
    play(name: SfxName): void {
      const ctx = this.ctx;
      if (hidden || !ctx || !this.enabled || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      level = volume(name);
      if (!level) return;
      switch (source(name)) {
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
        case 'stomach':
          this.hiss(.64,.1,'lowpass',320,115,t);
          this.tone('sine',153,.33,.11,t,undefined,81);
          this.tone('sine',106,.35,.08,t+.26,undefined,72);
          break;
        case 'arrival':
          this.hiss(3.2, 0.06, 'bandpass', 520, 1100, t);
          this.hiss(1.35, 0.09, 'highpass', 3600, 1200, t + 0.3);
          for (let i=0;i<5;i++)
            this.tone('sine', 640+i*37, 0.09, 0.027, t+i*.27, undefined, 1030+i*49);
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
    self.enabled = devices?.storage()?.getItem(STORE_KEY) !== 'off';
  } catch {
    self.enabled = true;
  }

  const tone = self.tone.bind(self);
  return Object.freeze({
    stopScene,
    setHidden(value: boolean) {
      if (disposed || value === hidden) return;
      hidden = value;
      if (hidden) {stopScene();music.stop()}
      if (self.master && self.ctx)
        self.master.gain.setTargetAtTime(!hidden && self.enabled ? 0.9 : 0, self.ctx.currentTime, 0.02);
    },
    toggle: self.toggle.bind(self),
    unlock: self.unlock.bind(self),
    setMusic: self.setMusic.bind(self),
    updateMusic: self.updateMusic.bind(self),
    play: self.play.bind(self),
    guild(active:boolean){
      const ctx=self.ctx;
      if(!active||hidden||disposed||!self.enabled||!ctx||!self.sfxGain||ctx.state!=='running'){
        if(crowd){crowd.stop();crowd=undefined}
        return;
      }
      if(crowd)return;
      const bed=ambience.get(ctx,mixConfig.effects.guild.file);
      if(typeof bed==='string')return;
      crowd=ctx.createBufferSource();
      crowd.buffer=bed;
      crowd.loop=true;
      const gain=ctx.createGain();
      gain.gain.value=volume('guild');
      crowd.connect(gain);
      gain.connect(self.sfxGain);
      track(crowd);
      crowd.start();
    },
    battle(cue: BattleSound) {
      if (disposed || hidden || !self.enabled || self.ctx?.state !== 'running' || sceneSources.size >= 40) return;
      const id = cue.kind==='swing' ? `swing-${cue.family}` as const : `contact-${cue.material}` as const;
      level = volume(id);
      if (!level) return;
      const sound=source(id);
      if(sound===id)mix.play(self,cue,self.ctx.currentTime);
      else if(cue.kind==='swing')mix.play(self,{...cue,family:sound.slice(6) as typeof cue.family},self.ctx.currentTime);
      else mix.play(self,{...cue,material:sound.slice(8) as typeof cue.material},self.ctx.currentTime);
    },
    get isEnabled() {
      return self.isEnabled;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      music.dispose();
      stopScene();
      const ctx = self.ctx;
      ambience.dispose();
      self.noiseBuf = null;
      self.master = self.musicGain = self.sfxGain = null;
      self.ctx = null;
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
    },
  });
}
