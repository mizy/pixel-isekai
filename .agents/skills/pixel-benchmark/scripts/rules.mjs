import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
import {resolve} from 'node:path';
import {world,data} from '../../../../scripts/simulation/rules.mjs';

const rule=(id,title,run)=>({id,title,scope:'统一规则',run});
const body=(vx=6000)=>({x:0,y:100,z:18,vx,vy:0,vz:0,gravity:0,mass:1,radius:2,material:'stone'});
const sphere=(x,dx=0,y=100)=>({from:{x,y,z:18},to:{x:x+dx,y,z:18},radius:3});
const shoot=(targets,v=6000)=>world.advanceBallistic(body(v),targets,()=>false,world.STEP_SECONDS);
function within(fn){
  const s=world.createPhysicsScene();
  const events=[];
  s.on(e=>events.push(e));
  const host={actors:[],blocked:()=>false,eligible:()=>true,settle:()=>assert.fail('unexpected contact')};
  try{return fn(s,events,ticks=>s.advance(ticks*world.STEP_SECONDS,host))}finally{s.dispose()}
}
const crate=s=>s.spawn(data.BODIES.crate,{x:100,y:100});
const load=async name=>(await runnerImport(resolve('src',name,'index.ts'),{configFile:false})).module;
export const rules=[
  rule('CCD-001','高速物体一步跨越细目标仍受阻',({metrics})=>{
    const r=shoot([sphere(50)]);
    assert.equal(r.kind,'impact');
    metrics.normalSpeed=r.contact.normalSpeed;
    assert.equal(metrics.normalSpeed,6000);
    assert.equal(shoot([sphere(50,0,106)]).kind,'flight');
  }),
  rule('CCD-002','首个命中与候选顺序无关',()=>{
    const a=sphere(30),b=sphere(90);
    for(const list of [[a,b],[b,a]])assert.equal(shoot(list).target,a);
  }),
  rule('CCD-003','同相对速度、同入射角的冲击一致',()=>{
    const a=shoot([sphere(50)],3600),b=shoot([sphere(50,10)],4200);
    for(const r of [a,b])assert.equal(r.kind,'impact');
    assert.equal(a.contact.normalSpeed,b.contact.normalSpeed);
    assert.equal(shoot([sphere(50,100)]).kind,'flight');
  }),
  rule('GRD-001','网格跨负坐标、相同距离择低 ID 和过滤目标',()=>{
    const g=world.createTargetGrid(16);
    const hit=valid=>g.first({x:-100,y:0},{x:100,y:0},valid);
    for(const id of [7,3,8])g.update(id,id===8?60:-16,0,5);
    assert.equal(hit(()=>true).id,3);
    assert.equal(hit(id=>id!==3).id,7);
    assert.equal(hit(id=>id===8).id,8);
    assert.equal(hit(()=>false),null);
  }),
  rule('GRD-002','移动跨格、移除、清空后没有幽灵碰撞',()=>{
    const g=world.createTargetGrid(16);
    const hit=y=>g.first({x:-100,y},{x:100,y},()=>true);
    g.begin();g.update(1,-29,0,4);g.update(2,44,0,4);g.end();
    assert.equal(hit(0).id,1);
    g.begin();g.update(2,44,35,4);g.end();
    assert.equal(hit(0),null);assert.equal(hit(35).id,2);
    g.clear();assert.equal(hit(35),null);
  }),
  rule('GRD-003','广相筛选对照独立线段距离穷举，无漏选',({metrics})=>{
    const g=world.createTargetGrid(32),N=512;
    const points=Array.from({length:N},(_,id)=>({id,x:id*37%501-250,y:id*71%509-254,radius:1+id%12}));
    points.forEach(g.add);
    let overlaps=0;
    for(let i=0;i<128;i++){
      const x=-270,y=i*43%511-255,dx=540,dy=i*17%241-120;
      const ids=[];
      g.candidates({x,y},{x:x+dx,y:y+dy},3,ids);
      const set=new Set(ids);
      assert.equal(set.size,ids.length);
      for(const p of points){
        const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy)));
        if(Math.hypot(x+t*dx-p.x,y+t*dy-p.y)<=p.radius+3){
          overlaps++;assert.ok(set.has(p.id),'sweep '+i+' missed '+p.id);
        }
      }
    }
    assert.ok(overlaps>0);Object.assign(metrics,{pairs:128*N,overlaps});
  }),
  rule('FX-001','重复燃烧不叠加，四次周期伤害且只销毁一次',({metrics})=>within((s,events,step)=>{
    const ref=crate(s);
    assert.ok(s.expose(ref,'fire',1));step(10);
    assert.equal(s.expose(ref,'fire',1),false);
    step(109);assert.ok(s.get(ref));step(61);
    assert.equal(s.get(ref),null);
    metrics.burn=events.filter(e=>e.effect==='burn').map(e=>e.tick);
    assert.deepEqual(metrics.burn,[30,60,90,120]);
    assert.equal(events.filter(e=>e.kind==='destroyed').length,1);
  })),
  rule('FX-002','冻结在固定步边界失效，重复施加不延长',()=>within((s,events,step)=>{
    const ref=crate(s);
    s.expose(ref,'water',1);assert.ok(s.expose(ref,'ice',1));step(179);
    assert.ok(s.get(ref).frozen);
    assert.equal(s.expose(ref,'ice',1),false);
    step(1);assert.ok(!s.get(ref).frozen);
    assert.equal(events.filter(e=>e.effect==='thaw').length,1);
  })),
  rule('FX-003','熄灭后剩余燃烧计时不能继续扣耐久',()=>within((s,events,step)=>{
    const ref=crate(s);
    s.expose(ref,'fire',1);step(29);s.expose(ref,'water',2);step(180);
    assert.equal(s.get(ref).integrity,data.BODIES.crate.durability);
    assert.equal(events.filter(e=>e.effect==='burn').length,0);
  })),
  rule('FX-004','冰冻碎裂的伤害倍率仅生效一次',({metrics})=>within((s,events)=>{
    const ref=crate(s);
    s.expose(ref,'water',0);s.expose(ref,'ice',0);
    const damage=()=>{
      const before=s.get(ref).integrity;
      const box=s.get(ref);
      const y=box.y-box.z;
      const tangent=s.trace({x:60,y:y+box.radius},{x:150,y:y+box.radius});
      if(tangent)assert.equal(s.strike(tangent,{material:'stone',vx:90,vy:0,mass:1},1),false);
      assert.equal(s.get(ref).integrity,before);
      const hit=s.trace({x:60,y},{x:150,y});
      assert.ok(hit);
      const drive={material:'stone',vx:90,vy:0,mass:1};
      assert.ok(s.strike(hit,drive,1));
      assert.equal(s.strike(hit,drive,1),false);
      return before-s.get(ref).integrity;
    };
    metrics.damage=[damage(),damage()];
    assert.ok(metrics.damage[1]>0);
    assert.equal(metrics.damage[0],2*metrics.damage[1]);
    assert.equal(events.filter(e=>e.effect==='shatter').length,1);
  })),
  rule('FX-005','范围效果受遮挡和半径限制',()=>within(s=>{
    const refs=[80,120,180].map(x=>s.spawn(data.BODIES.crate,{x,y:100}));
    s.exposeArea({x:96,y:100},60,'fire',0,x=>x>105);
    assert.deepEqual(refs.map(r=>!!s.get(r).burning),[true,false,false]);
    s.exposeArea({x:96,y:100},60,'fire',0,()=>false);
    assert.deepEqual(refs.map(r=>!!s.get(r).burning),[true,true,false]);
  })),
  rule('EQP-001','精英与首领百格品质分布，五档独立核对',({metrics})=>{
    for(const source of ['elite','boss']){
      const counts=[0,0,0,0,0];
      for(let t=0;t<100;t++){
        let first=true;
        const h=data.rollHuntWeapon(source,()=>first?(first=false,(t+.5)/100):.5);
        assert.deepEqual(data.readHuntRoll(h),h);
        counts[Object.values(h).filter(n=>n>0).length]++;
      }
      metrics[source]=counts;
      assert.deepEqual(counts,source==='elite'?[20,40,30,9,1]:[0,20,45,30,5]);
    }
  }),
  rule('EQP-002','猎装满栏不占首领格、不额外抽词条、不丢物品',async()=>{
    const {createEquipment}=await load('equipment');
    const g=createEquipment();g.grantWeapon();
    const draw=()=>.9,fail=()=>assert.fail('overflow RNG');
    for(let i=0;i<6;i++)assert.ok(g.collectHunt('hunting_bow','elite',draw));
    const full=g.read();
    assert.equal(g.collectHunt('oak_staff','elite',fail),undefined);
    assert.deepEqual(g.read(),full);
    assert.ok(g.collectHunt('oak_staff','boss',draw));
    const extra=g.read();
    assert.equal(g.collectHunt('boxing_gloves','boss',fail),undefined);
    assert.deepEqual(g.read(),extra);
  }),
  rule('EQP-003','锁定与选中编号经过存档往返仍相互独立',async()=>{
    const {createEquipment}=await load('equipment');
    const {defaultSave,parseSaveJson}=await load('saves');
    const g=createEquipment();g.grantWeapon();
    const a=g.collectHunt('hunting_bow','elite',()=>0),b=g.collectHunt('hunting_bow','boss',()=>.99);
    assert.notEqual(a.serial,b.serial);
    g.setLocked(b.serial,true);g.cycleWeapon(0);
    const old=g.read(),r=parseSaveJson(JSON.stringify({...defaultSave(1),...old}),1);
    assert.ok(r.ok);g.restore(r.data);
    assert.deepEqual(g.read().equipment.copies,old.equipment.copies);
    assert.equal(g.read().equipment.copies.selected,b.serial);
    assert.equal(g.requestRemoval(b.serial),false);
  }),
];
