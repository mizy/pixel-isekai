import { drawMinimap, type HudData } from '../ui';

type Place = Readonly<{name:string;x:number;y:number}>;

export function mountWorldMap(host: HTMLElement, d: HudData, time:number, places:readonly Place[]) {
  const map=document.createElement('canvas');
  const size=640;
  map.width=map.height=size;
  map.setAttribute('aria-label','世界地图，可拖动及滚轮缩放');
  const bar=document.createElement('nav');
  bar.setAttribute('aria-label','地图视图');
  const c=map.getContext('2d')!;
  const camera={x:d.playerX,y:d.playerY,zoom:1};
  const span=()=>d.worldSize/camera.zoom;
  const constrain=(n:number)=>Math.max(span()/2,Math.min(d.worldSize-span()/2,n));
  const origin=(v:number)=>constrain(v)-span()/2;
  function button(label:string,action:()=>void) {
    const b=document.createElement('button');
    b.textContent=label;
    b.onclick=action;
    bar.append(b);
    return b;
  }
  const grow=button('＋',()=>zoom(2));
  const shrink=button('−',()=>zoom(.5));
  button('定位',()=>{
    camera.x=d.playerX;camera.y=d.playerY;camera.zoom=4;paint();
  });
  button('全图',()=>{camera.zoom=1;paint()});
  function paint(){
    grow.disabled=camera.zoom>=8;
    shrink.disabled=camera.zoom<=1;
    drawMinimap(c,d,0,0,size,time,true,camera);
    if(camera.zoom<4 || !d.exploreGrid)return;
    const k=size/span(),grid=d.exploreGrid/d.worldSize;
    const x0=origin(camera.x),y0=origin(camera.y);
    const font=Math.max(21,Math.ceil(13*size/Math.max(260,map.clientWidth)));
    const h=font+10;
    c.font='bold '+font+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
    const used=[{x:(d.playerX-x0)*k,y:(d.playerY-y0)*k,half:20}];
    for(const p of places){
      const row=d.exploredRows[Math.floor(p.y*grid)]??0;
      if(!(row & (1<<Math.floor(p.x*grid)))) continue;
      const x=Math.round((p.x-x0)*k),y=Math.round((p.y-y0)*k)-h*.8;
      const half=Math.ceil(c.measureText(p.name).width/2)+7;
      if(x<half || y<h/2 || x>size-half || y>size-h/2 ||
        used.some(a=>Math.abs(a.x-x)<half+a.half+4 && Math.abs(a.y-y)<h+4))continue;
      used.push({x,y,half});
      c.fillStyle='#11182ce0';c.fillRect(x-half,y-h/2,half*2,h);
      c.fillStyle='#fff0c6';c.fillText(p.name,x,y+1);
    }
  }
  function zoom(factor:number,fx?:number,fy?:number){
    const old=span(),x=origin(camera.x),y=origin(camera.y);
    camera.zoom=Math.max(1,Math.min(8,camera.zoom*factor));
    if(fx!==undefined && fy!==undefined) {
      camera.x=constrain(x+fx*old+(.5-fx)*span());
      camera.y=constrain(y+fy*old+(.5-fy)*span());
    } else if(camera.zoom===1) {
      camera.x=d.playerX;camera.y=d.playerY;
    }
    paint();
  }
  map.onwheel=e=>{
    e.preventDefault();
    const r=map.getBoundingClientRect();
    zoom(e.deltaY<0?2:.5,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  };
  let drag:{id:number;x:number;y:number;cx:number;cy:number}|undefined;
  map.onpointerdown=e=>{
    if(drag||e.button!==0||camera.zoom===1)return;
    map.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:constrain(camera.x),cy:constrain(camera.y)};
  };
  map.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const k=span()/map.getBoundingClientRect().width;
    camera.x=constrain(drag.cx-(e.clientX-drag.x)*k);
    camera.y=constrain(drag.cy-(e.clientY-drag.y)*k);
    paint();
  };
  map.onlostpointercapture=()=>{drag=undefined};
  const legend=document.createElement('aside');
  for(const [name,color] of [['➤ 当前位置','#64e7ff'],['◆ 主线目标','#ffd45a'],['◆ 渡口支线','#ff9acb']]) {
    if(!d.exploreGrid && name.includes('渡口')) continue;
    const item=document.createElement('span');
    item.textContent=name;item.style.color=color;
    legend.append(item);
  }
  host.append(map,bar,legend);
  paint();
}
