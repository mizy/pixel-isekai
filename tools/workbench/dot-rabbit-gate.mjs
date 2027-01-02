import{createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
import{createHash}from'node:crypto';
import{load}from'./frames.mjs';
import{validateCreature}from'../../scripts/art-factory/creatures.mjs';
const path='art-source/chapter-one/dot-creature-moonbud-rabbit-v1/',sha=b=>createHash('sha256').update(b).digest('hex'),rig=JSON.parse(readFileSync(path+'candidate.json')),manifest=JSON.parse(readFileSync(path+'source-manifest.json')),buf=readFileSync(path+'atlas.png'),im=await loadImage(buf),src=readFileSync(path+'source-atlas.png');
const {paintCreature,sampleCreature}=await load('animation');validateCreature(rig);
const dirs=[['down','down'],['se','right','se'],['right','right'],['ne','right','ne'],['up','up'],['nw','left','ne'],['left','left'],['sw','left','se']];
const frame=(pose,image=im,r=rig,scale=4)=>{const c=createCanvas(192,192),g=c.getContext('2d');paintCreature(g,{kind:'moonbud_rabbit',rig:r,image},pose,96,150,scale);return c;};
const stats=c=>{let a=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0,border=0,top=192,bottom=-1;for(let i=0;i<a.length;i+=4)if(a[i+3]>=128){const x=i/4%c.width,y=Math.floor(i/4/c.width);n++;top=Math.min(top,y);bottom=Math.max(bottom,y);if(!x||x===c.width-1||!y||y===c.height-1)border++;}return{n,border,top,bottom};};
const atlas=createCanvas(im.width,im.height),ag=atlas.getContext('2d');ag.drawImage(im,0,0);
const parts=Object.entries(rig.parts).map(([id,p])=>{const d=ag.getImageData(p.x,p.y,p.width,p.height).data;let n=0,border=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>=(id==='shadow'?12:128)){n++;const x=i/4%p.width,y=Math.floor(i/4/p.width);if(!x||x===p.width-1||!y||y===p.height-1)border++;}return{id,n,border,pass:n>10&&!border};});
const bodyRig=structuredClone(rig);for(const n of Object.values(bodyRig.views))delete n[0].part;
const sheet=createCanvas(8*192,5*192),sg=sheet.getContext('2d');sg.fillStyle='#253746';sg.fillRect(0,0,sheet.width,sheet.height);sg.font='13px sans-serif';sg.fillStyle='white';
const show=[['idle',0],['walk',3],['walk',12],['walk',18],['attack',8]];
let frames=0,nonfinite=0,empty=0,border=0,missing=0,nonmoving=0;const groups=[];
for(let j=0;j<dirs.length;j++){const [label,dir,diagonal]=dirs[j];for(const clip of rig.clips){const hashes=new Set();for(let f=0;f<clip.frames;f++){const pose={clip:clip.id,frame:f,dir,diagonal},nodes=sampleCreature(rig,pose),c=frame(pose,im,bodyRig),s=stats(c);frames++;nonfinite+=nodes.some(n=>![n.x,n.y,n.rotation].every(Number.isFinite))?1:0;empty+=s.n<100?1:0;border+=s.border>0?1:0;missing+=nodes.filter(n=>n.bone.part&&n.bone.id!=='root').length!==8?1:0;hashes.add(sha(c.toBuffer('image/png')));}if(hashes.size<2)nonmoving++;groups.push({dir:label,clip:clip.id,frames:clip.frames,uniqueFrames:hashes.size});}
 for(let i=0;i<show.length;i++){const [clip,f]=show[i];sg.drawImage(frame({clip,frame:f,dir,diagonal}),j*192,i*192);sg.fillStyle='white';sg.fillText(label+' '+clip+':'+f,j*192+4,i*192+14);}
}
writeFileSync(path+'native-sheet.png',sheet.toBuffer('image/png'));
function tip(label,dir,diagonal,clip,frameNum,bone){const nodes=sampleCreature(rig,{dir,diagonal,clip,frame:frameNum}),n=nodes.find(n=>n.bone.id===bone),p=manifest.footTips[n.bone.part],flip=(dir==='left')!==!!n.bone.flip,x=p[0]*(flip?-1:1),y=p[1];return n.y+x*Math.sin(n.rotation)+y*Math.cos(n.rotation);}
const contact=dirs.map(([label,dir,diagonal])=>{const set=(f,b)=>tip(label,dir,diagonal,'walk',f,b);const front='frontNear',hind='hindNear',restF=set(0,front),restH=set(0,hind);return{dir:label,frontRest:restF,hindRest:restH,frontCrouch:set(3,front)-restF,hindCrouch:set(3,hind)-restH,hindPush:set(6,hind)-restH,frontAir:set(12,front)-restF,hindAir:set(12,hind)-restH,frontLand:set(18,front)-restF,hindLand:set(18,hind)-restH,endF:set(23,front)-restF,endH:set(23,hind)-restH};});
const negative=createCanvas(im.width,im.height),ng=negative.getContext('2d');ng.drawImage(im,0,0);for(const [k,p]of Object.entries(rig.parts))if(k.startsWith('ears_'))ng.clearRect(p.x,p.y,p.width,p.height);const po={clip:'idle',frame:0,dir:'down'},good=stats(frame(po)),bad=stats(frame(po,negative));
const negativeOffset=structuredClone(rig);negativeOffset.views.down.find(n=>n.id==='ears').y-=8;const off=stats(frame(po,im,negativeOffset));
const pairs=[['body','head'],['head','ears'],['body','frontNear'],['body','frontFar'],['body','hindNear'],['body','hindFar'],['body','tail']];
const isolation=Object.fromEntries([...new Set(pairs.flat())].map(id=>{const r=structuredClone(rig);for(const view of Object.values(r.views))for(const n of view)if(n.id!==id)delete n.part;return[id,r]}));
let pairMin=Object.fromEntries(pairs.map(p=>[p.join('/'),Infinity])),pairFailures=[];
for(const [label,dir,diagonal]of dirs)for(const c of rig.clips)for(let f=0;f<c.frames;f++){
 const pose={dir,diagonal,clip:c.id,frame:f},masks=Object.fromEntries(Object.entries(isolation).map(([id,r])=>[id,frame(pose,im,r).getContext('2d').getImageData(0,0,192,192).data]));
 for(const [a,b]of pairs){let n=0;for(let i=3;i<masks[a].length;i+=4)if(masks[a][i]>=128&&masks[b][i]>=128)n++;const k=a+'/'+b;pairMin[k]=Math.min(pairMin[k],n);if(n<3)pairFailures.push({dir:label,clip:c.id,frame:f,pair:k,overlap:n});}
}
const fault=structuredClone(isolation.frontNear);
fault.views.right.find(n=>n.id==='frontNear').x+=9;
const attackPose={dir:'right',clip:'attack',frame:10},bodyMask=frame(attackPose,im,isolation.body).getContext('2d').getImageData(0,0,192,192).data,badMask=frame(attackPose,im,fault).getContext('2d').getImageData(0,0,192,192).data;
let faultOverlap=0;for(let i=3;i<bodyMask.length;i+=4)if(bodyMask[i]>=128&&badMask[i]>=128)faultOverlap++;
const result={pairMin,pairFailures,parts,sourceHash:sha(src),sourceMatches:manifest.sourceHash===sha(src),atlasHash:sha(buf),frames,nonfinite,empty,border,missing,nonmoving,contact,groups,negative:{removedEarsPixels:good.n-bad.n,offsetBorder:off.border,offsetTop:off.top,normalTop:good.top,detachedForepawOverlap:faultOverlap}};
result.contactPass=contact.every(c=>Math.abs(c.frontCrouch)<.65&&Math.abs(c.hindCrouch)<.65&&Math.abs(c.hindPush)<.65&&c.frontAir<-3.5&&c.hindAir<-3.5&&Math.abs(c.frontLand)<.65&&c.hindLand<-1&&Math.abs(c.endF)<.01&&Math.abs(c.endH)<.01);
result.pass=parts.every(p=>p.pass)&&result.sourceMatches&&!pairFailures.length&&!nonfinite&&!empty&&!border&&!missing&&!nonmoving&&result.contactPass&&result.negative.removedEarsPixels>50&&off.top<good.top-25&&faultOverlap<3;
writeFileSync(path+'native-gate.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({...result,groups:undefined,parts:undefined},null,2));if(!result.pass)process.exitCode=1;
