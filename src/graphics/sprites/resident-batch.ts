import type {Container} from 'pixi.js';
import {maxPages,type actorAtlas} from '../materials/actor-atlas';
import {residentShader} from '../shaders/actor';
import type {PixiModule} from '../webgpu/pixi';
import type {WorldSprite} from '../webgpu/scene';
import {residentTable} from './resident-table';
import {residentOrder} from './resident-order';

type Atlas=ReturnType<typeof actorAtlas>;
function group(pixi:PixiModule,parent:Container,atlas:Atlas,table:ReturnType<typeof residentTable>){
  const order=residentOrder();
  const geometry=new pixi.MeshGeometry({});
  const indices=new pixi.Buffer({data:new Uint32Array(256),usage:pixi.BufferUsage.VERTEX|pixi.BufferUsage.COPY_DST});
  geometry.addAttribute('aCode',{buffer:indices,format:'uint32',stride:4,offset:0,instance:true});
  let data=new Float32Array(8*64);
  const states=new pixi.Buffer({data,usage:pixi.BufferUsage.STORAGE|pixi.BufferUsage.COPY_DST});
  const resources=Object.fromEntries(Array.from({length:maxPages},(_,i)=>['page'+i,atlas.source(i)]));
  const shader=pixi.Shader.from({gpu:{name:'resident-motion',
    vertex:{source:residentShader,entryPoint:'vert'},fragment:{source:residentShader,entryPoint:'frag'}},
    resources:{...resources,states,bones:table.buffer}});
  const mesh=new pixi.Mesh({geometry,shader});
  parent.addChild(mesh);
  function draw(items:readonly WorldSprite[],start:number,end:number){
    const size=(end-start)*8;
    if(size>data.length)data=new Float32Array(2**Math.ceil(Math.log2(size)));
    let at=0;
    for(let i=start;i<end;i++){
      const item=items[i],clip=item.resident!, target=clip.blend;
      if(target && target.parts.length!==clip.parts.length)return;
      const base=table.resolve(clip.parts), shadow=table.shadow(item);
      const other=target?table.resolve(target.parts):0;
      if(base<0||shadow<0||other<0)return;
      data[at++]=item.x;data[at++]=item.y;data[at++]=clip.ratio;data[at++]=base;
      data[at++]=other;data[at++]=target?.ratio??0;data[at++]=target?.weight??0;data[at++]=shadow;
    }
    const {codes,count,dirty}=order(items,start,end);
    states.setDataWithSize(data,size,true);
    if(dirty)indices.setDataWithSize(codes,count,true);
    geometry.instanceCount=count;
    mesh.visible=true;
    mesh.zIndex=start;
    for(let i=0;i<atlas.pageCount;i++)shader.resources['page'+i]=atlas.source(i);
    return {count,bytes:4*(size+(dirty?count:0))};
  }
  return {draw,hide(){mesh.visible=false},destroy(){mesh.destroy();shader.destroy();states.destroy();geometry.destroy(true)}};
}

export function residentBatches(pixi:PixiModule,parent:Container,atlas:Atlas){
  const table=residentTable(pixi,atlas);
  const groups:ReturnType<typeof group>[]=[];
  let used=0,instances=0,bytes=0,actors=0;
  return {
    begin(){
      used=instances=bytes=actors=0;
      table.begin();
      for(const batch of groups)batch.hide();
    },
    draw(items:readonly WorldSprite[],start:number,end:number){
      const batch=groups[used]??=group(pixi,parent,atlas,table);
      const result=batch.draw(items,start,end);
      if(!result)return false;
      used++;
      actors+=end-start;
      instances+=result.count;
      bytes+=result.bytes;
      return true;
    },
    end(){
      table.upload();
      while(groups.length>used+4)groups.pop()!.destroy();
    },
    get stats(){return {instances,actors,draws:used,bytes:bytes+table.bytes,tableBytes:table.capacity}},
    clear(){
      for(const batch of groups)batch.destroy();
      table.buffer.destroy();
      groups.length=0;
    },
  };
}
