import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..'),m=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;
const {drawDialogue}=await m('src/ui/dialogue/panel.ts'),{portraitHdImage}=await m('src/assets/loading/art.ts'),{planTownDialogue}=await m('src/dialogue/town.ts'),{ST}=await m('src/data/index.ts'),{createWorldQuery}=await m('src/world/generation/layout.ts');
const bind=JSON.parse(fs.readFileSync(path.join(here,'binding.json'))),spawns=new Map(createWorldQuery('full').npcSpawns.map(n=>[n.id,n]));
const panel=await loadImage(path.join(root,'public/assets/ui/panel.png'));
const keys=fs.readdirSync(path.join(root,'public/assets/ai/portraits-hd')).filter(f=>f.endsWith('.png')).map(f=>f.slice(0,-4));
const originalMap=Object.freeze(Object.fromEntries(await Promise.all(keys.map(async k=>[k,await loadImage(path.join(root,'public/assets/ai/portraits-hd',k+'.png'))]))));
const candidateMap={...originalMap};const d17=bind.binding.find(x=>x.id==='lake_watcher');const framing=JSON.parse(fs.readFileSync(path.join(here,'portrait-framing.json'),'utf8')).receipt.find(x=>x.id==='lake_watcher');candidateMap.vera=await loadImage(path.join(here,framing.packed));assert(candidateMap.vera!==originalMap.vera);
const facts={stage:ST.ANCHORS,kills:3,epilogue:false,anchorPatrolRewarded:false,firstPageFinalized:false,fireLearned:true,rewriteUnlocked:true,captured:1,coin:30,reserve:20,gearStatus:'装备已齐',hasSword:true,swordPrice:12,hasOutfit:true,outfitPrice:8,side:'idle',sideGoal:'',lakeWatch:{fishing:false,stone:false,moon:false,staff:false,moonOpen:false}};
const hash=b=>createHash('sha256').update(b).digest('hex');
const draw=(id,art=originalMap)=>{
 const n=spawns.get(id);assert(n);
 const plan=planTownDialogue(id,facts);
 // Balo shop plan has no dialogue; the other cases use actual dialogue text. Label the shop specimen as a preview, not a real line.
 const words=plan.kind==='say'?plan.lines[0]:'（商店计划：此句仅为槽位取证说明，原游戏无新增台词。）';
 const assets={panel,portraitsHd:art},cv=createCanvas(480,270),ctx=cv.getContext('2d');
 ctx.fillStyle='#27333f';ctx.fillRect(0,0,480,270);
 drawDialogue(ctx,assets,{lines:[{speaker:n.name,portrait:n.portrait,text:words}],index:0,charT:30},0,true);
 const pixelHash=hash(ctx.getImageData(16,182,80,80).data);
 return {cv,pixelHash,slot:n.portrait,spoken:plan.kind==='say',words};
};
const print=(name,result)=>fs.writeFileSync(path.join(here,name+'.png'),result.cv.toBuffer('image/png'));
const roleNative={};
for(const group of bind.sharedSlots){
 const items=group.ids.map(id=>({id,...draw(id)}));assert.equal(new Set(items.map(x=>x.pixelHash)).size,1,[group,items]);
 const cv=createCanvas(480,110*items.length),ctx=cv.getContext('2d');
 ctx.fillStyle='#27333f';ctx.fillRect(0,0,cv.width,cv.height);
 items.forEach((item,i)=>ctx.drawImage(item.cv,0,164,480,104,0,110*i,480,104));
 fs.writeFileSync(path.join(here,'alias-slot-'+group.slot+'.png'),cv.toBuffer('image/png'));
 roleNative[group.slot]={roles:items.map(({id,pixelHash,spoken,words,slot})=>({id,pixelHash,spoken,words,slot})),identicalPortrait:true};
}
const vera=draw('vera'),tiaOriginal=draw('lake_watcher'),tiaCandidate=draw('lake_watcher',candidateMap),negative=draw('vera',candidateMap),veraAgain=draw('vera');
assert.equal(vera.pixelHash,tiaOriginal.pixelHash);
assert.notEqual(tiaCandidate.pixelHash,tiaOriginal.pixelHash);
assert.equal(negative.pixelHash,tiaCandidate.pixelHash);
assert.equal(veraAgain.pixelHash,vera.pixelHash);
assert.equal(portraitHdImage({portraitsHd:originalMap},17),originalMap.vera);
for(const [id,result] of [['tia-current',tiaOriginal],['tia-isolated-candidate',tiaCandidate],['vera-current',vera],['vera-wrong-global-replace',negative],['vera-unchanged-after-isolated',veraAgain]])print(id,result);
const cv=createCanvas(960,320),ctx=cv.getContext('2d');ctx.fillStyle='#172b3d';ctx.fillRect(0,0,960,320);
const label=(text,x,y,col='#e5f3ff')=>{ctx.fillStyle=col;ctx.font='bold 18px "Noto Sans SC"';ctx.fillText(text,x,y)};
const rows=[[tiaOriginal,tiaCandidate],[vera,negative]];
for(let row=0;row<2;row++)for(let col=0;col<2;col++){const r=rows[row][col];ctx.drawImage(r.cv,0,164,480,106,col*480,row*160+35,480,106);}
label('现有：缇雅读到原共享薇拉头像',10,25,'#ffd39d');label('正确方向：仅缇雅的独立候选材质',490,25,'#a6f3dd');
label('现有：薇拉原头像',10,185);label('反例：全局替换槽17会让薇拉串脸',490,185,'#ffb3a8');
fs.writeFileSync(path.join(here,'tia-shared-slot-comparison.png'),cv.toBuffer('image/png'));
const receipt={scope:'真实原drawDialogue像素；候选仅临时传给独立渲染实例。反例全局替换仅通过一份独立内存对象模拟，没有修改正式映射、文件、实际玩家状态。',originalMapFrozen:Object.isFrozen(originalMap),groups:roleNative,tia:{original:tiaOriginal.pixelHash,isolatedCandidate:tiaCandidate.pixelHash,veraBefore:vera.pixelHash,wrongGlobalReplacement:negative.pixelHash,veraAfter:veraAgain.pixelHash,actualCurrentSlot:d17.originalBinding.slot,actualCurrentKey:d17.originalBinding.portraitKey,candidateSource:d17.portraitCandidate.path,candidateFramedSource:framing.packed},proof:{originalIdentityAlias:vera.pixelHash===tiaOriginal.pixelHash,wrongGlobalWouldChangeVera:negative.pixelHash!==vera.pixelHash,isolatedCandidateDiffers:tiaCandidate.pixelHash!==tiaOriginal.pixelHash,veraSourceUnchanged:veraAgain.pixelHash===vera.pixelHash}};
fs.writeFileSync(path.join(here,'portrait-proof.json'),JSON.stringify(receipt,null,2)+'\n');console.log('SHARED_PORTRAIT_NATIVE_PASS',receipt.proof);
