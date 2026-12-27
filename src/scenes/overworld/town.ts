import { drawActor } from '../../animation';
import { residentCell,type Assets } from '../../assets';
import { townWeather } from '../../data';

import { paintCat } from '../../ui';
export function street(c:CanvasRenderingContext2D,cx:number,cy:number,h:number,t:number,w:number,height:number,assets:Assets) {
  const {rain,open}=townWeather(h);
  const x=160*16+8-cx,y=163*16+8-cy;
  if(x < -150 || x>w+150 || y < -130 || y>height+130) return;
  paintCat(c,x+(rain?60:Math.cos(t)*32),y+26,t);
  if(!open||rain)return;
  for(const i of [0,1]){
    const phase=t*1.6-i*0.88;
    const cell=residentCell(assets.actors,i?{id:'nico',portrait:21}:{id:'tom',portrait:19});
    drawActor(c,cell,x+Math.cos(phase)*38,y+46+Math.sin(phase)*10,{
      sheets:assets.actors,dir:Math.sin(phase)>0?'left':'right',phase:i,
      time:t,moving:true,stride:t*2,
    },0.57);
  }
}

export function paintRain(c:CanvasRenderingContext2D,t:number,w:number,height:number) {
    c.fillStyle='#27396733';
    c.fillRect(0,0,w,height);
    c.fillStyle='#bbebff88';
    for(let i=0;i<15;i++){
      const y=(i*79+t*170)%height;
      c.fillRect(Math.floor((i*67+w-y/5)%w),Math.floor(y),1,5);
    }
  }
