import './producer.mjs';
const $=s=>document.querySelector(s),stage=$('#stage'),library=$('#library'),dirs=['南','西南','西','西北','北','东北','东','东南'];
let actors=[],clip,img,frame=0,row=6,playing=true,pins=false,bg=0,request=0,last=0;
function toggle(v){playing=v;$('#play').textContent=v?'暂停':'播放'}
const buttons=dirs.map((name,j)=>{
 const b=document.createElement('button'),c=document.createElement('canvas');c.width=c.height=192;b.append(c,name);
 b.onclick=()=>{row=j;paint()};$('#dirs').append(b);return b;
});
function draw(c,j,x,y,w){
 const ctx=c.getContext('2d'),s=clip.size;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(img,frame*s,j*s,s,s,x,y,w,w);
}
function paint(){
 if(!img)return;
 const ctx=stage.getContext('2d'),W=stage.width,H=stage.height;
 ctx.clearRect(0,0,W,H);
 const w=Number($('#zoom').value)*clip.size||Math.floor(Math.min(H*1.06,W));
 const x=Math.round((W-w)/2),y=Math.round((H-w)/2);
 ctx.strokeStyle=['#aaccee13','#00000017','#ffffff18'][bg];
 ctx.beginPath();
 for(let i=0;i<W;i+=24){ctx.moveTo(i,0);ctx.lineTo(i,H)}
 for(let i=0;i<H;i+=24){ctx.moveTo(0,i);ctx.lineTo(W,i)}
 ctx.stroke();
 ctx.fillStyle='#07081e52';ctx.beginPath();ctx.ellipse(W/2,y+w*137/192,w*.12,w*.031,0,0,7);ctx.fill();
 draw(stage,row,x,y,w);
 if(pins){
  const at=row*clip.frames+frame;
  for(const [p,color] of [[clip.hands[at],'#42ffd4'],[clip.off[at],'#f682eb'],[clip.tips[at],'#ffcf41'],[clip.pivot,'white']]){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(x+p[0]*w/192,y+p[1]*w/192,4,0,7);ctx.fill();
  }
 }
 buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',i===row);const c=b.firstChild;c.getContext('2d').clearRect(0,0,192,192);draw(c,i,0,0,192)});
 const tiny=$('#tiny');tiny.getContext('2d').clearRect(0,0,48,48);draw(tiny,row,0,0,48);
 $('#time').value=frame;$('output').value=String(frame+1).padStart(2,'0')+' / '+clip.frames;
 const title=document.createElement('small');title.textContent='IRON  /  '+clip.fps+' FPS';
 $('#label').replaceChildren(title,clip.name+' · '+dirs[row]);
}
async function load(index){
 const token=++request;
 img=null;frame=0;
 clip=actors[library.selectedIndex].clips[index];
 $('#clips').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
 for(const c of document.querySelectorAll('main canvas'))c.getContext('2d').clearRect(0,0,c.width,c.height);
 $('#status').textContent='读取图集…';$('#label').textContent='';$('#download').removeAttribute('href');
 const sheet=new Image();sheet.src='./generated/'+clip.src;
 try{
 await sheet.decode();if(token!==request)return;
 if(sheet.naturalWidth!==clip.size*clip.frames||sheet.naturalHeight!==clip.size*8)throw Error();
 img=sheet;$('#download').href=sheet.src;
 $('#status').textContent='192 px / 格　·　八向 96 帧　·　青色 握剑手　紫色 副手　金色 剑尖　白色 脚点';
 $('#hit').disabled=['idle','run'].includes(clip.key);paint()
 }catch{if(token===request)$('#label').textContent=$('#status').textContent='图集缺失或尺寸不符，请切换动作或重新生产'}
}
library.onchange=()=>{
 const id=library.selectedIndex;
 $('#field').href='/?ironPreview='+id;
 $('#producer a').href='compare.html?actor='+id;
 $('#clips').replaceChildren(...actors[id].clips.map((c,j)=>{
 const b=document.createElement('button'),n=document.createElement('span');n.textContent=c.frames+'F';
 b.append(c.name,n);b.onclick=()=>load(j);return b;
 }));
 load(4)
};
function seek(i){toggle(false);frame=(i+12)%12;paint()}
$('#prev').onclick=()=>seek(frame-1);$('#next').onclick=()=>seek(frame+1);
$('#time').oninput=e=>seek(+e.target.value);$('#hit').onclick=()=>seek(6);
$('#play').onclick=()=>toggle(!playing);
$('#pins').onclick=e=>{pins=!pins;e.target.setAttribute('aria-pressed',pins);paint()};
$('#zoom').onchange=paint;
$('#bg').onclick=()=>{bg=(bg+1)%3;stage.style.background=['transparent','#ddd5bd','#080b11'][bg];$('#label').style.color=bg===1?'#142234':'';paint()};
window.addEventListener('keydown',e=>{
 if(e.target!==document.body||$('dialog').open)return;
 if(e.code==='Space'){e.preventDefault();toggle(!playing)}
 if(e.key==='ArrowLeft')seek(frame-1);if(e.key==='ArrowRight')seek(frame+1)
});
new ResizeObserver(()=>{stage.width=stage.clientWidth;stage.height=stage.clientHeight;paint()}).observe(stage);
function tick(now){
 if(playing&&img&&!$('dialog').open&&now-last>=1000/(clip.fps*Number($('#speed').value))){
 last=now;frame=(frame+1)%clip.frames;paint()
 }
 requestAnimationFrame(tick)
}
try{
 actors=(await (await fetch('./generated/index.json',{cache:'no-store'})).json()).actors;
 if(!actors.length)throw Error();
 for(const a of actors)library.add(new Option(a.name));
 library.selectedIndex=0;library.onchange();requestAnimationFrame(tick)
}catch{$('#status').textContent='没有可用的清单，请先生成角色';$('#label').textContent='暂无资产'}
