import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
import {regionsFromExpression,visibilitySampler} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p)),hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dir=new URL('./',import.meta.url),label=process.env.DOT_HAT_RUN;
if(label&&!/^[a-zA-Z0-9_-]{1,75}$/.test(label))throw Error('safe named evidence run required');
const output=label?new URL('../../../.verify/atoms/'+label+'-hat-evidence/',dir):new URL('preview/',dir);if(label){assert(!existsSync(output),'fresh evidence directory required');mkdirSync(output,{recursive:true});}
const heads=JSON.parse(readFileSync(new URL('../A-fourth-heads-throughput-v2/preview/hair-fit-five-view.json',dir))).rows,expr=JSON.parse(readFileSync('src/assets/atlases/face-expressions.json')).parts,hatIds=['dot-moss-ranger-cap','dot-moon-apothecary-cap'];
const dirs=['down','se','right','ne','up','nw','left','sw'],source=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'],actions={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]},vis=visibilitySampler(drawSkin);
const c=createCanvas(320,640),g=c.getContext('2d'),sheet=createCanvas(160+8*112,8*156),sg=sheet.getContext('2d');sg.fillStyle='#253447';sg.fillRect(0,0,sheet.width,sheet.height);sg.font='13px sans-serif';sg.fillStyle='#fff';
const hash=b=>createHash('sha256').update(b).digest('hex'),cast=hash(readFileSync('public/assets/actors/cast.json'));
const pixels=(rig,layers=rig.layers)=>{g.clearRect(0,0,c.width,c.height);drawSkin(g,{...rig,layers,trail:0,flash:0,echoes:[]});return g.getImageData(0,0,c.width,c.height).data;};
const other=rig=>rig.layers.filter(l=>l.name!=='hat').map(l=>[l.name,l.part,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.alpha]);
function contact(rig){const hat=pixels(rig,rig.layers.filter(l=>l.name==='hat')),head=pixels(rig,rig.layers.filter(l=>['hair','head','nod'].includes(l.name)));let count=0,intersection=0;
 for(let i=3;i<hat.length;i+=4)if(hat[i]>=128){count++;if(head[i]>=128)intersection++;}
 return {count,intersection,coverage:intersection/count*100};}
const results=[],failure=[],negatives=[];
for(const [hi,host]of ['lily','nico','bain','geln'].entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===host),base=lib.cells[cell],body=base.body==='sturdy'?'male':base.body;
 const slots={...base.slots,hat:'none'};if(['lily','nico'].includes(host)){slots.face='dot-'+host+'-face';slots.hair='dot-'+host+'-hair';}
 await lib.prepare(slots);
 for(const [ai,id]of hatIds.entries()){
  const recipe={...base,slots:{...slots,hat:id}};await lib.prepare(recipe.slots);const baseAssembly=withRecipe(lib,cell,{...base,slots}),assembly=withRecipe(lib,cell,recipe),rows=[];
  sg.fillText(host+' / '+id.replace('dot-',''),4,(hi*2+ai)*156+16);
  for(const [di,d]of dirs.entries())for(const [action,phases]of Object.entries(actions))for(const phase of phases){
   const n=lib.bases[body].views[source[di]].frames[action].length,pose={dir:actual[di],aimAngle:(2-di)*Math.PI/4,phase:0,...actionPose(action,phase,n)};
   const rig=sampleActorRig({...sheets,assembly},cell,pose,{x:160,y:600},12).live,control=sampleActorRig({...sheets,assembly:baseAssembly},cell,pose,{x:160,y:600},12).live;
   const a=hash(pixels(control)),b=hash(pixels(rig)),hat=rig.layers.find(l=>l.name==='hat'),bound=!!hat&&sourceMatch(hat,lib.items[source[di]].hat[id].head),otherStable=JSON.stringify(other(rig))===JSON.stringify(other(control));
   if(action==='idle'&&phase===.5)sg.drawImage(c,45,120,230,475,160+di*112,(hi*2+ai)*156,112,150);
   const selected=heads.find(x=>x.id===host&&x.dir===source[di]);const regions=selected?Object.fromEntries(Object.entries(selected.regions).filter(([k])=>k.toLowerCase().includes('eye')||k==='mouth')):d==='down'?regionsFromExpression(expr[body]):{};
   const seen=vis(rig,regions,['hat']).regions,tests=Object.entries(seen).map(([key,r])=>({key,...r,pass:r.outside===0&&r.faceSupport>=80&&r.occluded!==null&&r.occluded<=(key==='mouth'?2:10)}));
   const touching=contact(rig),pass=bound&&otherStable&&a!==b&&touching.intersection>=10&&touching.coverage>=5&&tests.every(x=>x.pass);
   const row={direction:d,action,phase,bound,otherStable,changed:a!==b,controlHash:a,candidateHash:b,contact:touching,tests,pass};rows.push(row);if(!pass)failure.push({host,id,...row});
   if(host==='lily'&&d==='down'&&action==='idle'&&phase===.5){
    const lower={...rig,layers:rig.layers.map(l=>l.name==='hat'?{...l,y:l.y+22}:l)},away={...rig,layers:rig.layers.map(l=>l.name==='hat'?{...l,y:l.y-75}:l)};
    const lowered=vis(lower,regions,['hat']).regions,detached=contact(away);negatives.push({id,lowered,detached,eyeDetected:Object.entries(lowered).some(([k,v])=>k.toLowerCase().includes('eye')&&v.occluded>10),detachDetected:detached.intersection<10});
   }
  }
  results.push({host,body:base.body,id,count:rows.length,passed:rows.filter(x=>x.pass).length,minContact:Math.min(...rows.map(x=>x.contact.coverage)),maxEye:Math.max(0,...rows.flatMap(x=>x.tests.filter(t=>t.key.toLowerCase().includes('eye')).map(t=>t.occluded))),regions:rows.reduce((n,x)=>n+x.tests.length,0),rows});
 }
}
assert.equal(cast,hash(readFileSync('public/assets/actors/cast.json')));writeFileSync(new URL('native-hat-review.png',output),sheet.toBuffer('image/png'));writeFileSync(new URL('native-hat-quality.json',output),JSON.stringify({scope:'Actual game native hat replacements, preserved control hair and other layers; explicit known eye landmarks only, candidate not formal',results,failure,negatives,castUnchanged:true},null,2)+'\n');console.log(results.map(({rows,...r})=>r),failure.slice(0,2),negatives.map(({id,eyeDetected,detachDetected})=>({id,eyeDetected,detachDetected})));if(failure.length||!negatives.every(n=>n.eyeDetected&&n.detachDetected))process.exitCode=1;
