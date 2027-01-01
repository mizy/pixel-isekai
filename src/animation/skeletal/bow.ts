import { chain } from './arm-chain';
import type { articulateHumanoid, SkinLayer } from './humanoid';
import type { Point } from './pose';
import { sampleAction, type FramePose } from '../transitions/action';

type Rig=ReturnType<typeof articulateHumanoid>;
const ease=(x:number)=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
const mix=(a:Point,b:Point,u:number)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});

// Pose the two wrists after sampling the trunk, then build the string from the
// actual limb tips to the nock. Both renderers consume the same atlas layers.
export function drawBow(rig:Rig,p:FramePose):Rig{
  const action=sampleAction(p);
  if(p.customClip||action.action==='cast')return rig;
  const layers=rig.layers.slice(),bow=layers.find(l=>l.name==='near-blade');
  if(!bow)return rig;
  const angle=p.aimAngle??(p.dir==='right'?0:p.dir==='left'?Math.PI:p.dir==='up'?-Math.PI/2:Math.PI/2);
  const dx=Math.cos(angle),dy=Math.sin(angle),sign=p.dir==='left'?-1:1;
  const axial=action.view!=='side',back=action.view==='back';
  const t=action.action==='strike'?p.strike??-1:-1;
  const raise=ease((1+t)/.38)*(1-ease((t-.32)/.68));
  // A shorter first draw, a lower second shot, and an early full draw on the finisher.
  const stage=p.stage??0;
  const pull=ease((t+.72)/(stage===2?.49:stage===1?.63:.56));
  const loose=ease(t/.12),recover=ease((t-.12)/.48);
  const tension=pull*(1-loose)*(1-(p.heavyPower??0)*.015*(1+Math.sin(p.time*11)));
  const unit=Math.abs(bow.scaleX)*(p.heldArt?.density??1);
  // Turn the shoulder line into the shot. The front diagonal sprite has
  // its near shoulder on the trailing side before the torso opens.
  const shift=sign*unit*(axial?-5*raise:dy>.4?10+2*raise:dy<-.4?0:4+raise);
  const front=chain(layers,'near',rig.nearHand,shift),rear=chain(layers,'far',rig.farHand,-shift);
  if(!front||!rear)return rig;
  const length=front.length;
  const s=front.shoulder,other=rear.shoulder;
  const dip=p.jumpAttack?.44*raise:0;
  const aim=Math.atan2(dy*(axial?1:.72)+dip,dx);
  const relaxed={x:s.x+sign*length*.88,y:s.y+length*.68};
  const reach=length*(.81+.18*pull-.05*loose);
  const goal={x:s.x+Math.cos(aim)*reach,y:s.y+Math.sin(aim)*reach-length*(axial?0:stage===1?.05:.18)};
  const hand=front.reachable(mix(relaxed,goal,raise));
  const rotation=sign*((axial?dy*Math.PI/2:dy*.46)*raise+.04*(1-raise));
  const short=p.weapon==='reed_shortbow';
  const width=unit*(short?5:8);
  const at=(distance:number)=>({x:hand.x+dx*distance,y:hand.y+dy*distance});
  const rest={x:other.x-sign*length*.32,y:other.y+rear.length*.89};
  const anchor=at(-Math.max(width+unit*5,length*((short?1.21:1.37)+(stage===2?.1:0))));
  const follow={x:anchor.x-dx*length*.26,y:anchor.y-dy*length*.26-length*.08};
  const target=mix(mix(at(-width),anchor,pull),follow,loose);
  const wrist=rear.reachable(mix(rest,target,ease((t+1)/.31)*(1-recover)));
  const nearElbow=front.solve(hand,sign),farElbow=rear.solve(wrist,-sign);
  const scaleY=unit*(1-.09*tension);
  const scaleX=bow.scaleX*(1+.21*tension);
  const grip=short||p.heldArt?0:3;
  const part={...bow.part,pivotX:bow.part.pivotX+grip};
  const body={...bow,...hand,part,rotation,scaleX,scaleY:scaleY/(p.heldArt?.density??1)};
  const end=(k:number)=>{
    const x=-(short?4.5:7.5)*scaleX,y=k*(short?16.5:18)*scaleY;
    return {x:hand.x+x*Math.cos(rotation)-y*Math.sin(rotation),y:hand.y+x*Math.sin(rotation)+y*Math.cos(rotation)};
  };
  const top=end(-1),bottom=end(1),middle=mix(top,bottom,.5);
  const nock=mix(middle,wrist,ease((t+1)/.31)*(1-loose));
  const pixel={...bow.part,x:bow.part.x+17,y:bow.part.y+24,width:1,height:1,pivotX:.5,pivotY:0};
  const parts:SkinLayer[]=[];
  function line(name:string,a:Point,b:Point,weight:number){
    parts.push({...body,name,part:pixel,...a,scaleX:unit*weight,scaleY:Math.hypot(b.x-a.x,b.y-a.y),
      rotation:Math.atan2(a.x-b.x,b.y-a.y)});
  }
  if(!p.heldArt){
    line('bow-top',nock,top,.85);
    line('bow-bottom',nock,bottom,.85);
  }
  const tip={x:nock.x+(dip?Math.cos(aim):dx)*32*unit,y:nock.y+(dip?Math.sin(aim):dy)*32*unit};
  if(t>=-.69&&t<=0&&!p.heldArt){
    line('shaft',nock,tip,1.4);
    for(const k of [-1,1])line('arrowhead',tip,{x:tip.x-unit*(dx*5+k*dy*2.5),y:tip.y-unit*(dy*5-k*dx*2.5)},1.5);
  }
  const rearHand=layers.find(l=>l.name==='farHand'||l.name==='far-glove');
  const moveHand=rearHand&&!back&&dy>-.4;
  const ordered=layers.filter(l=>l!==bow&&!(moveHand&&l===rearHand));
  const index=ordered.findIndex(l=>['nearHand','near-glove','fist'].includes(l.name));
  if(back)ordered.unshift(...parts,body);
  else if(moveHand){
    const [gripHand]=ordered.splice(index,1);
    ordered.push(...parts,body,rearHand,gripHand);
  }else ordered.splice(index,0,...parts,body);
  return {...rig,layers:ordered,nearHand:hand,farHand:wrist,tip,cast:tip,
    joints:{...rig.joints,nearHand:hand,farHand:wrist,nearElbow,farElbow,nearShoulder:{x:s.x,y:s.y},farShoulder:{x:other.x,y:other.y},tip}};
}
