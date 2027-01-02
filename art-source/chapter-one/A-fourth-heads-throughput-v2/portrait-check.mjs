import {headOutput} from '../../../.agents/skills/pixel-benchmark/scripts/atom-head-output.mjs';
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inverseFaceTransform,measureSpeechPlacement} from '../../../.agents/skills/pixel-benchmark/scripts/atom-portrait-placement.mjs';
import {load} from '../../../tools/workbench/frames.mjs';
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
import {delta,eyelid} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
const placement=process.argv.includes('--placement')||process.argv.includes('--placement-probes');
const shared=placement?(await runnerImport(fileURLToPath(new URL('./portrait-native-adapter.ts',import.meta.url)),{configFile:false})).module:null;
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,faceExpressions}=shared??await load('assets');
const {paintActorPortrait,sampleActorRig,facePose}=shared??await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const ids=['lily','nico'];
const out=headOutput(process.env.DOT_HEAD_RUN,'art-source/chapter-one/A-fourth-heads-throughput-v2/preview')+'/portraits';mkdirSync(out,{recursive:true});
const c=createCanvas(400,400),ctx=c.getContext('2d'), size=170,board=createCanvas(size*5+130,size*ids.length),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const blink=faceExpressions.motion.blink,clock=blink.start-blink.offset;
const rows=[],placementRows=[];
const probes=process.argv.includes('--placement-probes');
const placementContracts=placement?JSON.parse(readFileSync(new URL('./portrait-placement-contracts.json',import.meta.url))).actors:{};
const speechPhases=[.018,.075,.090];
const probeSize=220,probeBoard=probes?createCanvas(4*probeSize,2*(probeSize+76)):null,pg=probeBoard?.getContext('2d');
if(pg){pg.fillStyle='#20304a';pg.fillRect(0,0,probeBoard.width,probeBoard.height);}
function drawProbe(row,col,label){
 if(!pg)return;
 const x=col*probeSize,y=row*(probeSize+76);
 pg.drawImage(c,x,y,probeSize,probeSize);
 pg.drawImage(c,142,202,116,56,x+32,y+probeSize,158,60);
 pg.fillStyle='white';pg.font='12px sans-serif';pg.fillText(label,x+8,y+probeSize+72);
}
for(const [j,id] of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),base=lib.cells[cell];
 const recipe={...base,slots:{...base.slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};
 await lib.prepare(recipe.slots);const local={...sheets,assembly:withRecipe(lib,cell,recipe)};
 function frame(mood,elapsed,time,col){
  ctx.clearRect(0,0,400,400);assert(paintActorPortrait(ctx,local,cell,mood,'好，欢迎',elapsed,time,0,0,400),id);
  if(col!==undefined)g.drawImage(c,130+col*size,j*size,size,size);
  return ctx.getImageData(0,0,400,400).data;
 }
 const neutral=frame('speak',1,.25,0),talk=frame('speak',.018,.25,1),rest=frame('speak',.03,.25);
 const think=frame('think',1,.25,2),closed=frame('speak',1,clock,3),surprise=frame('surprise',.018,.25,4);
 // Same existing portrait coordinate mapping (real expression-authoring landmark).
 const rig=sampleActorRig(local,cell,{dir:'down',moving:false,phase:0,stride:0,time:clock},{x:0,y:0},1).live;
 const h=rig.layers.find(l=>l.name==='head'),anchors=faceExpressions.parts['face:'+recipe.slots.face];
 assert(anchors&&anchors.length===10,id);
 const [,,l,r,ey,rx,ry]=anchors,top=Math.min(...rig.layers.filter(l=>['head','hat','hair'].includes(l.name)).map(l=>l.y-l.scaleY*l.part.pivotY));
 const z=(400*.655)/(h.y-top),part=h.part;
 const eyes=[l,r].map(cx=>{
  const u=(cx*part.width/200-part.pivotX)*h.scaleX*z,v=(ey*part.height/200-part.pivotY)*h.scaleY*z;
  const x=200+u*Math.cos(h.rotation)-v*Math.sin(h.rotation),y=400*(.695+facePose('',1,clock,'speak').breath*.003)+v*Math.cos(h.rotation)+u*Math.sin(h.rotation);
  return eyelid(closed,400,x,y,rx*part.width/200*h.scaleX*z,ry*part.height/200*h.scaleY*z);
 });
 const changed=delta(neutral,talk),pause=delta(neutral,rest),moods=delta(think,surprise);
 rows.push({id,changed,pause,moods,voicePass:changed>3&&pause===0&&moods>100,blinkPass:eyes.every(e=>e.pass),eyes});
 if(placement){
  const contract=placementContracts[id],source=contract&&readFileSync(new URL(contract.source,import.meta.url));
  const sourceBlob=source&&createHash('sha1').update('blob '+source.length+'\0').update(source).digest('hex');
  assert.equal(sourceBlob,contract?.sourceGitBlob,id+' source changed; independently review functional regions again');
  const speakClock=.25,pose=facePose('',1,speakClock,'speak');
  const currentRig=sampleActorRig(local,cell,{dir:'down',moving:false,phase:0,stride:0,time:speakClock},{x:0,y:0},1).live;
  const head=currentRig.layers.find(l=>l.name==='head');
  const top=Math.min(...currentRig.layers.filter(l=>['head','hat','hair'].includes(l.name)).map(l=>l.y-l.scaleY*l.part.pivotY));
  const scale=(400*.655)/(head.y-top);
  const toLocal=inverseFaceTransform({cx:200,cy:400*(.695+pose.breath*.003),rotation:head.rotation,sx:head.scaleX*scale,sy:head.scaleY*scale,pivotX:head.part.pivotX,pivotY:head.part.pivotY,partWidth:head.part.width,partHeight:head.part.height});
  const measure=talk=>measureSpeechPlacement({neutral,talk,width:400,height:400,toLocal,contract});
  const samples=speechPhases.map(elapsed=>{
   const opening=facePose('好，欢迎',elapsed,speakClock,'speak').opening;
   return {elapsed,opening,...(opening>0?measure(frame('speak',elapsed,speakClock)):{status:'NOT_COVERED',reason:'no speaking phoneme at phase'})};
  });
  const negatives=[];
  if(probes){
   // Perturb the actual in-process authored feature array, never the source
   // or formal actor recipe. Some module loaders isolate imports: detect that
   // explicitly instead of treating an unchanged frame as a valid negative.
   const original=anchors.slice(),baseline=frame('speak',.075,speakClock);drawProbe(j,0,id+' normal');
   let variantColumn=1;
   for(const [kind,index,value] of [['narrow',7,4],['wide',7,Math.max(130,original[7]*4)],['shifted',0,original[0]+25]]){
    try{
     anchors[index]=value;
     const mutated=frame('speak',.075,speakClock),applied=delta(baseline,mutated)>3;
     const observed=applied?measure(mutated):{status:'NOT_COVERED',reason:'native renderer did not receive anchor perturbation'};
     // Both source smiles have independently marked corners; severe
     // narrow, wide and shifted changes are expected to trigger review.
     const expected='REVIEW';
     negatives.push({kind,applied,expected,matched:applied&&observed.status===expected,...observed});
     drawProbe(j,variantColumn++,kind);
    }catch(error){negatives.push({kind,applied:false,status:'NOT_COVERED',reason:String(error)});}
    finally{if(anchors[index]!==original[index])anchors[index]=original[index];}
   }
   assert.equal(delta(baseline,frame('speak',.075,speakClock)),0,'anchor restoration changed native frame');
  }
  placementRows.push({id,sourceBlob,samples,negatives,pause,blinkPass:eyes.every(e=>e.pass),status:samples.some(s=>s.status==='REVIEW')?'REVIEW':samples.every(s=>s.status==='OBSERVED')?'OBSERVED':'NOT_COVERED'});
 }
 g.fillText(id,8,j*size+40);
}
if(placement){
 if(probeBoard)writeFileSync(out+'/placement-probes.png',probeBoard.toBuffer('image/png'));
 writeFileSync(out+'/placement-report.json',JSON.stringify({schema:'portrait-placement-diagnostic-v1',rows:placementRows,note:'Actual native renderer; fixed source-annotated regions, neutral and multiple speaking phases, optional native anchor probes. Review only; old portrait receipt and six-axis formal score untouched.'},null,2)+'\n');
 console.log(placementRows.map(r=>({id:r.id,status:r.status,probes:r.negatives.map(n=>({kind:n.kind,applied:n.applied,status:n.status}))})));
}else{
 writeFileSync(out+'/portraits.png',board.toBuffer('image/png'));writeFileSync(out+'/report.json',JSON.stringify({rows,frames:ids.length*7},null,2)+'\n');console.log(rows.map(r=>({id:r.id,voice:r.voicePass,blink:r.blinkPass,eyes:r.eyes})));
}
