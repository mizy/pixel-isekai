import{readFileSync,writeFileSync}from'node:fs';
import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';
const root=new URL('./',import.meta.url),folder='art-source/scene-kit-v1/dot-assembly-pilot-v1/';
const part=(id,art,family,support,logicalSize,plug,footprint,material)=>({id,art,material,family,support,facing:'front-right',logicalSize,plug,anchor:plug,footprint});
const parts=[
 part('pilot-cart-back','body-back','cart-body','chassis',[46,34],[23,34],[42,20],'oak-iron'),
 part('pilot-cart-front','body-front','cart-front','chassis',[46,34],[23,34],[42,20],'oak-iron'),
 part('pilot-cart-wheel','wheel','wheel','axle',[18,18],[9,9],[6,6],'oak-iron'),
 part('pilot-cart-ore','ore','cargo','bed',[36,25],[18,25],[30,14],'copper-malachite'),
 part('pilot-cart-wood','wood','cargo','bed',[36,25],[18,25],[30,14],'log'),
 part('pilot-cart-crystal','crystal','cargo','bed',[36,25],[18,25],[30,14],'amethyst')
];
const mount=(id,family,support,point,maxSize,maxFootprint,acceptedIds,optional=false)=>({id,family,support,facing:'front-right',point,maxSize,maxFootprint,acceptedIds,optional});
const mounts=[
 mount('body-back','cart-body','chassis',[32,50],[46,34],[42,20],['pilot-cart-back']),
 mount('cargo','cargo','bed',[32,33],[36,25],[30,14],['pilot-cart-ore','pilot-cart-wood','pilot-cart-crystal'],true),
 mount('body-front','cart-front','chassis',[32,50],[46,34],[42,20],['pilot-cart-front']),
 mount('wheel-left','wheel','axle',[19,49],[18,18],[6,6],['pilot-cart-wheel']),
 mount('wheel-right','wheel','axle',[44,49],[18,18],[6,6],['pilot-cart-wheel'])
];
mounts.find(m=>m.id==='cargo').surface='bed';
const common={logicalSize:[64,64],anchor:[32,58],sortPoint:[32,55],footprint:[-21,-10,42,20],collision:[[-20,-9,40,18]],walkable:[],surfaces:[{id:'bed',support:'bed',rect:[-15,-7,30,14]}],interactionPoints:[{id:'load',point:[0,14]}],facing:'front-right',shadows:{anchor:[40,66],logicalSize:[80,80],cast:'pilot-cart-shadow-cast',contact:'pilot-cart-shadow-contact',policy:'fixed-chassis-candidate'}};
const layers=mounts.map((m,z)=>({id:m.id,mount:m.id,z,swap:m.id==='cargo'})),occlusion=layers.map(l=>({id:l.id,phase:l.z<2?'behind':'front'}));
const assignments={ 'body-back':'pilot-cart-back','cargo':'pilot-cart-ore','body-front':'pilot-cart-front','wheel-left':'pilot-cart-wheel','wheel-right':'pilot-cart-wheel'};
const variants=[['ore','pilot-cart-ore'],['wood','pilot-cart-wood'],['crystal','pilot-cart-crystal'],['empty',null]].map(([id,cargo])=>({id,assignments:{...assignments,cargo}}));
const recipe={id:'pilot-cart',...common,mounts,layers,occlusion,variants};
const resolved=variants.map(v=>resolveAssembly(recipe,parts,v.id));
const instances=[{id:'one',origin:[44,66],facing:'front-right',assembly:resolved[0]},{id:'two',origin:[116,96],facing:'front-right',assembly:resolved[3]}];
const footprint=validatePrefab(instances,[0,0,160,112]);const sceneContract={logicalSize:[160,112],anchor:[80,112],sortPoint:[80,112],instances:instances.map(i=>({id:i.id,origin:i.origin,facing:i.facing,assemblyId:i.assembly.id,state:i.assembly.state})),worldBounds:[0,0,160,112]};const prefab={assembly:sceneContract,id:'pilot-cart-yard',use:'yard',w:10,h:7,label:'矿车多状态样板',parts:[...Array.from({length:16},(_,i)=>({ref:'pilot-meadow-ground',box:[i%4*2.5,Math.floor(i/4)*1.75,2.5,1.75],swap:false})),{ref:'pilot-cart-shadow-cast',box:[.25,0,5,5],swap:false},{ref:'pilot-cart-shadow-contact',box:[.25,0,5,5],swap:false},{ref:'pilot-cart-ore-object',box:[.75,.5,4,4],swap:true},{ref:'pilot-cart-shadow-cast',box:[4.75,1.875,5,5],swap:false},{ref:'pilot-cart-shadow-contact',box:[4.75,1.875,5,5],swap:false},{ref:'pilot-cart-empty-object',box:[5.25,2.375,4,4],swap:true}]};
const shadows=['cast','contact'].map(k=>part('pilot-cart-shadow-'+k,'shadow-'+k,'shadow-'+k,'ground',[80,80],[40,66],[42,20],'occlusion'));
const sources=[...parts,...shadows].map(p=>({id:p.id,label:p.art,group:'场景部件协议 · L1',slot:p.family,material:p.material,source:folder+'parts/'+p.art+'-4x.png',assembly:p}));
sources.push({id:'pilot-meadow-ground',label:'已有真实草地材质',group:'场景部件协议 · L0',slot:'ground',material:'meadow',source:'art-source/scene-kit-v1/dot-seamless-terrain-20270101/materials/meadow-4x.png'});
const modules=resolved.map(r=>({id:'pilot-cart-'+r.state+'-object',label:'矿车 '+r.state,group:'场景部件协议 · L2',slot:'cart',w:4,h:4,assembly:common,parts:r.nodes.map(n=>({ref:n.ref,box:n.box.map(v=>v/16),swap:n.swap,phase:n.phase,mount:mounts.find(m=>m.id===n.mount)}))}));
const plan={schema:1,seed:20270102,groups:[],kit:{sources,modules,prefabs:[prefab]}};
writeFileSync(new URL('recipe.json',root),JSON.stringify({schema:'scene-assembly-v1',materials:['oak-iron','copper-malachite','log','amethyst'].map(id=>({id,atlasFamily:'pilot-cart-atlas',license:'Original Pixel Isekai, candidate only'})),parts,recipe,prefab:{...prefab,instances:instances.map(({id,origin,facing,assembly})=>({id,origin,facing,object:'pilot-cart',state:assembly.state})),footprint}},null,2)+'\n');
writeFileSync(new URL('kit.json',root),JSON.stringify(plan,null,2)+'\n');
writeFileSync(new URL('preview/resolved.json',root),JSON.stringify(resolved,null,2)+'\n');
