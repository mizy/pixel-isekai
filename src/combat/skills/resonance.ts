import type { Kit, Monster, Pattern } from '../../data';
import type { SkillPoint } from './strikes';

const distance=(a:SkillPoint,b:SkillPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
export function resonanceStrike(id:Pattern, origin:SkillPoint, lock:Monster|null, enemies:readonly Monster[],
  kit:Kit|undefined, rank:number, clear:(a:SkillPoint,b:SkillPoint)=>boolean){
  const top=kit?.items.some(i=>i.slot===kit.armor&&i.style===id+'-coat');
  const legs=kit?.items.some(i=>i.slot===kit.ring&&i.style===id+'-trousers');
  const pair=!!(top&&legs);
  const proc={coat:false,trousers:false};
  function trigger(coat:boolean,trousers:boolean){
    proc.coat ||= !!top&&coat;
    proc.trousers ||= !!legs&&trousers;
  }
  const targets=[...new Set(enemies)].filter(m=>!m.dead&&distance(origin,m)<=220&&clear(origin,m))
    .sort((a,b)=>distance(a,origin)-distance(b,origin));
  const first=lock&&targets.includes(lock)&&distance(origin,lock)<=120?lock:targets[0];
  const hits:{target:Monster;damage:number;stun:number;kb:number}[]=[];
  const marks:{kind:'bolt'|'orbit'|'return'|'needle'|'crystal'|'meteor'|'dial'|'hive'|'flame';from:SkillPoint;to:SkillPoint;radius:number}[]=[];
  const power=9+2*rank;
  function hit(target:Monster,damage=power,stun=0,kb=0){
    if(hits.length>=8||hits.some(h=>h.target===target))return;
    const boss=target.role==='boss'||target.fieldBoss||target.wolfKing||target.kind==='goblin_king';
    hits.push({target,damage,stun:boss?0:stun,kb:boss?0:kb});
  }
  function line(from:SkillPoint,to:SkillPoint,kind:'bolt'|'return'|'needle'='bolt'){
    marks.push({kind,from:{x:from.x,y:from.y},to:{x:to.x,y:to.y},radius:distance(from,to)});
  }
  // Sight samples the open segment every two pixels. Clip the complete ray,
  // including its endpoint, before selecting contacts and drawing its edges.
  function clip(dx:number,dy:number,limit:number){
    const point=(t:number)=>({x:origin.x+t*dx,y:origin.y+t*dy});
    if(clear(origin,point(limit+2)))return limit;
    let low=0,high=limit/2;
    while(low<high){
      const mid=Math.ceil((low+high)/2);
      if(clear(origin,point(mid*2+2)))low=mid;
      else high=mid-1;
    }
    return low*2;
  }
  if(id==='relay'&&first&&distance(origin,first)<=120){
    let from=origin;
    let next:Monster|undefined=first;
    while(next&&hits.length<(pair?6:4)){
      line(from,next);
      hit(next,power,top&&!hits.length ? .5 : 0);
      from=next;
      next=targets.filter(m=>!hits.some(h=>h.target===m)&&distance(from,m)<=(legs?100:72)&&clear(from,m))
        .sort((a,b)=>distance(from,a)-distance(from,b))[0];
    }
    trigger(hits[0]?.stun>0,hits.length>1);
    if(pair&&hits.length>1)hits[hits.length-1].damage+=6;
  }
  function circle(at:SkillPoint,radius:number){
    const center={x:at.x,y:at.y};
    const kind=id==='rime'?'crystal':id==='well'?'meteor':id==='sundial'?'dial':
      id==='swarm'?'hive':id==='mirror'?'flame':'orbit';
    marks.push({kind,from:center,to:center,radius});
  }
  const near=(at:SkillPoint,r:number)=>targets.filter(m=>distance(m,at)<=r&&clear(at,m));
  const d=(m:SkillPoint)=>distance(origin,m);
  if(id==='rime'&&first&&d(first)<=120){
    const r=legs?60:40;
    circle(first,r);
    hit(first,power+((first.stunT??0)>0?5:0),top?1.6:1);
    trigger(hits[0]?.stun>0,true);
    for(const m of near(first,r))hit(m,power+((m.stunT??0)>0?5:0),pair?1:0,8);
  }
  if(id==='spindle'&&first&&d(first)>0&&d(first)<=(legs?186:140)){
    const dx=(first.x-origin.x)/d(first),dy=(first.y-origin.y)/d(first);
    const reach=clip(dx,dy,legs?186:140);
    line(origin,{x:origin.x+reach*dx,y:origin.y+reach*dy},'return');
    for(const m of targets){
      const x=m.x-origin.x,y=m.y-origin.y,t=x*dx+y*dy;
      if(t>=0&&t<=reach&&Math.abs(x*dy-y*dx)<=10)hit(m,power,0,pair?-Math.min(16,d(m)):0);
    }
    trigger(hits.length>0,hits.length>0);
    for(const h of [...hits].reverse()){
      hits.push({...h,damage:top?7:3});
      h.kb=0;
    }
  }
  if(id==='well'){
    circle(origin,78);
    if(top)circle(origin,36);
    for(const m of targets)if(d(m)<=78)hit(m,power+(top&&d(m)<=36?7:0),pair ? .8 : 0,-Math.min(d(m),legs?32:18));
    trigger(hits.some(h=>d(h.target)<=36),hits.some(h=>h.kb< -18));
  }
  if(id==='halo'){
    const inner=legs?26:45;
    circle(origin,inner);
    circle(origin,92);
    for(const m of targets)if(d(m)>=inner&&d(m)<=92)hit(m,power+(top&&d(m)>=75?8:0),0,pair?-12:12);
    trigger(hits.some(h=>d(h.target)>=75),hits.length>0);
  }
  if(id==='compass'){
    const lengths:number[]=[];
    for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const length=clip(x,y,120);
      lengths.push(length);
      line(origin,{x:origin.x+x*length,y:origin.y+y*length},'needle');
    }
    for(const m of targets){
      const x=Math.abs(m.x-origin.x),y=Math.abs(m.y-origin.y);
      const horizontal=y<=10&&x<=lengths[m.x>=origin.x?0:1];
      const vertical=x<=10&&y<=lengths[m.y>=origin.y?2:3];
      if(horizontal||vertical)hit(m,power+(pair&&horizontal&&vertical?12:0),legs&&vertical?1:0,top&&horizontal?22:0);
    }
    trigger(hits.some(h=>h.kb>0),hits.some(h=>h.stun>0));
  }
  if(id==='huntstar'){
    const weakest=targets.filter(m=>d(m)<=130).sort((a,b)=>a.hp-b.hp).slice(0,legs?3:2);
    for(const m of weakest){
      line(origin,m);
      const weak=m.hp<=(pair&&m===weakest[0]?28:16);
      trigger(weak,weakest.length>2);
      hit(m,power+(weak?4+(top?9:0):0));
    }
  }
  if(id==='mirror'&&first&&d(first)<=120){
    const other={x:2*origin.x-first.x,y:2*origin.y-first.y};
    const r=legs?48:32;
    circle(first,r);
    const reflected=clear(origin,other);
    if(reflected)circle(other,r);
    for(const m of targets){
      const a=distance(m,first)<=r&&clear(first,m),b=reflected&&distance(m,other)<=r&&clear(other,m);
      trigger(b,a||b);
      if(a||b)hit(m,power+(b&&top?6:0)+(a&&b?(pair?14:4):0));
    }
  }
  if(id==='swarm'){
    const r=legs?52:36;
    let group:Monster[]=[];
    for(const m of targets.slice(0,16)){
      if(d(m)>120)break;
      const around=near(m,r);
      if(around.length>group.length){
        group=[m,...around.filter(n=>m!==n)];
      }
    }
    if(group.length){
      trigger(group.length>1,true);
      circle(group[0],r);
      for(const m of group)hit(m,power+Math.min(4,group.length-1)*(top?3:2),pair&&group.length>=3?1:0);
    }
  }
  if(id==='sundial'){
    circle(origin,90);
    for(const m of targets)if(d(m)<=90){
      const push=Math.round((90-d(m))/3);
      hit(m,power+(top&&m.castT>0?10:0)+(pair?Math.min(12,push):0),legs&&d(m)>50 ? .6 : 0,pair?0:push);
    }
  }
  if(id==='sundial')trigger(hits.some(h=>h.target.castT>0),hits.some(h=>h.stun>0));
  return {hits,marks,proc,pair};
}
