import { paintFlame } from './firePainting';
import { bloom } from '../magic/radiance';

type C = CanvasRenderingContext2D;
type Sample = Readonly<{boundary?:readonly number[];kind:string;x:number;y:number;radius:number;angle:number;t:number;maxT:number}>;
const tau=Math.PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(u:number)=>1-(1-clamp(u))**3;
const noise=(i:number)=>((i*71+43)%101)/101;

function poly(c:C,color:string,...xy:number[]){
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<xy.length;i+=2)c.lineTo(Math.round(xy[i]),Math.round(xy[i+1]));
  c.closePath();c.fill();
}
function glint(c:C,x:number,y:number,size:number){
  const a=Math.ceil(size);
  c.fillStyle='#fffef0';
  c.fillRect(Math.round(x)-a,Math.round(y),2*a+1,1);
  c.fillRect(Math.round(x),Math.round(y)-a,1,2*a+1);
}

// Crystal tips advance first, then light catches a narrow facet at the shoulder.
function ice(c:C,x:number,y:number,w:number,h:number,lean:number,shine:boolean){
  const tip=x+lean,top=y-h,shoulder=top+h*.39,l=x-w+lean*.56,r=x+w+lean*.56;
  poly(c,'#1b5297',x-w,y,l,shoulder,tip,top-1,r+1,shoulder,x+w,y);
  poly(c,'#62dfff',x-w,y,l,shoulder,tip,top,x+lean*.4,y-2);
  poly(c,'#338acb',x+lean*.4,y-2,tip,top,r,shoulder,x+w,y);
  poly(c,'#d4ffff',l,shoulder,tip,top,tip-w*.25,shoulder+2,x-w*.65,y-2);
  poly(c,'#a9f5ff',tip,top,r,shoulder,tip,shoulder+1);
  if(shine)glint(c,tip,top,2);
}

function flakes(c:C,t:number,count:number,at:number){
  for(let i=0;i<count;i++){
    const k=noise(i),age=t-.067*noise(i+8),life=.19+.26*k;
    if(age<0||age>life)continue;
    const a=i*2.4,d=at+age*(21+53*k);
    c.save();
    c.globalAlpha*=clamp((life-age)*10);
    c.translate(Math.cos(a)*d,Math.sin(a)*d*.78-age*(41+37*k)+age*age*127);
    c.rotate(a+age*9);
    const h=2+4*noise(i+4);
    poly(c,'#66bfff',-1,0,0,-h,1,1,0,2);
    poly(c,'#edffff',-1,0,0,-h,0,1);
    c.restore();
  }
}

function glacier(c:C,r:number,t:number,low:boolean){
  const u=clamp(t/.73),wave=ease(t/.16),fade=clamp((1-u)*2.8);
  const n=low?11:22;
  if(!low)bloom(c,0,0,r+12,'#178aff',.48*fade);
  c.save();c.globalAlpha*=fade;
  // Irregular open centre. Branches split towards the perimeter.
  for(let i=0;i<n;i++){
    const k=noise(i),a=tau*i/n,dx=Math.cos(a),dy=Math.sin(a);
    c.save();c.rotate(a);
    const d=(r-2)*wave*(.95+.05*k);
    const s=d*(.34+.29*k),m=d*(.55+.16*k),bend=(k-.5)*10;
    poly(c,'#2989d3a8',s,0,m,bend-1,d,-2,d,2,m,bend+1);
    poly(c,'#c1fcff',s,0,m,bend-1,d,0,m,bend+1);
    poly(c,'#7cdfff',m,bend,d*.86,bend+6,m+2,bend);
    const w=Math.PI*d/n;
    poly(c,'#73deffc2',d-3-k*5,0,d-2,-w,d,-w*.3,d+1,w,d-4,w*.7);
    poly(c,'#f2ffff',d-2,-w,d+1,-w*.3,d+1,w,d-1,0);
    c.restore();
    const age=t-.025-.11*noise(i+6);
    if(age<=0)continue;
    const height=(6+17*k)*Math.min(1,r/39)*ease(age/.115)*(1-ease((age-.25-k*.08)/.28));
    if(height<1)continue;
    const x=dx*(r-4),y=dy*(r-4);
    ice(c,x,y,1.6+2*k,height,dx*height*.46,!low&&age>.06&&age<.14&&i%3===0);
    if(!low && i%3===0)ice(c,x+3,y+1,2,height*.57,dx*height*.44+2,false);
  }
  c.restore();
  if(t<.22)bloom(c,0,-5,r*.79,'#c4ffff',.62*(1-t/.22));
  flakes(c,t-.035,low?9:32,r*.66);
  if(!low)for(let i=0;i<10;i++){
    const a=i*2.4,d=r*(.55+.48*u);
    bloom(c,Math.cos(a)*d,Math.sin(a)*d-8*u,10+u*9,'#97efff',.2*fade);
  }
}

