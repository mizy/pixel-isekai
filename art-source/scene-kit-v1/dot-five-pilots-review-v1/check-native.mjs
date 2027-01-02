import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),receipt=json('build-receipt.json'),plan=json('kit.json'),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),parts=new Map([...index.pieces,...index.assets].map(p=>[p.key??p.type,p])),np=k=>readFileSync(new URL(parts.get(k).id+'.png',native)),sha=b=>createHash('sha256').update(b).digest('hex'),eq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]),data=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const states=new Map(),cached=new Map();async function image(id){if(!cached.has(id)){const im=await loadImage(np(id)),c=createCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);cached.set(id,c);}return cached.get(id);}
for(const p of plan.kit.prefabs){
 const x=parts.get(p.id),c=createCanvas(...x.pixels),g=c.getContext('2d');for(const l of x.layers)g.drawImage(await image(l.ref),...l.box);const rebuilt=data(c);g.clearRect(0,0,c.width,c.height);g.drawImage(await image(p.id),0,0);const official=data(c);let mismatch=0,peak=0;for(let i=0;i<official.length;i+=4){if(!eq(official.subarray(i,i+4),rebuilt.subarray(i,i+4)))mismatch++;for(let j=0;j<4;j++)peak=Math.max(peak,Math.abs(official[i+j]-rebuilt[i+j]));}assert.equal(mismatch,0,p.id+' decoded canvas replay');states.set(p.id,{record:x,data:official,w:c.width,h:c.height,replay:{mismatch,peak}});writeFileSync(new URL('preview/'+p.id+'.png',root),np(p.id));
}
// A direct decoded Image scaled by Canvas2D is not the same sampling path
// as SceneKit's decoded intermediate Canvas. Preserve the real negative.
const first=states.get(plan.kit.prefabs[0].id),nc=createCanvas(first.w,first.h),ng=nc.getContext('2d');
for(const l of first.record.layers)ng.drawImage(await loadImage(np(l.ref)),...l.box);
const wrong=data(nc);let replayNegative={changed:0,max:0};for(let i=0;i<wrong.length;i+=4){if(!eq(wrong.subarray(i,i+4),first.data.subarray(i,i+4)))replayNegative.changed++;for(let j=0;j<4;j++)replayNegative.max=Math.max(replayNegative.max,Math.abs(wrong[i+j]-first.data[i+j]));}assert(replayNegative.changed>0);
const comparisons=[];
for(const [key,a]of states.entries()){
 // Pairs change exactly one physical variant.
 const [,,g,c,cargo]=key.split('-');if(g==='go')compare(key,key.replace('-go-','-gc-'),'gate');if(c==='co')compare(key,key.replace('-co-','-cc-'),'chest');if(cargo==='ore')compare(key,key.replace('-ore','-crystal'),'cart');
}
function compare(first,second,component){
 const a=states.get(first),b=states.get(second);assert(b,second);const aa=a.record.layers,bb=b.record.layers;assert.equal(aa.length,bb.length);
 // The intended changed state objects and their independently declared shadows
 // define the only permitted affected pixel rectangles.
 const changedLayers=[];for(let i=0;i<aa.length;i++){if(aa[i].ref===bb[i].ref)assert.deepEqual(aa[i].box,bb[i].box,[first,second,i]);if(aa[i].ref!==bb[i].ref){assert(aa[i].ref.includes(component)&&bb[i].ref.includes(component),[aa[i].ref,bb[i].ref]);changedLayers.push(aa[i].box,bb[i].box);}}
 assert(changedLayers.length>0);let changed=0,outside=0,max=0;
 for(let i=0;i<a.data.length;i+=4)if(!eq(a.data.subarray(i,i+4),b.data.subarray(i,i+4))){changed++;const x=(i/4)%a.w,y=Math.floor(i/4/a.w);if(!changedLayers.some(q=>x>=q[0]&&x<q[0]+q[2]&&y>=q[1]&&y<q[1]+q[3]))outside++;for(let j=0;j<4;j++)max=Math.max(max,Math.abs(a.data[i+j]-b.data[i+j]));}
 assert(changed>50&&outside===0);comparisons.push({first,second,component,changedLayers:changedLayers.length,changed,outside,max});
}
assert.equal(states.size,8);assert.equal(comparisons.length,12);
writeFileSync(new URL('preview/combined-quality.json',root),JSON.stringify({batch:receipt.batch,scope:'eight actual native visual-composition prefabs, not world gameplay physics; each single state change isolated; waterwheel motion in independent proof',replayNegative,states:[...states.keys()].map(id=>({id,sha256:sha(np(id)),replay:states.get(id).replay})),pairs:comparisons},null,2)+'\n');console.log(comparisons);
