import { clothingCuts, clothingLook, isWeaponId } from '../../data';
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { drawHdPortrait,portraitHdImage } from '../../assets';
import { journal as j, slot } from '../inventory/journal';
import type { Paint } from '../inventory/paint';
import { type InventoryView, type Rect } from '../inventory/view';

export function socket(p:Paint,r:Rect,on:boolean,accent?:string){
  const [x,y,w,h]=r;
  slot(p,r,on,on?j.selected:accent?j.paper:j.shade);
  if(accent)p.fill(x+9,y+h-3,w-18,1,accent);
}

export function portrait(c:CanvasRenderingContext2D,a:Assets,p:Paint,actor:number,x:number,y:number,size:number){
  c.save();
  c.beginPath();c.arc(x,y,size/2+3,0,Math.PI*2);
  c.fillStyle='#86592f';c.fill();
  c.beginPath();c.arc(x,y,size/2+2,0,Math.PI*2);
  c.fillStyle=j.foil;c.fill();
  c.beginPath();c.arc(x,y,size/2,0,Math.PI*2);c.clip();
  const hd=actor<2?portraitHdImage(a,actor===0?16:0):null;
  if(hd)drawHdPortrait(c,hd,x-size/2,y-size/2,size);
  else {
    p.fill(x-size/2,y-size/2,size,size,j.header);
    drawActor(c,actor,x,y+size*.38,{sheets:a.actors,dir:'down',time:0,phase:0,stride:0,moving:false},size/36);
  }
  c.restore();
}

// Use the live actor's idle animation. Browsing a candidate never changes the outfit.
export function drawTraveler(c:CanvasRenderingContext2D,a:Assets,v:InventoryView,time:number,margin:number){
  if(!v.hero)return;
  const x=425+Math.min(38,margin*.65);
  c.save();
  const glow=c.createRadialGradient(x,117,1,x,117,58);
  glow.addColorStop(0,'#7ab5a851');
  glow.addColorStop(1,'#48846a00');
  c.fillStyle=glow;
  c.fillRect(x-58,59,116,116);
  const weapon = v.current?.id;
  drawActor(c,v.hero.actor,x,164,{
    sheets:a.actors,dir:'down',time,phase:0,stride:0,moving:false,clothing:clothingLook(v.kit?.bag),
      wardrobe:clothingCuts(v.kit?.bag),
    offhand: v.offhand,
    weapon: weapon && !v.sheathed && isWeaponId(weapon) ? weapon : undefined,
  },v.offhand && !v.sheathed ? 3.2 : 3.6);
  c.restore();
}
