import {wardrobeSources} from './wardrobe-sources.js';
import {residentLook,dialogueFaces} from '../../../src/assets/index.ts';
import {paintTalkingPortrait} from '../../../src/animation/index.ts';
import {image,data,timeline} from './controls.js';

export const labels={idle:'待机',walk:'行走',run:'奔跑',jump:'跳跃',greet:'招手',bow:'鞠躬',dash:'闪避',
  attack:'直拳',guard:'格挡',cast:'施法',kick:'踢击',recover:'起身',hurt:'受击',cheer:'欢呼',
  cut0:'横斩',cut1:'反挑',cut2:'蓄力下劈'};
export async function portraitPlayer(d,ui){
  const own=d.preview.kind==='dialogue';
  const id=own?d.value:d.version.replace(/-(speak|think|surprise)$/,'');
  const actor=['hero','hero-civil','hero-four'].includes(id)?'hero-four':residentLook(id)?.actorId;
  if(actor){
    const lib=await wardrobeSources({actor});
    const preset=ui.select('预览搭配',Object.fromEntries(Object.entries(lib.looks).map(([k,v])=>[k,v.name])),'wardrobeSet');
    preset.value=actor;
    const moods={speak:'说话',think:'思考',surprise:'惊讶'};
    const mood=ui.select('表情',moods,'mood');
    mood.value=own?'speak':d.version.split('-').at(-1);
    return {thumbnail:(ctx,t,size)=>lib.portrait(ctx,mood.value,t,preset.value,0,0,size),source:'实时拼装 · 口型、停顿与眨眼',duration:3.65,paint(ctx,t){
      lib.portrait(ctx,mood.value,t,preset.value);
      return moods[mood.value];
    }};
  }
  const hasAnime=own||Object.hasOwn(dialogueFaces,id);
  const img=await image(own?d.preview.url+'dialogue.webp':hasAnime?'/assets/actors/expressions/'+id+'-dialogue.webp':d.preview.image);
  const points=own?await data(d.preview.url+'face.json'):undefined;
  const mood=ui.select('表情',{speak:'说话',think:'思考',surprise:'惊讶'},'mood');
  mood.value=own?'speak':d.version.split('-').at(-1);
  const text='欢迎来到公会，今天想接哪一份委托？'.repeat(4);
  return {source:'实时表情 · 口型、停顿与眨眼',duration:3.65,
    paint(ctx,t){
      const seconds=t*3.65;
      if(!paintTalkingPortrait(ctx,img,hasAnime?id+'-dialogue':id,mood.value,text,seconds,seconds,120,20,300,points))
        ctx.drawImage(img,120,20,300,300);
      return {speak:'说话',think:'思考',surprise:'惊讶'}[mood.value];
    }};
}

export async function hdPreview(d,ui,directions){
  const base=d.preview.url+d.value;
  const [pack,source]=await Promise.all([data(base+'.json'),image(base+'.webp')]);
  if(pack.id!==d.value)throw Error('高清分件身份错误');
  const grid=directions(ui),animal=pack.body==='quadruped';
  const clips=Object.entries(pack.clips).filter(([k])=>k.startsWith('down-')).map(([k,frames])=>{
    const id=k.slice(5);
    return {id,duration:frames.length/25,name:animal&&id==='greet'?'歪头摆尾':animal&&id==='bow'?'低头':labels[id]};
  });
  const player=timeline(ui,clips,(ctx,clip,t,solo)=>grid(ctx,(dir,zoom)=>{
    drawResident(ctx,pack,source,clip.id,t,dir,(animal?.138:.083)*zoom);
  },solo));
  player.source='高清八向 · '+(animal?'四足':'人形')+' · '+clips.length+' 个动作';
  return player;
}

export function drawResident(ctx,pack,source,id,t,dir,unit){
    const mirrored=['sw','nw','left'].includes(dir);
    const view=({sw:'se',nw:'ne',left:'right'})[dir]??dir;
    const frames=pack.clips[view+'-'+id];
    const at=pack.loop ? (t-Math.floor(t))*frames.length : Math.min(frames.length-1,Math.max(0,t*frames.length));
    const i=Math.floor(at),rows=frames[i],next=frames[pack.loop ? (i+1)%frames.length : Math.min(frames.length-1,i+1)];

    ctx.save();
    ctx.scale(mirrored?-unit:unit,unit);
    ctx.translate(-576,-1320);
    for(const [j,row] of rows.entries()){
      const [id,u,v,r,sx,sy,px,py,alpha]=row;
      // Layer order can change when the arms cross the torso's depth plane.
      const b=next[j]?.[0]===id ? next[j] : (pack.loop && next.find(layer=>layer[0]===id)) || row;
      const [x,y,w,h]=pack.parts[id].variants[0];
      ctx.save();
      ctx.translate(u+(b[1]-u)*(at-i),v+(b[2]-v)*(at-i));
      ctx.rotate((r+(b[3]-r)*(at-i))*Math.PI/180);
      if(pack.loop)ctx.scale(2*(sx+(b[4]-sx)*(at-i)),2*(sy+(b[5]-sy)*(at-i)));
      else ctx.scale(sx*2,sy*2);
      ctx.globalAlpha*=alpha;
      ctx.drawImage(source,x,y,w,h,-px,-py,w,h);
      ctx.restore();
    }
    ctx.restore();
}
