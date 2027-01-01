import fs from 'node:fs';import path from 'node:path';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const root=path.dirname(fileURLToPath(import.meta.url)),m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {drawHdPortrait}=await m('src/assets/loading/art.ts'),{paintFerryman}=await m('src/ui/components/ferryman.ts'),img=await loadImage(path.join(root,'source/ferryman-portrait.png'));assert.equal(img.width,512);assert.equal(img.height,512);
const canvas=createCanvas(160,80),c=canvas.getContext('2d');
for(let i=0;i<2;i++){const ax=i*80,ay=0;c.fillStyle='rgba(34,42,84,0.92)';c.fillRect(ax,ay,80,80);const glow=c.createLinearGradient(0,ay,0,ay+80);glow.addColorStop(0,'rgba(127,231,255,0.22)');glow.addColorStop(1,'rgba(26,28,51,0.05)');c.fillStyle=glow;c.fillRect(ax,ay,80,80);
 if(i===0){c.save();c.translate(ax+40,ay+71);c.scale(2.4,2.4);paintFerryman(c,0,0);c.restore();}else drawHdPortrait(c,img,ax,ay,80);
}
fs.writeFileSync(path.join(root,'native-dialogue-comparison.png'),canvas.toBuffer('image/png'));
