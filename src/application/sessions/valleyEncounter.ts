import { finishedPuppetStroke, imitationStance, STUDIO, STUDIO_ECHO, studioChallenge, studioProgress } from '../../data';
import { huntQuality, FIELD_BOSSES, COLOR, TILE, VALLEY, VALLEY_HUNTS, wildKind, monsterBase, VALLEY_GUARD, VALLEY_GUARD_MARK, type Monster } from '../../data';
import { monsterTurn } from '../../characters';
import { sessionPort } from './ports';
import { present } from './battleFeedback';

export const valleyEncounterPort=sessionPort(
  ['time','quest','valley','areas','pages','entities','player','rng','mode','createMonster','damagePlayer',
    'gear','grantReward','flight','saveNow','audio','addToast','burst'],
  [],
);
const home=Object.freeze({x:(VALLEY.guard.tx+.5)*TILE,y:(VALLEY.guard.tz+.5)*TILE});
const distance=(a:Readonly<{x:number;y:number}>,b:Readonly<{x:number;y:number}>)=>Math.hypot(a.x-b.x,a.y-b.y);

export function createValleyEncounter(session:ReturnType<typeof valleyEncounterPort>){
  function populateValleyEncounter():boolean{
    const visit=session.valley;
    if(!visit||visit.studio||visit.monsters.length||session.pages.has(VALLEY_GUARD_MARK)||!session.entities.canSpawnMonsters(1))return false;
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
  function challengeKnight():boolean{
    const visit=session.valley;
    const point=(tile:typeof VALLEY.knight)=>({x:(tile.tx+.5)*TILE,y:(tile.tz+.5)*TILE});
    const where=point(VALLEY.knight);
    if(!visit||visit.studio||!session.quest.valleyChoice||session.mode!=='play'||
      distance(session.player,point(VALLEY.knightBanner))>=24||visit.data.query.circleBlocked(where.x,where.y,6)||
      visit.monsters.some(m=>m.fieldBoss==='broken_thread_knight')||!session.entities.canSpawnMonsters(1))return false;
    const knight=session.createMonster('goblin',where.x,where.y,'normal',{
      elite:true,fieldBoss:'broken_thread_knight',name:FIELD_BOSSES.broken_thread_knight.name,aggroR:148,attackCd:0,
    });
    if(session.areas.enrollValleyMonster(visit,knight))return true;
    session.entities.releaseMonster(knight);
    return false;
  }
  function challengeStudio():boolean{
    const visit=session.valley,key=visit?.studio?.room.key;
    if(!visit||!key||key==='foyer'||visit.monsters.length||session.mode!=='play')return false;
    const trial=STUDIO[key],spec=FIELD_BOSSES[trial.boss];
    const {x,y,radius,aggroR}=studioChallenge(key);
    if(Math.hypot(session.player.x-x,session.player.y-y)>=radius||!session.entities.canSpawnMonsters(1))return false;
    const weapon=session.gear.read().equipment.weapon;
    const stance=imitationStance(weapon);
    const name=key==='deep'?spec.name:spec.name+' · '+stance;
    const m=session.createMonster(spec.kind,trial.x,trial.y,'normal',{
      elite:true,name,imitation:stance,fieldBoss:trial.boss,aggroR,attackCd:0,
    });
    if(session.areas.enrollValleyMonster(visit,m))return true;
    session.entities.releaseMonster(m);
    return false;
  }
  function conjureEcho(){
    const visit=session.valley;
    if(!visit?.studio||visit.monsters.length!==1||!session.entities.canSpawnMonsters(1))return;
    const echo=session.createMonster('goblin',STUDIO_ECHO.x,STUDIO_ECHO.y,'normal',STUDIO_ECHO.stats);
    if(!session.areas.enrollValleyMonster(visit,echo))session.entities.releaseMonster(echo);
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
    if(session.mode==='play'&&session.valley&&!session.valley.studio&&Number.isFinite(dt)&&dt>0)nearby();
    const visit=session.valley;
    if(!visit||session.mode!=='play'||!Number.isFinite(dt)||dt<0)return;
    // Existing elite telegraph and movement commands. The player is only
    // perceived inside the northern patrol pocket so retreat to the south is real.
    for(const m of visit.monsters){
      if(session.mode!=='play')break;
      if(visit.studio&&!m.fieldBoss)continue;
      const wild=wildKind(m.kind);
      const knight=m.fieldBoss==='broken_thread_knight';
      if(knight&&(m.dead||Math.hypot(m.homeX-session.player.x,m.homeY-session.player.y)>148)){
        if(session.areas.leaveKnight(visit,m)){
          const withdrew=!m.dead;
          session.entities.releaseMonster(m);
          if(withdrew)present(()=>session.addToast('退出试战 · 可在断剑处再战',COLOR.cyan));
        }
        continue;
      }
      if(m.dead||!session.entities.advanceMonsterTimers(m,dt,wild||m.fieldBoss?'world':'dungeon')||
        session.entities.consumeMonsterStun(m,dt))continue;
      const actions=session.entities.monsterActions(m);
      if(!actions)continue;
      const near=m.fieldBoss?true:wild?Math.hypot(m.homeX-session.player.x,m.homeY-session.player.y)<=112:
        distance(session.player,home)<=VALLEY_GUARD.leash;
      const sight=near?session.player:null;
      const turn=monsterTurn(m,sight,dt,{behavior:()=>session.rng.behavior()},(visit.studio?.room??visit.data.query).circleBlocked);
      const before=m.attackT;
      if(!turn||!actions.worldTurn(turn,visit.studio?.room??visit.data))continue;
      if(finishedPuppetStroke(m.fieldBoss,before,m.attackT))conjureEcho();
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
    if(visit.studio){
      const key=visit.studio.room.key;
      if(!monster.fieldBoss||key==='foyer'){
        if (monster.echo) visit.studio.paper?.begin(monster,session.time);
        present(()=>session.burst(monster.x,monster.y,'#cfd0ef',8));
        return true;
      }
      const stage=STUDIO[key];
      for(const m of visit.monsters) {
        if(m!==monster && !m.dead && session.entities.defeatMonster(m,true) && m.echo)
          visit.studio.paper?.begin(m,session.time);
      }
      const first=session.pages.recordStudio(stage.mark);
      if(first)session.saveNow();
      present(()=>session.addToast(key==='gallery'?'真迹显现 · 东门进入深厅':key==='deep'?'颜色归还 · 东门进入终厅':
        studioProgress(session.pages.has).ending?'临摹结束 · 可从南门返回':'北侧画布 · 选择归宿',COLOR.gold));
      return true;
    }
    if(monster.fieldBoss==='broken_thread_knight'){
      const first=session.pages.defeatKnight();
      const kit=session.gear.collectKit('星火甲',session.rng.forge);
      const weapon=session.gear.collectHunt('boxing_gloves','boss',session.rng.hunt);
      const loot=weapon?.hunt ? huntQuality(weapon.hunt)+'拳套 #'+weapon.serial :
        session.gear.read().ownedWeapons.includes('apprentice_sword')?'猎装栏已满':'先取得学徒短剑';
      // One stable snapshot includes both the clue and the actual rolls. A save retry never rolls again.
      session.saveNow();
      present(()=>session.addToast(first?'断剑铭文 · 西南方的画室已开启':'骑士再战获胜',COLOR.gold));
      present(()=>session.addToast(kit+' · '+loot,COLOR.gold));
      present(()=>session.burst(monster.x,monster.y-10,'#ffda93',12));
      return true;
    }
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
  return {challengeStudio,challengeKnight,populateValleyEncounter,updateValleyGuard,settleValleyGuard};
}
