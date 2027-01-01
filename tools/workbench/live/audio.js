import {AudioEngine} from '../../../src/audio/index.ts';

const banks={tracks:'BGM',effects:'音效'};
const scenes={title:'标题',town:'晨星镇',guild:'公会大厅',indoor:'其他室内',field:'野外',dungeon:'地牢'};
const $=id=>document.getElementById(id);
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');

export async function audioStudio(page){
  let music,bank;
  let config=await (await fetch('/audio-mix')).json();
  let key,ctx,engine,meter,gain,media,backing,active=false,repeat,frame,tick;
  const name='声音工厂';
  document.title=name+' · Pixel Studio';
  $('title').textContent=name;
  $('total').textContent=Object.keys(config.tracks).length+' 首 BGM · '+Object.keys(config.effects).length+' 项音效';
  $('filter').placeholder='搜索配乐、场景或音效';
  $('grid').hidden=true;
  $('space').hidden=false;
  $('space').classList.add('audioSpace');
  const panel=document.querySelector('#space article');
  panel.innerHTML=`
    <div class="line"><small id="agroup"></small><a class="push" href="/">工厂首页</a></div>
    <h2 id="aname"></h2>
    <div class="soundScreen"><canvas id="levels" width="880" height="146" aria-label="实时频谱"></canvas>
      <div class="line"><em id="state">等待试听</em><small id="atime" class="push"></small></div>
    </div>
    <input id="apos" type="range" value="0" min="0" max="1000" aria-label="播放位置" hidden>
    <div class="line transport"><button id="listen">▶ 试听</button><button id="astop">停止</button>
      <label><input type="checkbox" id="aloop"> 循环</label>
      <label class="push">音量 <input type="range" min="0" max="100" id="avol"><output id="avalue"></output></label>
    </div>
    <div class="line" id="variations"></div>
    <h3 id="usage"></h3><div id="routes"></div>
    <div class="line actions"><button id="saveAudio">保存到游戏</button><button id="undoAudio">还原</button>
    <small role="status" id="feedback"></small></div>`;
  const canvas=$('levels'),pen=canvas.getContext('2d'),bins=new Uint8Array(512);
  function graph(){
    pen.clearRect(0,0,880,146);
    if(active)meter.getByteFrequencyData(bins);else bins.fill(0);
    for(let i=0;i<88;i++){
      const h=Math.max(3,bins[Math.floor((1.042**i-1)*14)]*.53);
      pen.fillStyle=i<62?'#7be2c2':'#f5cf85';
      pen.fillRect(10*i+2,142-h,6,h);
    }
    if(active){
      if(media){
        const length=media.duration||0;
        $('apos').value=length?1000*media.currentTime/length:0;
        $('atime').textContent=clock(media.currentTime)+' / '+clock(length);
      }
      frame=requestAnimationFrame(graph);
    }
  }
  function stop(){
    active=false;
    clearInterval(repeat);clearInterval(tick);cancelAnimationFrame(frame);
    if(media){media.pause();media.currentTime=0}
    if(backing){backing.pause();backing.currentTime=0}
    engine?.setMusic(false);
    engine?.stopScene();
    $('listen').textContent='▶ 试听';
    $('astop').disabled=true;
    $('state').textContent='等待试听';
    $('apos').value=0;
    $('atime').textContent='';
    graph();
  }
  function trigger(){
    const sound=$('sourceAudio').value;
    if(key==='guild')engine.guild(true);
    else if(key.startsWith('swing-'))engine.battle({kind:'swing',family:sound.slice(6),stage:Number($('astage').value),windup:.16});
    else if(key.startsWith('contact-'))engine.battle({kind:'contact',material:sound.slice(8),heavy:$('aheavy').checked,critical:$('acrit').checked,massive:$('amass').checked});
    else engine.play(sound);
  }
  function volume(){
    $('avalue').textContent=$('avol').value+'%';
    if(gain)gain.gain.value=Number($('avol').value)/100;
  }
  function startBacking(){
    const track=config.tracks[config.routes.guild];
    if(!track.file)return;
    if(!backing){
      backing=new Audio('/assets/audio/'+track.file);
      const node=ctx.createGain();
      node.gain.value=.55*.9*track.volume/100;
      ctx.createMediaElementSource(backing).connect(node);
      node.connect(ctx.destination);
      backing.loop=true;
    }
    void backing.play().catch(()=>{if(active)$('state').textContent='配乐未加载'});
  }
  async function play(){
    if(active)stop();
    try{
      if(!ctx){
        ctx=new AudioContext();
        gain=ctx.createGain();
        meter=ctx.createAnalyser();
        meter.fftSize=1024;
        gain.connect(meter);meter.connect(ctx.destination);
        engine=AudioEngine({storage:()=>null,openAudio:()=>ctx,previewOutput:gain});
        engine.unlock();
      }
      void ctx.resume();
      volume();
      const item=config[bank][key];
      active=true;
      $('listen').textContent='重新试听';
      $('astop').disabled=false;
      $('state').textContent='正在试听';
      graph();
      if(item.file){
        if(!media){
          media=new Audio('/assets/audio/'+item.file);
          const scaled=ctx.createGain();
          scaled.gain.value=(music?.55:.9)*.9;
          ctx.createMediaElementSource(media).connect(scaled);
          scaled.connect(gain);
          media.onended=stop;
        }
        media.loop=$('aloop').checked;
        if($('overlay')?.checked)startBacking();
        await media.play();
      }else if(music){
        engine.setMusic(true);
        const update=()=>engine.updateMusic('title',key);
        update();tick=setInterval(update,50);
        if(!$('aloop').checked)repeat=setTimeout(stop,12000);
      }else{
        trigger();
        if(!$('aloop').checked)repeat=setTimeout(stop,key==='guild'?12000:1800);
        else if(key!=='guild')repeat=setInterval(trigger,1600);
      }
    }catch(e){if(e.name!=='AbortError'){stop();$('state').textContent='试听失败 · '+e.message}}
  }
  const expanded=new Map();
  function list(){
    const lib=$('library'),q=$('filter').value.trim().toLowerCase();
    lib.replaceChildren();
    for(const [bucket,label] of Object.entries(banks)){
      const section=document.createElement('section'),groups=new Map();
      const heading=document.createElement('h3');
      section.append(heading);
      let count=0;
      for(const [id,item] of Object.entries(config[bucket])){
        const track=bucket==='tracks';
        const uses=track?Object.keys(scenes).filter(s=>config.routes[s]===id).map(s=>scenes[s]):[];
        if(![label,track?'配乐':'',id,item.group,item.title,...uses].join(' ').toLowerCase().includes(q))continue;
        count++;
        if(!groups.has(item.group)){
          const group=document.createElement('details');
          const groupId=bucket+'/'+item.group;
          const selected=bucket===bank&&item.group===config[bank][key].group;
          group.open=!!q||selected||(expanded.get(groupId)??track);
          group.ontoggle=()=>{if(!q&&group.isConnected)expanded.set(groupId,group.open)};
          const title=document.createElement('summary');title.textContent=item.group;
          group.append(title);section.append(group);groups.set(item.group,group);
        }
        const b=document.createElement('button');
        b.textContent=item.title;
        b.setAttribute('aria-current',String(bucket===bank&&key===id));
        b.onclick=()=>select(id,bucket);
        groups.get(item.group).append(b);
      }
      if(count){
        heading.textContent=label+' · '+count;
        lib.append(section);
      }
    }
    if(!lib.childElementCount)lib.textContent='没有匹配的资产';
  }
  function select(id,bucket=bank){
    stop();
    bank=bucket;
    music=bank==='tracks';
    if(backing){backing.removeAttribute('src');backing.load();backing=null}
    if(media){media.onended=null;media.removeAttribute('src');media.load();media=null}
    key=id;
    history.replaceState(null,'','/audio#'+(music?'bgm':'sfx')+'/'+key);
    const item=config[bank][key];
    $('agroup').textContent=banks[bank]+'  /  '+item.group+'  /  '+key;
    $('aname').textContent=item.title;
    $('avol').value=item.volume;volume();
    $('apos').hidden=!item.file;
    $('aloop').checked=music||key==='guild';
    $('feedback').textContent='';
    $('variations').innerHTML=key.startsWith('swing-')?'<label>连段 <select id="astage"><option value="0">第一击</option><option value="1">第二击</option><option value="2">终结击</option></select></label>':
      key.startsWith('contact-')?'<label><input type="checkbox" id="aheavy"> 重击</label><label><input type="checkbox" id="acrit"> 暴击</label><label><input type="checkbox" id="amass"> 大型目标</label>':'';
    if(key==='guild'&&config.tracks[config.routes.guild].file){
      $('variations').innerHTML='<label><input type="checkbox" id="overlay"> 同时试听公会配乐</label>';
      $('overlay').onchange=()=>{if(active&&$('overlay').checked)startBacking();else backing?.pause()};
    }
    $('routes').replaceChildren();
    $('usage').textContent=music?'场景配乐':'游戏调用';
    if(music)for(const [scene,label] of Object.entries(scenes)){
      const l=document.createElement('label'),sel=document.createElement('select');
      sel.id='route-'+scene;
      for(const [track,{title}] of Object.entries(config.tracks))sel.add(new Option(title,track));
      sel.value=config.routes[scene];
      l.append(label,sel);$('routes').append(l);
    }
    else {
      const l=document.createElement('label'),sel=document.createElement('select');
      sel.id='sourceAudio';
      for(const [id,clip] of Object.entries(config.effects)){
        if(clip.kind===item.kind)sel.add(new Option(clip.title+(id===key?'（原声）':''),id));
      }
      sel.value=item.source;
      sel.onchange=()=>{stop();$('feedback').textContent='试听后保存可应用到游戏'};
      const text=document.createElement('small');
      text.textContent=key==='guild'?'公会大厅 · 环境循环':key.startsWith('contact-')?'战斗命中 · '+item.title:key.startsWith('swing-')?'战斗挥动 · '+item.title:'事件 · '+key;
      l.append('使用音效',sel);$('routes').append(l,text);
    }
    list();
  }
  $('saveAudio').onclick=async()=>{
    const routes=music?Object.fromEntries(Object.keys(scenes).map(s=>[s,$('route-'+s).value])):undefined;
    $('saveAudio').disabled=true;
    const id=key,savedBank=bank;
    try{
      const response=await fetch('/audio-mix',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,bank,source:$('sourceAudio')?.value,originalSource:config[bank][id].source,volume:Number($('avol').value),routes,original:config.routes,previous:config[bank][id].volume})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      config=result;
      list();
      if(id===key&&savedBank===bank)$('feedback').textContent='已保存，刷新本地游戏生效';
    }catch(e){$('feedback').textContent=e.message}
    finally{$('saveAudio').disabled=false}
  };
  $('listen').onclick=play;$('astop').onclick=stop;
  $('apos').oninput=()=>{if(media?.duration)media.currentTime=media.duration*Number($('apos').value)/1000};
  $('avol').oninput=volume;
  $('aloop').onchange=()=>{if(active){if(media)media.loop=$('aloop').checked;else{stop();play()}}};
  $('undoAudio').onclick=()=>select(key);
  $('filter').oninput=list;
  $('refresh').onclick=()=>location.reload();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',()=>{stop();engine?.dispose();ctx=engine=null;media=backing=null});
  function open(){
    const parts=location.hash.slice(1).split('/');
    const kind=parts.length>1?parts[0]:page;
    const bucket=kind==='sfx'?'effects':'tracks';
    const id=parts.at(-1);
    select(Object.hasOwn(config[bucket],id)?id:Object.keys(config[bucket])[0],bucket);
    const lib=$('library'),selected=lib.querySelector('[aria-current=true]');
    if(selected)lib.scrollTop+=selected.getBoundingClientRect().top-lib.getBoundingClientRect().top-64;
  }
  window.addEventListener('hashchange',open);open();
}
