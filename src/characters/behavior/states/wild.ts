import { MONSTER_STRIKE, WILD, wildZone, wildContact, type WildKind, type Monster } from '../../../data';
import { clearPath, offset, type Blocked } from '../../movement/step';
import { facing } from '../../appearance/facing';
import { advance } from '../actions/travel';
import type { PlayerSight } from '../perception/range';

type Actor = Readonly<Pick<Monster,'x'|'y'|'speed'|'dir'|'targetX'|'targetY'|'attackT'|'castT'|'aggroR'>>;

// Both vertical atlas rows open screen-right. Side rows mirror horizontally
// and open the near wing toward the foreground.
// Keep targetX/Y on its tip; only the body travels to the offset landing.
function craneBody(x:number,y:number,dir:Monster['dir']){
  const d=WILD.paper_crane.wing;
  return {x:x-(dir==='down'||dir==='up'?d:0),y:y-(dir==='left'||dir==='right'?d:0)};
}

function blockedLaunch(zone:ReturnType<typeof wildZone>,blocked:Blocked){
  return zone.shape==='aim' && (blocked(zone.x,zone.y,0) ||
    zone.origins.some(o=>!clearPath(zone,o,blocked,0)));
}

export function wildTurn(kind:WildKind,m:Actor,player:PlayerSight|null,dt:number,
  timers:{attackCd:number;idleT:number},blocked:Blocked) {
  const spec=WILD[kind];
  const rest=(attackCd:number)=>({state:{attackCd,idleT:0,castT:0,attackT:0,targetX:m.x,targetY:m.y},
    step:null,hit:false});
  if(m.castT>0){
    const castT=m.castT-dt<1e-8?0:m.castT-dt;
    return {state:{...timers,castT,attackT:castT?0:MONSTER_STRIKE.duration},step:null,hit:false};
  }
  if(m.attackT>0){
    const next=m.attackT-dt;
    const attackT=next<1e-8?0:Math.abs(next-MONSTER_STRIKE.contact)<1e-8?MONSTER_STRIKE.contact:next;
    if(m.attackT<=MONSTER_STRIKE.contact) return attackT?{state:{...timers,attackT},step:null,hit:false}:rest(spec.rest);
    const moving=kind==='paper_crane'||kind==='bristle_boar'||kind==='cave_bat';
    const fraction=moving?Math.min(1,dt/(m.attackT-MONSTER_STRIKE.contact)):0;
    const body=kind==='paper_crane'?craneBody(m.targetX,m.targetY,m.dir):null;
    const vx=((body?.x??m.targetX)-m.x)*fraction,vy=((body?.y??m.targetY)-m.y)*fraction;
    if(moving&&!clearPath(m,{x:m.x+vx,y:m.y+vy},blocked,4.5))
      return kind==='bristle_boar'?{...rest(1.8),crashed:true as const}:rest(spec.rest);
    const zone=wildZone(kind,m);
    if(zone.shape==='aim' && attackT<=MONSTER_STRIKE.contact){
      if(kind!=='lantern_wisp' && blockedLaunch(zone,blocked))return rest(spec.rest);
      const shots=zone.origins.map(o=>({x:o.x,y:o.y,vx:zone.speed*Math.cos(o.angle),
        vy:zone.speed*Math.sin(o.angle),life:zone.life}));
      return {state:{...timers,attackT,attackCd:attackT?0:spec.rest},hit:false,step:null,shots,
        shot:shots.length===1?shots[0]:undefined};
    }
    const hit=attackT<=MONSTER_STRIKE.contact && !!player && wildContact(zone,player)
      && clearPath(zone,player,blocked,0)
      && (!body || clearPath(body,player,blocked,0))
      && ((kind!=='thorn_vine' && kind!=='cave_scorpion' && kind!=='hourglass') || clearPath(m,zone,blocked,0));
    return {state:{...timers,attackT,attackCd:attackT?0:spec.rest},hit,
      step:moving?{vx,vy,radius:4.5 as const,animation:0}:null};
  }
  if(timers.attackCd>0)return rest(timers.attackCd);
  if(!player)return null;
  const delta=offset(m,player);
  if(delta.distance>spec.reach){
    if(kind==='marsh_crab' && delta.distance<m.aggroR){
      const {dx,dy,distance}=delta;
      const side={dx:0.8*dx-0.6*dy,dy:0.8*dy+0.6*dx,distance};
      const step=advance(side,m.speed,dt,1.2);
      if(!blocked(m.x+step.vx,m.y+step.vy,4.5)) return {state:timers,step,hit:false,sidestep:true as const};
    }
    return null;
  }
  if(player.invulnT>=1.5||!clearPath(m,player,blocked,kind==='cave_bat'?4.5:0))return rest(0);
  if(kind==='paper_crane'){
    const body=craneBody(player.x,player.y,facing(delta.dx,delta.dy));
    if(!clearPath(m,body,blocked,4.5)||!clearPath(body,player,blocked,0))return null;
  }
  if(kind==='ruin_acolyte'){
    const z=wildZone(kind,{...m,targetX:player.x,targetY:player.y});
    if(blockedLaunch(z,blocked))return null;
  }
  // The orb flies ten pixels above the feet. A clear walking lane need not be a clear shot.
  if((kind==='lantern_wisp'||kind==='broken_mask') && (blocked(m.x,m.y-10,0) ||
      !clearPath({x:m.x,y:m.y-10},{x:player.x,y:player.y-10},blocked,0)))return null;
  const angle=Math.atan2(delta.dy,delta.dx);
  // The tail lands a fixed distance away even when the player hugs the body.
  if(kind==='cave_scorpion'){
    const length=spec.reach-spec.radius;
    const targetX=m.x+length*Math.cos(angle),targetY=m.y+length*Math.sin(angle);
    if(!clearPath(m,{x:targetX,y:targetY},blocked,0))return rest(0);
    return {state:{...timers,targetX,targetY,dir:facing(delta.dx,delta.dy),castT:spec.windup},step:null,hit:false};
  }
  // Show the puppet's back before the swing. Align the sweep with its atlas row.
  if(kind==='joint_puppet'){
    const dir=facing(-delta.dx,-delta.dy);
    const targetX=m.x+(dir==='left'?1:dir==='right'?-1:0)*spec.reach;
    const targetY=m.y+(dir==='up'?1:dir==='down'?-1:0)*spec.reach;
    return {state:{...timers,targetX,targetY,dir,castT:spec.windup},step:null,hit:false};
  }
  const straight=kind==='chroma_leech'||kind==='bristle_boar'||kind==='reed_serpent';
  const targetX=straight?m.x+spec.reach*Math.cos(angle):player.x;
  const targetY=straight?m.y+spec.reach*Math.sin(angle):player.y;
  return {state:{...timers,targetX,targetY,dir:facing(delta.dx,delta.dy),castT:spec.windup},step:null,hit:false};
}
