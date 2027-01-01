import { creditFilm } from '../../../src/scenes/index.ts';
import { rehearseCredit } from './credit.js';
import { TOWN_DIALOGUE } from '../../../src/data/index.ts';

import { paintSwordLesson,PrologueScene,createArrival } from '../../../src/scenes/index.ts';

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
    const scene=createArrival(game.world);
    const lesson=rehearseSword(window.__pixelIsekai.assets);
    const original={...scene,update(){},render(){},effects(){}};
    const credit=rehearseCredit(game,window.__pixelIsekai.assets,scene);
    const films=[
      {id:'lesson', title:'格伦授剑', start:0, end:lesson.end, chapters:lesson.chapters},
      {...creditFilm,end:creditFilm.end+lesson.end,chapters:[
        ...creditFilm.chapters,...lesson.chapters.map(([at,title])=>[creditFilm.end+at,'授剑 · '+title]),
      ]},
    ];
    films.reverse();
    const initial=params.get('lesson')==='1'?'lesson':'credit';
    function show(film,i,zoom){
      const follow=film===creditFilm.id&&i>=creditFilm.end;
      const sword=film==='lesson'||follow;
      const candidate=!sword;
      if(follow)i-=creditFilm.end;
      if(!candidate)game.hours=20;
      game.prologue.arrival=candidate?credit.arrival:original;
      credit.canvas.hidden=!candidate;
      lesson.canvas.hidden=!sword;
      if(candidate){
        credit.seek(Math.max(0,Math.min(creditFilm.end-1,i)),zoom);
      }else lesson.seek(Math.max(0,Math.min(lesson.end-1,i)),zoom);
    }
    window.addEventListener('message',e=>{
      if(e.origin===studio&&e.source===parent&&Number.isInteger(e.data?.frame))
        show(e.data.film??initial,e.data.frame,e.data.zoom===true);
    });
    show(initial,0,false);
    parent.postMessage(params.has('library')?{films}:films.find(f=>f.id===initial),studio);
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
