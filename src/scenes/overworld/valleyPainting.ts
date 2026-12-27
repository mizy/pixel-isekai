import { TILE, VALLEY, type ValleyChoice } from '../../data';
import { drawText, paintFerryman } from '../../ui';

const center=(p:Readonly<{tx:number;tz:number}>)=>({x:(p.tx+.5)*TILE,y:(p.tz+.5)*TILE});
type Point=Readonly<{x:number;y:number}>;
function art(ctx:CanvasRenderingContext2D,x:number,y:number,color:string,w:number,h:number){
  ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);
}
export function paintValleyStory(ctx:CanvasRenderingContext2D,cam:Point,view:Point,choice:ValleyChoice|undefined,time:number,bridgeRestored:boolean){
  const local=(p:Readonly<{tx:number;tz:number}>)=>{const v=center(p);return {x:v.x-cam.x,y:v.y-cam.y}};
  const visible=(p:Point,r=75)=>p.x>-r&&p.y>-r&&p.x<view.x+r&&p.y<view.y+r;
  const clue=local(VALLEY.clue),ferry=local(VALLEY.destination),lamp=local(VALLEY.lamp),memory=local(VALLEY.memory);
  ctx.save();
  const heads=[VALLEY.bridgeWest,VALLEY.bridgeEast] as const;
  const distance=(point:(typeof heads)[number])=>{
    const h=local(point);return Math.hypot(h.x-view.x/2,h.y-view.y/2);
  };
  const labelHead=distance(heads[0])<=distance(heads[1])?heads[0]:heads[1];
  for(const [point,dir] of [[VALLEY.bridgeWest,1],[VALLEY.bridgeEast,-1]] as const){
    const head=local(point);
    if(!visible(head))continue;
    if(!bridgeRestored){
      // Broken wooden remnants and chalk only on the banks; there is no false
      // walkway painted over the colliding water.
      for(const k of [0,1,2])art(ctx,head.x+dir*(10+k*5)-2,head.y-2+(k%2)*5,'#c4b9a0',4,3);
      if(point===labelHead)drawText(ctx,'残线 · 补绘北桥',head.x,head.y-32,9,'#e3e9dc','center',700);
    }else{
      if(point===labelHead)drawText(ctx,'北桥 · 已补绘',head.x,head.y-32,9,'#d7f1e0','center',700);
    }
  }
  if(visible(clue)){
    const {x,y}=clue;
    art(ctx,x-8,y-3,'#283446',16,9);
    art(ctx,x-7,y-9,'#a8b5b6',14,12);
    art(ctx,x-4,y-6,'#e1e7d8',8,2);art(ctx,x-4,y-2,'#e1e7d8',5,1);
    drawText(ctx,'雨洗残稿',x,y-25,9,'#e4e9dd','center',700);
  }
  if(visible(ferry,110)){
    const {x,y}=ferry;
    // Color stays in one recognizable place rather than tinting the entire HUD.
    ctx.fillStyle=choice==='lamp'?'rgba(238,174,72,.15)':choice==='memory'?'rgba(90,210,231,.15)':'rgba(113,127,139,.23)';
    ctx.fillRect(x-62,y-56,124,62);
    paintFerryman(ctx,x,y);
    drawText(ctx,choice?'摆渡人':'！ 摆渡人',x,y-42,10,choice?'#dbefdf':'#f5d579','center',800);
  }
  if(visible(lamp)){
    const {x,y}=lamp,lit=choice==='lamp';
    if(lit){
      const glow=ctx.createRadialGradient(x,y-16,1,x,y-16,39);
      glow.addColorStop(0,'rgba(255,203,105,.72)');glow.addColorStop(1,'rgba(255,203,105,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-40,y-56,80,80);
    }
    art(ctx,x-2,y-15,'#544d51',4,18);art(ctx,x-7,y+1,'#514858',14,4);
    art(ctx,x-7,y-27,lit?'#efb65e':'#5d6876',14,12);
    art(ctx,x-5,y-25,lit?'#fff2b0':'#9ba5ac',10,8);art(ctx,x-8,y-29,'#5b5364',16,3);
    if(lit)drawText(ctx,'灯下休息',x,y-40,9,'#ffe4a0','center',700);
    else if(!choice)drawText(ctx,'灯的轮廓',x,y-40,9,'#aab7c2','center');
  }
  if(visible(memory)){
    const {x,y}=memory,restored=choice==='memory';
    const blue=restored?'#78cbd7':'#596875',hull=restored?'#b28b64':'#626979';
    art(ctx,x-16,y-4,hull,32,6);art(ctx,x-12,y+2,hull,24,4);
    art(ctx,x-14,y-5,'#3b515e',28,2);
    art(ctx,x-9,y-23,'#725c53',2,18);art(ctx,x+8,y-23,'#725c53',2,18);
    const wave=restored?Math.round(Math.sin(time*3)*2):0;
    art(ctx,x-7,y-23,blue,9,5+wave);art(ctx,x+10,y-23,blue,9,5-wave);
    if(restored){
      for(const [dx,dy] of [[-24,8],[-16,11],[10,13],[24,10],[-25,-9],[27,-7]]){
        art(ctx,x+dx,y+dy,'#4d755c',2,4);art(ctx,x+dx-1,y+dy-2,'#83e0dd',4,3);
      }
      drawText(ctx,'渡口记忆 · 已复色',x,y-37,9,'#b7f8f3','center',700);
    }else if(!choice)drawText(ctx,'褪色的渡船',x,y-37,9,'#aab7c2','center');
  }
  ctx.restore();
}
