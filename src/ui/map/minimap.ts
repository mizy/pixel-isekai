import { COLOR, TILE } from '../../data';
import type { HudData } from '../hud/view';

type Camera = Readonly<{x:number; y:number; zoom:number}>;

// One mask per session. Interpolation feathers exploration boundaries without changing discovery.
export function createMapFog() {
  let image: HTMLCanvasElement | undefined;
  let previous:number[]=[];
  return (grid:number, rows:readonly number[]) => {
    if (!grid || typeof document==='undefined') return;
    if (image && image.width===grid*2 && previous.every((v,i)=>v===rows[i]) && previous.length===rows.length)
      return image;
    image ??= document.createElement('canvas');
    image.width=image.height=grid*2;
    const c=image.getContext('2d')!;
    c.fillStyle='rgba(12,19,42,0.72)';
    for(let z=0;z<grid;z++) for(let x=0;x<grid;x++)
      if(!((rows[z]??0)&(1<<x))) c.fillRect(x*2,z*2,2,2);
    previous=[...rows];
    return image;
  };
}

function pointer(c: CanvasRenderingContext2D, x:number, y:number, angle:number, size:number, color:string) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(size,0);
  c.lineTo(-size*.76,-size*.69);
  c.lineTo(-size*.42,0);
  c.lineTo(-size*.76,size*.69);
  c.closePath();
  c.lineJoin='round';
  c.strokeStyle='#10162e';
  c.lineWidth=3;
  c.stroke();
  c.strokeStyle='#fffbea';
  c.lineWidth=1.3;
  c.stroke();
  c.fillStyle=color;
  c.fill();
  c.restore();
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  d: HudData,
  mx: number,
  my: number,
  ms: number,
  time: number,
  full: boolean,
  camera?: Camera,
): void {
  const span = full ? d.worldSize / (camera?.zoom ?? 1) : Math.min(d.worldSize, 48 * TILE);
  const origin = (v: number) => Math.max(0, Math.min(d.worldSize - span, v - span / 2));
  const ox = origin(camera?.x ?? d.playerX), oy = origin(camera?.y ?? d.playerY);
  const sc = ms / span;
  const px = (x:number)=>mx+(x-ox)*sc, py=(y:number)=>my+(y-oy)*sc;
  const inside = (x:number,y:number)=>x>=ox && x<=ox+span && y>=oy && y<=oy+span;
  const clamp=(n:number,pad:number)=>Math.max(pad,Math.min(ms-pad,n));
  const layer=(image:HTMLCanvasElement)=>{
    const sx=image.width/d.worldSize, sy=image.height/d.worldSize;
    ctx.drawImage(image,ox*sx,oy*sy,span*sx,span*sy,mx,my,ms,ms);
  };
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  layer(d.minimap);
  if(d.fog && d.exploreGrid) layer(d.fog);
  ctx.restore();
  const unit=full?Math.max(1,ms/270):1;
  for (const m of d.markers) {
    const task=m.blink && (m.color==='#ffd45a'||m.color===COLOR.sideQuest||m.color==='#ff5a6e');
    const dx=m.x-d.playerX,dy=m.y-d.playerY;
    if (!inside(m.x,m.y)) {
      if(task && !full) {
        const t=Math.min((dx>0?ox+span-d.playerX:d.playerX-ox)/(Math.abs(dx)||1),
          (dy>0?oy+span-d.playerY:d.playerY-oy)/(Math.abs(dy)||1));
        pointer(ctx,mx+clamp(px(d.playerX+dx*t)-mx,5),my+clamp(py(d.playerY+dy*t)-my,5),
          Math.atan2(dy,dx),3.6,m.color);
      }
      continue;
    }
    const base=m.size??3;
    const grow=m.blink?Math.round(Math.sin(time*5)+1):0;
    const sz=Math.round((base+grow)*unit);
    const pad=sz/2+2;
    const cx=Math.round(mx+clamp(px(m.x)-mx,pad))-Math.floor(sz/2);
    const cy=Math.round(my+clamp(py(m.y)-my,pad))-Math.floor(sz/2);
    if(task) {
      ctx.save();
      ctx.translate(cx+sz/2,cy+sz/2);
      ctx.rotate(Math.PI/4);
      const r=Math.min(3*unit,sz/2);
      ctx.fillStyle='#221732';ctx.fillRect(-r-1,-r-1,2*r+2,2*r+2);
      ctx.fillStyle=m.color;ctx.fillRect(-r,-r,2*r,2*r);
      ctx.fillStyle='#fffbe9';ctx.fillRect(-unit,-unit,2*unit,2*unit);
      ctx.restore();
    } else {
      ctx.fillStyle='#16162c';ctx.fillRect(cx-1,cy-1,sz+2,sz+2);
      ctx.fillStyle=m.color;ctx.fillRect(cx,cy,sz,sz);
      if(sz>=3) {
        ctx.fillStyle='#fffbe9';
        ctx.fillRect(cx,cy,unit,unit);
      }
    }
    if(m.outline) {
      ctx.strokeStyle=m.outline;ctx.lineWidth=unit;
      ctx.strokeRect(cx-1.5,cy-1.5,sz+3,sz+3);
    }
  }
  if (!inside(d.playerX,d.playerY))return;
  const x=mx+clamp(px(d.playerX)-mx,7*unit),y=my+clamp(py(d.playerY)-my,7*unit);
  if(d.markers.some(m=>(m.color===COLOR.sideQuest||m.outline===COLOR.sideQuest)
    && Math.hypot(px(m.x)-x,py(m.y)-y)<6*unit)){
    ctx.strokeStyle=COLOR.sideQuest;ctx.lineWidth=1.5*unit;
    ctx.strokeRect(x-6*unit,y-6*unit,12*unit,12*unit);
  }
  if(d.heading!==undefined)pointer(ctx,x,y,d.heading,5.2*unit,'#00d9ff');
  else {
    ctx.fillStyle='#10162e';ctx.fillRect(x-3,y-3,7,7);
    ctx.fillStyle=COLOR.cyan;ctx.fillRect(x-2,y-2,5,5);
  }
}
