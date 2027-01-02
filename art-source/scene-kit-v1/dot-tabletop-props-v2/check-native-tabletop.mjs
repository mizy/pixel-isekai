import assert from'node:assert/strict';import{readFileSync,writeFileSync,copyFileSync}from'node:fs';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{auditTabletopSupport,tabletopSupportStatus}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-tabletop.mjs';
const root=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',root))),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',root))),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),sha=b=>createHash('sha256').update(b).digest('hex');
const piece=k=>{const p=index.pieces.find(x=>x.key===k);assert(p,k);return p;},img=async p=>loadImage(readFileSync(new URL(p.id+'.png',native))),rgba=c=>({width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data});
function exact(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
async function decoded(f){const im=await loadImage(readFileSync(f)),c=createCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return rgba(c);}
const sheet=createCanvas(4*288,2*318),sg=sheet.getContext('2d');sg.font='15px sans-serif';const rows=[],nativeAtoms=[];
for(const [i,a]of m.items.entries()){
 const op=piece(a.id);assert(exact((await decoded(new URL(op.id+'.png',native))).data,(await decoded(new URL(a.art4x,root))).data));nativeAtoms.push({id:a.id,nativePixelsExact:true});
 const row={id:a.id,supportPlane:'tabletop',propSourceSha256:sha(readFileSync(new URL(a.art4x,root))),hosts:[]};
 for(const [j,name]of ['desk','sideboard'].entries()){
  const k=a.id+'-'+name,s=m.support[k],off=piece(k+'-off'),on=piece(k+'-on');
  assert.equal(on.layers.length,4);assert.deepEqual(off.layers.map(l=>[l.ref,l.box]),[on.layers[0],on.layers[3]].map(l=>[l.ref,l.box]));
  const [w,h]=off.pixels,c=createCanvas(w,h),polygon=createCanvas(w,h),pg=polygon.getContext('2d');const [hx,hy,hw,hh]=on.layers[0].box;pg.beginPath();
  s.supportPolygon.forEach(([x,y],i)=>i?pg.lineTo(hx+x*hw/256,hy+y*hh/256):pg.moveTo(hx+x*hw/256,hy+y*hh/256));pg.closePath();pg.fillStyle='white';pg.fill();
  const hostImg=await img(piece(on.layers[0].ref)),host=createCanvas(w,h);host.getContext('2d').drawImage(hostImg,...on.layers[0].box);
  async function project(dy){
   const layers={};
   for(const [i,n]of [[1,'cast'],[2,'contact'],[3,'object']]){const l=on.layers[i],cv=createCanvas(w,h),g=cv.getContext('2d'),p=piece(l.ref),pic=await img(p),box=[l.box[0],l.box[1]+dy,l.box[2],l.box[3]];g.drawImage(pic,...box);layers[n]=cv;}
   const [x,y,pw,ph]=on.layers[3].box,foot=layers.object.getContext('2d').getImageData(0,0,w,h),anchorY=y+dy+a.anchor[1]*ph/64;
   for(let j=0;j<h;j++)if(j<anchorY-6||j>anchorY+1)foot.data.fill(0,j*w*4,(j+1)*w*4);
   return {id:k,host:rgba(host),polygon:rgba(polygon),foot:{width:w,height:h,data:foot.data},cast:rgba(layers.cast),contact:rgba(layers.contact),object:rgba(layers.object)};
  }
  const actual=await project(0),measured=auditTabletopSupport(actual),negative=auditTabletopSupport(await project(46));
  const A=await decoded(new URL(off.id+'.png',native)),B=await decoded(new URL(on.id+'.png',native));let changed=0,darkened=0,opaqueObjects=0,changedOpaque=0,changedOutsideSurface=0;
  for(let i=0;i<A.data.length;i+=4){const same=exact(A.data.slice(i,i+4),B.data.slice(i,i+4));if(actual.object.data[i+3]===255){opaqueObjects++;if(!same)changedOpaque++;}if(!same){changed++;if(B.data[i]+B.data[i+1]+B.data[i+2]<A.data[i]+A.data[i+1]+A.data[i+2])darkened++;if(actual.polygon.data[i+3]<128)changedOutsideSurface++;}}
  console.log(k,measured.status,measured.rows,negative.status,{changed,changedOpaque,changedOutsideSurface});
  assert.equal(measured.status,'OBSERVED');assert.equal(negative.status,'FAIL');assert(changed>20&&opaqueObjects>20&&changedOpaque===0&&changedOutsideSurface===0&&darkened/changed>.95);
  row.hosts.push({name,...measured,negative,changed,darkened,opaqueObjects,changedOpaque,changedOutsideSurface,nativeLayerOrder:true,hostSourceSha256:sha(readFileSync(new URL('../dot-interior-atoms-20270101/'+s.hostSource,root)))});
  for(const v of [off,on])copyFileSync(new URL(v.id+'.png',native),new URL('preview/'+v.key+'.png',root));
  const preview=await img(on);sg.fillStyle='#223044';sg.fillRect(i*288,j*318,288,318);sg.drawImage(preview,i*288,j*318);sg.fillStyle='white';sg.fillText(a.id.slice(7)+' '+name,i*288+8,j*318+309);
 }
 row.status=row.hosts.every(h=>h.status==='OBSERVED')?'OBSERVED':'FAIL';assert.equal(tabletopSupportStatus(row),'OBSERVED');rows.push(row);
}
writeFileSync(new URL('preview/tabletop-compositions.png',root),sheet.toBuffer('image/png'));writeFileSync(new URL('preview/tabletop-support.json',root),JSON.stringify({schema:'scene-tabletop-support-v1',scope:'Two independently authored existing furniture surface polygons, actual native 16 composition variants; no formal map or floor shadow',batch:receipt.batch,nativeAtoms,rows},null,2)+'\n');
