import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';
const D=await load('data'),C=await load('combat');

test('面板和作战方案按同一成长、取整和防御规则结算',()=>{
  const origin={x:0,y:0},aim={x:1,y:0};
  for(const level of [1,2,3,8])for(const rank of [0,1,2,3])for(const atkBonus of [0,3,5]){
    const power={level,rank,atkBonus},growth=Math.floor((level-1)/2);
    assert.equal(D.attackPower(level,rank,rank,atkBonus),4+growth+3*rank+atkBonus);
    assert.equal(D.spellPower(level,rank),7+growth+2*rank);
    for(const [id,plan] of [
      ['jump_slash',C.planJumpSlash(origin,aim,null,power)],
      ['gust',C.planGust(aim,rank,level)],['crescent',C.planCrescent(power,1)],
      ['starlight',C.planStarlight(rank,level)],
    ])assert.equal(plan.dmg,D.strikePower(id,rank,level,atkBonus));
    assert.equal(D.starlightCharges(rank),rank>=2?2:1);
    assert.equal(D.crescentRadius(rank),C.planCrescent(power,1).radius);
  }
  assert.equal(D.incomingDamage(0,3,3),0);
  assert.equal(D.incomingDamage(5,3,3),1);
  assert.equal(D.incomingDamage(10,3,3),4);
});

test('事件只在所属实例内触发，旧退订不能删除新订阅，销毁立即阻止后续通知',()=>{
  const make=()=>C.createCombat({tick:()=>7,identify:()=>3,damage:(_,amount)=>amount});
  const a=make(),b=make(),seen=[];
  const hit=(owner,value)=>owner.resolveFire({}, {}, {x:0,y:0},value,false,'fire');
  const listen=e=>seen.push([e.damage,Object.isFrozen(e)]);
  assert.equal(a.events.fire,undefined);
  const stale=a.events.onHit(listen);
  a.events.offHit(listen);a.events.onHit(listen);a.events.onHit(listen);stale();
  assert.equal(hit(b,1),true);
  assert.equal(hit(a,0),false);
  const off=a.events.onHit(()=>a.destroy());
  a.events.onHit(()=>seen.push('late'));
  assert.equal(hit(a,2),true);off();
  a.events.onHit(listen);assert.equal(hit(a,3),false);
  b.events.onHit(listen);assert.equal(hit(b,4),true);
  assert.deepEqual(seen,[[2,true],[4,true]]);
  assert.equal(a.listenerCount(),0);
});
