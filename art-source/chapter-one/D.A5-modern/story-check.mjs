import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {createHash} from 'node:crypto';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const root=path.dirname(fileURLToPath(import.meta.url)),m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {PrologueScene}=await m('src/scenes/prologue/story.ts');
const base=await loadImage('public/assets/web/keyart.webp'),panel=await loadImage('public/assets/ui/panel.png'),canvasArt=await loadImage('public/assets/web/canvas.webp'),phone=await loadImage('public/assets/web/phone.webp'),win=await loadImage('public/assets/web/window.webp');
const assets={panel,modern:{keyart:base,phone,canvas:canvasArt,window:win}};
const scene=PrologueScene(),click=null,simulate=(key=null)=>({takeClick:()=>click,wasPressed:k=>k===key}),finish=[];
const tick=(dt,key=null)=>scene.update(dt,simulate(key),(...x)=>finish.push(x),270);
const make=()=>createCanvas(480,270),render=(a=assets)=>{const c=make();scene.render(c.getContext('2d'),a,false,270);return c;};
const save=(cv,name)=>fs.writeFileSync(path.join(root,name+'.png'),cv.toBuffer('image/png')),sha=x=>createHash('sha256').update(x).digest('hex');
tick(2.5);for(let j=0;j<3;j++)tick(.01,'d');tick(.01,'e');
assert.equal(scene.sel,3);
const lines=[];
for(let i=0;i<6;i++){
 assert.equal(scene.dlg.index,i);tick(3);const line=scene.dialogueReadout;assert.equal(line.complete,true);lines.push({speaker:line.speaker,text:line.text});
 if(i<5){save(render(),'before-line-'+i);tick(.01,'e');}
}
assert.match(scene.dialogueReadout.text,/指尖碰上了屏幕/);
const original=render();save(original,'native-touch-original');const results=[];
const toBackground=async t=>{const c=createCanvas(1920,1080),ctx=c.getContext('2d');ctx.drawImage(base,0,0,1920,1080);const f=path.join(root,'frames','prologue_touch_candidate',String(t).padStart(4,'0')+'.png');ctx.save();ctx.beginPath();ctx.rect(0,0,1920,696);ctx.clip();ctx.drawImage(await loadImage(f),0,0,1920,1080);ctx.restore();return c;};
const clear=await toBackground(1080),clearFrame=render({...assets,modern:{...assets.modern,keyart:clear}});
const clearBytes=clearFrame.toBuffer('image/png');
for(const t of [0,240,440,680,840,1080]){
 const art=await toBackground(t);const cv=render({...assets,modern:{...assets.modern,keyart:art}});save(cv,'native-touch-'+t);
 const a=cv.getContext('2d').getImageData(0,0,480,270).data,b=clearFrame.getContext('2d').getImageData(0,0,480,270).data;
 let delta=0,left=0,dialogue=0;
 for(let y=0;y<270;y++)for(let x=0;x<480;x++){const i=(y*480+x)*4;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]){delta++;if(x<320)left++;if(y>=174)dialogue++;}}
 assert.equal(left,0,[t,left]);assert.equal(dialogue,0,[t,dialogue]);if(t!==1080)assert(delta>0);else assert.equal(delta,0);
 results.push({t,changedPixels:delta,beforeX320:left,dialogue,sha:sha(cv.toBuffer('image/png'))});
}
assert.equal(scene.phase,'explore');tick(.01,'e');assert.equal(scene.phase,'transition');assert.equal(scene.canvasBeat,2);tick(.4);save(render(),'native-transition');tick(3.1);
assert.deepEqual(finish,[[false,true]]);
const skipped=PrologueScene(),skipFinish=[];skipped.update(.01,simulate('s'),(...x)=>skipFinish.push(x),270);assert.equal(skipped.phase,'recap');skipped.update(6,simulate(),(...x)=>skipFinish.push(x),270);assert.deepEqual(skipFinish,[[true]]);
fs.writeFileSync(path.join(root,'native-story.json'),JSON.stringify({source:'Actual PrologueScene input progression/render; candidate only temporarily passed in memory as modern.keyart; no production state changed',lines,results,finished:finish,skipped:skipFinish,originalUnchanged:true},null,2)+'\n');
console.log('NATIVE_STORY_TOUCH_PASS',results.map(x=>[x.t,x.changedPixels]),finish,skipFinish)
