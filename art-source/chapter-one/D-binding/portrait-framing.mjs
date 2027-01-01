import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {fileURLToPath} from 'node:url';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..'),m=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;
const {drawHdPortrait}=await m('src/assets/loading/art.ts'),{drawDialogue}=await m('src/ui/dialogue/panel.ts');
const bind=JSON.parse(fs.readFileSync(path.join(here,'binding.json'))),panel=await loadImage(path.join(root,'public/assets/ui/panel.png'));
const config={
 farmer:{x:63,y:0,size:386,name:'农夫·赫克'},
 town_child:{x:74,y:0,size:364,name:'镇中儿童·小洛'},
 lake_watcher:{x:82,y:0,size:348,name:'晒网人·缇雅'},
 traveler_forest:{x:57,y:0,size:398,name:'旅人·梵恩'},
 forest_hunter:{x:87,y:0,size:338,name:'猎人·洛奎'},
 ruins_scholar:{x:68,y:0,size:376,name:'遗迹调查员·伊芙琳'}
};
const outDir=path.join(here,'portraits');fs.mkdirSync(outDir,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex'),receipt=[];
const cv=createCanvas(720,570),ctx=cv.getContext('2d');ctx.fillStyle='#1d2d42';ctx.fillRect(0,0,720,570);
const label=(c,t,x,y,col='#ecf6ff')=>{c.fillStyle=col;c.font='bold 17px "Noto Sans SC"';c.fillText(t,x,y)};
function alphaBBox(canvas){const {width:w,height:h}=canvas,a=canvas.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]>16){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return [x0,y0,x1+1,y1+1]}
const originalActors=bind.binding.filter(x=>config[x.id]);assert.equal(originalActors.length,6);
const references=await Promise.all(['mira','vera','tom','ranger'].map(async id=>({id,img:await loadImage(path.join(root,'public/assets/ai/portraits-hd',id+'.png'))})));
for(const [i,ref] of references.entries()){ctx.fillStyle='#273d52';ctx.fillRect(20+i*175,20,80,80);drawHdPortrait(ctx,ref.img,20+i*175,20,80);label(ctx,ref.id,20+i*175,118);}
label(ctx,'原项目头像 · 80逻辑像素参考',20,15,'#a5e4f3');
for(let i=0;i<originalActors.length;i++){
 const row=originalActors[i],{x,y,size,name}=config[row.id],src=path.join(root,row.portraitCandidate.path),originalBytes=fs.readFileSync(src),im=await loadImage(src);
 assert.equal(im.width,512);assert.equal(im.height,512);assert(x>=0&&y>=0&&x+size<=512&&y+size<=512);
 // Asset framing only: crop the same supplied artwork, keep hat/hair and upper shoulders; no generated facial change, no source overwrite.
 const cvNew=createCanvas(512,512),c=cvNew.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(im,x,y,size,size,0,0,512,512);
 const f=path.join(outDir,row.id+'-headshoulder.png');fs.writeFileSync(f,cvNew.toBuffer('image/png'));
 const a=alphaBBox(cvNew);assert(a[0]>0&&a[1]>0&&a[2]<512,[row.id,a,'hair/hat crop or transparent sides lost']);
 assert.equal(hash(fs.readFileSync(src)),hash(originalBytes));assert.equal(a[3],512); // shoulders intentionally meet bottom, matching original UI portraits
 const sourceCanvas=createCanvas(512,512);sourceCanvas.getContext('2d').drawImage(im,0,0);const sourceBBox=alphaBBox(sourceCanvas);
 // Head silhouette width cannot be reduced by crop. Original alpha top and x edges are retained.
 assert(x<=sourceBBox[0]&&x+size>=sourceBBox[2]&&y<=sourceBBox[1],[row.id,sourceBBox,[x,y,size]]);
 const smallOld=createCanvas(80,80),smallNew=createCanvas(80,80);
 drawHdPortrait(smallOld.getContext('2d'),im,0,0,80);drawHdPortrait(smallNew.getContext('2d'),await loadImage(f),0,0,80);
 const oldHash=hash(smallOld.toBuffer('image/png')),newHash=hash(smallNew.toBuffer('image/png'));assert.notEqual(oldHash,newHash);
 const col=i%3, rr=Math.floor(i/3), ox=20+col*235, oy=155+rr*200;
 label(ctx,name,ox,oy,'#a5e4f3');
 ctx.fillStyle='#273d52';ctx.fillRect(ox,oy+12,80,80);ctx.fillRect(ox+100,oy+12,80,80);
 ctx.drawImage(smallOld,ox,oy+12);ctx.drawImage(smallNew,ox+100,oy+12);
 label(ctx,'原半身',ox,oy+115,'#c5d8e5');label(ctx,'头像构图',ox+100,oy+115,'#b8f1e0');
 const dialogueText=row.kind==='existing-npc'?row.dialogue.fixtures.find(q=>q.kind==='say').lines[0]:row.kind==='existing-story-poi'?row.dialogue.first[0]:row.dialogue.first;
 // For independent source proof, use a test-only slot 17 with one image supplied to the draw call; no persistent registry changes.
 const proof=createCanvas(480,270),pc=proof.getContext('2d');pc.fillStyle='#27333f';pc.fillRect(0,0,480,270);
 drawDialogue(pc,{panel,portraitsHd:{vera:await loadImage(f)}},{lines:[{speaker:name,portrait:17,text:dialogueText}],index:0,charT:30},0,true);
 const full=path.join(here,row.id+'-native.png');fs.writeFileSync(full,proof.toBuffer('image/png'));
 receipt.push({id:row.id,name,source:row.portraitCandidate.path,sourceSha256:hash(originalBytes),framing:{x,y,width:size,height:size},packed:path.relative(here,f),packedSha256:hash(fs.readFileSync(f)),sourceBBox,packedBBox:a,oldNative80:oldHash,newNative80:newHash,logicalDialogueProof:path.basename(full),registryChanged:false});
}
fs.writeFileSync(path.join(here,'portrait-framing.png'),cv.toBuffer('image/png'));
fs.writeFileSync(path.join(here,'portrait-framing.json'),JSON.stringify({scope:'现有原始候选图仅做原生裁剪构图；原始透明件未改，禁止新建重复身份。实际80逻辑像素裁切后帽饰发梢保留，肩部接底。独立drawDialogue例使用测试内存槽17，不是正式slot登记。',receipt},null,2)+'\n');
const studio=receipt.map(x=>({factory:'actor',target:x.id,name:'D 对话近景 · '+x.name,kind:'portrait',version:x.id+'-headshoulder-v2',image:x.packed}));
fs.writeFileSync(path.join(here,'studio.json'),JSON.stringify(studio,null,2)+'\n');
console.log('D_HEADSHOULDER_PASS',receipt.map(x=>[x.id,x.sourceBBox,x.packedBBox]));
