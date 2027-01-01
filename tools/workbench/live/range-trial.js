import { stepLock } from '../../../src/combat/index.ts';
import { ARROW_RANGE,ARROW_SPEED,FIREBALL_RANGE,FIREBALL_SPEED } from '../../../src/data/index.ts';

const tau=2*Math.PI;
const dirs=['right','se','down','sw','left','nw','up','ne'];
const facing=a=>dirs[(Math.round(a*4/Math.PI)+8)%8];
export function rangeTrial(group,unit,kind){
  const bow=kind==='bow',limit=bow?ARROW_RANGE:FIREBALL_RANGE;
  const flights=[];
  let locked=null;
  function aim(px,py,dir,range=limit){
    const a=dirs.indexOf(dir)*Math.PI/4;
    const view=m=>({x:(m.x-px)/unit,centerY:(m.y-py)/unit});
    const origin={x:0,y:10};
    const result=stepLock(origin,[Math.cos(a),Math.sin(a)],group,view,locked,0,0,
      {range,cancel:range,hold:0,switchWeight:26});
    locked=result.target;
    if(!locked)return {heading:a,dir,range};
    const {x,centerY}=view(locked);
    const heading=Math.atan2(centerY,x);
    return {heading,dir:facing(heading),range:Math.hypot(x,centerY),lock:true};
  }
  function prepare(clip,px,py,dir){
    const reach=clip.pierce?clip.reach:limit;
    const pick=aim(px,py,dir,reach);
    const range=clip.pierce?reach:pick.range;
    const speed=bow?ARROW_SPEED:FIREBALL_SPEED;
    const flight=clip.pierce?.155:clip.sky?.42:bow&&clip.radius?clip.flight:
      Math.max(.08,(range-(bow?0:16))/speed);
    const {heading}=pick;
    const targets=group.map(m=>{
      const dx=(m.x-px)/unit,dy=(m.y-py)/unit;
      const along=dx*Math.cos(heading)+dy*Math.sin(heading);
      const side=Math.abs(dy*Math.cos(heading)-dx*Math.sin(heading));
      if(clip.radius)return Math.hypot(along-range,side)<=clip.radius;
      return along>0&&along<=reach+.001&&side<(clip.pierce?clip.width:12);
    });
    const release=clip.hitAt*clip.duration/(clip.dur+clip.trait.hold);
    return {...clip,...pick,range,reach,flight,release,targets,hit:targets.some(Boolean),
      shot:{x:px,y:py},lockRange:pick.range};
  }
  function draw(c,clip,t,now,fx){
    if(clip?.shot&&!clip.shot.fired&&t*clip.duration>=clip.release){
      clip.shot.fired=true;
      flights.push({clip,start:now-t*clip.duration+clip.release});
    }
    for(let i=flights.length-1;i>=0;i--){
      const shot=flights[i],move=shot.clip,age=now-shot.start;
      const elapsed=age-move.flight;
      if(elapsed>=0&&!shot.landed){
        shot.landed=true;
        group.forEach((m,j)=>{if(move.targets[j])m.receive(move,now-elapsed)});
      }
      if(elapsed>.48){flights.splice(i,1);continue}
      c.save();c.translate(move.shot.x,move.shot.y);c.scale(1.27,1.27);
      move.shot.paint?.(c,age,fx);
      c.restore();
    }
  }
  function marker(c,fx,px,py,dir,clip){
    if(!fx||clip?.armed)return;
    const target=clip?.shot?clip:aim(px,py,dir);
    if(!target.lock)return;
    const distance=target.lockRange??target.range;
    c.save();c.translate(px+Math.cos(target.heading)*distance*unit,py+Math.sin(target.heading)*distance*unit);
    c.scale(1,.42);c.lineWidth=2;c.strokeStyle=bow?'#ffdb89':'#9feaff';
    for(let j=0;j<4;j++){
      c.beginPath();c.arc(0,0,27,j*tau/4+.15,j*tau/4+1.25);c.stroke();
    }
    c.restore();
  }
  return {aim,prepare,draw,marker,reset(){locked=group[1]??null;flights.length=0}};
}
