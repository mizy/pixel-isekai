import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../tools/workbench/frames.mjs';

const { bindHero, bindResidentLibrary, loadAssembly, withRecipe } = await load('assets');
const { sampleActorRig } = await load('animation');
const root = 'public/assets/';
const image = path => loadImage(root + path);
const data = async path => JSON.parse(readFileSync(root + path, 'utf8'));
const assembly=await loadAssembly(image,data);
const female=assembly.bases.female;
const pack={source:female.source,parts:[],clips:{}};
for(const [dir,v] of Object.entries(female.views)){
  const offset=pack.parts.length;
  pack.parts.push(...v.layers.map(l=>({...l,variants:[l.uv]})));
  for(const [id,frames] of Object.entries(v.frames))
    pack.clips[dir+'-'+id]=frames.map(rows=>rows.map(([i,x,y,r,sx,sy,a])=>[i+offset,x,y,r,sx,sy,...v.layers[i].pivot,a]));
}
const previous = globalThis.document;
let skin;
try {
  globalThis.document={createElement:()=>createCanvas(1,1)};
  skin=bindResidentLibrary(bindHero(await image('web/dawn-hero.webp')))[2];
} finally {
  if(previous===undefined)delete globalThis.document;
  else globalThis.document=previous;
}
const legacy = { width:2048, height:2048 };
const sheets = {cast:legacy,walk:legacy,skins:[,,skin],production:legacy,assembly};
const sample = (pose, assets=sheets) => sampleActorRig(assets,2,
  {dir:'down',phase:0,stride:.25,time:.25,moving:false,...pose},{x:0,y:0},1).live;

test('米拉八向使用五组高清分件，正面行走沿用同一高清比例，左右镜像，裙摆跟随动作',()=>{
  const views=new Set();
  for(let i=0;i<8;i++){
    const aimAngle=i*Math.PI/4;
    const pose={aimAngle,moving:true,sprint:true};
    const layers=sample(pose).layers;
    const head=layers.find(l=>l.name==='head');
    assert.equal(head.source,assembly.items.down.face.mira.head.source);
    assert.notEqual(head.source,pack.source);
    views.add(head.part.x+','+head.part.y);
    assert.equal(head.scaleX<0,i>=3&&i<=5);
    assert.equal(layers.filter(l=>l.name.startsWith('skirt')).length,6);
    const walk=sample({...pose,sprint:false});
    assert.equal(walk.layers.find(l=>l.name==='head').source,head.source);
    for (let stage=0;stage<3;stage++){
      const cut=sample({aimAngle,weapon:'iron_sword',strike:.1,stage});
      const blade=cut.layers.find(l=>l.name==='near-blade');
      assert.equal(blade.x,cut.nearHand.x);
      assert.equal(blade.y,cut.nearHand.y);
    }
  }
  assert.equal(views.size,5);
  for(const {variants} of pack.parts)for(const [x,y,w,h] of variants)
    assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=pack.source.width&&y+h<=pack.source.height);
});

test('米拉资源缺失或身份不匹配时不替换其他角色',async()=>{
  await assert.rejects(loadAssembly(async()=>null,data),/未加载/);
  assert.throws(()=>withRecipe(assembly,3,assembly.cast.mira),/身份/);
  assert.equal(assembly.cells[2].id,'mira');
});

test('居民按碰撞后的真实位移取向，停下后不继续使用移动朝向',async()=>{
  const {createResidents}=await load('characters');
  const {createCpuArena}=await load('memory');
  const owner=createResidents(createCpuArena(2048),1);
  const [mira]=owner.reset([{id:'mira',tx:12,tz:14,wander:true,range:20,speed:10}],
    {effects:()=>0,behavior:()=>0});
  const nav={routes:{},sample:()=>0,blocked:()=>false,move(p){p.x++;p.y--}};
  const far={x:0,y:0};
  owner.advance(mira,far,.1,12,nav);
  owner.advance(mira,far,4,12,nav);
  owner.advance(mira,far,.1,12,nav);
  assert.equal(mira.moveAngle,-Math.PI/4);
  owner.advance(mira,mira,.1,12,nav);
  assert.equal(mira.moveAngle,undefined);
  owner.dispose();
});

