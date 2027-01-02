import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('./projects/fountain/',import.meta.url);
const ids=kind=>Array.from({length:48},(_,i)=>kind+'-'+String(i).padStart(2,'0'));
const pool=ids('pool'),stream=ids('stream'),layers=['base',...pool,...stream],bones={root:[null,128,232]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const parts=layers.map(id=>({id,pivot:[128,232],license:'Original Pixel Isekai fountain texture, optional water material derived from authored original',texture:'textures/'+id+'.png',hash:hash(readFileSync(new URL('textures/'+id+'.png',dir))),width:256,height:256,bone:'root'}));
const sequence=(parts,dynamic)=>({parts,keys:dynamic?parts.map((id,i)=>[Math.round(i*2000/parts.length),id]):[[0,null]]});
const clip=(poolEnabled,streamEnabled)=>({duration:2000,loop:true,events:[],tracks:{},sequences:[sequence(pool,poolEnabled),sequence(stream,streamEnabled)]});
const project={schemaVersion:3,rig:{size:[256,256],bones,layers,attach:Object.fromEntries(layers.map(id=>[id,'root']))},revision:2,template:'custom',width:256,height:256,fps:24,timebase:1000,parts,clips:{static:clip(false,false),dynamic:clip(true,true),pool_only:clip(true,false),stream_only:clip(false,true)},bones,chains:[],order:['root']};
writeFileSync(new URL('project.json',dir),JSON.stringify(project,null,2)+'\n');
writeFileSync(new URL('./studio.json',import.meta.url),JSON.stringify([{factory:'scene',target:'dot-tg-carved-fountain',name:'雕花石泉 · 独立流动水纹',version:'ambient-water-v2',kind:'project',views:{down:'projects/fountain'},feet:{down:[128,232]}}],null,2)+'\n')
