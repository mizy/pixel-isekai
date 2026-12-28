// Offline reusable interior art library; no runtime registration or floor mechanics.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const root='art-source/interior-isekai-v1';
// Widths are logical pixels (16px / tile); keep the sprite aspect ratio.
const arch=[['wall_plain',64],['wall_window',64],['wall_open_arch',64],['column',18],['rail',64],['rail_corner',56],['stair_up_north',64],['stair_landing',64],['high_arch_moon_deer',72],['wood_door',32],['crystal_pendant',19],['wall_lantern',18]];
const furniture=[['round_table',40],['chair_front',22],['bench',48],['double_bed',55],['bookcase',47],['potion_cabinet',47],['bar_counter',96],['chest_drawer',40],['hearth',52],['chest_small',20],['chest_large',34],['flower_planter',23],['writing_desk',64]];
const sources=['architecture-atlas.png','furniture-atlas.png','style-reference.png','stair-link-atlas.png','compact-wall-atlas.png','tavern-specialty-atlas.png','guild-specialty-atlas.png','smithy-specialty-atlas.png','tower-specialty-atlas.png'];
const encode=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export async function bakeInterior(out=path.join(root,'baked'),source=root){
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage();const rows=await page.evaluate(async({urls,arch,furniture})=>{
  const canvas=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return {cv,cx:cv.getContext('2d',{willReadFrequently:true})}};
  async function load(src){const im=new Image();im.src=src;await im.decode();return im;}
  const a=await Promise.all(urls.map(load)),rows=[];
  const plans=[arch.map(([id,w],i)=>({id,w,box:[i%4*362,Math.floor(i/4)*362,(i%4+1)*362,(Math.floor(i/4)+1)*362],kind:'architecture'})),
    furniture.map(([id,w],i)=>{const row=i<4?0:i<8?1:2,k=i<4?i:i<8?i-4:i-8,sp=row===2?[0,355,505,718,1040,1448]:[0,359,718,1090,1448],z=[0,380,741,1086];return{id,w,box:[sp[k],z[row],sp[k+1],z[row+1]],kind:'furniture'}})];
  for(let n=0;n<2;n++){
   const im=a[n];if(im.width!==1448||im.height!==1086)throw Error('atlas changed');
   const src=canvas(im.width,im.height);src.cx.drawImage(im,0,0);const px=src.cx.getImageData(0,0,im.width,im.height);
   // Remove negligible alpha speckle in transparent gutters, not solid pixels.
   for(let i=3;i<px.data.length;i+=4)if(px.data[i]<16)px.data[i]=0;
   src.cx.putImageData(px,0,0);
   for(const {id,w,box:[l,t,r,b],kind} of plans[n]){
    let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
    for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(px.data[(y*im.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||y===t||x===r-1||y===b-1)edge++;}
    if(edge||opaque<1000)throw Error(`cut/blank ${id}: ${edge}, ${opaque}`);
    const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2;
    const out=canvas((w+2*pad)*3,(h+2*pad)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(src.cv,x0,y0,bw,bh,pad*3,pad*3,w*3,h*3);
    rows.push({id,kind,source:n,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
   }
  }
  // Flat reusable repeatable materials, no baked furniture, shadows or lighting.
  // Periodic 48x32 motifs: staggered seams are continuous across pattern edges.
  const mods=[['floor_honey_wood',['#c99061','#c18a5c','#c79364','#c69262'],'wood'],['floor_pale_wood',['#dbbb92','#d7b58a','#ddbf97','#d6b58e'],'wood'],['floor_gray_stone',['#a9a9ab','#9d9da6','#b4b1b2','#a3a5af'],'stone'],['floor_cream_tile',['#e4d4b7','#d7c3a3','#ded0b4','#e9d9be'],'stone'],['floor_teal_tile',['#659a99','#5d888b','#7aa5a1','#729e9b'],'stone']];
  for(const [id,colors,kind] of mods){
   const w=48,h=32,out=canvas(w*3,h*3);out.cx.scale(3,3);
   const B=(co,x,y,ww,hh)=>{out.cx.fillStyle=co;out.cx.fillRect(x,y,ww,hh)};
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let row=Math.floor(y/(kind==='wood'?8:16)),shift=kind==='wood'?(row*19)%48:row%2*8,gx=(x+shift)%w,len=kind==='wood'?48:16,col=Math.floor(gx/len),localY=y%(kind==='wood'?8:16),localX=gx%len;
    let color=colors[(row+col)%colors.length];
    if(localX===0||localY===0)color=kind==='wood'?(id==='floor_honey_wood'?'#b27c56':'#c2a37e'):'#847e79';
    else if(localY===1)color=kind==='wood'?(id==='floor_honey_wood'?'#d49d6b':'#e4c59d'):'#ede0c8';
    else if(kind==='wood'&&localY===5&&localX>=9&&localX<21&&row%3===1)color=colors[(row+1)%colors.length];
    B(color,x,y,1,1);
   }
   rows.push({id,kind:'floor-pattern',source:null,logicalWidth:w,logicalHeight:h,pad:0,anchor:{x:0,y:0},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  // A stair is a fixed architectural floor cutaway. The paired source was
  // generated together so silhouette, style and ascent/descent agree. Both
  // states preserve aspect ratio inside the same 4×6 tile art rectangle.
  const stair=a[2],sc=canvas(stair.width,stair.height);sc.cx.drawImage(stair,0,0);const p=sc.cx.getImageData(0,0,stair.width,stair.height);
  for(let i=3;i<p.data.length;i+=4)if(p.data[i]<16)p.data[i]=0;sc.cx.putImageData(p,0,0);
  for(let n=0;n<2;n++){
   const id=n?'stair_link_upper':'stair_link_lower',l=Math.floor(n*stair.width/2),r=Math.floor((n+1)*stair.width/2),w=64,h=96,pad=2;
   let x0=r,y0=stair.height,x1=-1,y1=-1,edge=0;
   for(let y=0;y<stair.height;y++)for(let x=l;x<r;x++)if(p.data[(y*stair.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x===l||x===r-1||y===0||y===stair.height-1)edge++;}
   if(edge||x1<=x0||y1<=y0)throw Error('cut stair module '+id);
   const bw=x1-x0+1,bh=y1-y0+1,fit=Math.min(w/bw,h/bh),dw=Math.round(bw*fit),dh=Math.round(bh*fit),dx=Math.floor((w-dw)/2),dy=h-dh;
   if(dh>h||dw>w)throw Error('stair aspect');
   const out=canvas((w+4)*3,(h+4)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(sc.cv,x0,y0,bw,bh,(pad+dx)*3,(pad+dy)*3,dw*3,dh*3);
   rows.push({id,kind:'architecture',source:3,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:w/2+pad,y:h+pad},artWidth:w,artHeight:h,profile:{footprint:[4,6],entry:n?'north':'south',guarded:n?'south':'sides',pairedWith:n?'stair_link_lower':'stair_link_upper',content:[dx,dy,dw,dh]},data:out.cv.toDataURL()});
  }
  // Compact floor-link doorways and continuous wall runs. Crop whole sprites
  // separately, then derive repeat strips from the matching wall art itself.
  const wall=a[3],wc=canvas(wall.width,wall.height);wc.cx.drawImage(wall,0,0);const wd=wc.cx.getImageData(0,0,wall.width,wall.height);
  if(wall.width!==1536||wall.height!==1024)throw Error('compact atlas changed size');
  for(let i=3;i<wd.data.length;i+=4)if(wd.data[i]<16)wd.data[i]=0;wc.cx.putImageData(wd,0,0);
  const wallSpecs=[['short_stair_portal_up',64],['short_stair_portal_down',64],['wall_north_panel',64],['wall_west_end',18],['wall_east_end',18],['wall_foreground_cutaway',64]];
  for(let n=0;n<wallSpecs.length;n++){
   const [id,w]=wallSpecs[n],l=n%3*512,t=Math.floor(n/3)*512,r=l+512,b=t+512;let x0=r,y0=b,x1=-1,y1=-1,edge=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(wd.data[(y*wall.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x===l||x===r-1||y===t||y===b-1)edge++;}
   if(edge||x1<x0||y1<y0)throw Error('cut compact wall module '+id);
   const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,out=canvas((w+4)*3,(h+4)*3);
   out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(wc.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   rows.push({id,kind:'architecture',source:4,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:w/2+pad,y:h+pad},artWidth:w,artHeight:h,...(n<2?{profile:{visual:'north-wall-short-stair-portal',frameWidth:64,clearWidth:28,approach:'south',pairedWith:n?'short_stair_portal_up':'short_stair_portal_down'}}:{}),data:out.cv.toDataURL()});
   if(n<2){const frame=canvas((w+4)*3,(h+4)*3);frame.cx.drawImage(out.cv,0,0);frame.cx.setTransform(3,0,0,3,6,6);frame.cx.globalCompositeOperation='destination-out';frame.cx.beginPath();frame.cx.moveTo(19,32);frame.cx.quadraticCurveTo(20,24,32,21);frame.cx.quadraticCurveTo(44,24,45,32);frame.cx.lineTo(45,67);frame.cx.lineTo(19,67);frame.cx.closePath();frame.cx.fill();frame.cx.globalCompositeOperation='source-over';rows.push({id:n?'short_stair_frame_down':'short_stair_frame_up',kind:'architecture',source:4,sourceBBox:[x0,y0,bw,bh],derivedFrom:id,role:'foreground-cutout',logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:w/2+pad,y:h+pad},artWidth:w,artHeight:h,data:frame.cv.toDataURL()});}
  }
  // The repeat pieces are intentionally derived from inside the whole wall
  // source bounds: each has exactly one modular 16px increment. They are
  // opaque to the joining axis instead of including end columns.
  const repeat=[['wall_north_run',[1160,67,183,366],32,64,'x','wall_north_panel'],['wall_west_run',[225,675,92,92],16,16,'y','wall_west_end'],['wall_east_run',[708,675,92,92],16,16,'y','wall_east_end']];
  for(const [id,box,w,h,axis,parent] of repeat){const out=canvas((w+4)*3,(h+4)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(wc.cv,...box,6,6,w*3,h*3);
   rows.push({id,kind:'architecture',source:4,sourceBBox:box,derivedFrom:parent,repeatAxis:axis,logicalWidth:w+4,logicalHeight:h+4,pad:2,anchor:{x:w/2+2,y:h+2},artWidth:w,artHeight:h,data:out.cv.toDataURL()});}
  // Tavern specialty assets belong to the same library, with independent
  // props for tabletop composition and wall decoration separate from furniture.
  const inn=a[4],ic=canvas(inn.width,inn.height);ic.cx.drawImage(inn,0,0);const ink=ic.cx.getImageData(0,0,inn.width,inn.height);
  if(inn.width!==1448||inn.height!==1086)throw Error('tavern specialty atlas changed');
  for(let i=3;i<ink.data.length;i+=4)if(ink.data[i]<16)ink.data[i]=0;ic.cx.putImageData(ink,0,0);
  const innSpecs=[['tavern_moon_deer_sign',30,'wall-decor'],['tavern_soup_cauldron',35,'furniture'],['tavern_soup_bowl',11,'prop'],['tavern_serving_tray',25,'prop'],['tavern_ale_mugs',17,'prop'],['tavern_barrel_rack',43,'furniture'],['tavern_ingredient_sacks',26,'prop'],['tavern_prep_table',53,'furniture'],['tavern_bread_basket',21,'prop'],['tavern_pantry_shelf',38,'wall-decor'],['tavern_firewood_basket',27,'prop'],['tavern_traveler_pack',22,'prop']];
  const innRows=[];for(let n=0;n<innSpecs.length;n++){
   const [id,w,kind]=innSpecs[n],l=n%4*362,t=Math.floor(n/4)*362,r=l+362,b=t+362;let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(ink.data[(y*inn.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||x===r-1||y===t||y===b-1)edge++;}
   if(edge||opaque<1000)throw Error('cut tavern specialty '+id);const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,out=canvas((w+4)*3,(h+4)*3);
   out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(ic.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   innRows.push({id,kind,family:'moon-deer-tavern',source:5,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  // Guild heraldry is a separate identity family: compass star and blue/gold,
  // shared material scale, and a separate registry desk and tabletop ledger.
  const guild=a[5],gc=canvas(guild.width,guild.height);gc.cx.drawImage(guild,0,0);const gi=gc.cx.getImageData(0,0,guild.width,guild.height);
  if(guild.width!==1448||guild.height!==1086)throw Error('guild atlas size');for(let i=3;i<gi.data.length;i+=4)if(gi.data[i]<16)gi.data[i]=0;gc.cx.putImageData(gi,0,0);
  const guildSpecs=[['guild_shield_crest',27,'wall-decor'],['guild_quest_board',50,'wall-decor'],['guild_reception_counter',104,'furniture'],['guild_scroll_archive',43,'furniture'],['guild_strategy_table',64,'furniture'],['guild_registration_ledger',24,'prop'],['guild_sealed_dispatch',18,'prop'],['guild_compass_banner',23,'wall-decor'],['guild_training_display',34,'furniture'],['guild_dispatch_chest',29,'furniture'],['guild_floor_lantern',14,'furniture'],['guild_map_basket',25,'prop']];
  const guildRows=[];for(let n=0;n<guildSpecs.length;n++){
   const [id,w,kind]=guildSpecs[n],row=Math.floor(n/4),col=n%4,xs=row===0?[0,362,724,1105,1448]:row===1?[0,375,725,1086,1448]:[0,362,724,1086,1448],ys=[0,362,710,1086],l=xs[col],t=ys[row],r=xs[col+1],b=ys[row+1];let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(gi.data[(y*guild.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||x===r-1||y===t||y===b-1)edge++;}
   if(edge||opaque<1000)throw Error('cut guild specialty '+id);const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,out=canvas((w+4)*3,(h+4)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(gc.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   guildRows.push({id,kind,family:'morningstar-guild',source:6,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  // Smithy has its own cinder/iron/copper identity; only decorative game art.
  const smithy=a[6],mc=canvas(smithy.width,smithy.height);mc.cx.drawImage(smithy,0,0);const mi=mc.cx.getImageData(0,0,smithy.width,smithy.height);
  if(smithy.width!==1448||smithy.height!==1086)throw Error('smithy atlas size');for(let i=3;i<mi.data.length;i+=4)if(mi.data[i]<16)mi.data[i]=0;mc.cx.putImageData(mi,0,0);
  const smithSpecs=[['smithy_anvil_sign',28,'wall-decor'],['smithy_hearth_forge',58,'furniture'],['smithy_anvil_stump',35,'furniture'],['smithy_closed_bellows',36,'prop'],['smithy_water_barrel',30,'furniture'],['smithy_workbench',67,'furniture'],['smithy_tool_rack',43,'wall-decor'],['smithy_iron_ingots',18,'prop'],['smithy_charcoal_bin',32,'furniture'],['smithy_ore_crate',32,'furniture'],['smithy_copper_lantern',14,'furniture'],['smithy_utility_tray',25,'prop']];
  const smithRows=[];for(let n=0;n<smithSpecs.length;n++){
   const [id,w,kind]=smithSpecs[n],row=Math.floor(n/4),col=n%4,xs=row===1?[0,350,740,1086,1448]:row===2?[0,362,724,1060,1448]:[0,362,724,1086,1448],ys=[0,400,728,1086],l=xs[col],t=ys[row],r=xs[col+1],b=ys[row+1];let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(mi.data[(y*smithy.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||y===t||x===r-1||y===b-1)edge++;}
   if(edge||opaque<1000)throw Error('cut smithy specialty '+id);const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,out=canvas((w+4)*3,(h+4)*3);
   out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(mc.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   smithRows.push({id,kind,family:'morningstar-smithy',source:7,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  // Soot-toned large, staggered stone slabs with restrained seam contrast.
  // Periodic 48x32 patch, no baked furnishing or dynamic effect.
  const slab=canvas(144,96),tones=['#89807a','#8c827a','#857f7b','#8b847f','#827d78','#887d75'];slab.cx.scale(3,3);
  for(let y=0;y<32;y++)for(let x=0;x<48;x++){
   const row=Math.floor(y/8),shift=(row*12)%24,u=(x+shift)%48,col=Math.floor(u/24),sx=u%24,sy=y%8;let co=tones[(row+col*2)%tones.length];
   if(sx===0||sy===0)co='#716c67';else if(sy===1)co='#999087';
   else if(sy===6&&sx>3&&sx<12&&row%2===0)co='#847a72';
   if(sy===3&&sx===17&&row===1)co='#797471';
   slab.cx.fillStyle=co;slab.cx.fillRect(x,y,1,1);
  }
  const smithFloor={id:'floor_smithy_worn_stone',kind:'floor-pattern',source:null,logicalWidth:48,logicalHeight:32,pad:0,anchor:{x:0,y:0},artWidth:48,artHeight:32,data:slab.cv.toDataURL()};
  // Star tower: isolated ivory/violet academic props and a subdued cool stone floor.
  const tower=a[7],tc=canvas(tower.width,tower.height);tc.cx.drawImage(tower,0,0);const ti=tc.cx.getImageData(0,0,tower.width,tower.height);
  if(tower.width!==1448||tower.height!==1086)throw Error('tower atlas size');for(let i=3;i<ti.data.length;i+=4)if(ti.data[i]<16)ti.data[i]=0;tc.cx.putImageData(ti,0,0);
  const towerSpecs=[['tower_celestial_relief',28,'wall-decor'],['tower_spellbook_shelf',45,'furniture'],['tower_teaching_lectern',35,'furniture'],['tower_armillary',36,'furniture'],['tower_crystal_pedestal',24,'furniture'],['tower_study_table',64,'furniture'],['tower_open_spellbook',24,'prop'],['tower_quill_scroll',18,'prop'],['tower_scroll_crate',25,'furniture'],['tower_vial_shelf',42,'furniture'],['tower_gem_lantern',14,'furniture'],['tower_crystal_tray',22,'prop']];
  const towerRows=[];for(let n=0;n<towerSpecs.length;n++){
   const [id,w,kind]=towerSpecs[n],row=Math.floor(n/4),col=n%4,xs=row===1?[0,328,755,1100,1448]:[0,362,724,1086,1448],ys=[0,398,706,1086],l=xs[col],t=ys[row],r=xs[col+1],b=ys[row+1];let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(ti.data[(y*tower.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||y===t||x===r-1||y===b-1)edge++;}
   if(edge||opaque<1000)throw Error('cut tower specialty '+id);const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,out=canvas((w+4)*3,(h+4)*3);
   out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(tc.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   towerRows.push({id,kind,family:'star-tower',source:8,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  const mosaic=canvas(144,96),palette=['#aaa3b1','#a5a0ae','#b0aab7','#a9a5b4','#ada9b5','#a6a2b0'];mosaic.cx.scale(3,3);
  for(let y=0;y<32;y++)for(let x=0;x<48;x++){
   const row=Math.floor(y/8),shift=(row*12)%24,u=(x+shift)%48,col=Math.floor(u/24),sx=u%24,sy=y%8;let co=palette[(row+col*2)%palette.length];
   if(sx===0||sy===0)co='#928c9f';else if(sy===1)co='#bbb5c2';else if(sy===5&&sx>5&&sx<16&&row%2===0)co='#a59eb0';
   mosaic.cx.fillStyle=co;mosaic.cx.fillRect(x,y,1,1);
  }
  const towerFloor={id:'floor_tower_lavender_stone',kind:'floor-pattern',source:null,logicalWidth:48,logicalHeight:32,pad:0,anchor:{x:0,y:0},artWidth:48,artHeight:32,data:mosaic.cv.toDataURL()};
  return [...rows.filter(a=>a.role!=='foreground-cutout'),...rows.filter(a=>a.role==='foreground-cutout'),...innRows,...guildRows,...smithRows,smithFloor,...towerRows,towerFloor];
 },{urls:[sources[0],sources[1],sources[3],sources[4],sources[5],sources[6],sources[7],sources[8]].map(f=>encode(path.join(source,f))),arch,furniture});
 const assets=rows.map(({data,...a})=>{const file=a.id+'.png';fs.writeFileSync(path.join(out,file),Buffer.from(data.split(',')[1],'base64'));return {...a,file,hdScale:3,collision:'not-defined',...(a.kind==='floor-pattern'?{repeat:true}:{})}});
 fs.writeFileSync(path.join(out,'interior-art.json'),JSON.stringify({schema:'pixel-isekai.interior-isekai-art-v1',scope:'standalone-art-only',logicalTileSize:16,hdScale:3,sources:sources.map(file=>({file,sha256:sha(path.join(source,file))})),assets},null,2)+'\n');
 return assets;
 }finally{await browser.close()}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log('Baked', (await bakeInterior(process.argv[2],process.argv[3])).length,'reusable assets');
