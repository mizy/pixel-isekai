import { target,contactFx } from './feedback.js';
import { advance,travel } from '../../../art-source/animation/combat/sword/advance.mjs';
import { heroSheets } from '../../workbench/live/actors.js';
import { image } from '../../workbench/live/controls.js';
import { templateClips,templates } from '../../workbench/live/sword-templates.js';
import { swordLight } from '../../workbench/live/sword-fx.js';
import { loadCreatureSheets,creatureSkin } from '../../../src/assets/index.ts';
import { sampleActorRig,drawSkin } from '../../../src/animation/index.ts';

const $=s=>document.querySelector(s);
const sheets=await heroSheets();
const skin=creatureSkin(await loadCreatureSheets('/assets/',path=>image(path),'goblin'),'goblin');
const speed=.86;
const original=templates.starfall;
const trial=templates.pursuit;
function prepare(clip){
  const at=strike=>sampleActorRig(sheets,0,{
    dir:'down',aimAngle:0,weapon:'iron_sword',strike,stage:clip.stage,
    swordMotion:clip.motion('right',strike),moving:false,stride:0,phase:0,time:0,
  },{x:0,y:0},2.6).live;
  const history=Array.from({length:33},(_,i)=>{
    const phase=(i-16)/16*(i<16?-clip.trait.trailStart:clip.trait.trailEnd);
    const r=at(phase);
    return {phase,hand:r.nearHand,tip:r.tip};
  });
  return {clip,at,history};
}
const views=[original,trial].map((template,i)=>({
  clips:templateClips(template,speed).map(prepare),
  ctx:document.querySelectorAll('canvas')[i].getContext('2d'),
  label:document.querySelectorAll('footer')[i],test:i===1,
}));
let hit=true,light=true,solo=-1,playing=true,t=0,total=0;
function schedule(){
  for(const view of views){
    let start=0,distance=0;
    view.parts=view.clips.filter(({clip})=>solo<0||clip.stage===solo).map(data=>{
      const {clip}=data;
      const [wind,hold,recover,reaction]=[clip.hitAt*1000/speed,clip.trait.hold*1000/speed,(clip.dur-clip.hitAt)*1000/speed,clip.reaction??'普通受击'];
      const contact=start+wind,release=contact+(view.test&&!hit?0:hold),end=release+recover;
      const part={...data,start,contact,release,end,reaction,distance};
      if(view.test)distance+=travel[clip.stage];
      start=end;
      return part;
    });
  }
  total=Math.ceil(Math.max(...views.map(v=>v.parts.at(-1).end)))+300;
  $('input').max=total;t=0;
}
function floor(c,test){
  c.setTransform(3,0,0,3,0,0);
  const g=c.createRadialGradient(138,95,10,138,95,164);
  g.addColorStop(0,'#304568');g.addColorStop(1,'#0e192c');
  c.fillStyle=g;c.fillRect(0,0,280,150);
  c.fillStyle='#15243988';c.fillRect(0,101,280,49);
  c.fillStyle='#57719655';
  for(let i=0;i<280;i+=12)for(const j of [108,132,144])c.fillRect(i,j,1,1);
  c.fillRect(0,119,280,.4);c.translate(test?45:96,119);
  if(test){
    c.fillStyle='#94e5da88';
    for(let x=0;x<=100;x+=10)c.fillRect(x,8,1,x%50?3:7);
  }
}
function render({ctx:c,parts,test,label}){
  const part=parts.find(p=>t<p.end)??parts.at(-1);
  const {start,contact,release,end,clip,history,at}=part;
  const age=t-contact;
  const before=age<0,after=t>=release;
  const ratio=Math.min(1,Math.max(0,(t-release)/(end-release)));
  const raw=before?age/(contact-start):ratio;
  const phase=clip.ease?.(raw)??raw;
  const live=at(phase);
  floor(c,test);
  const offset=test?advance(clip.stage,phase):{x:0,y:0};
  const x=part.distance+offset.x;
  c.fillStyle='#070f2080';c.beginPath();c.ellipse(x+6,0,21+offset.y*.3,3,0,0,Math.PI*2);c.fill();
  // Finish the previous recoil even when the next wind-up has started.
  const impact=parts.findLast(p=>p.contact<=t)??parts[0];
  target(c,impact,t-impact.contact,test,skin,hit,t);
  c.translate(x,offset.y);
  // Reconstruct past blade positions in world space, including the jump arc.
  const trail=test?history.filter(k=>k.phase!==0).map(k=>{
    const prev=advance(clip.stage,k.phase);
    const move=p=>({x:p.x+prev.x-offset.x,y:p.y+prev.y-offset.y});
    return {phase:k.phase,tip:move(k.tip),hand:move(k.hand)};
  }):history;
  if(light)swordLight(c,clip,phase,live,trail,1.1,false);
  drawSkin(c,live);
  if(light)swordLight(c,clip,phase,live,trail,1.1,true);
  if(light&&hit&&test)contactFx(c,clip,history[16].tip,age);
  const state=t>=end?'结束':before?'起势':!after?'停顿':'收势';
  label.textContent=clip.name+' · '+state+'　'+(hit?part.reaction:'挥空')+' / 停 '+Math.round(release-contact)+' ms'+(test?' · 前进 '+Math.round(x)+' px':'');
}
function draw(){
  views.forEach(render);
  $('input').value=t;$('output').textContent=(t/1000).toFixed(3)+' s';
}
function pause(value){playing=!value;$('#play').textContent=playing?'暂停':'播放'}
function seek(ms){pause(true);t=Math.min(total,Math.max(0,ms));draw()}
$('#play').onclick=()=>pause(playing);
$('#back').onclick=()=>seek(t-1000/60);
$('#next').onclick=()=>seek(t+1000/60);
$('input').oninput=e=>seek(+e.target.value);
function pressed(el,on){el.setAttribute('aria-pressed',String(on))}
$('#light').onclick=()=>{light=!light;pressed($('#light'),light);draw()};
for(const id of ['hit','miss'])$('#'+id).onclick=()=>{
  hit=id==='hit';pressed($('#hit'),hit);pressed($('#miss'),!hit);
  const old=t;schedule();t=Math.min(old,total);draw();
};
for(const [i,step] of original.steps.entries()){
  const button=document.createElement('button');
  button.textContent=(i+1)+' '+step.name;
  $('nav').append(button);
}
const buttons=[...document.querySelectorAll('nav button')];
buttons.forEach((b,i)=>b.onclick=()=>{
  solo=i-1;buttons.forEach(el=>pressed(el,el===b));schedule();draw();
});
schedule();draw();
let last=performance.now();
function frame(now){
  if(playing){t=(t+(now-last)*parseFloat($('select').value))%total;draw()}
  last=now;requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
