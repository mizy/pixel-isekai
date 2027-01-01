import {crescent} from '../../../src/animation/index.ts';
// Coordinates are in the same ground plane as the sparring hit tests.
import { target } from '../../art/one-hand/feedback.js';
const clamp=x=>Math.min(1,Math.max(0,x));
const tau=2*Math.PI;
export const flank=lane=>({forward:lane*19,side:lane*38});
export function rangedGroup(c,part,age,skin,hit,clock){
  for(const lane of [-1,0,1]){
    const {side,forward}=flank(lane);
    c.save();c.translate(forward,side);
    target(c,part,!lane||part.clip.radius?age:-1,true,skin,hit,clock);
    c.restore();
  }
}
function streak(c,x,y,u,v,width,color){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function disc(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
}
function ring(c,r,u,color){
  c.save();c.globalAlpha*=1-u;
  c.lineWidth=3*(1-u)+.6;c.strokeStyle=color;
  c.beginPath();c.ellipse(0,0,r*Math.sqrt(u),r*.55*Math.sqrt(u),0,0,tau);c.stroke();
  c.restore();
}
export function volley(c,clip,start,age,a,unit,fx){
  const u=age/clip.flight;
  if(u<0)return;
  const dx=Math.cos(a),dy=Math.sin(a),r=clip.radius;
  const x=(clip.range??clip.reach)*dx,y=(clip.range??clip.reach)*dy;
  const count=clip.heavy?13+Math.round(12*clip.power):11;
  c.save();c.scale(unit,unit);
  if(fx){
    c.save();c.translate(x,y);
    ring(c,r,clamp((u-1)*1.3),clip.color);
    c.restore();
  }
  for(let i=0;i<count;i++){
    const theta=i*2.4,spread=r*Math.sqrt(i/count);
    const tx=x+spread*Math.cos(theta),ty=y+spread*Math.sin(theta)*.62;
    const f=(u-(i%5)*.032);
    if(f<0||f>1.6)continue;
    const sx=start.x/unit,sy=start.y/unit;
    const h=56+10*(i%4);
    // One continuous ballistic fan, with the leading shaft arriving on the hit clock.
    const at=p=>[sx+(tx-sx)*p,sy+(ty-29-sy)*p-4*h*p*(1-p)];
    const v=Math.min(1,f),[px,py]=at(v),[bx,by]=at(v-.02);
    const angle=Math.atan2(py-by,px-bx);
    c.save();c.globalAlpha=1-clamp((f-1)*1.75);
    if(fx){
      const [tailX,tailY]=at(Math.max(0,v-.16));
      streak(c,tailX,tailY,px,py,3,clip.color+'72');
    }
    c.translate(px,py);c.rotate(angle);
    streak(c,-23,0,0,0,1.5,'#fff4c5');
    for(const sign of [-1,1])streak(c,-6,sign*3,0,0,2,clip.color);
    c.restore();
  }
  c.restore();
}

export function fireball(c,clip,age,a,origin,fx){
  if(clip.stage===1&&!clip.twin){
    for(const side of [-1,1]){
      const delay=side===1?.055:0;
      if(age>=delay)fireball(c,{...clip,twin:side,flight:clip.flight-delay},age-delay,a,origin,fx);
    }
    return;
  }
  const u=age/clip.flight,dist=clip.range??clip.reach;
  const spread=(clip.twin??0)*Math.sin(Math.min(u,1)*Math.PI*2)*17;
  const x=dist*Math.cos(a)-Math.sin(a)*spread,y=dist*Math.sin(a)-36+Math.cos(a)*spread;
  const r=clip.radius?17+9*(clip.power??0):6+clip.stage*3;
  c.save();
  if(u<1){
    if(fx&&clip.radius){
      // Flame tongues peel away from the curved flight path, tapering back to the staff.
      const px=origin.x+(x-origin.x)*u,py=origin.y+(y-origin.y)*u-4*r*u*(1-u);
      c.save();c.translate(px,py);
      c.rotate(Math.atan2(y-origin.y-4*r*(1-2*u),x-origin.x));
      for(let i=0;i<19;i++){
        const v=i/9-1,flutter=Math.sin(i*17+u*17);
        const len=Math.min(112*u,r*(3.1-1.7*Math.abs(v)+.6*flutter));
        c.globalAlpha=.7;
        c.fillStyle=i%3?'#ff5823':'#ffb72d';
        c.beginPath();c.moveTo(0,r*(v-.26));
        c.lineTo(-len*.53,r*(v+.22*flutter));
        c.lineTo(-len,r*(v+.43*flutter));
        c.lineTo(-len*.36,r*(v+.33+.23*flutter));
        c.lineTo(0,r*(v+.29));c.fill();
      }
      c.restore();
    }
    for(let i=fx?9:0;i>=0;i--){
      const f=u-i*.029;
      if(f<0)continue;
      const px=origin.x+(x-origin.x)*f,py=origin.y+(y-origin.y)*f-4*r*f*(1-f);
      c.globalAlpha=(1-i/10)*.85;
      disc(c,px,py,r*(1-i*.085),'#ff5324');
      if(!i&&fx)for(let j=0;j<13;j++){
        const b=j*2.4+u*6;
        disc(c,px+Math.cos(b)*r*.78,py+Math.sin(b)*r*.78,r*(.22+.11*Math.sin(j+u*12)),'#ff9527');
      }
      disc(c,px,py,r*.72*(1-i*.09),'#ffbf36');
      if(!i)disc(c,px,py,r*.5,'#fffadd');
    }
  }else{
    const p=clamp((age-clip.flight)/(clip.radius?.37:.15));
    const size=clip.radius||18;
    c.translate(x,y+36);
    ring(c,size,p,'#ffce64');
    c.translate(0,-30);
    c.globalAlpha=(1-p)**2;
    disc(c,0,0,size*(.28+.7*Math.sqrt(p)),'#ff5a28');
    disc(c,0,0,size*(.19+.45*Math.sqrt(p)),'#fff4af');
    if(fx&&clip.radius)for(let i=0;i<17;i++){
      const b=i*2.4+.55*p,d=size*Math.sqrt(p)*(.62+i%4*.1);
      const px=Math.cos(b)*d,py=Math.sin(b)*d*.68-23*p;
      c.globalAlpha=(1-p)**1.45;
      disc(c,px,py,size*(.24-.1*p),'#ff5625');
      disc(c,px,py+3,size*(.18-.13*p),'#ffb52a');
      disc(c,px,py+4,size*(.11-.1*p),'#fffbc7');
    }
    if(fx)for(let i=0;i<26;i++){
      const b=i*2.4,d=size*Math.sqrt(p)*(.63+i%5*.12);
      const px=Math.cos(b)*d,py=Math.sin(b)*d*.72-28*p;
      streak(c,px*.66,py*.66,px,py,1+i%4,i%2?'#ff9e26':'#fff39f');
    }
  }
  c.restore();
}

export function shock(c,clip,t,angle,scale,root){
  if(!clip.kind||clip.breaker||clip.flight||!clip.last)return;
  const age=t*(clip.dur+clip.trait.hold)-clip.hitAt;
  const p=age/(clip.heavy?.34:.25);
  if(p<0||p>1)return;
  c.save();c.translate(root.x,root.y);c.scale(scale,scale);c.translate(0,-33);c.rotate(angle);
  const r=clip.reach*(.88+.21*(clip.power??0));
  c.globalCompositeOperation='lighter';
  c.globalAlpha=(1-p)**1.4;
  const k=Math.sqrt(p);
  if(clip.wave){
    crescent(c,{x:0,y:0},0,clip.reach,p,clip.color);
    for(let i=0;i<13;i++){
      const x=r*(.2+.7*k)+Math.sin(i*5)*20,y=31-4*(11+i%5*6)*p*(1-p);
      streak(c,x,y,x-3,y+3,2,'#ffc988');
    }
  }else if(clip.kind==='polearm'&&clip.effect==='arc'){
    c.translate(12,0);
    for(let j=0;j<3;j++){
      c.lineWidth=5-j*1.6;c.strokeStyle=j===1?'#fff7c5':clip.color;
      c.beginPath();c.ellipse(0,0,r*(.5+.5*k)-j*5,21+j*3,-.18,-2+k+j*.45,2+k+j*.45);c.stroke();
    }
  }else{
    c.translate(r*.8,0);
    const tilt=clip.kind==='sword'?[-.78,.78]:clip.kind==='fist'?[-1.27]:clip.effect==='thrust'?[0]:[1.13];
    for(const b of tilt){
      c.save();c.rotate(b);
      for(let j=-2;j<=2;j++){
        const d=(clip.heavy?76:52)-Math.abs(j)*12;
        streak(c,-d*(1-k),j*3,d*k,j*5,j?2:5,j?clip.color:'#fff5ce');
      }
      c.restore();
    }
    c.rotate(-angle);c.translate(0,33);ring(c,r*.8,k,clip.color);
  }
  c.restore();
}
