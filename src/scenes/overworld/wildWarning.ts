import { wildZone, WILD, type WildKind, type Monster } from '../../data';
import { drawText } from '../../ui';

const prompt = Object.freeze({
  thread_soldier:'盾推 · 绕背',chroma_leech:'吸血 · 横移',broken_mask:'三裂 · 穿隙',
  ink_moth:'墨粉 · 留正面',brush_imp:'横扫 · 贴近',hourglass:'沙环 · 留中心',
  paper_crane:'翼扫 · 出圈',ruin_acolyte:'双石 · 走中缝',
  cave_scorpion:'尾刺 · 贴近',joint_puppet:'回扫 · 去正面',
  lantern_wisp:'光弹 · 侧移',
  thorn_vine:'破土 · 移开',reed_serpent:'直咬 · 侧闪',shell_beetle:'合甲 · 绕背',
  cave_bat:'俯冲 · 移开',bristle_boar:'冲锋 · 侧闪',marsh_crab:'夹击 · 绕背',spore_mushroom:'孢子 · 出圈'});
// The final atlas column lasts six simulation ticks. Keep every thorn and
// displaced clod inside the same locked disk used to resolve damage.
function thornImpact(ctx:CanvasRenderingContext2D,m:Readonly<Monster>,camX:number,camY:number){
  const {x,y,radius}=wildZone('thorn_vine',m);
  const lift=Math.round(3+8*Math.sin(Math.PI*m.attackT/0.12));
  ctx.save();
  ctx.translate(Math.round(x-camX),Math.round(y-camY));
  ctx.beginPath();
  ctx.arc(0,0,radius-1,0,2*Math.PI);
  ctx.clip();
  ctx.fillStyle='#452524';
  ctx.fillRect(-10,1,20,3);
  ctx.fillRect(-5,4,12,2);
  for(const i of [-1,0,1]){
    const base=i*6, tip=base+i*3, top=2-lift+Math.abs(i)*3;
    ctx.beginPath();
    ctx.moveTo(base-3,3);
    ctx.lineTo(tip,top);
    ctx.lineTo(base+3,3);
    ctx.closePath();
    ctx.fillStyle='#d86628';
    ctx.fill();
    ctx.lineWidth=1;
    ctx.strokeStyle='#ffdb80';
    ctx.stroke();
    ctx.fillStyle='#ffe9ad';
    ctx.fillRect(tip-1,top-1,2,2);
  }
  ctx.fillStyle='#efac63';
  ctx.fillRect(-6,-lift+1,2,2);
  ctx.fillRect(5,-lift+3,2,2);
  ctx.restore();
}

export function wildWarning(ctx:CanvasRenderingContext2D,kind:WildKind,m:Readonly<Monster>,camX:number,camY:number,
  solid?:(x:number,y:number)=>boolean){
  if(m.dead)return;
  if(!m.castT && m.attackT<=0.1){
    if(kind==='thorn_vine' && m.attackT>0)thornImpact(ctx,m,camX,camY);
    // Leave the last 0.6s for input and the swing. Respawn protection also starts at 0.6s.
    if(!m.attackT && m.attackCd>0.6){
      const crash=kind==='bristle_boar' && m.attackCd>WILD.bristle_boar.rest;
      drawText(ctx,crash?'撞晕 · 反击':'反击',m.x-camX,m.y-camY+(kind==='ruin_acolyte'?22:5),9,'#90ffcb','center',800);
    }
    return;
  }
  const zone=wildZone(kind,m);
  const {radius:r}=zone;
  const x=zone.x-camX,y=zone.y-camY;
  const remaining=m.castT>0?m.castT+0.3:m.attackT-0.1;
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();
  if(zone.shape==='aim'){
    const volley=zone.origins.length>1;
    ctx.setLineDash([3,3]);
    for(const o of zone.origins){
      const dx=Math.cos(o.angle),dy=Math.sin(o.angle);
      const ox=o.x-zone.x,oy=o.y-zone.y;
      let length=zone.length;
      if(volley&&solid){
        for(let i=0;i<=zone.length;i++){
          if(solid(o.x+dx*i,o.y+dy*i)){length=i;break;}
        }
      }
      ctx.moveTo(ox,oy);
      ctx.lineTo(ox+length*dx,oy+length*dy);
    }
    if(volley){
      ctx.strokeStyle='#292530';
      ctx.lineWidth=2.5;
      ctx.stroke();
    }
    ctx.strokeStyle='#ffe390';
    ctx.lineWidth=1;
    ctx.stroke();
    ctx.restore();
    const down=volley && Math.sin(zone.angle)>0.25;
    drawText(ctx,prompt[kind],x,volley?y+(down?-49:32):y+14,9,'#fff3ce','center',700);
    return;
  }
  if(zone.shape==='ring'){
    ctx.arc(0,0,r,0,2*Math.PI);
    ctx.moveTo(zone.inner,0);
    ctx.arc(0,0,zone.inner,0,2*Math.PI,true);
  }else if(zone.shape==='wings'){
    for(const c of zone.centers){
      const ox=c.x-zone.x,oy=c.y-zone.y;
      ctx.moveTo(ox+r,oy);
      ctx.arc(ox,oy,r,0,2*Math.PI);
    }
  }else if(zone.shape==='crossbar'){
    ctx.rotate(zone.angle);
    ctx.rect(zone.near,-zone.span,zone.far-zone.near,2*zone.span);
  }else if(zone.shape==='lane'){
    ctx.rotate(zone.angle);
    ctx.rect(0,-r,zone.length,2*r);
  }else if(zone.shape==='fan'){
    ctx.moveTo(0,0);
    ctx.arc(0,0,r,zone.angle-zone.half,zone.angle+zone.half);
    ctx.closePath();
  }else ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fillStyle='rgba(237,60,25,'+(0.45-0.3*remaining/(WILD[kind].windup+0.3))+')';
  if(kind==='cave_scorpion'||kind==='joint_puppet'){
    ctx.strokeStyle='#301e2d';
    ctx.lineWidth=2.5;
    ctx.stroke();
  }
  ctx.strokeStyle='#ffdc82';
  ctx.lineWidth=1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const lane=zone.shape==='lane';
  const extent=zone.shape==='wings'?zone.extent:zone.shape==='crossbar'?Math.hypot(zone.span,zone.far):r;
  const cue=kind==='shell_beetle' && !m.castT?'开甲 · 避砸':prompt[kind];
  drawText(ctx,cue,lane?(x+m.targetX-camX)/2:x,
    (lane?Math.max(y,m.targetY-camY):y)+extent+3,9,'#fff3ce','center',700);
}
