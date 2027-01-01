import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const id='river_netmender',cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),recipe={...lib.cells[cell],slots:{...lib.cells[cell].slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};await lib.prepare(recipe.slots);
const semantic=JSON.parse(readFileSync('.agents/skills/pixel-benchmark/scripts/atom-semantic-contracts.json')).pairedFront.find(x=>x.actor===id).regions;
const regions={...semantic,crown:[.50,.07,.19,.045],upperScalp:[.50,.15,.30,.08]};
const vis=visibilitySampler(drawSkin),p=lib.items.down.hair[recipe.slots.hair].head,actualFinal=p.box.slice(),base=JSON.parse(readFileSync(new URL('./preview/hair-fit-receipt.json',import.meta.url))).base,results=[];
const current=()=>sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,{dir:'down',phase:0,moving:false,stride:0,time:.43},{x:160,y:600},12).live;
const sample=(sx,sy,dy,dx)=>{
 const box=[base[0]+base[2]*(1-sx)/2+dx,base[1]+dy,base[2]*sx,base[3]*sy];p.box=box;const rr=vis(current(),regions,['hair']).regions;
 const r=Object.fromEntries(Object.entries(rr).map(([k,v])=>[k,v.occluded]));const eyes=Math.max(r.leftEye,r.rightEye),crown=Math.min(r.crown,r.upperScalp);
 results.push({sx,sy,dy,dx,box,eyes,crown,mouth:r.mouth,regions:r,cost:Math.abs(dx)*.4+Math.abs(dy)*.15+Math.abs(sx-1)*40+Math.abs(sy-1)*40});
};
sample(1,1,0,0);
for(const sx of [1,1.04,1.08,1.12])for(const sy of [.88,.94,1,1.06])for(const dy of [-12,-24,-36,-48,-60])for(const dx of [-6,0,6])sample(sx,sy,dy,dx);
p.box=actualFinal;const finalNative=vis(current(),regions,['hair']).regions;const best=results.filter(r=>r.eyes<=8&&r.crown>=96&&r.mouth<=2).sort((a,b)=>a.cost-b.cost||a.eyes-b.eyes);const top=best.slice(0,10);if(!top.length||top[0].box.some((x,i)=>Math.abs(x-actualFinal[i])>.005))throw Error('native selected fit differs from packed source');if(finalNative.leftEye.occluded>10||finalNative.rightEye.occluded>10||finalNative.crown.occluded<96||finalNative.upperScalp.occluded<96)throw Error('packed source did not preserve native fit');console.log('base',results[0]);console.log('chosen candidates',top);if(!top.length)console.log('closest',results.sort((a,b)=>(a.eyes+100-a.crown)-(b.eyes+100-b.crown)).slice(0,10));
writeFileSync('.verify/dot-v2-third-hair-fit.json',JSON.stringify({base,initial:results[0],passing:best.length,selected:top,actualFinal,finalNative,results},null,2));
const c=createCanvas(6*192,2*192),g=c.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,c.width,c.height);g.imageSmoothingEnabled=false;g.fillStyle='white';const v=createCanvas(320,640),s=v.getContext('2d');
for(const [i,r] of [results[0],...top].entries()){p.box=r.box;s.clearRect(0,0,320,640);drawSkin(s,current());g.drawImage(v,50,130,220,220,i%6*192,Math.floor(i/6)*192,192,192);g.fillText(i+' E'+r.eyes.toFixed(1)+' C'+r.crown.toFixed(1),i%6*192+4,Math.floor(i/6)*192+12)}
p.box=actualFinal;writeFileSync('.verify/dot-v2-third-hair-fit.png',c.toBuffer('image/png'));
