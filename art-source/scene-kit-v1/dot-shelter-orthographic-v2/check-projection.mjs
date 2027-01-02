import assert from'node:assert/strict';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{projection}from'../../../.agents/skills/pixel-benchmark/scripts/scene-metrics.mjs';
const root=new URL('./',import.meta.url),p=JSON.parse(readFileSync(new URL('projection-landmarks.json',root))),sha=b=>createHash('sha256').update(b).digest('hex');
const rec={policy:p.policy,old:null,new:null,negative:null};
for(const key of ['old','new']){const z=p[key],b=readFileSync(z.source),hash=sha(b);if(z.sha256)assert.equal(hash,z.sha256);const im=await loadImage(b);assert.equal(im.width,256);assert.equal(im.height,256);assert(z.lines.flat().every(v=>v>=0&&v<256));
 const result=projection(p.axis,z.lines);rec[key]={source:z.source,hash,lines:z.lines,result};
 const c=createCanvas(512,512),g=c.getContext('2d');g.fillStyle='#26363e';g.fillRect(0,0,512,512);g.imageSmoothingEnabled=false;g.drawImage(im,0,0,512,512);g.lineWidth=2;g.strokeStyle=key==='old'?'#ff8068':'#60e0aa';
 for(const [x,y,u,v]of z.lines){g.beginPath();g.moveTo(x*2,y*2);g.lineTo(u*2,v*2);g.stroke();g.fillStyle=g.strokeStyle;g.fillRect(x*2-3,y*2-3,6,6);g.fillRect(u*2-3,v*2-3,6,6);}
 writeFileSync(new URL('preview/projection-'+key+'.png',root),c.toBuffer('image/png'));
}
const theta=5*Math.PI/180,rot=(x,y)=>[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta)];rec.negative=projection(p.axis,p.new.lines.map(([x,y,u,v])=>[...rot(x,y),...rot(u,v)]));
assert.equal(rec.old.result.ok,false);assert.equal(rec.new.result.ok,true);assert.equal(rec.negative.ok,false);console.log(rec);writeFileSync(new URL('preview/projection-quality.json',root),JSON.stringify(rec,null,2)+'\n');
