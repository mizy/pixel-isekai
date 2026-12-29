import { PLACES, TILE, type GardenFact, type GardenHistory, type Gardener, type GardenSave,
  type Interactable, type Npc } from '../../data';

type Point = Readonly<{ x: number; y: number }>;
type Plant = Readonly<Pick<Interactable, 'id' | 'x' | 'y' | 'herbActive' | 'herbTimer'>>;
type Solid = (x:number, y:number, radius:number) => boolean;
type Action = 'care' | 'patrol' | 'respond' | 'wait';
type Job = Readonly<{ action: Action; target: Point; plot?: string; since: number }>;
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);
const names = { vera:'薇拉', nico:'妮可' } as const;
export function isGardener(id:string): id is Gardener { return id === 'vera' || id === 'nico'; }

function visible(from:Point,to:Point,solid:Solid) {
  const d = distance(from,to);
  if (d > 144) return false;
  for (let i=4;i<d;i+=4)
    if (solid(from.x+(to.x-from.x)*i/d,from.y+(to.y-from.y)*i/d,1)) return false;
  return true;
}

// The garden's east opening spans rows 4 and 5. Approach on the same side before crossing.
function gardenWaypoint(n:Point, goal:Point):Point {
  const {tx,tz,tw} = PLACES.herbGarden;
  const gate = (tx+tw-0.5)*TILE;
  const y = (tz+5)*TILE;
  if ((n.x < gate) === (goal.x < gate) && Math.abs(n.x-gate) >= TILE-2) return goal;
  if (Math.abs(n.y-y)>1 && Math.abs(n.x-gate)>TILE+1)
    return { x:gate+Math.sign(n.x-gate)*TILE,y };
  return { x:gate+Math.sign(goal.x-gate)*TILE,y };
}

function resident(saved?:GardenHistory) {
  return {
    trust:saved?.trust ?? 0, facts:(saved?.facts ?? []).map(f=>({...f})).sort((a,b)=>a.at-b.at), pending:saved?.pending,
    result:saved?.result, settled:saved?.settled,
    job:undefined as Job|undefined, next:0, blockedUntil:0, stalled:0,
    visited:new Set<string>(), returnHome:false, arrived:0,
  };
}
type Mind = ReturnType<typeof resident>;
function remember(m:Mind, fact:GardenFact) {
  m.facts = [...m.facts.slice(-5),fact];
}
function resolve(m:Mind,result:GardenHistory['result'],clock:number,delta:number) {
  m.pending=undefined;
  m.settled=clock;
  m.result=result;
  m.trust=Math.max(-4,Math.min(4,m.trust+delta));
  m.next=0;
}

