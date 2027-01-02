import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('manifest.json',root))),studio=[],hash=x=>createHash('sha256').update(x).digest('hex');
for(const a of m.plants){const key=a.plant+'-'+a.density+'x',dir=new URL('projects/'+key+'/',root),wind=Array.from({length:48},(_,i)=>'wind-'+String(i).padStart(2,'0')),layers=['static',...wind],bones={root:[null,...a.anchor]},parts=layers.map(id=>({id,pivot:a.anchor,license:'Original Pixel Isekai source texture, optional deformation',texture:'textures/'+id+'.png',hash:hash(readFileSync(new URL('textures/'+id+'.png',dir))),width:a.size,height:a.size,bone:'root'}));
const clip=dynamic=>({duration:2000,loop:true,events:[],tracks:{},sequences:[{parts:layers,keys:dynamic?wind.map((id,i)=>[Math.round(i*2000/48),id]):[[0,'static']]}]});
const p={schemaVersion:3,rig:{size:[a.size,a.size],bones,layers,attach:Object.fromEntries(layers.map(id=>[id,'root']))},revision:1,template:'custom',width:a.size,height:a.size,fps:24,timebase:1000,parts,clips:{static:clip(false),dynamic:clip(true)},bones,chains:[],order:['root']};
writeFileSync(new URL('project.json',dir),JSON.stringify(p,null,2)+'\n');if(a.density===4)studio.push({factory:'scene',target:'dot-we-'+a.plant,name:(a.plant==='moonbell-flowers'?'蓝月铃花':'河岸香蒲')+' · 微风',version:'ambient-breeze-v2',kind:'project',views:{down:'projects/'+key},feet:{down:a.anchor}});
}
writeFileSync(new URL('studio.json',root),JSON.stringify(studio,null,2)+'\n');
