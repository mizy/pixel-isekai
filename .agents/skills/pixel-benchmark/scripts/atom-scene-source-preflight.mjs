import {fileURLToPath} from 'node:url';

// Cheap original atlas review; source preparation routing, never hard-reject art or alter scores.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,sep} from 'node:path';
export function inspectAtlasCell(im,rect){
 assert(Number.isInteger(im.width)&&Number.isInteger(im.height)&&im.data?.length===im.width*im.height*4);
 assert(rect?.length===4&&rect.every(Number.isInteger));
 const [x0,y0,x1,y1]=rect,w=x1-x0,h=y1-y0;
 assert(x0>=0&&y0>=0&&x1<=im.width&&y1<=im.height&&w>=32&&h>=32,'invalid source cell');
 let total=0,clear=0,edge=0,edgeOccupied=0;const b=Math.max(1,Math.round(Math.min(w,h)*.0125));
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const a=im.data[(y*im.width+x)*4+3];total++;if(a<8)clear++;
  if(x-x0<b||x1-x<=b||y-y0<b||y1-y<=b){edge++;if(a>=8)edgeOccupied++;}
 }
 const clearFraction=clear/total,edgeFraction=edgeOccupied/edge;
 // Thresholds are deliberately routing suggestions, not formal gates: edge-touching atlases and full-bleed assets can be intentional.
 return {borderWidth:b,clearFraction,edgeOccupiedFraction:edgeFraction,status:clearFraction<.05||edgeFraction>.05?'MATTE_REVIEW':'TRANSPARENT_CONTROL',note:'Source-preparation routing only; clean separations need a separate structural gate.'};
}
export async function inspectKnownBatch(dir){
 const root=realpathSync(dir),read=rel=>{const p=resolve(root,rel);assert(p.startsWith(root+sep)&&realpathSync(p)===p&&statSync(p).isFile(),'unsafe atlas input');return readFileSync(p);};
 const m=JSON.parse(read('asset-manifest.json')),cache=new Map(),rows=[];
 for(const a of m.items){
  if(!cache.has(a.source)){const bytes=read(a.source);assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sourceSha256);const i=await loadImage(bytes),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);cache.set(a.source,{width:i.width,height:i.height,data:g.getImageData(0,0,i.width,i.height).data});}
  rows.push({id:a.id,...inspectAtlasCell(cache.get(a.source),a.sourceRect)});
 }
 return rows;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const names=process.argv.slice(2).map(a=>{assert(/^--batch=dot-[a-z0-9-]{1,65}$/.test(a),'explicit batch required');return a.slice(8);});
 assert(names.length&&new Set(names).size===names.length,'unique batch required');
 const root=realpathSync(resolve('art-source/scene-kit-v1')),reports=[];
 for(const name of names){const dir=resolve(root,name);assert(realpathSync(dir)===dir,'unsafe batch');const start=performance.now();reports.push({name,rows:await inspectKnownBatch(dir),measuredMs:performance.now()-start});}
 console.log(JSON.stringify({scope:'source-preparation routing only; no score or approval',reports},null,2));
}
