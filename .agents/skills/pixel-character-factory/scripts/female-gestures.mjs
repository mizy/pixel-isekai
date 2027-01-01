// Project the wrists onto the belt in each view. Angles are relative to the
// shoulder and elbow respectively. The far arm passes behind the coat.
const resting={
  down:[1,54,1,-51],se:[-12,-42,3,-14],right:[-9,-34,-3,-24],
  ne:[-7,-31,3,-8],up:[-3,34,3,-33]
};
const hands=['nearArm.r','nearHand.r','farArm.r','farHand.r'];
export const ease=x=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)));
export const hold=(t,a,b)=>ease(t/a)*ease((1-t)/(1-b));
const {sin,cos}=Math;

// The elbow starts the gesture. Delay the forearm, then let the hand
// settle before the gaze returns. The shoulders stay attached to the chest.
export function gesture(dir,id,out,set,add){
  const side=!['up','down'].includes(dir),reverse=dir==='up'||dir==='se';
  const facing=dir==='up'?-1:1;
  const folded=resting[dir];
  for(const key of ['nearArm.x','farArm.x','nearArm.y','farArm.y'])delete out[key];
  function pose(target,amount){
    hands.forEach((key,i)=>set(key,(t,p)=>folded[i]+(target[i]-folded[i])*amount(t,i,p)*ease((.956-t)/.18)));
  }
  if(id==='idle'){
    const sway=side?3:6;
    set('chest.x',(t,p)=>sway*facing*(1+.38*sin(p)));
    set('chest.r',(t,p)=>side?-.6+.5*sin(p):facing*(1.7+.72*sin(p)));
    set('chest.y',(t,p)=>-3.5*(1-cos(p)));
    set('head.r',(t,p)=>side?.7*sin(p-.48):facing*(-3.5+1.25*sin(p-.48)));
    hands.forEach((key,i)=>set(key,(t,p)=>folded[i]+(i%2?1.4:-.9)*sin(p-.25*(1+i%2))));
    set('skirt.ffd',(t,p)=>.16*sin(p-.6));
    return;
  }
  if(id==='bow'){
    const incline=t=>hold(t,.41,.55);
    const gather=t=>hold(t,.21,.74);
    pose(side?[-18,-22,-10,-19]:[6,42,-3,-45],t=>gather(t));
    add('head.r',t=>5*hold(t,.32,.64));
    add('chest.x',t=>side?10*incline(t):0);
    add('skirt.ffd',(t,p)=>.3*sin(p-.75)*gather(t));
    return;
  }
  const greet=id==='greet';
  const primary=reverse?2:0,sign=side||!reverse?-1:1;
  const target=folded.slice();
  if(greet){
    target[primary]=sign*(side?67:61);
    target[primary+1]=sign*(side?51:82);
    target[2-primary]+=side?4:3*facing;
    target[3-primary]+=side?-6:-9*facing;
  }else{
    // Gather by the chest, lift one hand first, then follow with the other.
    target[primary]=sign*(side?105:94);
    target[primary+1]=sign*(side?12:49);
    target[2-primary]=side?-67:-sign*59;
    target[3-primary]=side?-41:-sign*66;
  }
  const reach=(t,i)=>{
    const delay=(i%2)*.042+(!greet&&Math.floor(i/2)*2!==primary ? .085 : 0);
    return hold((t-delay)/(1-delay),greet?.24:.29,greet?.73:.68);
  };
  pose(target,reach);
  const hand=hands[primary+1];
  if(greet){
    add(hand,(t,p)=>sign*(side?12:16)*sin(3*p-.6)*hold(t,.32,.68));
    add(hands[primary],(t,p)=>sign*4*sin(3*p)*hold(t,.29,.67));
    set('head.r',(t,p)=>facing*hold(t,.25,.71)*(4.2+1.5*sin(2*p)));
    add('chest.r',t=>-facing*2.2*hold(t,.33,.68));
  }else{
    add(hand,(t,p)=>sign*8*sin(2*p)*hold(t,.37,.65));
    set("chest.y",(t,p)=>(4*cos(2*p)-3)*hold(t,.24,.73));
    add('head.r',t=>-4*hold(t,.23,.74));
  }
  set('skirt.ffd',(t,p)=>(greet?.31:.6)*sin(p-.82)*hold(t,.24,.79));
}