export function createGarden() {
  let clock=0;
  let minds={ vera:resident(), nico:resident() };
  let offer: Gardener | undefined;
  function restore(save?:GardenSave) {
    clock=save?.clock ?? 0;
    minds={vera:resident(save?.vera),nico:resident(save?.nico)};
    offer=undefined;
  }
  function history(m:Mind):GardenHistory {
    const { trust, pending, result, settled }=m;
    return {trust,pending,result,settled,facts:m.facts.map(f=>({...f}))};
  }
  function snapshot(plants:readonly Plant[]):GardenSave {
    const timers:Record<string,number>={};
    for(const p of plants) if(p.herbTimer && p.herbTimer>0) timers[p.id]=p.herbTimer;
    return {clock,vera:history(minds.vera),nico:history(minds.nico),timers};
  }
  function advance(dt:number) {
    if (!Number.isFinite(dt) || dt<=0) return;
    clock+=dt;
    for (const id of ['vera','nico'] as const) {
      const m=minds[id];
      if (m.pending!==undefined && clock-m.pending>32) resolve(m,'missed',clock,-2);
      while(m.facts.length && clock-m.facts[0].at>=60) m.facts.shift();
    }
  }
  function picked(plant:Plant, player:Point, npcs:readonly Readonly<Npc>[], solid:Solid) {
    for(const n of npcs) {
      if(!isGardener(n.id)) continue;
      const m=minds[n.id];
      m.visited.delete(plant.id);
      if(visible(n,plant,solid) && visible(n,player,solid)) {
        remember(m,{plot:plant.id,at:clock,source:'witness'});
        m.next=0;
      }
    }
  }
  function exchange(speaker:Readonly<Npc>, listener:Readonly<Npc>, solid:Solid) {
    if(!isGardener(speaker.id)||!isGardener(listener.id)||speaker.id===listener.id||
       distance(speaker,listener)>32 || !visible(speaker,listener,solid)) return;
    const m=minds[listener.id];
    const fact=[...minds[speaker.id].facts].reverse().find(f=>f.source==='witness' && clock-f.at<24);
    if(!fact || m.facts.some(f=>f.plot===fact.plot && f.at>=fact.at && f.source!=='empty')) return;
    remember(m,{plot:fact.plot,source:speaker.id,at:clock});
    return names[speaker.id]+'对'+names[listener.id]+'说：我看见旅人采了月光草，一起去看看吧。';
  }

  function decide(id:Gardener,n:Readonly<Npc>,player:Point,hours:number,plants:readonly Plant[],solid:Solid) {
    const m=minds[id], vera=id==='vera';
    const home={x:n.homeX,y:n.homeY};
    const near=distance(player,n)<128 && visible(n,player,solid);
    const day=hours>=6 && hours<19;
    const old=m.job;
    const visiblePlants=plants.filter(p=>visible(n,p,solid)).sort((a,b)=>distance(n,a)-distance(n,b));
    for(const p of plants) {
      if(p.herbActive) { m.visited.delete(p.id); continue; }
      if(visiblePlants.includes(p) && !m.facts.some(f=>f.plot===p.id && clock-f.at<=24-(p.herbTimer??0)+0.01))
        remember(m,{plot:p.id,at:clock,source:'empty'});
    }
    const knownEmpty=plants.filter(p=>!p.herbActive && !m.visited.has(p.id) &&
      m.facts.some(f=>f.plot===p.id && clock-f.at<=24-(p.herbTimer??0)+0.01));
    const empty=knownEmpty.find(p=>p.id===old?.plot) ?? knownEmpty[0];
    const tired=clock<m.blockedUntil;
    const waiting=m.pending!==undefined && clock-m.pending>=8;
    const helpful=near && m.trust>0 && !waiting;
    const rhythm=(clock+(vera?0:6))%(vera?22:17);
    const working=rhythm<(day===vera?10:7);
    const bed=empty ?? visiblePlants.find(p=>p.herbActive && p===plants[vera?1:2])
      ?? visiblePlants.find(p=>p.herbActive) ?? plants[vera?1:2] ?? home;
    const care={x:bed.x+(vera?13:-13),y:bed.y+7};
    // A familiar destination can be outside sight. Its current growth is only known up close.
    const guide=plants[0] ?? bed;
    const patrol=plants[vera?1:0] ?? home;
    const approach={x:Math.max((PLACES.herbGarden.tx+1.5)*TILE,
      Math.min((PLACES.herbGarden.tx+9.5)*TILE,player.x+18)),
      y:Math.max((PLACES.herbGarden.tz+1.5)*TILE,Math.min((PLACES.herbGarden.tz+9.5)*TILE,player.y+12))};
    const candidates: {action:Action; target:Point; score:number; reason:string; plot?:string}[]=[];
    function add(action:Action,target:Point,score:number,reason='',plot?:string) {
      if(old && old.action!==action && clock-old.since<1.5 && !tired) reason='最短停留';
      candidates.push({action,target,score:score+(old?.action===action?6:0),reason,plot});
    }
    add('care',care,empty?100:vera?(near?62:46):28,tired?'受阻冷却':!empty&&!working?'休整':'',empty?.id);
    add('patrol',{x:patrol.x+15,y:patrol.y+8},vera?(near||day?32:55):48,tired?'受阻冷却':!working?'休整':'');
    add('respond',helpful?{x:guide.x+(vera?16:-16),y:guide.y+12}:approach,
      helpful?78:vera?25:65,!near?'玩家不在附近':tired?'受阻冷却':m.trust<0?'先工作':!working?'休整':'');
    add('wait',waiting && m.trust>=0?{x:patrol.x+18,y:patrol.y+16}:home,
      m.returnHome||tired?115:waiting&&m.trust>=0?90:working?18:52);
    const best=candidates.filter(c=>!c.reason).sort((a,b)=>b.score-a.score)[0];
    if(best) {
      const changed=old?.action!==best.action || old?.plot!==best.plot;
      if(changed) m.arrived=0;
      m.job={action:best.action,target:best.target,plot:best.plot,since:changed?clock:old.since};
    }
    return {candidates,chosen:m.job && {...m.job,target:{...m.job.target}}};
  }

  function step(id:Gardener,n:Readonly<Npc>,player:Point,hours:number,plants:readonly Plant[],solid:Solid,dt:number,
    walk:(target:Point)=>boolean) {
    const m=minds[id];
    if(clock>=m.next || !m.job) {
      decide(id,n,player,hours,plants,solid);
      m.next=clock+0.25;
    }
    const job=m.job;
    if(!job) return;
    const arrived=distance(n,job.target)<2;
    const moved=walk(gardenWaypoint(n,job.target));
    m.stalled=arrived||moved?0:m.stalled+dt;
    if(m.stalled>=1.2 || (!arrived && clock-job.since>12 && job.plot)) {
      m.blockedUntil=clock+4;
      m.next=m.stalled=0;
      m.job=undefined;
      m.returnHome=false;
      return;
    }
    if(!arrived) return;
    if(job.action==='wait' && distance(n,{x:n.homeX,y:n.homeY})<2) m.returnHome=false;
    if(job.plot) {
      m.arrived+=dt;
      if(m.arrived>=1.5) {
        m.visited.add(job.plot);
        m.returnHome=true;
        m.next=m.arrived=0;
      }
    }
  }

  function talk(id:Gardener) {
    const m=minds[id];
    if(m.pending!==undefined) {
      const elapsed=clock-m.pending;
      if(elapsed<10) return '还早呢。再过'+Math.ceil(10-elapsed)+'秒来找我，一起看新芽吧。';
      resolve(m,m.result==='missed'||m.result==='explained'?'madeUp':'kept',clock,2);
      return m.trust>0?'你准时来了！跟我走，我们去西北角看看新芽。':'谢谢你赶来！新芽贴着根长，蹲低些看得清楚。';
    }
    const fact=m.facts.at(-1);
    const recall=fact?.source==='empty'?'我只看见一块空地。':fact?.source==='witness'?'我看见你采了月光草。':
      fact?names[fact.source]+'说你采了月光草。':'';
    const reunion=m.result==='madeUp'?'还记得你后来补上了那次约定。':m.result==='kept'?'上回你如约来了。':
      m.result==='missed'?'上次没等到你。':m.result==='explained'?'上次的事，你解释过了。':'';
    const intent=m.job?.plot ? (id==='vera'?'我去看看药材还够不够。':'我要看看根边有没有新芽！')
      : m.trust<0?'我先忙手里的活。':m.job?.action==='wait'?'我在这儿歇会儿。'
      : m.trust>0?'我带你去看看。':id==='vera'?'我要清点一下药材。':'我想看看新芽！';
    return reunion+recall+intent;
  }
  function invite(id:Gardener) {
    const m=minds[id];
    if(m.pending!==undefined || (m.settled!==undefined && clock-m.settled<5)) return false;
    offer=id;
    return true;
  }
  function choice() {
    if(!offer) return;
    const m=minds[offer];
    return {name:names[offer],explain:m.result==='missed',retry:m.result==='explained'||m.result==='missed'};
  }
  function answer(intent:'help'|'direct'|'later') {
    if(!offer) return;
    const m=minds[offer];
    offer=undefined;
    if(intent==='later') return;
    if(intent==='direct') return '这次不约，下次再聊。';
    if(m.result==='missed') {
      resolve(m,'explained',clock,1);
      return '谢谢你告诉我。过几秒再来，我们可以补约。';
    }
    m.pending=clock;
    return '约好了！10～32 秒后回药园找我交谈。';
  }
  return Object.freeze({restore,snapshot,advance,picked,exchange,decide,step,talk,invite,choice,answer});
}
