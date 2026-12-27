import {load} from './load.mjs';
const {createCombat,FireHitScope}=await load('combat');
const {createCharacters}=await load('characters');
function scene(){
  const actors=createCharacters(2);
  const target=actors.spawn(100,12,18);
  const owner=createCombat({identify:id=>id.slot,tick:()=>2,damage:actors.applyDamage});
  return {actors,owner,target,get events(){return owner.events;},health:()=>actors.health(target)};
}
export function run(scenario){
  const a=scene(),b=scene();
  const projectile={};
  const hit=(id=projectile)=>a.owner.resolveFire(id,a.target,a.actors.position(a.target),10);
  let notifications=0,hpAtNotification;
  const record=()=>{notifications++;hpAtNotification=a.health();};
  const scope=FireHitScope(a.events);
  try{
    if(scenario==='noSubscribers'){hit();return {finalHp:a.health()};}
    if(scenario==='compatibility'){
      a.events.onFireHit(record);hit();const onFireHit=notifications;
      a.events.offFireHit(record);hit({});
      return {onFireHit,afterOffFireHit:notifications-onFireHit};
    }
    if(scenario==='isolated'){
      b.events.onHit(record);hit();
      return {otherSceneNotifications:notifications,otherSceneHp:b.health()};
    }
    if(scenario==='unsubscribe'){
      scope.onFireHit(record)();hit();
      const afterOff=notifications;
      scope.onFireHit(record);scope.dispose();hit({});
      const afterDispose=notifications;
      a.owner.enterScene();a.events.onHit(record);a.events.onHit(record);hit({});
      return {afterOff,afterDispose,afterReenter:notifications};
    }
    if(scenario==='publicEvents'){
      let received;
      a.events.onHit(event=>{received=event;});
      hit();
      return {canPublish:Object.keys(a.events).some(k=>!/^o(n|ff)/.test(k)),
        canMutateOwner:!Object.isFrozen(received)||!Object.isFrozen(received.position)||a.health()!==90};
    }
    scope.onFireHit(record);
    if(scenario==='cancelled')a.owner.cancel(projectile);
    const accepted=scenario==='rejected'?a.owner.resolveFire(projectile,b.target,{x:12,y:18},10):hit();
    if(scenario==='duplicate')hit();
    const result={notifications,finalHp:a.health()};
    if(scenario==='hit')return {...result,accepted,hpAtNotification};
    if(scenario==='rejected')return {...result,accepted};
    return result;
  }finally{scope.dispose();a.owner.destroy();b.owner.destroy();a.actors.dispose();b.actors.dispose();}
}
