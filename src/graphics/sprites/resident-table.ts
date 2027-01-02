import type { PartPose, ResidentPart, WorldSprite } from '../webgpu/scene';
import type { actorAtlas } from '../materials/actor-atlas';
import type { PixiModule } from '../webgpu/pixi';

type Parts=readonly ResidentPart[];
type Atlas=ReturnType<typeof actorAtlas>;
const stride=24, limit=262144;
function relative(a:PartPose,b?:PartPose) {
  if(!b)return a;
  const c=Math.cos(b.rotation),s=Math.sin(b.rotation),x=a.x-b.x,y=a.y-b.y;
  return {...a,x:c*x+s*y,y:c*y-s*x,rotation:a.rotation-b.rotation};
}

// The arena owns immutable pose intervals. Upload only new ranges between draws.
// A full arena rolls over between frames, never while a batch still refers to it.
export function residentTable(pixi:PixiModule,atlas:Atlas) {
  let data=new Float32Array(512*stride), used=0, sent=0, bytes=0;
  let entries=new WeakMap<Parts,number>();
  const buffer=new pixi.Buffer({data,usage:pixi.BufferUsage.STORAGE|pixi.BufferUsage.COPY_DST});
  function write(at:number,p:PartPose) {
    data[at]=p.x;data[at+1]=p.y;data[at+2]=p.width;data[at+3]=p.height;
    data[at+4]=p.anchorX;data[at+5]=p.anchorY;data[at+6]=p.rotation;data[at+7]=p.alpha;
  }
  function resolve(parts:Parts) {
    const known=entries.get(parts);
    if(known!==undefined)return known;
    if(used+parts.length>limit || parts.length>=255)return -1;
    // Reject invalid or cyclic chains before writing any storage entries.
    for(const part of parts){
      let parent=part.parent;
      for(let depth=0;parent!==-1;depth++){
        if(depth>=16 || !parts[parent])return -1;
        parent=parts[parent].parent;
      }
    }
    if((used+parts.length)*stride>data.length){
      const next=new Float32Array(data.length*2);
      next.set(data);
      data=next;
    }
    for(let i=0;i<parts.length;i++){
      const {parent,tween,texture}=parts[i];
      const cut=atlas.get(texture), f=texture.frame;
      if(!cut || !f)return -1;
      const at=(used+i)*stride;
      const bone=parts[parent]?.tween;
      write(at,relative(tween.from,bone?.from));
      write(at+8,relative(tween.to,bone?.to));
      data[at+16]=f.x+cut.dx;data[at+17]=f.y+cut.dy;data[at+18]=f.width;data[at+19]=f.height;
      data[at+20]=cut.page;data[at+21]=bone?used+parent:-1;
    }
    const base=used;
    entries.set(parts,base);
    used+=parts.length;
    return base;
  }
  const shadows=new WeakMap<WorldSprite['texture'],Parts>();
  function shadow(a:WorldSprite) {
    let parts=shadows.get(a.texture);
    if(!parts){
      const key={x:0,y:0,width:a.width!,height:a.height!,anchorX:.5,anchorY:.5,rotation:0,alpha:1};
      shadows.set(a.texture,parts=[{name:'shadow',parent:-1,texture:a.texture,tween:{from:key,to:key}}]);
    }
    return resolve(parts);
  }
  function upload(){
    if(data!==buffer.data){
      buffer.setDataWithSize(data,used*stride,true);
      sent=0;
    }else if(used>sent)buffer.update((used-sent)*stride*4,sent*stride*4);
    bytes=(used-sent)*stride*4;
    sent=used;
  }
  return {resolve,shadow,buffer,upload,get bytes(){return bytes},get capacity(){return data.byteLength},
    begin(){
      if(used>limit*.95){entries=new WeakMap();used=sent=0}
    }};
}
