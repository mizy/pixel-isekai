import { VOLLEY_TAIL } from '../../data';
type Pen=CanvasRenderingContext2D;
const unit=(n:number)=>Math.max(0,Math.min(1,n));
const tau=Math.PI*2;


// Seconds relative to the landing hit. Negative time shows only the incoming storm.
export function arrowRain(c:Pen,x:number,y:number,radius:number,age:number,angle:number,color:string,low=false){
  if(age<-.44||age>=VOLLEY_TAIL||radius<=0)return;
  c.save();c.translate(x,y);c.scale(radius/45,radius/45);
  const reveal=unit((age+.44)*6),fade=unit((VOLLEY_TAIL-age)/.21);
  const lean=.23*Math.cos(angle);
  c.save();c.scale(1,.57);
  c.globalCompositeOperation='lighter';
  const halo=c.createRadialGradient(0,0,2,0,0,45);
  halo.addColorStop(0,'transparent');halo.addColorStop(.82,color);halo.addColorStop(1,'transparent');
  c.globalAlpha=reveal*fade*(.14+.18*unit(1-Math.abs(age)*9));
  c.fillStyle=halo;c.fillRect(-45,-45,90,90);
  c.lineWidth=1.35;
  for(let i=0;i<6;i++){
    const start=i*tau/6+age*1.65;
    c.globalAlpha=.62*reveal*fade;c.strokeStyle=color;
    c.beginPath();c.arc(0,0,45,start,start+.84);c.stroke();
    c.strokeStyle='#fff8cf';c.beginPath();c.arc(0,0,45,start,start+.16);c.stroke();
  }
  c.restore();
  // Each seven-arrow wave has its own footprint. Keep the front row legible after impact.
  for(let i=0;i<(low?9:21);i++){
    const wave=i%3,k=Math.floor(i/3);
    const t=age-wave*.081-k*.007;
    if(t<-.16)continue;
    const a=i*2.39996+angle,d=Math.sqrt((i+.4)/21)*42;
    const dx=Math.cos(a)*d,dy=Math.sin(a)*d*.57;
    const h=(105+8*(i%5))*Math.max(0,1-((t+.16)/.16)**2);
    const alpha=fade*unit((t+.16)*24)*unit((.42-t)*6);
    c.save();c.translate(dx,dy);c.globalAlpha=alpha;
    if(t>=0){
      const p=unit(t/.145);
      c.fillStyle='#11263c';c.beginPath();c.ellipse(0,0,4,1.45,0,0,tau);c.fill();
      if(p<1){
        c.globalCompositeOperation='lighter';c.globalAlpha=alpha*(1-p);
        c.strokeStyle='#ffedac';c.lineWidth=1.6;
        c.beginPath();c.ellipse(0,0,2+10*p,1+4*p,0,0,tau);c.stroke();
        for(let j=-1;j<=1;j++){
          c.fillStyle=j?color:'#fffbe1';
          c.fillRect(j*8*p,-(j?9:16)*Math.sin(p*2.6),1.6,3);
        }
      }
    }
    c.translate(-lean*h,-h);
    c.rotate(lean+(t>=0?.11*Math.sin(t*95)*Math.exp(-t*23):0));
    if(t<0){
      c.globalCompositeOperation='lighter';c.globalAlpha=.72*alpha;
      const trail=c.createLinearGradient(0,-56,0,0);
      trail.addColorStop(0,'transparent');trail.addColorStop(.8,color);trail.addColorStop(1,'#fffede');
      c.fillStyle=trail;c.fillRect(-1.7,-56,3.4,56);
    }
    c.globalCompositeOperation='source-over';c.globalAlpha=alpha;
    c.fillStyle='#473325';c.fillRect(-1.25,-19,2.5,19);
    c.fillStyle=t<.045?'#fffce0':'#f1c586';c.fillRect(-.65,-19,1.3,19);
    c.fillStyle=color;
    for(const sign of [-1,1]){
      c.beginPath();c.moveTo(0,-15);c.lineTo(sign*3,-19);c.lineTo(sign*3,-23);c.lineTo(0,-20);c.fill();
    }
    if(t<0){
      c.fillStyle='#fffad4';c.beginPath();c.moveTo(0,0);c.lineTo(-3,-6);c.lineTo(3,-6);c.fill();
    }
    c.restore();
  }
  c.restore();
}
