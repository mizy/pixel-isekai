type Point=Readonly<{x:number;y:number}>;
type Pen=CanvasRenderingContext2D;
const tau=2*Math.PI;
const unit=(x:number)=>Math.min(1,Math.max(0,x));
function stroke(c:Pen,x:number,y:number,u:number,v:number,w:number,color:string){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
// Time advances even when power is capped. The renderer has no hit or input state.
export function chargeLight(c:Pen,at:Point,scale:number,power:number,color:string,time:number,kind:string,angle=0){
  const p=unit(power),wand=kind==='wand',bow=kind==='bow',beat=Math.sin(time*8);
  const radius=(wand?11:bow?5:4)*(.35+.65*p)*(1+.11*beat);
  c.save();c.translate(at.x,at.y);c.scale(scale,scale);
  c.globalCompositeOperation='lighter';
  const glow=c.createRadialGradient(0,0,0,0,0,radius*3.1);
  glow.addColorStop(0,'#fff6c7');glow.addColorStop(.3,color);glow.addColorStop(1,'transparent');
  c.globalAlpha=.4+.24*p;c.fillStyle=glow;c.fillRect(-4*radius,-4*radius,8*radius,8*radius);
  c.rotate(angle);
  for(let i=0;i<16;i++){
    const u=(time*(.86+i%4*.17)+i*.618)%1;
    const a=i*2.4+time*(wand?1.7:3.3)+u*(bow?.4:1.1);
    const r=radius+(1-u)**2*(17+p*14);
    const x=bow?-r:Math.cos(a)*r,y=Math.sin(a)*r*(wand?1:.72);
    c.globalAlpha=Math.sin(Math.PI*u)*(.45+.55*p);
    stroke(c,x,y,x*(1+.21*u),y*1.23,1+i%3*.45,i%4?color:'#fffbe1');
  }
  for(let i=0;i<2;i++){
    c.save();
    if(bow){c.translate(-((time*33+i*15)%30),0);c.scale(.35,1)}
    else c.rotate((i?-1:1)*time*(wand?1.9:4.5));
    c.globalAlpha=.5+.18*beat;
    c.lineWidth=i?1:1.6;c.strokeStyle=i?color:'#fff4cc';
    const r=radius+(i?8:4);
    for(let j=0;j<3;j++){
      c.beginPath();c.arc(0,0,r,j*tau/3,j*tau/3+(wand?1.91:1.24));c.stroke();
      if(wand)stroke(c,r*Math.cos(j*tau/3),r*Math.sin(j*tau/3),r*Math.cos((j+1)*tau/3),r*Math.sin((j+1)*tau/3),.8,color);
    }
    c.restore();
  }
  c.globalAlpha=.9;c.fillStyle='#fff9ce';c.beginPath();c.arc(0,0,radius*.68,0,tau);c.fill();
  c.restore();
}

export function crescent(c:Pen,at:Point,angle:number,reach:number,phase:number,color:string){
  if(phase<0||phase>=1)return;
  c.save();c.translate(at.x,at.y);c.rotate(angle);
  c.globalCompositeOperation='lighter';
  const u=1-(1-phase)**2;
  for(let j=0;j<3;j++){
    const x=reach*(.18+.82*u)-j*reach*.09;
    const h=reach*(.23+.37*u);
    c.globalAlpha=(1-phase**2)*(1-j*.31);
    c.fillStyle=j===0?'#fff6ca':color;
    c.beginPath();c.moveTo(x-.42*reach,-h);
    c.quadraticCurveTo(x+.42*reach,0,x-.42*reach,h);
    c.quadraticCurveTo(x+(.28-.09*j)*reach,0,x-.42*reach,-h);c.fill();
  }
  for(let i=0;i<15;i++){
    const x=reach*(.23+u*(.25+i%5*.12)),y=Math.sin(i*17)*reach*.48*u;
    stroke(c,x,y,x-reach*.14,y*.86,reach*.017,color);
  }
  c.restore();
}

export type AirAim=Readonly<{x:number;y:number;radius:number;start:number}>;
export function airLight(c:Pen,hand:Point,feet:Point,jump:number,angle:number,target:AirAim,archer:boolean,color:string){
  const t=unit((jump-target.start)/Math.max(.001,1-target.start));
  const r=target.radius;
  c.save();c.globalCompositeOperation='lighter';
  if(archer){
    if(t<=.48||t>=.87){c.restore();return}
    const u=unit((t-.48)/.39);
    for(let j=-2;j<=2;j++){
      const x=target.x-j*.46*r*Math.sin(angle),y=target.y+j*.46*r*Math.cos(angle);
      const dx=x-hand.x,dy=y-hand.y;
      const arc=r*(.58+.09*Math.abs(j));
      const px=hand.x+dx*u,py=hand.y+dy*u-4*arc*u*(1-u);
      c.save();c.translate(px,py);c.rotate(Math.atan2(dy-4*arc*(1-2*u),dx));
      const len=Math.min(Math.hypot(dx,dy)*u,r*.92);
      const fade=unit((1-u)*4);
      if(len>0){
        c.globalAlpha=.45*fade;c.fillStyle=color;
        c.beginPath();c.moveTo(-len,0);c.lineTo(0,-r*.023);c.lineTo(0,r*.023);c.fill();
      }
      c.globalCompositeOperation='source-over';c.globalAlpha=fade;
      stroke(c,-r*.39,0,-r*.055,0,r*.017,'#fffbe3');
      c.fillStyle=color;c.beginPath();c.moveTo(0,0);c.lineTo(-r*.11,r*.045);
      c.lineTo(-r*.077,0);c.lineTo(-r*.11,-r*.045);c.fill();
      for(const side of [-1,1])stroke(c,-r*.42,r*.03*side,-r*.34,0,r*.021,color);
      c.restore();
    }
  }else{
    const drive=unit((jump-.5)/.42);
    c.globalAlpha=Math.sin(Math.PI*drive)*unit(t*10);
    for(let i=-2;i<=2;i++){
      const x=hand.x+i*r*.076;
      stroke(c,x,hand.y,x-Math.cos(angle)*r*.5,hand.y-r*(.92-.14*Math.abs(i)),r*(i?.045:.09),i?color:'#fff5d0');
    }
    if(jump>.65)crescent(c,{x:feet.x,y:hand.y},angle,r*.94,(jump-.65)/.36,color);
  }
  c.restore();
}
