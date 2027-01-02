import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {readFileSync} from 'node:fs';
import {load} from '../../tools/workbench/frames.mjs';
const moduleAt = async path => (await runnerImport(resolve('src/graphics/'+path+'.ts'),{configFile:false})).module;
const {cutIndex}=await moduleAt('materials/actor-atlas');
const {resolvePose}=await moduleAt('sprites/actor-poses');
const {createFrameExtractor}=await moduleAt('extraction/frame');

test('合图只复制一次同源区域，保留小数 UV，超限回退，切场释放',()=>{
  const index=cutIndex(8,1), source={width:16,height:16};
  const ref={source,frame:{x:2.1,y:3.25,width:3.6,height:3.5}};
  const copies=[];
  const copy=(...args)=>copies.push(args);
  const first=index.get(ref,copy);
  assert.deepEqual(first,{page:0,dx:-2,dy:-3});
  assert.equal(index.get({...ref,frame:{...ref.frame,x:2.2}},copy),first);
  assert.deepEqual(copies[0].slice(2),[2,3,4,4]);
  assert.equal(copies.length,1);
  assert.notEqual(index.get({...ref,source:{...source}},copy),first);
  assert.equal(index.get({source,frame:{x:0,y:0,width:8,height:8}},copy),undefined);
  assert.equal(index.get({source,frame:{x:15,y:0,width:2,height:1}},copy),undefined);
  assert.equal(index.count,2);
  index.clear();
  assert.equal(index.count,0);
  assert.deepEqual(index.get({source,frame:{x:0,y:0,width:8,height:8}},copy),{page:0,dx:0,dy:0});
});

test('密集排序重用索引时，换位、同深度、插入、离屏和删除仍等同全量排序',()=>{
  const extract=createFrameExtractor();
  const sprites=Array.from({length:1100},(_,i)=>({id:String(i),x:7,y:2,sortY:i%12}));
  const check=()=>{
    const input={camera:{x:0,y:0},viewport:{logicalWidth:300,logicalHeight:200},ground:[],sprites};
    const actual=extract.extract(input,300,200).sprites;
    const expected=sprites.filter(s=>s.x>0).sort((a,b)=>a.sortY-b.sortY||(a.id<b.id?-1:a.id>b.id?1:0));
    assert.deepEqual(actual,expected);
  };
  check();check();
  sprites[4].sortY=-10;
  sprites[12].id='zzz';
  check();
  sprites[25].x=-500;
  sprites.splice(7,0,{...sprites[14],sortY:-20});
  check();
  sprites.splice(2,200);
  check();
});

test('23 套搭配八向行走和待机的 GPU 端点还原 CPU 姿态，换装重建，特殊动作走独立求解',async()=>{
  const {loadAssembly,bindHero,bindResidentLibrary,residentLooks,withRecipe}=await load('assets');
  const {sampleActorRig,createResidentPoses}=await load('animation');
  const {loadImage,createCanvas}=await import('@napi-rs/canvas');
  const assembly=await loadAssembly(path=>({path}),path=>JSON.parse(readFileSync('public/assets/'+path)));
  const hero=await loadImage('public/assets/web/dawn-hero.webp');
  const prior=globalThis.document;
  let skins;
  try{
    globalThis.document={createElement:()=>createCanvas(1,1)};
    skins=bindResidentLibrary(bindHero(hero));
  }finally{
    if(prior===undefined)delete globalThis.document;
    else globalThis.document=prior;
  }
  const sheets={assembly,skins};
  const production=await loadImage('public/assets/actors/production.webp');
  const live={...sheets,production};
  const sample=createResidentPoses(.85);
  const origin={x:32,y:78};
  const pose={dir:'down',time:.437,stride:.703,phase:.03,moving:true};
  const check=(assets,cell,p)=>{
    const motion=sample(assets,cell,p);
    const cpu=sampleActorRig(assets,cell,p,origin,.85).live.layers;
    assert.equal(motion.parts.length,cpu.length);
    for(const [i,part] of motion.parts.entries()){
      const actual=resolvePose({...origin,...part,ratio:motion.ratio});
      const a=cpu[i];
      assert.equal(part.name,a.name);
      assert.equal(part.texture.source,a.source);
      for(const [key,expected] of Object.entries({x:a.x,y:a.y,width:a.part.width*Math.abs(a.scaleX),
        height:a.part.height*a.scaleY,rotation:a.rotation,alpha:a.alpha,
        anchorX:a.part.pivotX/a.part.width,anchorY:a.part.pivotY/a.part.height}))
        assert(Math.abs(actual[key]-expected)<1e-6,cell+'/'+a.name+'/'+key);
      assert.equal(actual.mirrorX,a.scaleX<0);
    }
  };
  for(const {cell} of residentLooks)for(let i=0;i<8;i++)for(const moving of [true,false])
    for (const assets of [sheets,live]) check(assets,cell,{...pose,moving,aimAngle:i*Math.PI/4});
  const mira=assembly.cast.mira;
  check({...sheets,assembly:withRecipe(assembly,2,{...mira,slots:{...mira.slots,hair:'navy',hat:'none'}})},2,pose);
  for(const extra of [{weapon:'iron_sword'},{flash:true},{customClip:{id:'greet',seconds:.3}},{jump:.5}])
    assert.equal(sample(sheets,2,{...pose,...extra}),undefined);
});

