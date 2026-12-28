import { COLOR, TILE, VALLEY, VALLEY_HUNTS, wildKind, monsterBase, VALLEY_GUARD, VALLEY_GUARD_MARK, type Monster } from '../../data';
import { monsterTurn } from '../../characters';
import { sessionPort } from './ports';
import { present } from './battleFeedback';

export const valleyEncounterPort=sessionPort(
  ['valley','areas','pages','entities','player','rng','mode','createMonster','damagePlayer',
    'grantReward','flight','saveNow','audio','addToast','burst'],
  [],
);
const home=Object.freeze({x:(VALLEY.guard.tx+.5)*TILE,y:(VALLEY.guard.tz+.5)*TILE});
const distance=(a:Readonly<{x:number;y:number}>,b:Readonly<{x:number;y:number}>)=>Math.hypot(a.x-b.x,a.y-b.y);

export function createValleyEncounter(session:ReturnType<typeof valleyEncounterPort>){
  function populateValleyEncounter():boolean{
    const visit=session.valley;
    if(!visit||visit.monsters.length||session.pages.has(VALLEY_GUARD_MARK)||!session.entities.canSpawnMonsters(1))return false;
    // Saved players may be standing at the usual spawn. Choose a known safe
    // position in the same northern patrol pocket, never on top of them.
    const points=[home,{x:home.x-32,y:home.y},{x:home.x+32,y:home.y},{x:home.x,y:home.y-32},{x:home.x,y:home.y+32}];
    const point=points.find(p=>distance(p,session.player)>28&&!visit.data.query.circleBlocked(p.x,p.y,6));
    if(!point)return false;
    const m=session.createMonster('goblin',point.x,point.y,'normal',{
      elite:true,name:'残线守卫',hp:VALLEY_GUARD.hp,dmg:VALLEY_GUARD.damageBeforeElite,
      speed:VALLEY_GUARD.speed,aggroR:VALLEY_GUARD.aggroBeforeElite,homeX:home.x,homeY:home.y,attackCd:0.8,
    });
    if(!session.areas.enrollValleyMonster(visit,m)){
      session.entities.releaseMonster(m);return false;
    }
    return true;
  }
  // Enroll once per visit, even for a cleared pocket. Never replace the guard.
  function nearby(){
    for(const {kind,tx,tz} of VALLEY_HUNTS){
      const visit=session.valley;
      if(!visit)return;
      const x=(tx+.5)*TILE,y=(tz+.5)*TILE;
      if(Math.hypot(x-session.player.x,y-session.player.y)>224 ||
        visit.monsters.some(m=>m.kind===kind)||!session.entities.canSpawnMonsters(1))continue;
      const dx=[0,-64,64].find(d=>Math.hypot(x+d-session.player.x,y-session.player.y)>48&&
        !visit.data.query.circleBlocked(x+d,y,6));
      if(dx===undefined)continue;
      const m=session.createMonster(kind,x+dx,y,'normal',{homeX:x,homeY:y,attackCd:dx?1:0});
      if(!session.areas.enrollValleyMonster(visit,m))session.entities.releaseMonster(m);
    }
  }
  function updateValleyGuard(dt:number):void{
    if(session.mode==='play'&&session.valley&&Number.isFinite(dt)&&dt>0)nearby();
    const visit=session.valley;
    if(!visit||session.mode!=='play'||!Number.isFinite(dt)||dt<0)return;
    // Existing elite telegraph and movement commands. The player is only
    // perceived inside the northern patrol pocket so retreat to the south is real.
    for(const m of visit.monsters){
      if(session.mode!=='play')break;
      const wild=wildKind(m.kind);
      if(m.dead||!session.entities.advanceMonsterTimers(m,dt,wild?'world':'dungeon')||
        session.entities.consumeMonsterStun(m,dt))continue;
      const actions=session.entities.monsterActions(m);
      if(!actions)continue;
      const near=wild?Math.hypot(m.homeX-session.player.x,m.homeY-session.player.y)<=112:
        distance(session.player,home)<=VALLEY_GUARD.leash;
      const sight=near?session.player:null;
      const turn=monsterTurn(m,sight,dt,{behavior:()=>session.rng.behavior()},visit.data.query.circleBlocked);
      if(!turn||!actions.worldTurn(turn,visit.data))continue;
      if(turn.shots?.length&&sight){
        const shots=turn.shots;
        const volley=session.entities.spawnProjectiles(shots.length,i=>({
          ...shots[i]!,trail:0,owner:'enemy',kind:'shard',dmg:m.dmg,
        }));
        if(volley)session.flight.append(...volley);
      }
      if(turn.hit&&sight){
        const hp=session.player.hp;
        session.damagePlayer(m.dmg,m);
        if(m.kind==='chroma_leech'&&actions.drain(hp-session.player.hp))
          present(()=>session.burst(m.x,m.y-10,'#eb6588',6));
      }
    }
  }
  function settleValleyGuard(monster:Readonly<Monster>):boolean{
    const visit=session.valley;
    if(!visit||!visit.monsters.some(m=>m===monster)||!session.entities.defeatMonster(monster,true))return false;
    if(wildKind(monster.kind)){
      const note=session.pages.observe(monster.kind);
      if(note){
        const reward=session.grantReward({ink:monsterBase(monster.kind).ink});
        session.saveNow();
        present(()=>session.addToast(note+' · '+reward,COLOR.gold));
      }
      present(()=>session.burst(monster.x,monster.y-10,'#b4acce',10));
      return true;
    }
    // No first-page quest, tide, XP, creature/elite drops, or repeatable income.
    if(session.pages.defeatValleyGuard()){
      const reward=session.grantReward({coin:VALLEY_GUARD.coin,ink:VALLEY_GUARD.ink});
      session.saveNow(); // mark and actual one-time payout enter the same stable snapshot
      present(()=>session.addToast('北岸安全 · '+reward,COLOR.gold));
    }
    present(()=>session.burst(monster.x,monster.y-10,'#b8d47a',14));
    present(()=>session.audio.play('quest'));
    return true;
  }
  return {populateValleyEncounter,updateValleyGuard,settleValleyGuard};
}
