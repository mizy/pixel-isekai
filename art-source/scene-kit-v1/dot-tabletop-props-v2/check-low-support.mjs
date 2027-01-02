import assert from'node:assert/strict';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{createCanvas,loadImage}from'@napi-rs/canvas';import{auditTabletopSupport}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-tabletop.mjs';
const root=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',root))),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',root))),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),piece=k=>index.pieces.find(x=>x.key===k),rows=[];
const rgba=c=>({width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data}),size=72,sheet=createCanvas(4*144,2*164),sg=sheet.getContext('2d');sg.font='12px sans-serif';
for(const a of m.items)for(const name of ['desk','sideboard']){
 const key=a.id+'-'+name,s=m.support[key],on=piece(key+'-on'),host=await loadImage(readFileSync(new URL('../dot-interior-atoms-20270101/'+s.hostSource.replace('-4x','-1x'),root))),object=await loadImage(readFileSync(new URL(a.art1x,root))),cast=await loadImage(readFileSync(new URL(m.shadow[a.id].cast.art1x,root))),contact=await loadImage(readFileSync(new URL(m.shadow[a.id].contact.art1x,root)));
 const mask=createCanvas(size,size),pg=mask.getContext('2d'),[hx,hy,hw,hh]=on.layers[0].box.map(x=>x/4);
 s.supportPolygon.forEach(([x,y],i)=>i?pg.lineTo(hx+x*hw/256,hy+y*hh/256):pg.moveTo(hx+x*hw/256,hy+y*hh/256));pg.closePath();pg.fillStyle='white';pg.fill();
 const projected=(im,box,dy=0,dx=0)=>{const c=createCanvas(size,size),g=c.getContext('2d'),p=box.map(x=>x/4);p[1]+=dy;p[0]+=dx;g.drawImage(im,...p);return c;};
 const hostImage=projected(host,on.layers[0].box);
 function test(dy,dx=0){const ob=projected(object,on.layers[3].box,dy,dx),ca=projected(cast,on.layers[1].box,dy,dx),co=projected(contact,on.layers[2].box,dy,dx),foot=rgba(ob),anchor=(on.layers[3].box[1]+a.anchor[1]*on.layers[3].box[3]/64)/4+dy;
 for(let y=0;y<size;y++)if(y<anchor-2||y>anchor+.5)foot.data.fill(0,y*size*4,(y+1)*size*4);
 return auditTabletopSupport({id:key,host:rgba(hostImage),polygon:rgba(mask),foot,cast:rgba(ca),contact:rgba(co),minimum:2});}
 const result=test(0),negative=test(12),subpixel=[[-.25,-.25],[-.25,.25],[.25,-.25],[.25,.25]].map(([dx,dy])=>({dx,dy,result:test(dy,dx)}));
 const a0=createCanvas(size,size),a1=createCanvas(size,size),g0=a0.getContext('2d'),g1=a1.getContext('2d');g0.drawImage(hostImage,0,0);g1.drawImage(hostImage,0,0);
 const ob=projected(object,on.layers[3].box);for(const [im,l]of [[cast,on.layers[1]],[contact,on.layers[2]]])g1.drawImage(projected(im,l.box),0,0);g0.drawImage(ob,0,0);g1.drawImage(ob,0,0);
 const off=rgba(a0),lit=rgba(a1),obj=rgba(ob),poly=rgba(mask);let changed=0,changedOpaque=0,changedOutsideSurface=0;
 for(let k=0;k<off.data.length;k+=4){if([0,1,2,3].every(i=>off.data[k+i]===lit.data[k+i]))continue;changed++;if(obj.data[k+3]===255)changedOpaque++;if(poly.data[k+3]<128)changedOutsideSurface++;}
 assert(changed>2&&changedOpaque===0&&changedOutsideSurface===0,JSON.stringify({key,changed,changedOpaque,changedOutsideSurface}));
 const i=m.items.indexOf(a),j=name==='desk'?0:1;sg.fillStyle='#293140';sg.fillRect(i*144,j*164,144,164);sg.imageSmoothingEnabled=false;sg.drawImage(a1,i*144,j*164,144,144);sg.fillStyle='white';sg.fillText(a.id.slice(7),i*144+4,j*164+157);console.log(key,result.status,result.rows,negative.status,'holdout',subpixel.map(x=>[x.result.status,x.result.rows.foot.total]));assert.equal(result.status,'OBSERVED');assert.equal(negative.status,'FAIL');const hash=f=>createHash('sha256').update(readFileSync(new URL(f,root))).digest('hex');rows.push({id:a.id,host:name,density:1,minimumSupportPixels:2,result,negative,subpixel,changed,changedOpaque,changedOutsideSurface,sourceHashes:{host:hash('../dot-interior-atoms-20270101/'+s.hostSource.replace('-4x','-1x')),prop:hash(a.art1x),cast:hash(m.shadow[a.id].cast.art1x),contact:hash(m.shadow[a.id].contact.art1x)}});
}
writeFileSync(new URL('preview/low-support.json',root),JSON.stringify({scope:'True source 1x host and props/shadows, projected native layout at quarter scale 72px. Explicit game-scale minimum support area 2 pixels; independent 288px gate remains.',rows},null,2)+'\n');

writeFileSync(new URL('preview/low-compositions.png',root),sheet.toBuffer('image/png'));
