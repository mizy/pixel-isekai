import{writeFileSync,readFileSync}from'node:fs';import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';
const root=new URL('./',import.meta.url),folder='art-source/scene-kit-v1/dot-shelter-assembly-v1/',old='art-source/scene-kit-v1/dot-travel-structures-v2/';
const part=(id,art,family)=>({id,art,material:'wood-stone-roof',family,support:'structure',facing:'front-right',logicalSize:[64,64],plug:[32,58],anchor:[32,58],footprint:[55,24]});
const parts=[part('pilot-shelter-back','shelter-back','shelter-back'),part('pilot-shelter-front','shelter-front','shelter-front')];
const common={logicalSize:[64,64],anchor:[32,58],sortPoint:[32,56],facing:'front-right',footprint:[-27,-22,55,24],
 collision:[[-23,-4,6,6],[1,-4,6,6],[18,-19,6,6],[-12,-20,6,5],[-14,-15,29,7]],walkable:[[-16,-7,16,9]],surfaces:[],interactionPoints:[{id:'rest',point:[-8,-5]}],
 shadows:{policy:'same existing original static shadows',source:'dot-ts-wayfarer-shelter'}};
const mounts=parts.map(p=>({id:p.art,family:p.family,support:p.support,facing:p.facing,point:[32,58],maxSize:[64,64],maxFootprint:[55,24],acceptedIds:[p.id],optional:false}));
const layers=mounts.map((m,z)=>({id:m.id,mount:m.id,z,swap:false})),occlusion=[{id:'shelter-back',phase:'behind'},{id:'shelter-front',phase:'front'}];
const recipe={id:'pilot-shelter',...common,mounts,layers,occlusion,variants:[{id:'static',assignments:{'shelter-back':'pilot-shelter-back','shelter-front':'pilot-shelter-front'}}]},r=resolveAssembly(recipe,parts,'static');
const emission={id:'pilot-shelter-object',label:'凉亭 · 静态双深度层',group:'场景装配 · L2',slot:'shelter',w:4,h:4,assembly:common,parts:r.nodes.map(n=>({ref:n.ref,box:n.box.map(v=>v/16),swap:false,phase:n.phase,mount:mounts.find(m=>m.id===n.mount)}))};
const original=JSON.parse(readFileSync(old+'asset-manifest.json')),sh=original.shadow['dot-ts-wayfarer-shelter'];
const sources=parts.map(p=>({id:p.id,label:p.art,group:'场景装配 · L1',slot:p.family,material:p.material,source:folder+'parts/'+p.art+'-3x.png',assembly:p}));
sources.push({id:'pilot-shelter-ground',label:'既有草地',group:'场景装配 · L0',slot:'ground',material:'meadow',source:'art-source/scene-kit-v1/dot-seamless-terrain-20270101/materials/meadow-4x.png'});
for(const k of ['cast','contact'])sources.push({id:'pilot-shelter-shadow-'+k,label:'原独立'+k+'影',group:'既有独立阴影',slot:'shadow-'+k,material:'occlusion',source:old+sh[k].art4x});
const origin=[3.0,1.5],world=[0,0,160,112],anchor=[32,58],instance={id:'shelter',origin:[origin[0]*16+anchor[0],origin[1]*16+anchor[1]],facing:'front-right',assembly:r};
const bounds=validatePrefab([instance],world);
const prefab={id:'pilot-shelter-yard',label:'凉亭 · 进入通道样板',use:'yard',w:10,h:7,assembly:{logicalSize:[160,112],anchor:[80,112],sortPoint:[80,112],worldBounds:world,instances:[{id:instance.id,origin:instance.origin,facing:instance.facing,assemblyId:r.id,state:r.state}]},parts:[...Array.from({length:16},(_,i)=>({ref:'pilot-shelter-ground',box:[i%4*2.5,Math.floor(i/4)*1.75,2.5,1.75],swap:false})),...['cast','contact'].map(k=>({ref:'pilot-shelter-shadow-'+k,box:[origin[0]+sh[k].rect[0]/16,origin[1]+sh[k].rect[1]/16,sh[k].rect[2]/16,sh[k].rect[3]/16],swap:false})),{ref:emission.id,box:[...origin,4,4],swap:false}]};
const plan={schema:1,seed:20270102,groups:[],kit:{sources,modules:[emission],prefabs:[prefab]}};
writeFileSync(new URL('recipe.json',root),JSON.stringify({schema:'scene-assembly-v1',parts,recipe,prefab:{...prefab,worldFootprints:bounds},viewPolicy:{visualProjection:'fixed orthographic display; candidate 1 logical ground unit -> 1 logical display offset from foot anchor',frontSortGroundY:-2,behindSortGroundY:-21,walkRadius:1.5,entryPath:[[-8,10],[-8,5],[-8,0],[-8,-4],[-4,-4],[-2,-4]]}},null,2)+'\n');
writeFileSync(new URL('kit.json',root),JSON.stringify(plan,null,2)+'\n');
