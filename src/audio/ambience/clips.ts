// Async work only populates this session's cache. The active scene starts playback.
export function audioClips(){
  const buffers=new Map<string,AudioBuffer|'loading'|'failed'>();
  const abort=new AbortController();
  function get(ctx:AudioContext,file:string){
    const existing=buffers.get(file);
    if(existing)return existing;
    if(abort.signal.aborted)return 'failed';
    buffers.set(file,'loading');
    void fetch(import.meta.env.BASE_URL+'assets/audio/'+file,{signal:abort.signal})
      .then(res=>{if(!res.ok)throw Error(file);return res.arrayBuffer()})
      .then(data=>ctx.decodeAudioData(data))
      .then(data=>{if(!abort.signal.aborted)buffers.set(file,data)})
      .catch(()=>{if(!abort.signal.aborted)buffers.set(file,'failed')});
    return 'loading';
  }
  function dispose(){
    abort.abort();
    buffers.clear();
  }
  return {get,dispose};
}