test('格伦使用壮硕体型，八向跑步含五个原始视角',async()=>{
  assert.equal(assembly.cells[4].id,'geln');
  assert.equal(assembly.cells[4].body,'sturdy');
  const textures=new Set();
  for(let i=0;i<8;i++){
    const rig=sampleActorRig({...sheets,skins:[,,,,skin]},4,
      {dir:'down',phase:0,stride:.25,time:.25,moving:true,sprint:true,aimAngle:i*Math.PI/4},{x:0,y:0},1);
    const head=rig.live.layers.find(l=>l.name==='head');
    assert.equal(head.source,assembly.bases.male.source);
    textures.add(head.part.x+','+head.part.y);
    assert.equal(head.scaleX<0,i>=3&&i<=5);
  }
  assert.equal(textures.size,5);
});

test('米拉跑步时头部锚点保持在肩线上方，落地与腾空均不探头',()=>{
  for(const dir of ['right','se','ne']){
    for(const frame of pack.clips[dir+'-run']){
      const pos=Object.fromEntries(frame.map(([i,x])=>[pack.parts[i].id,x]));
      const shoulder=dir==='right'?pos.nearArm:(pos.nearArm+pos.farArm)/2;
      assert(Math.abs(pos.head-shoulder)<(dir==='right'?10:16),dir+' 头肩错位');
    }
  }
});

test('米拉侧跑与斜跑交替摆臂，肘部随摆幅屈伸，后脚屈膝回收',()=>{
  const range=values=>Math.max(...values)-Math.min(...values);
  for(const dir of ['right','se','ne']){
    const frames=pack.clips[dir+'-run'].map(rows=>
      Object.fromEntries(rows.map(([i,x,y,r])=>[pack.parts[i].id,r])));
    assert.equal(frames.length,14);
    for(const [side,front] of [['near',0],['far',7]]){
      const reach=frames[front],back=frames[(front+7)%14];
      assert(reach[side]<0&&reach[side+'Arm']>0);
      assert(back[side]>0&&back[side+'Arm']<0);
      assert(range(frames.map(f=>f[side+'Hand']-f[side+'Arm']))>30);
      assert(Math.max(...frames.map(f=>f[side+'Boot']-f[side]))>55);
    }
    for(const [i,f] of frames.entries()){
      const opposite=frames[(i+7)%14];
      for(const key of ['Arm','Hand','Boot','']){
        assert(Math.abs(f['near'+key]-opposite['far'+key])<.01);
      }
    }
  }
});

test('米拉全动作无断层，接待手势从身前起落，鞠躬时双手靠拢',async()=>{
  const {inspect}=await import('../../.agents/skills/pixel-character-factory/scripts/quality.mjs');
  const {faults}=await inspect('public/assets/actors/bodies',{...pack,id:'female-base'});
  assert.deepEqual(faults,[]);
  const pose=rows=>Object.fromEntries(rows.map(([i,x,y,r])=>[pack.parts[i].id,{x,y,r}]));
  const hands=frame=>{
    const p=pose(frame);
    return ['near','far'].map(side=>p[side+'Hand'].r-p[side+'Arm'].r);
  };
  for(const dir of ['down','se','right','ne','up']){
    const rest=hands(pack.clips[dir+'-idle'][0]);
    for(const action of ['bow','greet','cheer']){
      const seq=pack.clips[dir+'-'+action];
      for(const frame of [seq[0],seq.at(-1)])hands(frame).forEach((r,i)=>{
        assert(Math.abs(r-rest[i])<3,dir+' '+action+' 收势突变');
      });
    }
  }
  const bow=pack.clips['down-bow'];
  const p=pose(bow[Math.floor(bow.length/2)]);
  assert(p.nearHand.r>40&&p.farHand.r< -40);
});

test('米拉正面跑步换脚时后肘外展，肩线交替侧倾且视线稳定',()=>{
  const poses=pack.clips['down-run'].map(rows=>Object.fromEntries(
    rows.map(([i,x,y,r])=>[pack.parts[i].id,{x,r}])));
  for(const [i,arm,sign] of [[0,'near',1],[7,'far',-1]]){
    const pose=poses[i];
    assert(sign*(pose[arm+'Hand'].x-pose[arm+'Arm'].x)>20);
    assert(sign*pose.body.r< -2);
  }
  assert(poses.every(p=>Math.abs(p.head.r)<1.5));
});
