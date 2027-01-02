import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const D=process.argv[2].replace(/\/$/,'')+'/',cfg=JSON.parse(readFileSync(D+'character.json'));
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero),skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===cfg.host),base=lib.cells[cell],
 full={...base,slots:Object.fromEntries(['face','hair','coat','skirt','socks','shoes',...(cfg.hasHat?['hat']:[])].map(s=>[s,cfg.id+'-'+s]))};
 const original={...lib,originalCast:{...(lib.originalCast??lib.cast),[base.id]:full}};
 const variants=[['full',full],...(cfg.hasHat?[['no-hat',{...full,slots:{...full.slots,hat:'none'}}]]:[]),['no-hair-hat',{...full,slots:{...full.slots,hair:'none',hat:'none'}}]];
 await lib.prepare(full.slots);
 const views=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'];
 const W=540,H=480,c=createCanvas(W,H),cx=c.getContext('2d'),board=createCanvas(8*200,variants.length*210),g=board.getContext('2d');g.fillStyle='#203347';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='12px sans-serif';
 const rows=[];
 for(let i=0;i<8;i++) {let prior;
  for(const [j,[label,recipe]]of variants.entries()){
   const pose={dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,stride:0,time:0,moving:false};
   const live=sampleActorRig({...sheets,assembly:withRecipe(original,cell,recipe)},cell,pose,{x:270,y:820},24).live;
   const other=live.layers.filter(l=>!['head','hair','hat','hairBack','hairFront'].includes(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part,l.source]);
   const stable=!prior||JSON.stringify(prior)===JSON.stringify(other);if(!prior)prior=other;
   cx.clearRect(0,0,W,H);drawSkin(cx,live);g.fillText(views[i]+' '+label,i*200+4,j*210+14);g.drawImage(c,0,0,W,H,i*200+3,j*210+18,194,172.44);
   rows.push({dir:views[i],variant:label,stable,head:live.layers.some(l=>l.name==='head'),hair:live.layers.some(l=>/^hair/.test(l.name)),hat:live.layers.some(l=>l.name==='hat')});
  }
 }
writeFileSync(D+'preview/native-head-variants.png',board.toBuffer('image/png'));
writeFileSync(D+'preview/native-head-variants.json',JSON.stringify(rows,null,2)+'\n');
if(rows.some(r=>!r.stable||!r.head||(r.variant==='no-hat'&&r.hat)||(r.variant==='no-hair-hat'&&(r.hair||r.hat))))throw Error('head part removal changed unrelated layers');
console.log(rows.length,'actual independent headgear/hairstyle variants, unchanged other layers');
