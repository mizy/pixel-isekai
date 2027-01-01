import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {command,review,sample,draw} from 'mz-animate';import {createCanvas,loadImage} from '@napi-rs/canvas';
import {createHash} from 'node:crypto';
const r=path.dirname(fileURLToPath(import.meta.url)),manifest=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')),atoms=new Map(manifest.items.map(x=>[x.id,x])),rows=[],receipt=[];
for(const a of manifest.assembly){
 const dir=path.join(r,'factory-projects',a.id);fs.mkdirSync(path.dirname(dir),{recursive:true});
 const top=atoms.get(a.crown),shaft=atoms.get(a.shaft),parts=[{id:'shaft',path:shaft.art['4'],pivot:[128,160],license:'Original Pixel Isekai decorative sprite'},{id:'crown',path:top.art['4'],pivot:[128,160],license:'Original Pixel Isekai decorative sprite'}],tracks={};
 // Static, independently movable layers; actual eight-way pose proof lives in native motion report.
 for(const t of parts)for(const [k,v]of Object.entries({x:128,y:160,r:0,scaleX:1,scaleY:1,alpha:1}))tracks[t.id+'.'+k]=[[0,v,'linear'],[1000,v,'linear']];
 const input={template:'custom',fps:25,parts,rig:{size:[256,256],bones:{root:[null,0,0],shaft:['root',0,0],crown:['root',0,0]},layers:['shaft','crown']},clips:{inspect:{duration:1000,loop:true,events:[],tracks}}};
 if(!fs.existsSync(dir)){assert((await command('new',{project:dir,root:r,input})).ok);assert((await command('bind',{project:dir,base:1})).ok);}
 const p=JSON.parse(fs.readFileSync(path.join(dir,'project.json')));assert.equal(review(p).issues.length,0);const images={};
 for(const part of p.parts){const bytes=fs.readFileSync(path.join(dir,part.texture));assert.equal(createHash('sha256').update(bytes).digest('hex'),part.hash);images[part.id]=await loadImage(bytes);}
 const cv=createCanvas(256,256),g=cv.getContext('2d');draw(g,p,images,sample(p,'inspect',0));
 const expected=createCanvas(256,256),eg=expected.getContext('2d');eg.drawImage(await loadImage(path.join(r,a.image)),0,0);
 // Different alpha premultiplication may differ by one channel; require visible alpha match, no hidden pixels.
 const actual=g.getImageData(0,0,256,256).data,ex=eg.getImageData(0,0,256,256).data;let alphaError=0,rgbError=0,visible=0;
 for(let i=0;i<actual.length;i+=4){alphaError=Math.max(alphaError,Math.abs(actual[i+3]-ex[i+3]));if(actual[i+3]>=200&&ex[i+3]>=200){visible++;for(let j=0;j<3;j++)rgbError=Math.max(rgbError,Math.abs(actual[i+j]-ex[i+j]));}}
 assert(alphaError<=3&&rgbError<=4&&visible>200,'native project diverges from supplied composition');
 rows.push({factory:'weapon',target:'star_staff',kind:'project',name:top.name+' × '+shaft.name+' · 独立拼装',version:'dot-focus-v10-'+a.id,views:{down:'factory-projects/'+a.id},feet:{down:[128,230]}});
 receipt.push({id:a.id,alphaError,rgbError,visible,project:path.relative(r,dir),layers:p.parts.map(t=>t.id)});
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/preview/factory-native-projects.json',JSON.stringify(receipt,null,2)+'\n');console.log(receipt);
