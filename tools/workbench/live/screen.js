import { TOWN_DIALOGUE } from '../../../src/data/index.ts';
import { drawActor } from '../../../src/animation/index.ts';
import { paintSwordLesson,PrologueScene,createArrival,guildScene } from '../../../src/scenes/index.ts';

// Only this isolated rehearsal page drives the game's public preview.
const studio=new URLSearchParams(location.search).get('studio');
if(window.parent!==window && /^http:\/\/127\.0\.0\.1:\d+$/.test(studio)){
  function start(){
    if(!window.__pixelIsekai || document.body.dataset.ready!=='1')return requestAnimationFrame(start);
    const game=window.__pixelIsekai.game;
    if(game.activeSlot!==null)throw Error('需要空白预演场景');
    const params=new URLSearchParams(location.search);
    game.mode='prologue';
    game.hours=20;
    game.prologue=PrologueScene();
    game.pages.paint('bridge',0,()=>false,true);
    const scene=createArrival(game.world);
    game.prologue.arrival={...scene,update(){}};
    // Precompute only the interactive walk with the same collision and waiting rules.
    const walk=createArrival(game.world,'escort'),steps=[];
    const input={takeClick:()=>null,isDown:()=>false,wasPressed:k=>k==='e',axis:()=>({x:0,y:0,mag:0})};
    while(walk.state.checkpoint==='escort'&&steps.length<250){
      steps.push(structuredClone(walk.state));
      walk.update(1/25,input,270);
    }
    const guild=1450+steps.length;
    const at=t=>guild+(t-guildScene.start)*25;
    const end=at(guildScene.end);
    const chapters=guildScene.chapters.map(([t,title])=>[at(t),title]);
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;canvas.hidden=true;
    canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:9999';
    document.body.append(canvas);
    const c=canvas.getContext('2d');
    function seek(i,zoom){
      const s=scene.state;
      if(i>=1450&&i<guild)Object.assign(s,steps[i-1450]);
      else if(i>=guild)Object.assign(s,{checkpoint:'guild',t:guildScene.start+(i-guild)/25});
      else if(i>=925)Object.assign(s,{checkpoint:'after',t:(i-25)/25});
      else if(i>=900)Object.assign(s,{checkpoint:'bridge',t:36});
      else Object.assign(s,{checkpoint:'fall',t:i/25});
      canvas.hidden=!zoom;
      if(!zoom)return;
      const {pose}=scene.stage();
      c.fillStyle='#151e30';c.fillRect(0,0,1280,720);
      c.fillStyle='#23314a';
      for(let x=0;x<1280;x+=40)c.fillRect(x,0,1,720);
      for(let y=0;y<720;y+=40)c.fillRect(0,y,1280,1);
      c.fillStyle='#68cbb4';c.fillRect(0,600,1280,2);
      const clip=pose.customClip?.id;
      const gesture={lower:'低头',pockets:'摸口袋',hunger:'捂腹',recoil:'后退',nod:'点头'};
      const title=clip==='arrival'?'坠落与起身　'+(i-46)+' / 170':gesture[clip]??'动作特写';
      c.font='23px system-ui';c.fillText('主角　/　'+title,32,46);
      if(i>=46)drawActor(c,game.heroCell(),640,600,{...pose,sheets:window.__pixelIsekai.assets.actors},11);
    }
    const lesson=rehearseSword(window.__pixelIsekai.assets);
    const films=[
      {id:'', title:'落入晨星镇', start:72, end, chapters:[
        [0,'画布裂隙'],[46,'坠落'],[72,'撞地与后仰'],[118,'撑地坐起'],[180,'收腿站稳'],
        [217,'检查双手'],[300,'卫兵询问'],[500,'回忆画稿'],[800,'走向断桥'],[900,'补绘第一笔'],
        [992,'居民围观'],[1225,'米拉出现'],[1450,'跟随米拉'],...chapters]},
      {id:'lesson', title:'格伦授剑', start:0, end:lesson.end, chapters:lesson.chapters},
    ];
    const initial=params.get('lesson')==='1'?'lesson':'';
    function show(film,i,zoom){
      const sword=film==='lesson';
      lesson.canvas.hidden=!sword;
      canvas.hidden=sword||!zoom;
      const frame=Math.max(0,Math.min((sword?lesson.end:end)-1,i));
      if(sword)lesson.seek(frame,zoom);
      else seek(frame,zoom);
    }
    window.addEventListener('message',e=>{
      if(e.origin===studio&&e.source===parent&&Number.isInteger(e.data?.frame))
        show(e.data.film??initial,e.data.frame,e.data.zoom===true);
    });
    show(initial,0,false);
    // Older running workbench servers may still serve the single-film bundle.
    parent.postMessage(params.has('library')?{films}:initial?films[1]:{guild,chapters,end},studio);
  }
  start();
}

function rehearseSword(assets){
  const lines=TOWN_DIALOGUE.firstSwordLesson(16);
  let end=0;
  const chapters=lines.map(({lesson})=>{
    const frame=end;
    end+=Math.round(lesson.duration*25);
    return [frame,lesson.title];
  });
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=810;
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:9999';
  document.body.append(canvas);
  const c=canvas.getContext('2d');
  c.setTransform(3,0,0,3,0,0);
  function seek(frame,zoom){
    const index=chapters.findLastIndex(([start])=>start<=frame);
    paintSwordLesson(c,assets,{lines,index,charT:(frame-chapters[index][0])/25},false,zoom);
  }
  return {canvas,seek,chapters,end};
}
