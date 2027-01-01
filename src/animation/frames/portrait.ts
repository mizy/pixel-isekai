import {dialogueFaces} from '../../assets';
// Local coordinates on a 160-unit portrait. The HUD and inventory keep their stills.
export type FaceAnchors = readonly [number, number, number, number, number, number, number];
import {faceExpressions} from '../../assets';
const anchors=faceExpressions.anchors as unknown as Readonly<Record<string,FaceAnchors>>;
const dynamics=faceExpressions.motion;
export type Expression='speak'|'think'|'surprise';
export function facePose(text:string,elapsed:number,clock:number,mood:Expression){
  const t=Math.max(0,elapsed),pos=t*36,index=Math.floor(pos);
  const active=index<text.length&&!!text[index]&&!/[\s，。？！、；：…,.!?:;]/u.test(text[index]);
  const syllable=1-Math.abs(2*((t*dynamics.speak.rate)%1)-1);
  const opening=active?Math.min(1,t*20,(text.length-pos)/2)*(.16+.84*syllable):0;
  const blink=Math.max(0,1-Math.abs(((clock+dynamics.blink.offset)%dynamics.blink.period)-dynamics.blink.start)/dynamics.blink.span);
  const emphasis=mood==='surprise'?Math.exp(-t*dynamics.surprise.decay)*Math.sin(t*dynamics.surprise.rate):0;
  return {opening,blink,emphasis,tilt:mood==='think'?dynamics.think.tilt*Math.sin(Math.min(1,t*1.8)*Math.PI/2):0,
    breath:.65*Math.sin(clock*2.6)};
}

export function paintTalkingPortrait(c:CanvasRenderingContext2D,img:HTMLImageElement,id:string,
  mood:Expression,text:string,elapsed:number,clock:number,x:number,y:number,size:number,
  points:FaceAnchors|undefined=anchors[id]){
  const anime=id.endsWith('-dialogue');
  if(anime&&!points){
    const key=id.slice(0,-9);
    if(Object.hasOwn(dialogueFaces,key))points=dialogueFaces[key as keyof typeof dialogueFaces] as unknown as FaceAnchors;
  }
  if(!points)return false;
  const [mx,my,l,r,ey,rx,ry]=points;
  const {opening,blink,breath,tilt,emphasis}=facePose(text,elapsed,clock,mood);
  const sx=img.naturalWidth/160,sy=img.naturalHeight/160;
  if(!sx||!sy)return false;
  c.save();
  c.translate(x,y);
  c.scale(size/160,size/160);
  c.beginPath();c.rect(0,0,160,160);c.clip();
  c.translate(80,160);c.rotate(tilt);c.scale(1,1+(breath+emphasis*6)/160);c.translate(-80,-160);
  c.imageSmoothingEnabled=true;
  c.drawImage(img,0,0,160,160);
  if(anime){
    if(opening>0){
      const span=6.6+opening*.65;
      const h=opening*5.2;
      c.save();c.translate(mx,my);
      c.fillStyle='#762938';c.beginPath();c.moveTo(-span,0);
      c.quadraticCurveTo(0,-h*.52,span,0);
      c.bezierCurveTo(span*.48,h*1.26,-span*.58,h*1.26,-span,0);c.fill();c.clip();
      c.fillStyle='#e68983';c.beginPath();c.ellipse(0,h*.9,span*.73,h*.48,0,0,2*Math.PI);c.fill();
      c.fillStyle='#fff4e5';c.beginPath();c.moveTo(-span,-h);c.lineTo(span,-h);
      c.lineTo(span,0);c.quadraticCurveTo(0,h*.32,-span,0);c.fill();c.restore();
    }
  }else{
  // Replace only the lips. Stretch two adjacent cheek samples across the original opening.
  const beard=id==='geln',w=beard?9.5:5.6;
  c.save();
  c.beginPath();c.ellipse(mx,my,w+1,4.4,0,0,2*Math.PI);c.clip();
  if(beard){
    c.fillStyle='#793017';c.fillRect(mx-11,my-5,22,10);
  }else for(const sign of [-1,1]){
    c.drawImage(img,(mx+sign*(w+1)-.6)*sx,(my-4.6)*sy,1.2*sx,9.2*sy,
      mx+(sign===1?-.2:-w-1),my-4.6,w+1.2,9.2);
  }
  c.restore();
  const width=(beard?6.6:mood==='surprise'?2.7:3.8)+opening*.85;
  const height=.57+opening*(mood==='surprise'?3.3:2.65);
  c.fillStyle='#662434';c.beginPath();c.ellipse(mx,my,width,height,0,0,2*Math.PI);c.fill();
  if(opening>.29){
    c.fillStyle='#ea8983';c.beginPath();c.ellipse(mx,my+height*.38,width*.69,height*.36,0,0,2*Math.PI);c.fill();
  }
  }
  const closure=Math.max(blink,anime&&mood==='think'?.25:0);
  if(closure>0)for(const cx of [l,r]){
    const top=ey-ry,edge=top+2*ry*closure;
    c.save();c.beginPath();c.ellipse(cx,ey,rx+.55,ry+.4,0,0,Math.PI*2);c.clip();
    if(anime){
      c.drawImage(img,(cx-rx-1)*sx,(ey+ry+1)*sy,(2*rx+2)*sx,sy,cx-rx-1,top-1,2*rx+2,edge-top+1);
    }else{
      c.fillStyle=id==='geln'?'#f2a770':'#ffdab8';
      c.fillRect(cx-rx-1,top-1,2*rx+2,edge-top+1);
    }
    c.strokeStyle='#41202a';c.lineWidth=1.5;c.beginPath();c.moveTo(cx-rx,edge-2);
    c.quadraticCurveTo(cx,edge+1,cx+rx,edge-2);c.stroke();c.restore();
  }
  c.restore();
  return true;
}
