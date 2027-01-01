const tau=Math.PI*2;
const unit=t=>Math.max(0,Math.min(1,t));
function circle(c,r,color){
  c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,tau);c.fill();
}
function globe(c,r,t,fx){
  if(fx){
    const g=c.createRadialGradient(0,0,r*.35,0,0,r*1.85);
    g.addColorStop(0,'#f7ffff');g.addColorStop(.52,'#80cbff98');g.addColorStop(1,'#695cff00');
    circle(c,r*1.85,g);
  }
  circle(c,r,'#857aff');circle(c,r*.94,'#96eaff');circle(c,r*.81,'#e7feff');
  circle(c,r*.58,'#ffffff');
  if(!fx)return;
  c.lineWidth=1.5;
  for(let i=0;i<3;i++){
    c.save();c.rotate(i*2.09+t*(i===1?-2:1));
    c.strokeStyle=i===1?'#a1beff':'#ffffff';
    c.beginPath();c.ellipse(0,0,r*1.36,r*(.44+.16*Math.sin(t*7+i)),0,t*6,t*6+5);c.stroke();
    c.restore();
  }
}
export function lightOrb(c,clip,age,a,start,fx){
  const distance=clip.range??clip.reach;
  const x=Math.cos(a)*distance,y=Math.sin(a)*distance;
  const u=unit(age/clip.flight),time=clip.clock??((clip.chargeTime??0)+clip.hitAt+age);
  c.save();
  if(clip.sky){
    const r=(16+19*clip.power)*(1+.04*Math.sin(10*time));
    c.translate(x,y);
    if(fx){
      c.save();c.scale(1,.54);
      c.rotate(time*1.7);c.lineWidth=2;c.strokeStyle='#b4eaff';
      const area=clip.radius*(clip.charging?.45+.55*clip.power:1);
      c.globalAlpha=clip.charging?.7:1-unit((age-clip.flight)/.32);
      for(let i=0;i<8;i++){
        const b=i*tau/8;
        c.beginPath();c.arc(0,0,area,b,b+.64);c.stroke();
        c.beginPath();c.moveTo(area*Math.cos(b),area*Math.sin(b));
        c.lineTo((area-9)*Math.cos(b),(area-9)*Math.sin(b));c.stroke();
      }
      c.restore();
    }
    if(u<1){
      // Rise into the framing change before the vertical drop, even on a short hold.
      const lift=unit((time-.22)/.24);
      const height=(43+69*lift*(2-lift))*(1-u**3)+r+4;
      c.translate(0,-height);
      if(fx)for(let i=0;i<18;i++){
        const f=(time*1.6+i*.618)%1,b=i*2.4+time;
        const d=r+(1-f)*33;
        const px=Math.cos(b)*d,py=Math.sin(b)*d;
        c.globalAlpha=Math.sin(f*Math.PI);
        c.fillStyle='#ccecff';
        c.fillRect(px,py,1.8,clip.charging?2.6:-5-83*u**3);
      }
      c.globalAlpha=1;
      globe(c,r,time,fx);
      c.restore();return;
    }
  }else if(u<1){
    for(const side of clip.stage===1?[-1,1]:[0]){
      c.save();
      const r=clip.last?15:7;
      for(let i=fx?7:0;i>=0;i--){
        const f=Math.max(0,u-i*.023),s=side*19*Math.sin(f*Math.PI);
        const px=start.x+(x-start.x)*f-Math.sin(a)*s;
        const py=start.y+(y-34-start.y)*f+Math.cos(a)*s-24*f*(1-f);
        c.save();c.translate(px,py);c.globalAlpha=1-i*.13;
        if(i)circle(c,r*(1-i*.11),'#8fd9ffaa');else globe(c,r,age,fx);
        c.restore();
      }
      c.restore();
    }
    c.restore();return;
  }else c.translate(x,y);
  const p=unit((age-clip.flight)/(clip.radius?.42:.18));
  const d=(clip.radius||18)*Math.sqrt(p);
  c.globalAlpha=(1-p)**1.4;
  c.strokeStyle='#c9f9ff';c.lineWidth=2+7*(1-p);
  c.beginPath();c.ellipse(0,0,d,d*.56,0,0,tau);c.stroke();
  c.translate(0,-26);c.globalCompositeOperation='lighter';
  circle(c,d*.58+8,'#97dfff');circle(c,d*.35+6,'#fff');
  if(fx)for(let i=0;i<24;i++){
    const b=i*2.4,dx=Math.cos(b)*d,dy=Math.sin(b)*d*.56-(i%4)*d*.29;
    c.lineWidth=1+i%3;
    c.beginPath();c.moveTo(dx*.5,dy*.5);c.lineTo(dx,dy);c.stroke();
  }
  c.restore();
}
