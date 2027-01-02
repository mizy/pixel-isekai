import fs from'node:fs';const root=new URL('./',import.meta.url),base='art-source/scene-kit-v1/',get=d=>JSON.parse(fs.readFileSync(base+d+'/kit.json')).kit,man=d=>JSON.parse(fs.readFileSync(base+d+'/asset-manifest.json'));
const cart=get('dot-assembly-pilot-v1'),shelter=get('dot-shelter-orthographic-v2'),gate=get('dot-gate-assembly-v1'),wheel=get('dot-waterwheel-assembly-v1'),chest=get('dot-chest-assembly-v1'),terrain=get('dot-seamless-terrain-20270101');
const W=16,H=11,sources=new Map(),mods=new Map(),available=new Map();for(const k of [cart,shelter,gate,wheel,chest,terrain])for(const z of k.sources??[])available.set(z.id,z);
for(const k of [cart,shelter,gate,wheel,chest])for(const z of k.modules??[])mods.set(z.id,z);
const layer=(ref,box)=>({ref,box,swap:false});const masks=new Map();for(let y=0;y<=7;y++)masks.set('6,'+y,y===5?15:y===7?1:5);for(let x=0;x<W;x++)if(x!==6)masks.set(x+',5',10);
for(const [id,y0,h]of [['review-ground-north',0,6],['review-ground-south',6,5]]){const parts=[];for(let y=0;y<h;y++)for(let x=0;x<W;x++){const yy=y+y0,mask=masks.get(x+','+yy),ref=yy===8?'dot-terrain-river-10':mask?'dot-terrain-cobble-'+mask:'dot-ground-meadow'+(['','-v1','-v2','-v3'][(x*13+yy*7+x*yy)%4]);parts.push(layer(ref,[x,y,1,1]));}mods.set(id,{id,label:id,group:'真实同机位地表',slot:'ground',w:W,h,parts});}
function pilot(k,prefabId,objId,x,y,size=4,newRef=objId){const p=k.prefabs.find(z=>z.id===prefabId),i=p.parts.findIndex(z=>z.ref===objId),obj=p.parts[i],f=size/obj.box[2];const parts=p.parts.slice(i-2,i+1).map(z=>layer(z===obj?newRef:z.ref,[x+(z.box[0]-obj.box[0])*f,y+(z.box[1]-obj.box[1])*f,z.box[2]*f,z.box[3]*f]));return{foot:y+size*58/64,parts};}
function historic(d,id,x,y,size){const k=get(d),sh=man(d).shadow[id],refs=[id,sh.cast.ref,sh.contact.ref];for(const s of k.sources.filter(s=>refs.includes(s.id)))available.set(s.id,s);const a=['cast','contact'].map(j=>layer(sh[j].ref,[x+sh[j].rect[0]*size/64,y+sh[j].rect[1]*size/64,sh[j].rect[2]*size/64,sh[j].rect[3]*size/64]));a.push(layer(id,[x,y,size,size]));return{foot:y+size*58/64,parts:a};}
const st=JSON.parse(fs.readFileSync(base+'dot-seamless-terrain-20270101/shadow-manifest.json'));
function existing(id,x,y,w,h){const a=['cast','contact'].map(j=>{const q=st[id][j].normalizedRect;return layer('dot-ground-shadow-'+id+'-'+j,[x+q[0]*w,y+q[1]*h,q[2]*w,q[3]*h]);});a.push(layer(id,[x,y,w,h]));return{foot:y+h,parts:a};}
available.set('review-hero',{id:'review-hero',label:'既有角色比例参照',group:'真实候选',slot:'actor',material:'actor',source:base+'dot-shelter-assembly-v1/preview/native-actor.png'});
const fixed=[
pilot(shelter,'pilot-shelter-yard','pilot-shelter-object',.65,1.45),
pilot(wheel,'pilot-waterwheel-bank','pilot-waterwheel-object',10.7,5.25),
historic('dot-roadside-structure-v2','dot-rs-moss-stone-wall',1.65,.4,3.45),
historic('dot-roadside-structure-v2','dot-rs-moss-stone-wall',7.2,.4,3.55),
historic('dot-town-garden-v2','dot-tg-carved-fountain',7.1,5.45,2.2),
historic('dot-town-garden-v2','dot-tg-floral-planter',.6,5.5,1.8),
historic('dot-wild-ecology-v2','dot-we-moonbell-flowers',3.4,9.1,1.2),
historic('dot-village-supply-v2','dot-vs-apple-baskets',13.5,3.7,1.5),
existing('oak-tree',.1,.1,2.2,2.45),existing('oak-tree',12.85,.12,2.35,2.5),existing('flowers',.6,4.1,.95,.72),existing('oak-tree',.25,8.6,1.8,2.05),
{foot:5.37,parts:[layer('review-hero',[6.08,3.61,.84,1.76])]},
pilot(cart,'pilot-cart-yard','pilot-cart-empty-object',12.2,0.55,2.9,'pilot-cart-wood-object')
];
const prefabs=[];
for(const gs of ['open','closed'])for(const cs of ['open','closed'])for(const cargo of ['ore','crystal']){
 const props=[...fixed,pilot(gate,'pilot-gate-'+gs+'-yard','pilot-gate-'+gs+'-object',4.5,.35),
 pilot(cart,'pilot-cart-yard','pilot-cart-ore-object',9.4,2.4,3.0,'pilot-cart-'+cargo+'-object'),
 pilot(chest,'pilot-chest-'+cs+'-room','pilot-chest-'+cs+'-object',2.8,5.65,2.6)];
 const parts=[layer('review-ground-north',[0,0,W,6]),layer('review-ground-south',[0,6,W,5]),...props.sort((a,b)=>a.foot-b.foot).flatMap(x=>x.parts)];
 prefabs.push({id:'review-five-g'+gs[0]+'-c'+cs[0]+'-'+cargo,label:'五样板同场 · 门'+gs+' · 箱'+cs+' · '+cargo,use:'yard',w:W,h:H,parts});
}
// Only include the actual recursively referenced source and module definitions;
// factory's built-in stock pieces stay implicit. Keep all state resources.
const usedMods=new Map();function visit(id){if(mods.has(id)){if(usedMods.has(id))return;const m=mods.get(id);usedMods.set(id,m);for(const z of m.parts)visit(z.ref);}else if(available.has(id))sources.set(id,available.get(id));}
for(const p of prefabs)for(const z of p.parts)visit(z.ref);
const plan={schema:1,seed:20270102,groups:[],kit:{sources:[...sources.values()],modules:[...usedMods.values()],prefabs}};
fs.writeFileSync(new URL('kit.json',root),JSON.stringify(plan,null,2)+'\n');console.log({sources:sources.size,modules:usedMods.size,prefabs:prefabs.length});
