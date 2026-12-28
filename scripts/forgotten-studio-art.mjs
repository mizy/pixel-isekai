// Original independent environment kit for the Chapter II studio.
// This generator deliberately has no runtime/map/interaction dependency.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeBuf,C,px,rect,line,ellipse,scaleNearest,writePng,hash} from './pixel-buffer.mjs';

export const STUDIO_SCALE=3;
const palette=Object.freeze({
 ink:'272835',deep:'393a47',shade:'484953',gray:'626071',floor:'777180',floorLight:'817a86',
 floorDark:'696575',seam:'706a7b',stone:'777784',fog:'93929a',paperDark:'8e8586',
 paper:'beb0a0',paperLight:'d6c5ac',paperShade:'aa9b90',paperEdge:'817682',sketch:'716d7a',
 woodDark:'4e4248',wood:'7d655d',woodLight:'a38a76',woodRim:'b8a18a',
 rust:'805e60',blue:'71858f',rose:'987e8e',ochre:'b49d7b',sage:'8b9b90',glass:'536877',
 window:'879aa2',metal:'8b8790',shadow:'252631'
});
const color=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));
function art(w,h){
 const b=makeBuf(w,h);
 const R=(k,x,y,w,h)=>rect(b,x,y,w,h,color[k]),L=(k,x,y,a,d)=>line(b,x,y,a,d,color[k]),D=(k,x,y)=>px(b,x,y,color[k]);
 const E=(k,x,y,rx,ry)=>ellipse(b,x,y,rx,ry,color[k]);
 const A=(k,x,y,w,h,a)=>rect(b,x,y,w,h,C(palette[k],a));
 function P(k,v){
  for(let y=Math.min(...v.map(p=>p[1]));y<=Math.max(...v.map(p=>p[1]));y++){
   const xs=[];for(let i=0;i<v.length;i++){
    const [a,c]=v[i],[d,f]=v[(i+1)%v.length];if((c>y)!==(f>y))xs.push(a+(d-a)*(y-c)/(f-c));
   }
   xs.sort((a,b)=>a-b);
   for(let i=0;i+1<xs.length;i+=2)for(let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++)D(k,x,y);
  }
  for(let i=0;i<v.length;i++)L(k,...v[i],...v[(i+1)%v.length]);
 }
 return {b,R,L,D,E,P,A};
}
function paperTile(kind){
 const {b,R,D,L}=art(16,16);R('floor',0,0,16,16);
 // A shared one-pixel boundary and shallow grain makes variants interchangeable.
 for(let y=1;y<15;y++)for(let x=1;x<15;x++){
  const v=hash(x+29,y+kind*37);
  if(v>.97)D('floorLight',x,y);
  if(v<.03)D('floorDark',x,y);
 }
 if(kind===0){L('floorLight',4,3,8,3);L('floorDark',9,12,12,12);}
 if(kind===1){L('floorDark',3,3,6,6);L('floorLight',6,7,10,8);L('floorDark',10,9,12,11);}
 if(kind===2){L('rose',5,5,7,5);D('blue',7,6);D('ochre',9,9);L('floorDark',3,12,7,12);}
 return b;
}
function wallTile(){
 const {b,R,L,D}=art(16,32);
 R('deep',0,0,16,32);R('floorDark',0,2,16,27);R('gray',1,3,14,1);
 R('deep',0,5,16,1);R('floorDark',0,6,16,1);
 for(const y of [14,23]){R('deep',0,y,16,1);R('gray',0,y+1,16,1);}
 R('gray',0,27,16,2);R('ink',0,29,16,3);R('floorDark',0,30,16,1);
 L('gray',5,9,7,11);D('fog',7,10);L('shade',10,19,13,19);L('floorLight',3,16,8,16);
 return b;
}
function windowFrame(){
 const {b,R,L,P,D}=art(34,35);
 P('ink',[[2,31],[2,11],[6,5],[12,2],[21,2],[27,5],[31,11],[31,31]]);
 P('woodDark',[[4,29],[4,11],[8,6],[12,4],[21,4],[25,6],[29,11],[29,29]]);
 P('glass',[[6,28],[6,12],[10,7],[14,5],[19,5],[23,7],[27,12],[27,28]]);
 P('window',[[8,27],[8,13],[12,8],[21,8],[25,13],[25,27]]);
 P('glass',[[8,19],[11,15],[15,20],[20,14],[25,18],[25,27],[8,27]]);
 R('metal',16,6,2,22);R('woodDark',16,7,1,21);R('woodDark',6,18,22,2);
 R('woodRim',3,29,28,2);R('ink',2,31,30,2);
 L('paperShade',5,10,8,6);D('paperDark',25,5);L('fog',9,14,13,12);
 return b;
}
function oldFrame(){
 const {b,R,L,P}=art(30,34);
 R('ink',2,2,26,30);R('wood',3,3,24,28);R('woodRim',4,4,22,2);R('woodLight',4,6,2,23);
 R('deep',7,7,16,21);R('shade',8,8,14,19);
 R('woodDark',24,5,2,24);R('woodDark',4,29,22,2);
 P('paperShade',[[8,8],[19,8],[21,14],[16,17],[9,15]]);
 L('paperDark',8,8,14,13);L('paper',9,9,17,9);
 return b;
}
function doorway(){
 const {b,R,L,P}=art(48,42);
 // The center is transparent; this is trim, never a door or collision.
 P('ink',[[2,39],[2,15],[7,7],[16,2],[31,2],[40,7],[45,15],[45,39],[39,39],[39,17],[34,11],[29,8],[18,8],[13,11],[8,17],[8,39]]);
 P('wood',[[3,38],[3,15],[8,8],[16,3],[31,3],[39,8],[44,15],[44,38],[40,38],[40,16],[35,10],[30,7],[17,7],[12,10],[7,16],[7,38]]);
 L('woodRim',4,17,9,9);L('woodRim',10,9,17,4);L('woodLight',17,4,30,4);L('woodLight',31,4,38,8);
 for(const y of [21,31]){R('woodDark',3,y,4,1);R('woodDark',40,y,4,1);}
 R('deep',2,37,7,3);R('deep',39,37,7,3);
 return b;
}
function cabinet(){
 const {b,R,L,P,D,A}=art(42,48);
 A('shadow',5,42,32,4,.45);R('ink',3,5,36,37);
 P('woodDark',[[3,5],[8,2],[35,2],[38,5],[38,8],[3,8]]);
 R('wood',5,7,32,33);R('woodLight',5,7,32,2);R('woodDark',5,9,2,30);R('woodDark',35,9,2,30);
 for(let y=10;y<=32;y+=11){R('deep',8,y,26,9);R('woodDark',8,y+8,26,2);R('woodRim',9,y+8,23,1);}
 for(const [x,y,w,h] of [[10,10,5,7],[17,12,8,5],[27,11,5,6],[11,22,10,5],[25,21,6,7],[12,31,8,7],[22,33,9,5]]){
   R('paperDark',x,y,w,h);R('paper',x,y,w,2);L('paperShade',x,y+2,x+w-1,y+2);D('paperLight',x+1,y+1);
 }
 R('woodRim',8,40,26,1);R('ink',6,41,4,4);R('ink',32,41,4,4);
 return b;
}
function easel(kind=0){
 const {b,R,L,P,D,A,E}=art(34,46);
 A('shadow',5,40,24,4,.38);
 L('ink',16,5,6,43);L('ink',17,5,27,43);L('woodDark',17,9,6,42);
 L('woodLight',16,10,7,40);L('wood',18,10,26,42);L('woodDark',18,10,27,42);
 R('woodDark',15,4,4,36);R('woodRim',16,5,1,35);
 R('ink',3,10,28,24);R('wood',4,11,26,22);
 R('paperShade',6,12,22,20);R('paper',7,13,20,18);R('paperLight',7,13,19,1);
 if(kind===0){
  P('sketch',[[9,26],[13,21],[16,22],[20,17],[24,26],[24,29],[9,29]]);
  P('paperShade',[[11,27],[16,23],[18,24],[21,20],[24,27]]);
  L('rose',10,20,14,17);D('blue',23,24);
 }else{
  // An unfinished invented child-size figure, not a playable character.
  E('sketch',16,18,4,4);E('paperShade',16,18,3,3);
  P('blue',[[16,22],[12,26],[10,29],[20,29],[18,25]]);
  L('sketch',12,22,10,26);L('sketch',20,21,22,25);
  L('paperDark',23,16,25,16);D('rose',23,17);
 }
 L('paperDark',9,29,25,29);
 R('woodDark',3,33,28,3);R('woodRim',4,33,26,1);R('woodDark',11,39,12,2);
 return b;
}
function drawingTable(){
 const {b,R,L,P,D,A}=art(54,34);
 A('shadow',4,28,46,4,.38);
 R('ink',6,15,5,16);R('woodDark',7,15,3,15);R('woodLight',7,17,1,11);
 R('ink',43,15,5,16);R('woodDark',44,15,3,15);R('woodLight',44,17,1,11);
 R('woodDark',10,24,34,3);R('woodLight',11,24,31,1);
 P('ink',[[2,8],[10,2],[45,2],[51,8],[51,18],[2,18]]);
 P('wood',[[3,8],[10,3],[44,3],[50,8],[50,15],[3,15]]);
 R('woodDark',3,15,47,2);L('woodRim',10,3,44,3);L('woodLight',4,9,49,9);
 L('woodDark',5,13,48,13);
 P('paperDark',[[12,5],[25,4],[31,10],[17,13]]);
 P('paper',[[13,5],[25,5],[29,10],[17,12]]);
 L('sketch',17,8,23,7);L('sketch',18,10,25,9);
 R('deep',35,5,8,5);R('metal',36,5,6,1);R('rose',37,7,2,1);D('ochre',40,7);
 L('woodDark',37,11,47,7);L('paperLight',42,9,47,7);
 return b;
}
function canvases(){
 const {b,R,L,P,A}=art(40,40);
 A('shadow',4,34,32,4,.38);
 P('ink',[[3,10],[29,3],[36,31],[12,36]]);
 P('woodDark',[[4,10],[28,4],[35,30],[12,35]]);
 P('paperShade',[[7,12],[27,7],[32,29],[13,32]]);
 L('paper',7,12,26,7);L('paperDark',10,19,24,14);
 P('ink',[[8,7],[31,10],[34,34],[10,37]]);
 P('wood',[[9,8],[30,11],[33,33],[11,36]]);
 P('paper',[[11,11],[28,13],[30,31],[13,33]]);
 L('paperLight',12,12,28,14);L('sketch',14,24,22,17);L('sketch',22,17,28,26);L('paperDark',14,29,28,30);
 return b;
}
function stool(){
 const {b,R,L,P,A}=art(24,24);
 A('shadow',4,19,16,3,.38);
 L('ink',7,10,4,21);L('wood',7,10,5,20);L('ink',16,10,19,21);L('wood',16,10,18,20);
 R('woodDark',7,15,10,2);P('ink',[[3,7],[7,3],[16,3],[21,7],[19,12],[4,12]]);
 P('wood',[[4,7],[8,4],[16,4],[20,7],[18,10],[5,10]]);
 L('woodRim',8,4,16,4);R('woodDark',5,10,13,1);
 return b;
}
function paperScraps(){
 const {b,P,L,D}=art(30,22);
 P('paperDark',[[2,8],[13,4],[17,12],[7,16]]);
 P('paperShade',[[3,8],[13,5],[16,12],[7,15]]);
 P('paperDark',[[10,10],[21,7],[27,16],[16,19]]);
 P('paper',[[11,10],[21,8],[26,16],[16,18]]);
 L('sketch',13,12,20,11);L('sketch',17,15,22,14);D('rose',23,14);
 return b;
}
function inkStain(){
 const {b,P,D,L}=art(24,16);
 P('floorDark',[[3,7],[7,4],[13,5],[17,2],[20,5],[18,9],[21,11],[16,13],[9,11],[5,13],[2,10]]);
 P('shade',[[5,8],[8,6],[14,7],[17,5],[18,8],[15,11],[9,10],[6,11]]);
 D('blue',16,7);D('rose',6,8);L('floorLight',8,6,11,6);
 return b;
}
function pigmentTray(){
 const {b,R,L,P,D}=art(24,18);
 P('ink',[[2,8],[6,3],[18,3],[21,8],[20,13],[15,15],[5,13]]);
 P('wood',[[3,8],[7,4],[17,4],[20,8],[19,12],[14,14],[6,12]]);
 L('woodRim',7,4,17,4);
 for(const [k,x,y] of [['rose',7,7],['blue',12,6],['sage',16,8],['ochre',10,11]]){
   R('woodDark',x-1,y-1,4,3);R(k,x,y,2,2);
 }
 D('woodDark',17,11);L('woodDark',16,14,21,10);
 return b;
}
function largeCanvas(){
 const {b,R,L,P,D,A,E}=art(66,58);
 A('shadow',5,51,56,4,.38);
 R('ink',9,38,5,17);R('woodDark',10,39,3,15);R('ink',52,38,5,17);R('woodDark',53,39,3,15);
 R('ink',2,2,62,47);R('woodDark',3,3,60,45);
 R('wood',4,4,58,43);R('woodRim',4,4,58,2);R('woodLight',4,6,2,39);
 R('ink',7,7,52,37);R('paperShade',8,8,50,35);R('paper',9,9,48,33);R('paperLight',9,9,48,1);
 // A memory of an invented village on the far left, a vanished figure
 // in the foreground, and right-side exposed unpainted paper. The
 // erased silhouette is incomplete, not a glowing symbol or boss.
 P('paperDark',[[9,35],[15,28],[21,32],[29,22],[36,34],[42,27],[55,36],[55,40],[9,40]]);
 P('blue',[[11,35],[15,31],[20,34],[29,27],[34,35],[28,36],[20,38],[11,38]]);
 P('rose',[[37,34],[42,30],[49,33],[54,37],[48,39],[42,37]]);
 R('woodDark',12,23,8,7);P('rust',[[11,23],[16,19],[21,23]]);R('paperLight',15,25,2,3);
 R('paperDark',22,25,6,5);P('blue',[[21,25],[25,21],[29,25]]);
 E('sketch',34,17,5,5);E('paperShade',34,17,4,4);P('sketch',[[34,22],[30,26],[28,34],[42,34],[39,28],[37,24]]);
 P('blue',[[34,23],[31,27],[30,33],[38,33],[37,28]]);
 L('paperDark',34,25,37,27);L('sketch',29,25,26,29);
 // The right half was left unpainted; tear a stepped edge into the drawing.
 P('paperLight',[[45,10],[57,10],[57,30],[52,28],[51,24],[46,25],[43,21],[46,18]]);
 L('sketch',43,19,46,21);L('sketch',46,21,49,20);D('rose',50,31);D('ochre',47,32);
 R('woodDark',4,45,58,2);R('woodRim',4,45,58,1);
 return b;
}
function pinnedStudies(){
 const {b,R,L,P,D}=art(50,31);
 for(const [x,y,w,h] of [[3,4,14,18],[20,2,13,21],[32,9,15,18]]){
  P('paperDark',[[x,y],[x+w-1,y+1],[x+w-2,y+h-1],[x+1,y+h-2]]);
  P('paperShade',[[x+1,y+1],[x+w-2,y+2],[x+w-3,y+h-3],[x+2,y+h-3]]);
  R('paper',x+3,y+3,w-6,4);L('sketch',x+3,y+8,x+w-4,y+5);
  L('sketch',x+3,y+11,x+w-4,y+11);D('woodRim',x+Math.floor(w/2),y);
 }
 L('rose',22,18,28,18);L('blue',38,21,43,20);
 return b;
}
function tornFolio(){
 const {b,P,L,D}=art(48,32);
 P('paperDark',[[3,9],[10,4],[22,4],[25,2],[36,7],[44,7],[44,15],[41,17],[45,25],[36,28],[28,26],[17,29],[10,25],[3,25],[5,17]]);
 P('paperShade',[[4,9],[10,6],[22,5],[26,4],[36,8],[42,8],[42,14],[39,17],[43,24],[36,26],[28,24],[17,27],[10,23],[5,24],[7,17]]);
 P('paper',[[8,10],[12,8],[22,7],[28,8],[37,12],[38,20],[30,22],[20,21],[12,23],[8,19]]);
 L('paperLight',10,9,19,8);L('sketch',14,13,23,11);L('sketch',23,11,32,15);
 L('sketch',14,17,20,15);L('paperDark',25,18,33,19);D('rose',35,16);D('blue',13,20);
 return b;
}
const spec=Object.freeze([
 ['paper_floor',16,16,'tile',[0,0],()=>paperTile(0)],
 ['paper_crease',16,16,'tile',[0,0],()=>paperTile(1)],
 ['paper_pigment',16,16,'tile',[0,0],()=>paperTile(2)],
 ['wall',16,32,'wall-tile',[0,32],wallTile],
 ['window',34,35,'wall-overlay',[17,33],windowFrame],
 ['empty_frame',30,34,'wall-overlay',[15,32],oldFrame],
 ['door_trim',48,42,'wall-overlay',[24,40],doorway],
 ['paper_cabinet',42,48,'prop',[21,46],cabinet],
 ['easel',34,46,'prop',[17,44],()=>easel(0)],
 ['easel_study',34,46,'prop',[17,44],()=>easel(1)],
 ['drawing_table',54,34,'prop',[27,32],drawingTable],
 ['canvases',40,40,'prop',[20,38],canvases],
 ['stool',24,24,'prop',[12,22],stool],
 ['paper_scraps',30,22,'floor-decal',[15,20],paperScraps],
 ['ink_stain',24,16,'floor-decal',[12,14],inkStain],
 ['pigment_tray',24,18,'floor-decal',[12,16],pigmentTray],
 ['large_canvas',66,58,'prop',[33,56],largeCanvas],
 ['pinned_studies',50,31,'wall-overlay',[25,29],pinnedStudies],
 ['torn_folio',48,32,'floor-decal',[24,30],tornFolio],
]);
export const STUDIO_ASSETS=Object.freeze(spec.map(([id,w,h,kind,anchor])=>Object.freeze({id,w,h,kind,anchor:Object.freeze(anchor)})));
export function studioAsset(id){
 const found=spec.find(row=>row[0]===id);
 if(!found)throw new RangeError('Unknown studio environment asset '+id);
 return found[5]();
}
export function studioManifest(){
 return {schema:'pixel-isekai.studio-environment-art.v1',logicalTileSize:16,hdScale:STUDIO_SCALE,scope:'standalone-art-only',
 assets:STUDIO_ASSETS.map(({id,w,h,kind,anchor})=>({id,file:id+'.png',kind,logicalWidth:w,logicalHeight:h,
 anchor:{x:anchor[0],y:anchor[1]},ox:-anchor[0]||0,oy:-anchor[1]||0,collision:'not-defined'}))};
}
export function writeStudioKit(dir){
 fs.mkdirSync(dir,{recursive:true});
 for(const {id} of STUDIO_ASSETS)writePng(path.join(dir,id+'.png'),scaleNearest(studioAsset(id),STUDIO_SCALE));
 fs.writeFileSync(path.join(dir,'studio-art.json'),JSON.stringify(studioManifest(),null,2)+'\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const target=process.argv[2]??'public/assets/environments/forgotten-studio';
 writeStudioKit(target);console.log('Wrote',STUDIO_ASSETS.length,'independent studio assets to',target);
}
