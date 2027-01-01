import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{command,review}from'../../../../mz-animate/sdk/index.mjs';
const r=path.dirname(fileURLToPath(import.meta.url)),ids=['bloom-scepter','moon-focus','solar-lantern','amethyst-spiral'],names=['翠花法器','月轮法器','日灯法器','紫晶螺旋'],rows=[];
for(const [i,id]of ids.entries()){
 const dir=path.join(r,'factory-projects',id);fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));const parts=['shaft','crown'].map(k=>({id:k,path:id+'/'+k+'-4x.png',pivot:[128,160],license:'Original Pixel Isekai cosmetic asset'})),tracks={};
 for(const k of ['shaft','crown'])for(const [prop,v]of Object.entries({x:64,y:74,r:0,scaleX:.55,scaleY:.55,alpha:1}))tracks[k+'.'+prop]=[[0,v,'linear'],[1000,v,'linear']];
 const input={template:'custom',fps:25,parts,rig:{size:[128,128],bones:{root:[null,0,0],shaft:['root',0,0],crown:['root',0,0]},layers:['shaft','crown']},clips:{inspect:{duration:1000,loop:true,events:[],tracks}}};
 const created=await command('new',{project:dir,root:r,input});assert(created.ok);const bound=await command('bind',{project:dir,base:1});assert(bound.ok);
 const p=JSON.parse(fs.readFileSync(path.join(dir,'project.json')));assert.equal(review(p).issues.length,0);
 rows.push({factory:'weapon',target:'star_staff',kind:'project',name:names[i]+' · 可换件原稿（静态展示）',version:'appearance-'+id,views:{down:'factory-projects/'+id},feet:{down:[64,74]}})
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');console.log(rows.length,'independent static artwork previews; no new action or gameplay registration');
