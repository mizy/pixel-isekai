import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('./',import.meta.url),dir=new URL('projects/brazier/',root),hash=b=>createHash('sha256').update(b).digest('hex');
const ids=kind=>Array.from({length:48},(_,i)=>kind+'-'+String(i).padStart(2,'0')),ember=ids('ember'),flame=ids('flame'),layers=['base',...ember,...flame],bones={root:[null,160,280]};
const parts=layers.map(id=>({id,pivot:[160,280],license:'Original Pixel Isekai scene texture, optional authored flame atlas/coal derived layer',texture:'textures/'+id+'.png',hash:hash(readFileSync(new URL('textures/'+id+'.png',dir))),width:320,height:320,bone:'root'}));
const seq=(parts,active)=>({parts,keys:active?parts.map((id,i)=>[Math.round(i*2000/parts.length),id]):[[0,null]]});
const clip=(e,f)=>({duration:2000,loop:true,events:[],tracks:{},sequences:[seq(ember,e),seq(flame,f)]});
const project={schemaVersion:3,rig:{size:[320,320],bones,layers,attach:Object.fromEntries(layers.map(id=>[id,'root']))},revision:2,template:'custom',width:320,height:320,fps:24,timebase:1000,parts,clips:{static:clip(false,false),dynamic:clip(true,true),flame_only:clip(false,true),ember_only:clip(true,false)},bones,chains:[],order:['root']};
writeFileSync(new URL('project.json',dir),JSON.stringify(project,null,2)+'\n');writeFileSync(new URL('studio.json',root),JSON.stringify([{factory:'scene',target:'dot-df-ritual-brazier',name:'狮纹祭祀火盆 · 可选纹理火焰',version:'ambient-brazier-v2',kind:'project',views:{down:'projects/brazier'},feet:{down:[160,280]}}],null,2)+'\n');
