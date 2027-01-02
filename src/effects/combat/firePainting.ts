import { bloom } from '../magic/radiance';

type Canvas = CanvasRenderingContext2D;
const noise=(i:number)=>((i*73+19)%113)/113;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const spread=(u:number)=>1-(1-clamp(u))**3;

// Stepped contours keep the tongues readable at world scale.
function puff(c:Canvas,x:number,y:number,r:number,color:string){
  if(r<.5)return;
  c.fillStyle=color;
  const a=Math.round(r),b=Math.ceil(a*.6);
  x=Math.round(x);y=Math.round(y);
  c.fillRect(x-a,y-b,a*2,b*2);
  c.fillRect(x-b,y-a,b*2,a*2);
}

export function paintFlame(c:Canvas,t:number,angle:number,impact:boolean,low:boolean){
  const alpha=c.globalAlpha;
  const life=impact?.56:.17,u=t/life;
  const dx=Math.cos(angle);
  const flash=1-clamp(t/.115);
  if(impact){
    // Warm smoke separates from the core, rises and breaks apart.
    for(let i=0;i<(low?3:8);i++){
      const k=clamp((t-.063-noise(i)*.076)/.4);
      if(!k||k>=1)continue;
      const a=i*2.4,d=9+spread(k)*(7+noise(i+2)*9);
      const x=Math.cos(a)*d+6*k*dx,y=Math.sin(a)*d*.63-21*k;
      c.globalAlpha=alpha*.67*Math.sin(Math.PI*k);
      puff(c,x,y,4+6*k,'#54283a');
      puff(c,x-1,y+2,5*(1-k),'#dc5434');
    }
    const ring=spread(t/.2);
    if(ring<1){
      c.lineWidth=1+3*(1-ring);
      c.globalAlpha=alpha*(1-ring)*.97;
      c.strokeStyle='#ffdf74';
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4+ring*.22;
        c.beginPath();c.arc(0,0,5+27*ring,a,a+.96);c.stroke();
      }
    }
  }
  const heat=1-clamp(t/(impact?.3:.14));
  bloom(c,0,0,impact?43:19,'#ff6013',heat*.94);
  for(let i=0;i<(impact?(low?7:13):5);i++){
    const k=clamp((t-noise(i)*.04)/((impact?.21:.09)*(1+noise(i+5)*.44)));
    if(k>=1)continue;
    const a=angle+(impact?i*2.4:(i-2)*.32);
    const d=(impact?22:13)*(.55+noise(i+3)*.54)*spread(k);
    const x=Math.cos(a)*d+dx*k*3,y=Math.sin(a)*d-(impact?15:3)*k*k;
    const r=(impact?10:5)*(1-k)*(.7+noise(i+1)*.7);
    c.globalAlpha=alpha*(1-k*k);
    puff(c,x,y,r+1,'#cc321a');
    puff(c,x*.9,y*.93,r,'#ff7620');
    puff(c,x*.82,y*.84,r*.68,'#ffcf38');
    puff(c,x*.73,y*.72,r*.4,'#fff7b9');
  }
  c.globalAlpha=alpha*flash;
  const core=(impact?13:6)*flash;
  puff(c,0,0,core,'#ffffde');
  c.fillStyle='#fffed6';
  c.fillRect(-core*2,-1,core*4,2);c.fillRect(-1,-core*1.6,2,core*3.2);
  // Independently timed sparks with drag and gravity. No gameplay RNG.
  for(let i=0;i<(low?8:impact?34:14);i++){
    const k=(u-noise(i)*.12)/(.42+noise(i+7)*.46);
    if(k<0||k>=1)continue;
    const a=angle+(impact?i*2.4:(noise(i)-.5)*2.8);
    const speed=(impact?43:21)*(.43+.57*noise(i+2));
    const vx=Math.cos(a)*speed,vy=Math.sin(a)*speed-(impact?8:3);
    const travel=k*(2-k),g=impact?24:5;
    const x=vx*travel,y=vy*travel+g*k*k;
    c.globalAlpha=alpha*(1-k*k);
    c.strokeStyle=i%3?'#ff9528':'#ffe580';c.lineWidth=i%4?1:2;
    c.beginPath();c.moveTo(x,y);c.lineTo(x-vx*.19*(1-k),y-(vy*(1-k)+g*k)*.19);c.stroke();
    c.fillStyle='#fffbc1';c.fillRect(Math.round(x),Math.round(y),1,1);
  }
}
