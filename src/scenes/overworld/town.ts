import { townWeather } from '../../data';

export function paintCat(c: CanvasRenderingContext2D,x:number,y:number,t:number) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  c.fillStyle='#362242';
  c.fillRect(-6,-5,12,6);
  c.fillStyle='#ffa956';
  c.fillRect(-5,-5,10,5);
  c.fillRect(0,-8,7,6);
  c.fillRect(0,-10,2,3);
  c.fillRect(5,-10,2,3);
  c.fillRect(-7,-6,3,3);
  c.fillRect(-8,-8+Math.round(Math.sin(t*5)),2,4);
  c.fillStyle='#362242';
  for(const i of [1,5]) c.fillRect(i,-6,1,2);
  c.restore();
}

export function street(c:CanvasRenderingContext2D,cx:number,cy:number,h:number,t:number,w:number,height:number) {
  const {rain,open}=townWeather(h);
  if(rain) {
    c.fillStyle='#27396733';
    c.fillRect(0,0,w,height);
    c.fillStyle='#bbebff88';
    for(let i=0;i<120;i++){
      const y=(i*79+t*170)%height;
      c.fillRect(Math.floor((i*67+w-y/5)%w),Math.floor(y),1,5);
    }
  }
  const x=160*16+8-cx,y=163*16+8-cy;
  if(x < -150 || x>w+150 || y < -130 || y>height+130) return;
  paintCat(c,x+(rain?60:Math.cos(t)*32),y+26,t);
  if(!open||rain)return;
  for(const i of [0,1]){
    const phase=t*1.6-i*0.88;
    c.save();
    c.translate(Math.round(x+Math.cos(phase)*38),Math.round(y+46+Math.sin(phase)*10));
    const stride=Math.round(Math.sin(phase*9)*2);
    c.fillStyle='#392343';
    c.fillRect(-3,-4,2,4+stride);
    c.fillRect(1,-4,2,4-stride);
    c.fillStyle=i?'#fa7784':'#78dacf';
    c.fillRect(-4,-10,8,7);
    c.fillStyle='#ffcb96';
    c.fillRect(-4,-16,8,7);
    c.fillStyle='#482746';
    c.fillRect(-5,-18,10,4);
    c.fillRect(-3,-13,1,2);
    c.fillRect(2,-13,1,2);
    c.restore();
  }
}
