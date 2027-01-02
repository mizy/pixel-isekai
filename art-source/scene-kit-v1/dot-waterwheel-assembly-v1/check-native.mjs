import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{sample,command}from'mz-animate';import{spec,axes,drawWheel,wheelGeometry}from'./model.mjs';import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';import{walkProof}from'../../../tools/scenes/assembly-walk-depth.mjs';import{projection}from'../../../.agents/skills/pixel-benchmark/scripts/scene-metrics.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),proj=json('project/project.json'),rec=json('recipe.json'),receipt=json('build-receipt.json'),manifest=json('source-manifest.json'),parts=['disc','support','paddle','cap'];
assert.equal(sha(read('source/wheel-parts.png')),manifest.originalSha256);for(const k of parts)assert.equal(sha(read('textures/'+k+'-4x.png')),manifest.textures[k].sha256);
const inspected=await command('inspect',{root:root.pathname,project:new URL('project/',root).pathname});assert(inspected.ok,'real MZ project inspect');
const assembled=resolveAssembly(rec.recipe,rec.parts,'static'),route=walkProof(assembled,[[0,8],[0,-20]],1.5);assert(route.collision>0&&route.status==='REVIEW');assert.deepEqual(assembled.anchor,spec.anchor);assert(assembled.nodes.length===3);
const expected=[[0,0,1,0],[0,0,1,0],[0,0,0,1]],observed=[[36,24,81,24],[15,74,101,74],[58,3,58,20]],angleProof=projection(expected,observed);
assert(angleProof.ok);assert(!projection(expected,observed.map(([x,y,u,v])=>[x,y,u,v+8])).ok);
// The known geometry is an orthographic projection of flat circular planes;
// a rotated pre-baked ellipse would not preserve the world-axis extent.
const m0=wheelGeometry(0);assert.deepEqual(m0.ellipseR,[spec.radius,spec.radius*axes.cos]);
const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const compare=(a,b)=>{let changed=0,max=0,inter=0,union=0;for(let i=0;i<a.length;i+=4){if(!eq(a.subarray(i,i+4),b.subarray(i,i+4)))changed++;for(let j=0;j<4;j++)max=Math.max(max,Math.abs(a[i+j]-b[i+j]));if(a[i+3]>=128||b[i+3]>=128)union++;if(a[i+3]>=128&&b[i+3]>=128)inter++;}return{changed,max,contourIoU:inter/union};};
const native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map([...index.pieces,...index.assets].map(p=>[p.key??p.type,p])),np=k=>readFileSync(new URL(pieces.get(k).id+'.png',native)),img=b=>loadImage(b);
const nativeObject=pieces.get('pilot-waterwheel-object'),yard=pieces.get('pilot-waterwheel-bank');assert.deepEqual(nativeObject.anchor,[96,174]);assert.deepEqual(nativeObject.sortPoint,[96,168]);assert.equal(nativeObject.layers.length,3);
const w=createCanvas(...yard.pixels),wg=w.getContext('2d');for(const z of yard.layers)wg.drawImage(await img(np(z.ref)),...z.box);const whole=rgba(w);wg.clearRect(0,0,w.width,w.height);wg.drawImage(await img(np('pilot-waterwheel-bank')),0,0);assert(eq(whole,rgba(w)));writeFileSync(new URL('preview/native-yard.png',root),np('pilot-waterwheel-bank'));writeFileSync(new URL('preview/native-object.png',root),np('pilot-waterwheel-object'));
for(const flag of ['background','ground-contact']){wg.clearRect(0,0,w.width,w.height);for(const z of yard.layers)if(z.ref!=='pilot-waterwheel-object'&&(flag!=='ground-contact'||z.ref!=='pilot-wheel-cast'))wg.drawImage(await img(np(z.ref)),...z.box);writeFileSync(new URL('preview/native-'+flag+'.png',root),w.toBuffer('image/png'));}
const result=[];
for(const d of [1,3,4]){
 const td=d===1?1:4,t=Object.fromEntries(await Promise.all(parts.map(async k=>[k,await img(read('textures/'+k+'-'+td+'x.png'))]))),can=createCanvas(64*d,64*d),g=can.getContext('2d');
 const render=(angle,layer='all')=>{g.clearRect(0,0,can.width,can.height);drawWheel(g,t,angle,d,layer);return{data:rgba(can),png:can.toBuffer('image/png')};};
 const zero=render(0),back=render(0,'back').data,front=render(0,'front').data,still=render(0,'wheel').data;let prev=zero.data,changed=[],iou=[],outside=0,angleErrors=0,phaseDiff=[];
 for(let i=0;i<96;i++){const tick=i*spec.periodMs/96,pose=sample(proj,'dynamic',tick),a=pose.bones.wheel[2];assert(pose.errors.length===0);assert(Math.abs(a-i*3.75)<1e-8);const geom=wheelGeometry(a);assert.deepEqual(geom.front,m0.front);assert.deepEqual(geom.rear,m0.rear);assert.deepEqual(geom.ellipseR,m0.ellipseR);
  const frame=render(a),motion=render(a,'wheel').data;assert(eq(back,render(a,'back').data)&&eq(front,render(a,'front').data),'fixed supports drift');
  if(i>0){const c=compare(prev,frame.data);changed.push(c.changed);iou.push(c.contourIoU);assert(c.changed>0&&c.contourIoU>.85);}
  for(let j=0;j<frame.data.length;j+=4)if(!eq(frame.data.subarray(j,j+4),zero.data.subarray(j,j+4))&&!motion[j+3]&&!still[j+3])outside++;
  const c=compare(zero.data,frame.data);phaseDiff.push(c.changed);if(d===4&&[0,6,14,22].includes(i))writeFileSync(new URL('preview/phase-'+i+'.png',root),frame.png);prev=frame.data;
 }
 assert(outside===0);assert(eq(zero.data,render(360).data),'loop visual discontinuity');
 const staticPose=sample(proj,'static',1800);assert.equal(staticPose.bones.wheel[2],0);assert(eq(zero.data,render(staticPose.bones.wheel[2]).data));
 g.clearRect(0,0,can.width,can.height);for(const layer of ['back','wheel','front'])g.drawImage(await img(read('parts/'+layer+'-'+d+'x.png')),0,0);const layered=rgba(can),layerDiff=compare(zero.data,layered);
 if(d===3){g.clearRect(0,0,can.width,can.height);g.drawImage(await img(np('pilot-waterwheel-object')),0,0);assert(eq(layered,rgba(can)));}
 const budget=parts.reduce((n,k)=>n+t[k].width*t[k].height*4,0);
 result.push({density:d,nativeMZPhases:96,angleErrors,fixedSupportsExact:true,unchangedOutsideMovingLayer:outside,loopExact:true,staticExact:true,successiveChanged:[Math.min(...changed),Math.max(...changed)],minSuccessiveIoU:Math.min(...iou),maxPhaseDifferent:Math.max(...phaseDiff),layeredVsDirect:layerDiff,sourceTextureCount:4,sourceTextureRGBABytes:budget,baked48FrameRGBABytes:48*(64*d)**2*4});
}
const report={scope:'real MZ Animate sampled wheel-plane rotation and native SceneKit actual layered static, only proposed lightweight projected playback not formal game GPU/physics',batch:receipt.batch,mzInspect:true,axes,projection:angleProof,solidRouteNegative:route,sourceCircleRatio:manifest.textures.disc.sourceSize[0]/manifest.textures.disc.sourceSize[1],result};
writeFileSync(new URL('preview/wheel-quality.json',root),JSON.stringify(report,null,2)+'\n');console.log(report);
