import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
const here=path.dirname(fileURLToPath(import.meta.url)),chapter=path.dirname(here),root=path.resolve(chapter,'../..');
const mod=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;
const read=f=>JSON.parse(fs.readFileSync(f,'utf8')),sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'),rel=f=>path.relative(root,f);
const {createWorldQuery}=await mod('src/world/generation/layout.ts');
const {ST,TILE,POIS,FOREST_TRAVELER_ID,forestTravelerPresentation,travelerHomecomingLines,LAKE_WATCHER}=await mod('src/data/index.ts');
const {townRoutes,townWeather}=await mod('src/data/characters/routes.ts');
const {residentCell,portraitHdImage}=await mod('src/assets/loading/art.ts');
const {planTownDialogue}=await mod('src/dialogue/town.ts');
const world=createWorldQuery('full'),spawns=new Map(world.npcSpawns.map(n=>[n.id,n]));
assert.equal(world.npcSpawns.length,spawns.size);
const directions=['down','se','right','ne','up','nw','left','sw'];
const roles=[
 ['D01','mira','D01','登记册翻页、接待及引导'],
 ['D02','roland','D02','原警戒转盘问'],
 ['D03','geln','E3-D03','原锤砧接触与锻打'],
 ['D04','luna','D04','读书、施法示范（B03同身份）'],
 ['D05','aila','D05-B10','看稿、运笔与绘图教学（B10同工程）'],
 ['D06','lily','D06-D07','整理货架与递交'],
 ['D07','rosa','D06-D07','擦桌、递饮品'],
 ['D08','vera','D08-D13','整理药草与采药'],
 ['D09','balo','D09-D10','盘点与搬运'],
 ['D10','bain','D09-D10','站岗与巡视'],
 ['D11','tom','D11-D12','散步与交流'],
 ['D12','pip','D11-D12','坐下、喝酒、闲聊'],
 ['D13','nico','D08-D13','采药与招手'],
 ['D14','farmer','D14-D15','锄地与收菜'],
 ['D15','town_child','D14-D15','跑动与玩球'],
 ['D16','ranger','D16','观察、警戒、指路；沿用已有弓程序'],
 ['D17','lake_watcher','D17','原晒网人抛竿、收竿与交谈'],
 ['D18','traveler_forest','D18','原旅人看地图、休息；非新NPC'],
 ['D19','forest_hunter','D19','蹲伏观察与追踪脚印'],
 ['D20','ruins_scholar','D20','阅读、记录与调查残片']
];
assert.equal(roles.length,20);
const portraitDir=path.resolve(root,'public/assets/ai/portraits-hd');
const portraitKeys=fs.readdirSync(portraitDir).filter(f=>f.endsWith('.png')).map(f=>f.slice(0,-4));
const sentinels=Object.fromEntries(portraitKeys.map(k=>[k,Object.freeze({key:k})]));
const sharedSlots=Object.entries(Object.groupBy(world.npcSpawns,n=>n.portrait)).filter(([,items])=>items.length>1).map(([slot,items])=>({slot:Number(slot),portraitKey:portraitHdImage({portraitsHd:sentinels},Number(slot))?.key??null,fallbackResidentCell:residentCell(null,items[0]),ids:items.map(n=>n.id),rule:'当前原共享槽；绝不能仅覆盖该槽实现某单一候选身份'})).sort((a,b)=>a.slot-b.slot);
assert(sharedSlots.some(r=>r.slot===17&&r.ids.includes('lake_watcher')&&r.ids.includes('vera')));
const center=([x,z])=>[x*TILE+TILE/2,z*TILE+TILE/2];
const check=tile=>{const px=center(tile);return {tile,px,clearStatic:!world.circleBlocked(...px,5),surface:world.surfaceAt(Math.floor(tile[0]),Math.floor(tile[1]))}};
const facts=(stage,ready)=>({stage,kills:stage>=ST.CLEAR?2:0,epilogue:stage===ST.EPILOGUE,anchorPatrolRewarded:false,firstPageFinalized:stage===ST.EPILOGUE,fireLearned:ready,rewriteUnlocked:stage>ST.AILA,captured:stage>=ST.ANCHORS?2:0,coin:ready?30:0,reserve:20,gearStatus:ready?'样例装备已齐':'样例装备未齐',hasSword:ready,swordPrice:12,hasOutfit:ready,outfitPrice:8,side:ready?'lit':'idle',sideGoal:'',forestTraveler:ready?'directed':undefined,lakeWatch:{fishing:ready,stone:ready,moon:false,staff:false,moonOpen:ready}});
const newIdentity=read(path.join(chapter,'D14-D15/identities.json')).identities;
const framingFile=path.join(here,'portrait-framing.json');const framing=fs.existsSync(framingFile)?read(framingFile).receipt:[];
const binding=[];
for(const [task,id,folder,goal] of roles){
 const d=path.join(chapter,folder),studio=read(path.join(d,'studio.json')),s=studio.find(x=>x.factory==='actor'&&x.kind==='project'&&x.target===id);
 assert(s&&s.views&&s.version,[task,id,'project missing']);assert.deepEqual(Object.keys(s.views).sort(),directions.slice().sort());
 const variants=directions.map(direction=>{
  const f=path.join(d,s.views[direction],'project.json'),p=read(f);
  assert(p.clips&&Object.keys(p.clips).length>0,[id,direction]);
  return {direction,project:rel(f),sha256:sha(f),clips:Object.keys(p.clips).sort(),parts:p.parts?.length??null,feet:s.feet?.[direction]??null};
 });
 assert.equal(new Set(variants.map(v=>v.project)).size,8);
 assert(variants.every(v=>JSON.stringify(v.clips)===JSON.stringify(variants[0].clips)),[id,'clip contract differs by direction']);
 const b={task,id,goal,studio:rel(path.join(d,'studio.json')),review:rel(path.join(d,'review.html')),factoryVersion:s.version,variants,commonMotion:'D.A2 通用角色动作/交互为独立重定向候选；具体正式绑定由主会话处理，不自动登记。'};
 assert(fs.existsSync(path.join(root,b.review)),b.review);
 const s0=spawns.get(id);
 const portrait=studio.find(x=>x.factory==='actor'&&x.kind==='portrait'&&x.target===id);
 if(portrait){const f=path.join(d,portrait.image);assert(fs.existsSync(f),f);b.portraitCandidate={path:rel(f),sha256:sha(f),version:portrait.version};}
 const framed=framing.find(x=>x.id===id);if(framed){assert(b.portraitCandidate&&framed.sourceSha256===b.portraitCandidate.sha256,[id,'source mismatch']);const f=path.join(here,framed.packed);assert.equal(sha(f),framed.packedSha256);b.framedPortrait={path:rel(f),sha256:sha(f),factoryVersion:id+'-headshoulder-v2',sourceUnchanged:true,note:'80逻辑像素优先审阅头像近景构图，保留旧半身源稿，不扩新角色、不先分配正式槽'};}
 if(s0){
   b.kind='existing-npc';b.name=s0.name;b.registered=true;b.source='src/world/generation/spawns.ts + createWorldQuery(full)';b.spawn={...s0};b.anchorCheck=check([s0.tx,s0.tz]);assert(b.anchorCheck.clearStatic,[id,'original spawn blocked']);
   const key=portraitHdImage({portraitsHd:sentinels},s0.portrait)?.key??null;assert(key,[id,'portrait missing']);
   b.originalBinding={slot:s0.portrait,portraitKey:key,path:rel(path.join(portraitDir,key+'.png')),residentCell:residentCell(null,s0),sharedWith:world.npcSpawns.filter(n=>n.portrait===s0.portrait).map(n=>n.id)};
   b.originalBinding.sha256=sha(path.join(root,b.originalBinding.path));
   if(id==='lake_watcher'){assert.equal(key,'vera');assert(b.portraitCandidate);b.bindingNote='原D17暂用薇拉槽17及10号居民格；专属缇雅头像必须由同一身份路由绑定，不能覆盖vera、槽17或增设第二个晒网人。';}
   else {assert.equal(key,id);b.bindingNote='原角色身份、肖像索引和正式槽保持；仅新增候选动作或表达，绝不改变同槽原其他身份。';}
   const exp=path.join(chapter,'D.A4-expressions',id,'receipts.json');const expRoot=path.join(chapter,'D.A4-expressions',id);
   if(fs.existsSync(path.join(expRoot,'speak.png'))){b.expressions=['speak','think','surprise'].map(x=>({name:x,path:rel(path.join(expRoot,x+'.png')),sha256:sha(path.join(expRoot,x+'.png'))}));}
   const route=townRoutes[id];b.activity=route?{kind:'existing-scheduled-route',route,stopChecks:route.stops.map(check),scope:'只记录原实际路线止点; 不能从静态点检查推断复杂路径或无怪风险'}:
     {kind:s0.wander?'existing-wander':'fixed-anchor',rangePx:s0.range,speedPxPerSecond:s0.speed,scope:'保持原活动范围；专属表演只在原活动位置被触发，未写入实际驱动'};
   b.dialogue={source:'src/dialogue/town.ts#planTownDialogue',fixtures:[]};
   for(const [stageName,stage] of Object.entries(ST))for(const ready of [false,true]){
      const plan=planTownDialogue(id,facts(stage,ready));assert(plan.kind==='say'||plan.kind==='shop');
      if(plan.kind==='say')assert(plan.lines.length>0);
      b.dialogue.fixtures.push({stageName,stage,ready,kind:plan.kind,after:plan.after??null,shop:plan.shop??null,lines:plan.lines??[]});
   }
   if(id==='balo'){
     assert(b.dialogue.fixtures.every(x=>x.kind==='shop'&&x.shop==='balo'));
     b.dialogue.note='原商店计划恒为balo。实际townDialogue adapter 在07:00前/21:00后返回原收摊台词，独立候选不新增对白或商店；打开和营业小时由原规则控制。';
     b.dialogue.weatherBoundary=[6,7,12,20,21,23].map(h=>({hour:h,...townWeather(h)}));
   }
   if(id==='lake_watcher'){
     b.dialogue.extraFactsMatrix=[];
     for(const fishing of [false,true])for(const stone of [false,true])for(const moon of [false,true])for(const staff of [false,true])for(const moonOpen of [false,true]){
      const f={fishing,stone,moon,staff,moonOpen};
      const plan=planTownDialogue(id,{...facts(ST.ANCHORS,true),lakeWatch:f});
      assert.equal(plan.kind,'say');assert.equal(plan.after,null);
      b.dialogue.extraFactsMatrix.push({facts:f,lines:plan.lines});
     }
   }
 }else if(id===FOREST_TRAVELER_ID){
   const poi=POIS.find(x=>x.id===id);assert(poi&&poi.kind==='traveler');assert(!s0);
   b.kind='existing-story-poi';b.registered=false;b.name='梵恩';b.source='src/data/maps/discoveries.ts';b.originalPoi={id:poi.id,name:poi.name,area:poi.area,kind:poi.kind,tx:poi.tx,tz:poi.tz,text:poi.text,doneText:poi.doneText,verb:poi.verb};
   b.anchorCheck=check([poi.tx,poi.tz]);b.candidateIdentity=read(path.join(d,'identity.json'));
   assert(b.portraitCandidate);b.bindingNote='原POI和归来事件的同一身份；不得加入npcSpawns、不得在变成断碑后继续显示活人、不得重复奖励。';
   b.originalBinding=null;
   b.dialogue={source:'forestTravelerPresentation, travelerHomecomingLines',first:poi.text,after:[]};
   for(const outcome of [undefined,'helped','directed','rested']){
     const presentation=forestTravelerPresentation(outcome);
     assert.equal(presentation.kind,outcome==='directed'||outcome==='rested'?'stele':'traveler');
     b.dialogue.after.push({outcome:outcome??'unset',presentation,homecoming:['idle','lit','engraved'].map(side=>({side,lines:travelerHomecomingLines(outcome,side)})),shouldShowActor:presentation.kind==='traveler'});
   }
 }else{
   const candidate=folder==='D14-D15'?newIdentity.find(n=>n.id===id):read(path.join(d,'identity.json'));
   assert(candidate&&b.portraitCandidate);
   b.kind='unregistered-candidate';b.registered=false;b.name=candidate.name;b.source=folder==='D14-D15'?rel(path.join(d,'identities.json')):rel(path.join(d,'identity.json'));b.candidateIdentity=candidate;b.originalBinding=null;
   const spawn=candidate.spawnTile??candidate.candidateAnchor,route=candidate.activityTiles??candidate.candidatePatrol;
   assert(spawn&&route);b.anchorCheck=check(spawn);assert(b.anchorCheck.clearStatic);
   const expanded=[];
   for(let i=1;i<route.length;i++){
    const [x,z]=route[i-1],[X,Z]=route[i];assert(x===X||z===Z);
    const len=Math.max(Math.abs(X-x),Math.abs(Z-z)),dx=Math.sign(X-x),dz=Math.sign(Z-z);
    for(let j=0;j<=len;j++){const a=check([x+dx*j,z+dz*j]);assert(a.clearStatic,[id,a]);expanded.push(a);}
   }
   b.activity={kind:'candidate-static-route',route,checks:expanded,scope:'静态5px圆与原地形核验，不承诺实际安全或正式路径；未创建NPC也未改共享状态'};
   b.bindingNote='候选身份尚未在正式NPC列表，待独立ID及头像路由登记；不可给原公开头像槽任意赋值、不可新增任务和奖励、只能使用指定地点。';
   b.dialogue={source:b.source,first:candidate.first??candidate.firstDialogueCandidate,daily:candidate.daily??candidate.repeatDialogueCandidate,stageNote:candidate.chapterChange??candidate.runtimeBoundary};
   assert(b.dialogue.first&&b.dialogue.daily);
 }
 binding.push(b);
}
assert.equal(binding.filter(b=>b.kind==='existing-npc').length,15);
assert.equal(binding.filter(b=>b.kind==='existing-story-poi').length,1);
assert.equal(binding.filter(b=>b.kind==='unregistered-candidate').length,4);
assert.equal(binding.reduce((n,x)=>n+x.variants.length,0),160);
assert.equal(binding.filter(b=>b.portraitCandidate).length,6);
assert.equal(binding.filter(b=>b.expressions).length,5);
const stamp={gameBase:'044b3a342ed512b6daf0f3629c3009b348b70e58',candidateBase:'c1f2d1b37220f2b120f5b4727ca7d6f64b64254e',scope:'只读实际地图、实际对白计划函数、候选文件与槽位解析；未执行游戏交互、奖励或改存档；静态定位不等于正式角色绑定',sourceFiles:['src/world/generation/spawns.ts','src/world/generation/layout.ts','src/data/characters/routes.ts','src/characters/npcs/residents.ts','src/dialogue/town.ts','src/application/sessions/townDialogue.ts','src/data/maps/discoveries.ts','src/assets/loading/art.ts'].map(f=>({file:f,sha256:sha(path.join(root,f))})),worldNpcCount:world.npcSpawns.length,sharedSlots,extras:world.npcSpawns.filter(n=>!roles.some(x=>x[1]===n.id)).map(n=>({id:n.id,name:n.name,slot:n.portrait,reason:'不在此次20目标内，不新增或改写其身份'})),counts:{roles:20,existingNpc:15,existingPoi:1,newCandidates:4,sourcePortraits:14,candidatePortraits:6,framedPortraits:binding.filter(x=>x.framedPortrait).length,expressionRoles:5,views:160,dialogueFixtures:binding.filter(x=>x.kind==='existing-npc').reduce((n,x)=>n+x.dialogue.fixtures.length,0),lakeFacts:binding.find(x=>x.id==='lake_watcher').dialogue.extraFactsMatrix.length},binding};
fs.writeFileSync(path.join(here,'binding.json'),JSON.stringify(stamp,null,2)+'\n');
console.log('D_BINDING_PASS',stamp.counts,'alias groups',sharedSlots.map(s=>[s.slot,s.ids]));
