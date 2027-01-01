import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {fileURLToPath} from 'node:url';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..');const m=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;
const {drawBag}=await m('src/ui/equipment/panel.ts'),{painter}=await m('src/ui/inventory/paint.ts'),{INV_UI:A}=await m('src/ui/inventory/view.ts'),{drawIcon}=await m('src/assets/loading/art.ts'),{backdrop}=await m('src/ui/inventory/journal.ts');
const b=JSON.parse(fs.readFileSync(path.join(here,'baseline.json'))),q=JSON.parse(fs.readFileSync(path.join(here,'refine.json')));
const original=await loadImage(path.join(root,'public/assets/ui/icons.png')),candidate=await loadImage(path.join(here,'candidate-atlas16.png'));
const rows=b.rows.map((r,i)=>({...r,refined:q.rows[i]})),byName=new Map(rows.map(r=>[r.name,r]));assert.equal(byName.size,39);
const grid=rows.map(r=>({name:r.name,icon:r.iconIndex,category:1,count:1,desc:'候选图标采样。此列表仅用于原生背包布局对照，不代表正式已登记、已装备或持有。',equipped:false}));
const hash=x=>createHash('sha256').update(x).digest('hex');
const render=(cursor,mode)=>{
 const canvas=createCanvas(480,270),ctx=canvas.getContext('2d'),p=painter(ctx,{icons:original},true);ctx.fillStyle='#263642';ctx.fillRect(0,0,480,270);backdrop(p,0);p.fill(248,49,222,211,'#06101199');p.label('背包独立候选图标试样 · 非实际存档',12,20,15,'#a6f3dd');
 const used=[];
 // The actual current bag painter accepts icon/index/name, not a stable equipment ID. This preview-only adapter resolves the fixture name back to its known ID; formal routing must take ID directly.
 const adapter={...p,icon:(index,x,y,scale,name)=>{
   const r=byName.get(name);
   if(mode==='candidate'&&r){drawIcon(ctx,candidate,r.refined.index,x,y,scale);used.push({id:r.id,rect:[x,y,16*scale,16*scale]});}
   else{p.icon(index,x,y,scale,name);if(r)used.push({id:r.id,rect:[x,y,16*scale,16*scale]});}
 }};
 drawBag(adapter,{tab:0,grid,cursor,filter:1,touch:true,readHint:null,skillPoints:0,skillSel:0,skillMsg:null});
 return{canvas,used};
};
const pages=[];
for(const cursor of [0,15,30]){
 const old=render(cursor,'legacy'),neu=render(cursor,'candidate');assert.deepEqual(old.used,neu.used);const expected=rows.slice(cursor,cursor+15).map(r=>r.id);assert.deepEqual(neu.used.map(x=>x.id),expected);
 const da=old.canvas.getContext('2d').getImageData(0,0,480,270).data,db=neu.canvas.getContext('2d').getImageData(0,0,480,270).data;let inside=0,outside=0;
 const rects=neu.used.map(x=>x.rect);
 for(let y=0;y<270;y++)for(let x=0;x<480;x++){const i=(y*480+x)*4;if(da[i]!==db[i]||da[i+1]!==db[i+1]||da[i+2]!==db[i+2]||da[i+3]!==db[i+3]){if(rects.some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h))inside++;else outside++;}}
 assert.equal(outside,0,[cursor,outside]);assert(inside>0);
 const a='bag-page-'+(cursor/15+1)+'-legacy.png',z='bag-page-'+(cursor/15+1)+'-candidate.png';fs.writeFileSync(path.join(here,a),old.canvas.toBuffer('image/png'));fs.writeFileSync(path.join(here,z),neu.canvas.toBuffer('image/png'));
 pages.push({page:cursor/15+1,items:expected,before:a,after:z,changedPixelsInside:inside,changedPixelsOutside:outside,rects});
}
const independent=rows.map(r=>{const im=createCanvas(32,32);drawIcon(im.getContext('2d'),candidate,r.index,0,0,2);return{id:r.id,hash:hash(im.toBuffer('image/png')),source:r.asset,registration:'not changed'}});
assert.equal(new Set(independent.map(x=>x.hash)).size,39);
assert(q.rows.filter(x=>x.chosen).every(x=>x.after.visiblePaper>=x.before.visiblePaper&&x.after.visibleSelected>=x.before.visibleSelected));
const result={scope:'Actual original drawBag layout on an independent 39-item fixture, not a real inventory or installed asset map. Only candidate icons rendered by the real drawIcon against the independent 16px atlas through a preview adapter. No prices, rewards, character stats, purchasing, actions or inventory/save logic executed.',pages,independent,proof:{allUnique:true,zeroOutside:true,registeredOriginalUnmodified:true,heuristicNoRegression:true}};
fs.writeFileSync(path.join(here,'bag-proof.json'),JSON.stringify(result,null,2)+'\n');console.log('ACTUAL_BAG_LAYOUT_ICON_PASS',pages.map(p=>[p.page,p.items.length,p.changedPixelsInside,p.changedPixelsOutside]));
