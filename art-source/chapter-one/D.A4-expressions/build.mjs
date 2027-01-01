import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const root=path.dirname(fileURLToPath(import.meta.url)),m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {drawDialogue}=await m('src/ui/dialogue/panel.ts'),{portraitHdImage}=await m('src/assets/loading/art.ts');
const rows=JSON.parse(fs.readFileSync(path.join(root,'receipts.json'),'utf8'));
const panel=await loadImage('public/assets/ui/panel.png');
const result=[];
const labels=['原中性','说话','思考','惊讶'];
for(const row of rows){
 const native=await loadImage(row.neutral);
 const images=[native,...await Promise.all(row.variants.slice(0,3).map(x=>loadImage(path.join(root,x.path))))];
 const contact=createCanvas(512,156),c=contact.getContext('2d');
 c.fillStyle='#182b3b';c.fillRect(0,0,512,156);
 const outputs=[];
 for(const [i,img] of images.entries()){
   assert.equal(img.width,512);assert.equal(img.height,512);
   const assets={panel,portraitsHd:{[row.id]:img}},canvas=createCanvas(480,270),ctx=canvas.getContext('2d');
   assert.equal(portraitHdImage(assets,row.index),img);
   ctx.fillStyle='#27333f';ctx.fillRect(0,0,480,270);
   drawDialogue(ctx,assets,{lines:[{speaker:row.name,portrait:row.index,text:['嗯。','好的，我明白了。','让我想一想……','咦？'][i]}],index:0,charT:9},0,true);
   const sub=ctx.getImageData(16,182,80,80).data;
   outputs.push({label:labels[i],portraitHash:createHash('sha256').update(sub).digest('hex')});
   fs.writeFileSync(path.join(root,row.id,'dialogue-'+i+'.png'),canvas.toBuffer('image/png'));
   c.drawImage(canvas,16,182,80,80,i*128+4,4,120,120);
   c.fillStyle='#fff';c.font='14px sans-serif';c.fillText(['original','speak','think','surprise'][i],i*128+4,142);
 }
 assert.equal(new Set(outputs.map(x=>x.portraitHash)).size,4);
 fs.writeFileSync(path.join(root,row.id,'native-comparison.png'),contact.toBuffer('image/png'));
 result.push({id:row.id,index:row.index,actualRenderer:'drawDialogue -> portraitHdImage -> drawHdPortrait',candidateOnly:true,outputs});
}
fs.writeFileSync(path.join(root,'native-check.json'),JSON.stringify(result,null,2)+'\n');console.log('DIRECT_NATIVE_DIALOGUE_PASS',result.length);
