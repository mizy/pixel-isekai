import { audioClips } from '../ambience/clips';
import mix from '../mix.json';
import { createMusicSchedule } from './schedule';

export type MusicScene = keyof typeof mix.routes;
type Track = keyof typeof mix.tracks;
type Tone = Parameters<ReturnType<typeof createMusicSchedule>['updateMusic']>[2];
type Voice = { source:AudioBufferSourceNode; envelope:GainNode };
const fadeSeconds=1.5;

export function createScore() {
  const synth = createMusicSchedule();
  const clips = audioClips();
  const fading = new Set<Voice>();
  let enabled = false, selected: Track | undefined, current: Voice | undefined;

  function disconnect(voice:Voice) {
    voice.source.disconnect();
    voice.envelope.disconnect();
    fading.delete(voice);
  }
  function stop() {
    if(current){
      current.source.stop();
      disconnect(current);
      current=undefined;
    }
    for(const voice of fading)disconnect(voice);
    selected = undefined;
    synth.setMusic(false,null);
  }
  function setMusic(on:boolean) {
    enabled = on;
    if (!on) stop();
  }
  function play(ctx:AudioContext,output:GainNode,buffer:AudioBuffer,volume:number){
    const now=ctx.currentTime;
    if(current){
      const old=current;
      fading.add(old);
      const gain=old.envelope.gain;
      const level=gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level,now);
      gain.linearRampToValueAtTime(0,now+fadeSeconds);
      old.source.onended=()=>disconnect(old);
      old.source.stop(now+fadeSeconds);
    }
    const source=ctx.createBufferSource(),envelope=ctx.createGain();
    source.buffer=buffer;
    source.loop=true;
    source.connect(envelope);
    envelope.connect(output);
    envelope.gain.setValueAtTime(0,now);
    envelope.gain.linearRampToValueAtTime(volume,now+(current?fadeSeconds:.3));
    source.start(now);
    current={source,envelope};
  }
  function update(ctx:AudioContext|null, output:GainNode|null, tone:Tone, scene:MusicScene, preview?:Track) {
    if (!enabled || !ctx || !output || ctx.state !== 'running') return;
    const key = preview ?? (mix.routes[scene] as Track);
    if(selected!==key){
      const {file,volume}=mix.tracks[key];
      const buffer=file?clips.get(ctx,file):'failed';
      // Retain the current track until the requested scene's clip is ready.
      if(buffer==='failed'){
        stop();
        output.gain.value=.55*(preview?1:volume/100);
        synth.setMusic(true,ctx);
        selected=key;
      }else if(buffer!=='loading'){
        synth.setMusic(false,null);
        output.gain.value=.55;
        play(ctx,output,buffer,preview?1:volume/100);
        selected=key;
      }
    }
    if(!current)synth.updateMusic(ctx,output,tone);
  }
  function dispose() {
    clips.dispose();
    setMusic(false);
  }
  return {setMusic,update,stop,dispose};
}