function bind(c:C,t:number,remaining:number,locked:boolean,low:boolean){
  const thaw=.24-remaining;
  if(t<.24)bloom(c,0,-10,23,'#9cfaff',.77*(1-t/.24));
  if(locked&&thaw<0){
    c.save();c.globalAlpha*=.78;
    const n=low?3:5;
    for(let i=0;i<n;i++){
      const a=i*2.4,h=(5+noise(i)*10)*ease((t-.009*i)/.12);
      if(h>1)ice(c,Math.cos(a)*8,Math.sin(a)*3,2.4,h,Math.cos(a)*5,i===2&&t<.2);
    }
    c.restore();
    if(!low&&t>.17)glint(c,-5,-9,1.2+Math.sin(12*t));
  }
  if(!locked||thaw>=0){
    c.save();c.translate(0,-10);
    flakes(c,locked?thaw:t,low?6:16,4);
    c.restore();
  }
}

function grit(c:C,t:number,angle:number,force:number,n:number){
  for(let i=0;i<n;i++){
    const k=noise(i),life=.21+.24*k;
    if(t>=life)continue;
    const a=angle+Math.PI+(i%3===0?i*2.4:(k-.5)*3.6);
    const speed=force*(35+68*noise(i+9));
    const x=Math.cos(a)*speed*t,y=(Math.sin(a)*speed-45)*t+170*t*t;
    c.save();c.translate(x,y);c.rotate(a+t*(7+14*k));
    c.globalAlpha*=clamp((life-t)*11);
    const w=.68+noise(i+4)*2.1;
    poly(c,'#593b45',-w,-w,w,-w*.5,w*.6,w,-w,w*.4);
    poly(c,i%3?'#e8a562':'#ffdd91',-w,-w,w,-w*.5,-w,w*.4);
    c.restore();
  }
}

function earth(c:C,t:number,angle:number,r:number,impact:boolean,low:boolean){
  const force=r/25;
  // Briefly hold the strike silhouette. The world and inputs keep advancing.
  const age=Math.max(0,t-.043);
  const flash=clamp(1-age/.119);
  if(impact && flash>0){
    bloom(c,0,0,r*1.45,'#ff772c',flash*.84);
    c.save();c.rotate(angle);c.globalAlpha*=flash;
    for(let i=0;i<(low?6:12);i++){
      c.rotate(2.4);
      const length=r*(.25+noise(i)*.62)*(1+.38*(1-flash));
      poly(c,'#f27b30',0,-4,length,0,0,4,-4,1);
      poly(c,'#fff9bb',0,-2,length*.82,0,0,2);
    }
    poly(c,'#ffffff',-r*1.15,0,-3,-3,5,-2,r*.88,0,3,3,-4,2);
    c.restore();
  }
  if(!low&&(!impact||age>.012))for(let i=0;i<8;i++){
    const a=i*2.4,d=r*ease(t/.28)*(.4+.45*noise(i));
    const x=Math.cos(a)*d,y=Math.sin(a)*d*.57-15*t;
    c.save();c.globalAlpha*=clamp(1-t/.37)*.46;
    const w=2+ease(t/.28)*(4+noise(i)*5);
    poly(c,'#b78f6b',x-w,y,x-w*.66,y-w*.58,x+w*.42,y-w*.7,x+w,y,x+w*.47,y+w*.47,x-w*.8,y+w*.36);
    c.restore();
  }
  if(!impact||age>.015)grit(c,impact?age:t,angle,force,low?7:impact?24:12);
}

export function paintSkillCue(c:C,a:Sample,left=0,top=0,low=false){
  const t=a.maxT-a.t;
  if(a.t<=0||t<0)return;
  c.save();
  try{
    c.translate(Math.round(a.x-left),Math.round(a.y-top));
    switch(a.kind){
      case 'fireBurst':case 'fireThrow':paintFlame(c,t,a.angle,a.kind==='fireBurst',low);break;
      case 'frostWave':{
        if(a.boundary){
          c.beginPath();
          for(let i=0;i<a.boundary.length;i+=2)c.lineTo(a.boundary[i],a.boundary[i+1]);
          c.closePath();c.clip();
        }
        glacier(c,a.radius,t,low);
        break;
      }
      case 'iceLock':case 'iceChip':bind(c,t,a.t,a.kind==='iceLock',low);break;
      case 'rockHit':case 'rockLift':case 'rockDust':
        earth(c,t,a.angle,a.radius,a.kind==='rockHit',low);break;
      case 'coldCharge':case 'rockCharge':{
        const k=t/a.maxT,iceCast=a.kind==='coldCharge';
        bloom(c,0,-5,18,iceCast?'#47deff':'#ffaa47',k*.55);
        for(let i=0;i<(low?5:12);i++){
          const d=(1-k)*(13+noise(i)*12)+4,b=i*2.4+k;
          const x=Math.cos(b)*d,y=Math.sin(b)*d*.52-7*k;
          if(iceCast)glint(c,x,y,1);
          else poly(c,i%2?'#ffdb95':'#ae7052',x-2,y,x,y-3,x+2,y+1,x-1,y+1);
        }
      }
    }
  }finally{c.restore();}
}
