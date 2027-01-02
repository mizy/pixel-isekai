import type { PartPose, WorldSprite } from '../webgpu/scene';

function sample(a:PartPose,b:PartPose,t:number):PartPose {
  const f=(k:keyof PartPose)=>a[k]+(b[k]-a[k])*t;
  return {x:f('x'),y:f('y'),width:f('width'),height:f('height'),rotation:f('rotation'),
    anchorX:f('anchorX'),anchorY:f('anchorY'),alpha:f('alpha')};
}

// Expand only at clipping or sorting boundaries, or when a texture cannot be packed.
export function expandResident(actor: WorldSprite, emit: (part:WorldSprite)=>void) {
  const pose = actor.resident!;
  emit({...actor,resident:undefined});
  const prefix=actor.id.slice(0,-7)+':body:';
  for(let i=0;i<pose.parts.length;i++){
    const part=pose.parts[i];
    let tween=part.tween;
    if(pose.blend && pose.blend.parts.length===pose.parts.length){
      const b=pose.blend.parts[i].tween;
      const value=sample(sample(tween.from,tween.to,pose.ratio),sample(b.from,b.to,pose.blend.ratio),pose.blend.weight);
      tween={from:value,to:value};
    }
    emit({id:prefix+part.name,actorPart:true,texture:part.texture,x:actor.x,y:actor.y,
      tween,ratio:pose.ratio,sortY:actor.y-.0005+i*.00001});
  }
}

// Equal feet must paint all shadows first, then each layer in stable actor order.
// Keep a persistent index stream while row boundaries and layer counts are unchanged.
export function residentOrder(){
  let codes=new Uint32Array(256), layout=new Uint16Array(64), previous=0, count=0;
  return (items:readonly WorldSprite[],start:number,end:number)=>{
    const n=end-start;
    if(layout.length<n)layout=new Uint16Array(n*2);
    let dirty=previous!==n, total=0;
    for(let i=0;i<n;i++){
      const actor=items[start+i];
      const size=actor.resident!.parts.length+1;
      const prev=i ? items[start+i-1].y : -Infinity;
      const cell=size+(actor.y===prev ? 256 : actor.y-.002<=prev ? 512 : 0);
      if(cell>=512)dirty=true;
      if(layout[i]!==cell)dirty=true;
      layout[i]=cell;
      total+=size;
    }
    if(dirty){
      if(codes.length<total)codes=new Uint32Array(total*2);
      previous=n;
      count=0;
      const depth=(code:number)=>{
        const y=items[start+(code>>>8)].y, layer=code&255;
        return layer ? y-.0005+(layer-1)*.00001 : y-.002;
      };
      const id=(code:number)=>{
        const actor=items[start+(code>>>8)],layer=code&255;
        return layer ? actor.id.slice(0,-7)+':body:'+actor.resident!.parts[layer-1].name : actor.id;
      };
      const compare=(a:number,b:number)=>{
        const delta=depth(a)-depth(b);
        if(delta)return delta;
        const x=id(a),y=id(b);
        return x<y?-1:x>y?1:0;
      };
      for(let i=0;i<n;){
        const first=count;
        let j=i+1, max=layout[i], overlap=false;
        while(j<n && layout[j]>=256){
          if(layout[j]>=512)overlap=true;
          max=Math.max(max,layout[j++]&255);
        }
        for(let layer=0;layer<max;layer++)for(let k=i;k<j;k++){
          if((layout[k]&255)>layer)codes[count++]=k*256+layer;
        }
        if(overlap)codes.subarray(first,count).sort(compare);
        i=j;
      }
    }
    return {codes,count,dirty};
  };
}