const {residentOrder,expandResident}=await moduleAt('sprites/resident-order');
test('同深度按层交错，按行复用，行或穿戴层数改变立即重建',()=>{
  const order=residentOrder();
  const a={y:10,resident:{parts:[{},{}]}}, b={y:10,resident:{parts:[{}]}};
  const items=[a,b];
  const check=(dirty,expected)=>{
    const result=order(items,0,2);
    assert.equal(result.dirty,dirty);
    assert.deepEqual([...result.codes.slice(0,result.count)],expected);
  };
  check(true,[0,256,1,257,2]);
  check(false,[0,256,1,257,2]);
  b.y=11;
  check(true,[0,1,2,256,257]);
  b.resident.parts.push({});
  check(true,[0,1,2,256,257,258]);
});
test('混合后的 CPU 回退保留脚底偏移，遮挡物穿插只展开相邻行',()=>{
  const part=x=>{
    const from={x,y:0,width:1,height:1,rotation:0,anchorX:0,anchorY:0,alpha:1};
    return {name:'hand',tween:{from,to:{...from,x:x+2}}};
  };
  const a={id:'a:shadow',x:20,y:30,sortY:29.998,resident:{ratio:.5,parts:[part(1)],
    blend:{ratio:1,weight:.25,parts:[part(4)]}}};
  const list=[];
  expandResident(a,s=>list.push(resolvePose(s)));
  assert.equal(list[1].x,23);
  const b={...a,id:'b:shadow',y:40,sortY:39.998};
  const input={camera:{x:0,y:0},viewport:{logicalWidth:300,logicalHeight:200},ground:[],
    sprites:[a,b,{id:'wall',x:20,y:29.999}]};
  const frame=createFrameExtractor().extract(input,300,200);
  assert.deepEqual(frame.sprites.map(s=>s.id),['a:shadow','wall','a:body:hand','b:shadow']);
  assert.equal(frame.sprites[3],b);
});

test('相邻角色脚底相差千分之一像素时，索引顺序等于展开后逐件排序',async()=>{
  const {compareDepth}=await moduleAt('extraction/frame');
  const order=residentOrder();
  const items=[10,10,10.00001,10.001,10.002,11].map((y,i)=>({
    id:i+':shadow',y,sortY:y-.002,resident:{parts:[{name:'head'},{name:'hair'}]},
  }));
  for(const y of [10.001,10.0019,10.002]){
    items[3].y=y;
    items[3].sortY=y-.002;
    const list=[];
    items.forEach((a,i)=>{
      let layer=0;
      expandResident(a,s=>list.push({...s,code:i*256+layer++}));
    });
    const {codes,count}=order(items,0,items.length);
    assert.deepEqual([...codes.slice(0,count)],list.sort(compareDepth).map(s=>s.code));
  }
});

test('动作表拒绝越界和环形父骨，同一姿态只上传一次，换装仅追加新范围',async()=>{
  const {residentTable}=await moduleAt('sprites/resident-table');
  const updates=[];
  function Buffer({data}){
    return {data,update:(...args)=>updates.push(args)};
  }
  const table=residentTable({Buffer,BufferUsage:{STORAGE:1,COPY_DST:2}},{get:()=>({dx:0,dy:0,page:0})});
  const key={x:1,y:2,width:4,height:3,rotation:0,alpha:1,anchorX:.5,anchorY:1};
  const part={parent:-1,tween:{from:key,to:key},texture:{frame:key}};
  const parts=[part,{...part,parent:0}];
  assert.equal(table.resolve([{...part,parent:0}]),-1);
  assert.equal(table.resolve([{...part,parent:1}]),-1);
  assert.equal(table.resolve(Array(255).fill(part)),-1);
  assert.equal(table.resolve(parts),0);
  table.upload();
  table.begin();
  assert.equal(table.resolve(parts),0);
  table.upload();
  assert.equal(table.bytes,0);
  assert.equal(table.resolve([part]),2);
  table.upload();
  assert.deepEqual(updates,[[192,0],[96,192]]);
});

test('战斗保留 CPU 时间线，各武器三段在首个到达命中时间的逻辑帧只触发一次',async()=>{
  const {load}=await import('./load.mjs');
  const {WEAPONS,weaponStage}=await load('data');
  const {swordHitDue}=await load('combat');
  for(const weapon of WEAPONS)for(let stage=0;stage<3;stage++){
    const {hitAt,dur}=weaponStage(weapon,stage);
    const events=[];
    for(let tick=0;tick<=Math.ceil(dur*60)+1;tick++){
      if(swordHitDue({elapsed:tick/60,hitAt,hitDone:events.length>0}))events.push(tick);
    }
    assert.deepEqual(events,[Math.ceil(hitAt*60)],weapon.id+' stage '+stage);
  }
});
