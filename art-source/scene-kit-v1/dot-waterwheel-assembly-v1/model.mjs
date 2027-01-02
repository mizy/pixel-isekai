// Orthographic projection of a rotating vertical wheel, not a rotating baked
// ellipse. All planes share four actual authored textures. No frame bank.
export const spec=Object.freeze({canvas:64,anchor:[32,58],sortPoint:[32,56],radius:24,front:[32,39.5],depth:16,elevationDeg:45,paddles:12,inner:18,supportW:27,supportH:20.85,bearingV:.12,periodMs:4000});
const cos=Math.cos(spec.elevationDeg*Math.PI/180),sin=Math.sin(spec.elevationDeg*Math.PI/180),rearY=spec.front[1]-sin*spec.depth;export const axes={front:spec.front,rear:[spec.front[0],rearY],cos,sin};
const p=(r,a,y)=>[spec.front[0]+r*Math.cos(a),y+cos*r*Math.sin(a)];
export function wheelGeometry(deg){
 const rad=deg*Math.PI/180,paddles=Array.from({length:spec.paddles},(_,i)=>{
  const t=rad+i*2*Math.PI/spec.paddles,b=p(spec.inner,t,rearY),c=p(spec.inner,t,spec.front[1]),d=p(spec.radius,t,rearY),e=p(spec.radius,t,spec.front[1]);
  return{id:i,theta:t,quad:[b,c,e,d],depthOrder:-Math.sin(t),area:Math.abs((c[0]-b[0])*(d[1]-b[1])-(c[1]-b[1])*(d[0]-b[0]))};
 }).sort((a,b)=>a.depthOrder-b.depthOrder);
 const support=y=>[spec.front[0]-spec.supportW/2,y-spec.supportH*spec.bearingV,spec.supportW,spec.supportH];
 return{front:spec.front,rear:[spec.front[0],rearY],paddles,supportFront:support(spec.front[1]),supportBack:support(rearY),ellipseR:[spec.radius,spec.radius*cos]};
}
export function drawWheel(g,tex,deg,d=4,layer='all'){
 const m=wheelGeometry(deg);g.save();g.scale(d,d);
 const disc=(y)=>{g.save();g.translate(spec.front[0],y);g.scale(1,cos);g.rotate(deg*Math.PI/180);g.drawImage(tex.disc,-spec.radius,-spec.radius,2*spec.radius,2*spec.radius);g.restore();};
 const support=box=>g.drawImage(tex.support,...box);
 const paddle=({quad,area})=>{if(area<.05)return;const [a,b,,c]=quad;g.save();g.transform((b[0]-a[0])/tex.paddle.width,(b[1]-a[1])/tex.paddle.width,(c[0]-a[0])/tex.paddle.height,(c[1]-a[1])/tex.paddle.height,a[0],a[1]);g.drawImage(tex.paddle,0,0);g.restore();};
 if(layer==='all'||layer==='back')support(m.supportBack);
 if(layer==='all'||layer==='wheel'){disc(m.rear[1]);for(const p of m.paddles)paddle(p);disc(m.front[1]);}
 if(layer==='all'||layer==='front'){support(m.supportFront);g.drawImage(tex.cap,spec.front[0]-3.5,spec.front[1]-3.5*cos,7,7*cos);}
 g.restore();return m;
}
