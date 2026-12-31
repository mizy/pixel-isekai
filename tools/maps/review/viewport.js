import {TILE,MAP_TILES as N,WORLD} from '../../../src/data/index.ts';
import {T} from '../../../src/world/index.ts';
const detailed={[T.HERB_CROP]:'药草',[T.HERB_SOIL]:'田垄',[T.CROP]:'农田',[T.WOOD]:'木板',[T.FLOWERS]:'花地',[T.WATER_DEEP]:'深水'};
const $=id=>document.getElementById(id);
const colors={open:'#44b68f',solid:'#cc525d',water:'#277ac0',other:'#eca94b',bridge:'#b09ae9',void:'#1b2438',door:'#f3d3ff'};
const ground={water:'水域',bridge:'桥面',grass:'草地',dirt:'土路',stone:'岩石',cobble:'石板',ruin:'遗址',forest:'林地',sand:'沙岸',void:'边界'};
export function viewport(){
  const canvas=$('map'),ctx=canvas.getContext('2d'),mini=$('mini'),m=mini.getContext('2d');
  const tint=document.createElement('canvas');
  tint.width=tint.height=N;
  let world,data,delta,mode='scene',group,focus,marker,scale=1,x=0,y=0,w=0,h=0,min=0;
  let diff=false,pending,overview=false;
  const layers=()=>mode!=='scene'||diff;
  function mask(){
    const a=tint.getContext('2d');
    a.clearRect(0,0,N,N);
    const legend=$('legend');
    const keys=mode==='scene'?{}:{open:'可移动',solid:'阻挡',water:'水域',bridge:'桥',door:'入口'};
    if(mode==='reach')keys.other='不连通';
    if(diff)keys.diff='变化格';
    legend.hidden=!layers();
    legend.replaceChildren();
    for(const [key,text] of Object.entries(keys)){
      const swatch=document.createElement('i');
      swatch.style.background=colors[key]??'#ffe35b';legend.append(swatch,text);
    }
    if(!layers())return;
    for(let i=0;i<N*N;i++){
      const tile=data.kinds[i],label=data.labels[i];
      const color=tile==='void'||tile==='water'?tile:!label?'solid':
        mode==='reach'&&group!==label?'other':tile==='bridge'?'bridge':'open';
      if(diff&&delta[i])a.fillStyle='#ffe35b';
      else if(mode==='scene')continue;
      else a.fillStyle=colors[color];
      a.fillRect(i%N,Math.floor(i/N),1,1);
    }
    if(mode!=='scene')for(const o of world.objectInteractables){
      if(o.id.endsWith('_door')||o.id==='dungeon'||o.id==='portal'){
        a.fillStyle=colors.door;a.fillRect(Math.floor(o.x/TILE),Math.floor(o.y/TILE),1,1);
      }
    }
  }
  function draw(){
    pending=0;
    if(!world||!w||!h)return;
    const dx=w/2/scale,dy=h/2/scale;
    const limit=(n,r)=>r>=WORLD/2?WORLD/2:Math.max(r,Math.min(WORLD-r,n));
    x=limit(x,dx);y=limit(y,dy);
    const a=x-dx,b=y-dy;
    const ratio=canvas.width/w;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle='#080f1b';ctx.fillRect(0,0,w,h);
    ctx.save();ctx.scale(scale,scale);
    const hd=scale>=.46&&4*dx*dy<3700000;
    if(mode!=='pass'){
      if(hd){
        ctx.imageSmoothingEnabled=false;
        world.drawStatic(ctx,a,b,2*dx,2*dy);
        const layers=world.scenery(ctx,a,b,.45,[],2*dx,2*dy);
        for(const l of [...layers].sort((u,v)=>u.y-v.y))l.draw();
      }else{
        ctx.imageSmoothingEnabled=true;
        ctx.drawImage(world.miniCanvas,-a,-b,WORLD,WORLD);
      }
    }
    if(layers()){
      ctx.imageSmoothingEnabled=false;
      ctx.globalAlpha=mode==='pass'?1:mode==='scene'?.72:.52;
      ctx.drawImage(tint,-a,-b,WORLD,WORLD);ctx.globalAlpha=1;
    }
    if(marker){
      const u=(marker[0]+.5)*TILE-a,v=(marker[1]+.5)*TILE-b;
      ctx.beginPath();ctx.arc(u,v,Math.max(8/scale,8),0,2*Math.PI);
      ctx.strokeStyle='#0d1223';ctx.lineWidth=4/scale;ctx.stroke();
      ctx.strokeStyle='#ffed93';ctx.lineWidth=2/scale;ctx.stroke();
    }
    ctx.restore();
    m.drawImage(world.miniCanvas,0,0,180,180);
    m.strokeStyle='#102038';m.lineWidth=5;
    m.strokeRect(a*180/WORLD,b*180/WORLD,360*dx/WORLD,360*dy/WORLD);
    m.strokeStyle='#fff6af';m.lineWidth=2;
    m.strokeRect(a*180/WORLD,b*180/WORLD,360*dx/WORLD,360*dy/WORLD);
    $('zoom').textContent=(mode==='pass'?'通行':hd?'高清实景':'区域总览')+' · '+Math.round(scale*100)+'%';
  }
  function refresh(){if(!pending)pending=requestAnimationFrame(draw)}
  function size(){
    const r=Math.min(2,devicePixelRatio);
    w=canvas.clientWidth;h=canvas.clientHeight;
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    min=Math.min(w,h)/WORLD;
    scale=overview?min:Math.max(min,scale);
    refresh();
  }
  new ResizeObserver(size).observe(canvas);
  function zoom(k,u=w/2,v=h/2){
    const s=Math.min(6,Math.max(min,k));
    x+=(u-w/2)*(1/scale-1/s);y+=(v-h/2)*(1/scale-1/s);
    scale=s;overview=s===min;refresh();
  }
  function inspect(tx,tz,pick){
    if(tx<0||tz<0||tx>=N||tz>=N||!data)return;
    const i=tz*N+tx, label=data.labels[i];
    if(pick){
      marker=[tx,tz];
      if(mode==='reach'&&label){group=label;focus=marker;mask()}
      refresh();
    }
    const terrain=data.height[i]?'山脊':detailed[data.surfaces[i]]??ground[data.kinds[i]]??data.kinds[i];
    $('coords').textContent=tx+' , '+tz+'　'+terrain;
    const from=mode==='reach'?' · 起点 '+focus.join(','):'';
    $('inspect').textContent=(!label?'不可移动':mode==='reach'&&label!==group?'可站立 · 起点不可达':'可移动')+from;
  }
  function locate(tx,tz,span,title){
    if(!world)return;
    x=(tx+.5)*TILE;y=(tz+.5)*TILE;
    overview=span>=N;
    scale=Math.max(min,Math.min(6,Math.min(w,h)/TILE/span));
    $('place').textContent=title;
    marker=overview?null:[Math.floor(tx),Math.floor(tz)];
    if(marker)inspect(...marker,false);
    else{$('coords').textContent=N+' × '+N;$('inspect').textContent='拖动平移 · 滚轮缩放 · 点击查看'}
    refresh();
  }
  $('home').onclick=()=>locate(N/2,N/2,N,'晨星地区');
  $('plus').onclick=()=>zoom(scale*1.5);$('minus').onclick=()=>zoom(scale/1.5);
  canvas.onwheel=e=>{e.preventDefault();zoom(scale*Math.exp(-Math.sign(e.deltaY)*.19),e.offsetX,e.offsetY)};
  canvas.ondblclick=e=>zoom(scale*1.8,e.offsetX,e.offsetY);
  mini.onclick=e=>{x=e.offsetX/mini.clientWidth*WORLD;y=e.offsetY/mini.clientHeight*WORLD;zoom(Math.max(scale,.7))};
  const points=new Map();
  let start;
  const span=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,e);
    start=points.size===1?e:null;
  };
  function inspectEvent(e,pick){
    inspect(Math.floor((x+(e.offsetX-w/2)/scale)/TILE),Math.floor((y+(e.offsetY-h/2)/scale)/TILE),pick);
  }
  canvas.onpointermove=e=>{
    const last=points.get(e.pointerId);
    if(!last)return inspectEvent(e,false);
    const old=points.size===2&&span();
    points.set(e.pointerId,e);
    if(old)zoom(scale*span()/old);
    else{
      if(start&&Math.hypot(start.x-e.x,start.y-e.y)>4)start=null;
      x-=(e.x-last.x)/scale;y-=(e.y-last.y)/scale;refresh();
    }
  };
  canvas.onpointerup=e=>{if(start)inspectEvent(e,true);points.delete(e.pointerId);start=null};
  canvas.onlostpointercapture=e=>{points.delete(e.pointerId);start=null};
  const modes=document.querySelectorAll('[data-mode]');
  for(const button of modes)button.onclick=()=>{
    if(!data)return;
    mode=button.dataset.mode;
    modes.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    mask();refresh();
    $('inspect').textContent=mode==='reach'?'点击可移动地面设置起点 · 当前 '+focus.join(','):'点击查看格子';
  };
  $('diff').onclick=()=>{
    if(!data)return;
    diff=!diff;$('diff').setAttribute('aria-pressed',String(diff));
    mask();refresh();
  };
  return {locate,set(region,survey,changed){
    world=region;data=survey;delta=changed;group=survey.spawn;
    focus=[Math.floor(world.playerSpawn.x/TILE),Math.floor(world.playerSpawn.y/TILE)];
    mask();refresh();
    if(marker)inspect(...marker,false);
  }};
}
