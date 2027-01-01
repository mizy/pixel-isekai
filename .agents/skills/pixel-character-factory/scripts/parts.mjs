export function finishRig(bones,parts,images,travel,back){
  const skirt=images.skirt;
  // Six horizontal bands. Pin the belt and let inertia increase quadratically to the hem.
  const vertices=[],faces=[];
  for(let i=0;i<=6;i++){
    const t=i/6;
    for(const s of [0,1])vertices.push([s*skirt.width,t*skirt.height,t*t*travel,0,{skirt:1}]);
    const j=i*2;
    if(i)faces.push([j-2,j-1,j+1],[j-2,j+1,j]);
  }
  if(!back)parts.push(...parts.splice(parts.findIndex(p=>p.id==="nearHand"),1));
  const rig={size:[1152,1408],bones,layers:parts.map(p=>p.id),meshes:{skirt:{vertices,faces}}};
  return {rig,parts,images};
}
