// Explicit opt-in scene attachment contract. Old Scene Kit assets are not
// implicitly upgraded: existing canvas-anchor behavior remains unchanged.
const fail=(ok,msg)=>{if(!ok)throw Error('assembly: '+msg);};
const finite=(n)=>typeof n==='number'&&Number.isFinite(n);
const pair=(p,positive=false)=>Array.isArray(p)&&p.length===2&&p.every(n=>finite(n)&&(!positive||n>0));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]*$/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const inside=(p,s)=>pair(p)&&p.every((n,i)=>n>=0&&n<=s[i]);
const box=b=>Array.isArray(b)&&b.length===4&&b.every(finite)&&b[2]>0&&b[3]>0;
const contains=(o,i)=>i[0]>=o[0]&&i[1]>=o[1]&&i[0]+i[2]<=o[0]+o[2]&&i[1]+i[3]<=o[1]+o[3];
const overlaps=(a,b)=>a[0]<b[0]+b[2]&&b[0]<a[0]+a[2]&&a[1]<b[1]+b[3]&&b[1]<a[1]+a[3];
function unique(rows,label){fail(Array.isArray(rows)&&rows.every(x=>id(x.id))&&new Set(rows.map(x=>x.id)).size===rows.length,label+' duplicate/invalid id');return new Map(rows.map(x=>[x.id,x]));}
export function pixelAnchor(contract,pixels){
 fail(contract&&pair(contract.logicalSize,true)&&inside(contract.anchor,contract.logicalSize)&&pair(pixels,true),'explicit logical anchor');
 const scale=pixels[0]/contract.logicalSize[0];
 fail(Number.isFinite(scale)&&Math.abs(scale-pixels[1]/contract.logicalSize[1])<1e-8,'nonuniform density');
 if(contract.sortPoint)fail(inside(contract.sortPoint,contract.logicalSize),'sort point outside');
 return {anchor:contract.anchor.map(v=>v*scale),logicalAnchor:[...contract.anchor],logicalSize:[...contract.logicalSize],density:scale,...(contract.sortPoint?{sortPoint:contract.sortPoint.map(v=>v*scale),logicalSortPoint:[...contract.sortPoint]}:{})};
}
export function checkPart(part){
 fail(part&&id(part.id)&&id(part.family)&&id(part.support)&&id(part.facing)&&pair(part.logicalSize,true)&&inside(part.plug,part.logicalSize)&&pair(part.footprint,true),'invalid part');
 fail(typeof part.material==='string'&&part.material.length>0,'missing material');
 return part;
}
export function checkMount(m,size){
 fail(m&&id(m.id)&&id(m.family)&&id(m.support)&&id(m.facing)&&inside(m.point,size)&&pair(m.maxSize,true)&&pair(m.maxFootprint,true)&&Array.isArray(m.acceptedIds)&&m.acceptedIds.length&&m.acceptedIds.every(id)&&new Set(m.acceptedIds).size===m.acceptedIds.length&&typeof m.optional==='boolean','invalid mount');
 return m;
}
export function attachPart(m,p,canvasSize){
 if(p===null){fail(m.optional,'empty mandatory mount '+m.id);return null;}
 checkPart(p);
 fail(m.acceptedIds.includes(p.id)&&m.family===p.family&&m.support===p.support&&m.facing===p.facing,'family/support/facing/allowed ID '+m.id);
 fail(p.logicalSize.every((v,i)=>v<=m.maxSize[i]),'visual size '+m.id);
 fail(p.footprint.every((v,i)=>v<=m.maxFootprint[i]),'footprint '+m.id);
 const origin=m.point.map((v,i)=>v-p.plug[i]),rect=[...origin,...p.logicalSize];
 fail(contains([0,0,...canvasSize],rect),'attached layer outside canvas '+m.id);
 return {ref:p.id,mount:m.id,box:rect,plug:[...p.plug],point:[...m.point]};
}
export function verifyLegacySwap(original,replacement){
 // A single existing SceneKit rectangular layer cannot compensate for differing
 // visual dimensions or plug locations. Require exact placement contract.
 fail(original?.assembly&&replacement?.assembly,'missing opt-in assembly contract');
 const a=checkPart(original.assembly),b=checkPart(replacement.assembly);
 fail(a.family===b.family&&a.support===b.support&&a.facing===b.facing&&same(a.logicalSize,b.logicalSize)&&same(a.plug,b.plug)&&same(a.footprint,b.footprint),'legacy replacement incompatible');
}
export function resolveAssembly(recipe,catalog,stateId,overrides={}){
 fail(id(recipe?.id)&&id(recipe.facing)&&pair(recipe.logicalSize,true)&&inside(recipe.anchor,recipe.logicalSize)&&inside(recipe.sortPoint,recipe.logicalSize),'object coordinates');
 fail(box(recipe.footprint)&&Array.isArray(recipe.collision)&&recipe.collision.every(r=>box(r)&&contains(recipe.footprint,r))&&Array.isArray(recipe.walkable)&&recipe.walkable.every(r=>box(r)&&contains(recipe.footprint,r)),'ground spatial data');
 fail(Array.isArray(recipe.surfaces)&&Array.isArray(recipe.interactionPoints)&&Array.isArray(recipe.occlusion),'explicit world metadata');
 const surfaces=unique(recipe.surfaces,'surface');fail([...surfaces.values()].every(s=>id(s.support)&&box(s.rect)&&contains(recipe.footprint,s.rect)),'invalid authored support surface');
 unique(recipe.interactionPoints,'interaction');
 const parts=unique(catalog,'part'),mounts=unique(recipe.mounts,'mount'),states=unique(recipe.variants,'variant'),state=states.get(stateId);
 fail(state&&typeof state.assignments==='object'&&Array.isArray(recipe.layers),'unknown variant');
 fail(Object.keys(overrides).every(k=>mounts.has(k)),'unknown override mount');
 fail(Object.keys(state.assignments).length===mounts.size&&Object.keys(state.assignments).every(k=>mounts.has(k)),'variant incomplete');
 const layers=unique(recipe.layers,'layer'),occlusion=unique(recipe.occlusion,'occlusion');
 fail(layers.size===mounts.size&&occlusion.size===layers.size,'incomplete layers');
 fail(new Set(recipe.layers.map(x=>x.mount)).size===mounts.size&&new Set(recipe.layers.map(x=>x.z)).size===layers.size,'ambiguous mount/depth');
 const nodes=[];
 for(const l of [...recipe.layers].sort((a,b)=>a.z-b.z)){
  fail(mounts.has(l.mount)&&finite(l.z)&&typeof l.swap==='boolean'&&occlusion.has(l.id)&&['behind','split','front'].includes(occlusion.get(l.id).phase),'layer semantics');
  const m=checkMount(mounts.get(l.mount),recipe.logicalSize),over=Object.hasOwn(overrides,l.mount);
  if(m.surface!==undefined)fail(surfaces.get(m.surface)?.support===m.support,'mount surface mismatch '+m.id);
  fail(!over||l.swap,'immutable mount '+l.mount);
  const ref=over?overrides[l.mount]:state.assignments[l.mount];
  fail(ref===null||parts.has(ref),'unknown part '+ref);
  const n=attachPart(m,ref===null?null:parts.get(ref),recipe.logicalSize);
  if(n)nodes.push({...n,id:l.id,z:l.z,swap:l.swap,phase:occlusion.get(l.id).phase});
 }
 const footprint=state.footprint??recipe.footprint,collision=state.collision??recipe.collision,walkable=state.walkable??recipe.walkable;
 fail(box(footprint)&&Array.isArray(collision)&&collision.every(r=>box(r)&&contains(footprint,r))&&Array.isArray(walkable)&&walkable.every(r=>box(r)&&contains(footprint,r)),'state spatial');
 fail(walkable.every(w=>collision.every(c=>!overlaps(w,c))),'walkable overlaps collision');
 fail(recipe.interactionPoints.every(p=>p&&id(p.id)&&pair(p.point)&&collision.every(c=>!(p.point[0]>=c[0]&&p.point[0]<c[0]+c[2]&&p.point[1]>=c[1]&&p.point[1]<c[1]+c[3]))),'interaction inside collision');
 return {id:recipe.id,state:stateId,facing:recipe.facing,logicalSize:[...recipe.logicalSize],anchor:[...recipe.anchor],sortPoint:[...recipe.sortPoint],footprint,collision,walkable,surfaces:recipe.surfaces,interactionPoints:recipe.interactionPoints,nodes,occlusion:recipe.occlusion};
}
export function validatePrefab(instances,worldBounds){
 fail(box(worldBounds)&&Array.isArray(instances)&&instances.length>0,'prefab bounds');
 unique(instances,'instance');
 const boxes=[];
 for(const i of instances){
  fail(pair(i.origin)&&i.assembly&&box(i.assembly.footprint)&&id(i.facing)&&i.facing===i.assembly.facing,'instance metadata');
  const f=i.assembly.footprint,rect=[f[0]+i.origin[0],f[1]+i.origin[1],f[2],f[3]];
  fail(contains(worldBounds,rect),'instance footprint outside');
  fail(boxes.every(p=>!overlaps(rect,p.rect)),'instance footprints overlap');
  boxes.push({id:i.id,rect});
 }
 for(const i of instances)for(const station of i.assembly.interactionPoints??[]){const point=station.point.map((v,k)=>v+i.origin[k]);fail(point[0]>=worldBounds[0]&&point[1]>=worldBounds[1]&&point[0]<worldBounds[0]+worldBounds[2]&&point[1]<worldBounds[1]+worldBounds[3],'interaction outside prefab');fail(boxes.every(b=>b.id===i.id||!(point[0]>=b.rect[0]&&point[0]<b.rect[0]+b.rect[2]&&point[1]>=b.rect[1]&&point[1]<b.rect[1]+b.rect[3])),'interaction blocked by neighboring object');}
 return boxes;
}
