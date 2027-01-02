import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{diagnose,inspectPair}from'../../../.agents/skills/pixel-character-factory/scripts/pixel-diff.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),man=json('assembly.json'),cfg=json('landmarks.json'),quality=json('quality.json'),W=320,H=800;
const make=()=>createCanvas(W,H),render=(g,img,x=0,y=0)=>g.drawImage(img,x,y),rgba=c=>c.getContext('2d').getImageData(0,0,W,H).data;
const report=[];
function centroid(mask,y,x0,x1){let sx=0,sy=0,n=0;for(let v=Math.max(0,y-6);v<Math.min(H,y+7);v++)for(let x=Math.max(0,x0);x<Math.min(W,x1);x++)if(mask[(v*W+x)*4]>127){sx+=x;sy+=v;n++;}return n?[Math.round(sx/n*100)/100,Math.round(sy/n*100)/100]:null;}
const pdir=new URL('preview/',root).pathname;
for(const[i,d]of cfg.directions.entries()){
 const bones={};
 const ref=make(),g=ref.getContext('2d');render(g,await loadImage(read('preview/'+d+'-source.png')));
 const actual=make(),ag=actual.getContext('2d'),layers=[];
 for(const p of man[d]){
  const bytes=read('parts/'+d+'/'+p.id+'.png');assert.equal(sha(bytes),p.sha256);const img=await loadImage(bytes);assert.equal(img.width,p.w);assert.equal(img.height,p.h);
  const vis=make(),vg=vis.getContext('2d');render(vg,await loadImage(read('mask/'+d+'-'+p.id+'-visible.png')));const m=rgba(vis);
  let pivot=null,group='body',side=p.id.includes('-near')?'near':p.id.includes('-far')?'far':null,j=-1;
  if(side){const nearLeft=[1,2].includes(i);j=side==='near'?(nearLeft?0:1):(nearLeft?1:0);}
  if(p.id==='face'||p.id==='hair'||p.id==='hat'){group='head';pivot=[160,cfg.headBottom[i]];}
  else if(p.id.startsWith('leg-')){group=side+(p.id.endsWith('upper')?'Hip':'Knee');const y=p.id.endsWith('upper')?405:cfg.kneeY[i][j];pivot=centroid(m,y,p.x,p.x+p.w);}
  else if(p.id.startsWith('boot-')){group=side+'Ankle';pivot=centroid(m,cfg.bootStart[i][j]+5,p.x,p.x+p.w);}
  else if(p.id.startsWith('arm-')){group=side+(p.id.endsWith('upper')?'Shoulder':'Elbow');const y=p.id.endsWith('upper')?194:cfg.elbowY[i][j]+4;pivot=centroid(m,y,p.x,p.x+p.w);}
  else if(p.id.startsWith('hand-')){group=side+'Wrist';pivot=centroid(m,cfg.handStart[i][j]+4,p.x,p.x+p.w);}
  else if(p.id==='torso')pivot=[160,168];
  else if(p.id==='pouch'){group='waist';pivot=[p.x+p.w/2,p.y+12];}
  // An occluded pivot is explicit, not a manufactured point. Local coordinates
  // reference the actual original source, not a generic character.
  layers.push({...p,group,pivot,pivotLocal:pivot?[pivot[0]-p.x,pivot[1]-p.y]:null,pivotEvidence:pivot?'visible source band or explicit neckline/waist':'PENDING occluded or outside current marked band'});
  render(ag,img,p.x,p.y);
 }
 for(const l of layers)if(l.pivot)bones[l.group]=l.pivot;const a=diagnose(ref,actual,bones).report;assert.equal(a.pass,true,d+' native static original compare');const q=quality.views.find(x=>x.direction===d);assert(q.visibleRgbPreservation>=.99&&q.visibleRebuiltRgbaExact>=.99&&q.contourIoU>=.97);
 // Fail a real negative by shifting entire native assembly 40 pixels;
 // this cannot be hidden behind a perfect source partition.
 const wrong=make(),wg=wrong.getContext('2d');wg.drawImage(actual,40,0);const neg=diagnose(ref,wrong).report;assert.equal(neg.pass,false);
 writeFileSync(new URL('preview/'+d+'-native.png',root),actual.toBuffer('image/png'));inspectPair(pdir,d,ref,actual,bones);report.push({direction:d,...a,rawSourceVisibleRgbPreservation:q.visibleRgbPreservation,visibleRebuiltRgbaExact:q.visibleRebuiltRgbaExact,shiftNegative:{iou:neg.iou,mae:neg.mae,pass:neg.pass},parts:layers});
}
writeFileSync(new URL('native-quality.json',root),JSON.stringify({scope:'actual native Canvas layer compositing and same repo pixel-diff metric; not formal character registration nor dynamic pass',views:report},null,2)+'\n');
console.log(report.map(q=>({dir:q.direction,iou:q.iou,mae:q.mae,sourceRgb:q.rawSourceVisibleRgbPreservation,rgba:q.visibleRebuiltRgbaExact,parts:q.parts.length,unresolvedPivots:q.parts.filter(p=>!p.pivot).map(p=>p.id),negative:q.shiftNegative})));
