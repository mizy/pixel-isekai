// Original tavern / smithy art, shares the existing town-common kit.
// These files contain no runtime, layout, collision or interaction rules.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeBuf,C,px,rect,line,ellipse,scaleNearest,writePng} from './pixel-buffer.mjs';
const pal={
 ink:'292731',black:'352e30',deep:'51352d',wood:'8c5a3b',woodL:'b6814e',rim:'dca56a',grain:'6e4936',
 sage:'73846a',sageD:'465e53',sageL:'a7b28a',gold:'c99545',goldL:'f0ce83',red:'9c4d3d',
 copper:'b66a43',copperL:'e99b61',rust:'8b4937',coal:'3c4147',stoneD:'625e5e',stone:'858080',
 stoneL:'ada29a',steelD:'525b67',steel:'798896',steelL:'b5c5c8',ember:'c75935',fire:'ee8d45',
 white:'eee0bc',soup:'dfb269',ochre:'a77948',brown:'79543e',water:'617d83',waterL:'90aa9d',shadow:'252631'
};
export const SPECIALTY_SCALE=3;
const col=Object.fromEntries(Object.entries(pal).map(([k,v])=>[k,C(v)]));
function art(w,h){
 const b=makeBuf(w,h),R=(k,x,y,w,h)=>rect(b,x,y,w,h,col[k]),
 L=(k,x,y,x1,y1)=>line(b,x,y,x1,y1,col[k]),D=(k,x,y)=>px(b,x,y,col[k]),
 E=(k,x,y,rx,ry)=>ellipse(b,x,y,rx,ry,col[k]),A=(x,y,w,h)=>rect(b,x,y,w,h,C(pal.shadow,.38));
 function P(k,p){
  for(let y=Math.min(...p.map(a=>a[1]));y<=Math.max(...p.map(a=>a[1]));y++){
   const xs=[];for(let i=0;i<p.length;i++){const [a,c]=p[i],[d,f]=p[(i+1)%p.length];if((c>y)!==(f>y))xs.push(a+(d-a)*(y-c)/(f-c))}
   xs.sort((a,b)=>a-b);
   for(let i=0;i+1<xs.length;i+=2)for(let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++)D(k,x,y);
  }
  for(let i=0;i<p.length;i++)L(k,...p[i],...p[(i+1)%p.length]);
 }
 return {b,R,L,D,E,P,A};
}
function deerSign(){
 const {b,R,L,E,P,D}=art(44,36);
 P('ink',[[3,5],[40,5],[40,22],[34,27],[22,33],[10,27],[3,22]]);
 P('deep',[[4,6],[39,6],[39,21],[33,26],[22,31],[11,26],[4,21]]);
 L('woodL',5,7,38,7);L('gold',5,21,22,30);L('gold',22,30,38,21);
 E('gold',16,16,9,9);E('deep',20,13,8,8);
 P('woodL',[[27,18],[24,13],[27,12],[29,15],[32,12],[35,13],[32,18],[32,24],[30,27],[27,24]]);
 L('woodL',27,16,23,10);L('woodL',23,10,21,6);L('woodL',23,10,18,9);L('woodL',24,11,26,7);
 L('woodL',32,16,35,10);L('woodL',35,10,38,8);L('woodL',35,10,34,6);
 D('ink',28,19);D('ink',32,19);R('ink',28,24,4,2);D('goldL',11,7);
 return b;
}
function bar(){
 const {b,R,L,P,A}=art(112,44);A(6,36,100,5);
 P('ink',[[2,8],[12,2],[99,2],[109,8],[109,38],[2,38]]);
 R('deep',4,13,104,23);R('wood',6,15,100,19);
 for(let x=8;x<103;x+=16){R('grain',x,15,2,19);R('woodL',x+2,16,1,17)}
 R('sageD',7,29,98,5);R('sage',7,29,98,1);
 P('wood',[[3,8],[12,3],[99,3],[108,8],[108,13],[3,13]]);
 L('rim',12,3,99,3);L('woodL',4,8,107,8);R('ink',4,13,104,2);
 R('deep',3,35,106,3);R('gold',12,33,88,1);
 return b;
}
function barrel(){
 const {b,R,L,E,P,A}=art(30,38);A(4,30,23,5);
 P('ink',[[5,8],[8,4],[22,4],[25,8],[27,24],[23,31],[7,31],[3,24]]);
 P('wood',[[6,8],[9,5],[21,5],[24,8],[26,23],[22,30],[8,30],[4,23]]);
 E('deep',15,7,10,4);E('woodL',15,7,8,2);L('grain',8,7,22,7);
 for(const x of [9,15,21]){L('grain',x,11,x,28);L('woodL',x+1,12,x+1,27)}
 for(const y of [12,25]){R('steelD',4,y,22,3);R('steel',5,y,20,1);R('steelL',8,y+1,1,1)}
 R('gold',19,17,4,2);R('deep',22,18,3,4);
 return b;
}
function bottleRack(){
 const {b,R,L,D,A}=art(64,56);A(5,48,54,5);
 R('ink',2,3,60,47);R('deep',4,5,56,43);R('wood',5,6,54,3);
 for(const y of [10,27]){
  R('black',7,y,50,15);R('wood',7,y+14,50,3);R('rim',7,y+14,50,1);
  for(let x=10,i=0;x<54;x+=10,i++){
   const k=['sageD','ochre','sage','rust','sageD'][i],h=[8,11,7,10,8][(i+(y===27?2:0))%5],top=y+13-h;
   R('ink',x,top+2,7,h-1);R(k,x+1,top+3,5,h-2);R(k,x+2,top,3,4);R('rim',x+2,top,3,1);R('white',x+2,top+5,3,2);D('sageL',x+1,top+4);
  }
 }
 R('woodL',4,5,2,43);R('wood',58,5,2,43);R('deep',4,45,56,4);L('woodL',7,46,56,46);
 return b;
}
function soupPot(){
 const {b,R,L,E,D,P,A}=art(39,34);A(6,26,28,5);
 P('ink',[[6,9],[32,9],[34,24],[29,28],[10,28],[5,24]]);
 P('coal',[[7,10],[31,10],[33,23],[28,27],[11,27],[6,23]]);
 E('ink',19,10,14,6);E('steel',19,9,13,5);E('soup',19,9,11,4);
 for(const [x,y] of [[10,9],[16,7],[22,10],[27,8]]){E('brown',x,y,2,1);D('white',x,y)}
 L('steel',8,17,10,23);L('steelD',29,16,30,24);R('ink',2,14,5,4);R('steel',3,15,5,2);R('ink',32,14,5,4);R('steel',33,15,3,2);
 L('woodL',24,9,33,3);L('rim',25,8,33,2);D('deep',31,4);
 return b;
}
function soupBowl(){
 const {b,R,E,D,L}=art(24,21);
 E('deep',12,12,10,5);E('ochre',12,11,9,4);E('rim',12,7,10,5);E('soup',12,7,8,3);
 E('brown',9,6,2,1);E('brown',14,8,2,1);D('sage',16,6);D('white',7,7);L('woodL',16,9,21,3);D('rim',20,3);
 return b;
}
function fireplace(){
 const {b,R,L,P,D}=art(74,70);
 P('ink',[[17,2],[55,2],[55,23],[69,23],[69,66],[4,66],[4,23],[17,23]]);
 R('stoneD',19,4,34,22);R('stone',6,24,61,39);
 for(let y=5;y<62;y+=7){const left=y<24?19:7,right=y<24?53:66;
  R('stoneD',left,y,right-left,1);for(let x=left+5+(y%2)*5;x<right-3;x+=14)R('stoneD',x,y+1,1,6);
  for(let x=left+2;x<right-3;x+=14)R('stoneL',x,y+2,7,1);
 }
 P('black',[[19,62],[19,42],[23,35],[31,30],[43,30],[51,35],[55,42],[55,62]]);
 P('deep',[[21,61],[21,42],[27,35],[34,33],[42,33],[49,39],[53,45],[53,61]]);
 R('coal',21,59,32,3);L('woodL',25,57,47,60);L('deep',24,59,45,55);
 P('ember',[[29,58],[26,50],[32,43],[36,52],[40,39],[46,49],[49,58]]);
 P('fire',[[32,58],[32,51],[36,54],[41,46],[44,56],[46,58]]);D('goldL',40,54);
 R('ink',3,22,68,4);R('wood',4,22,66,3);L('rim',4,22,69,22);
 R('ink',2,63,70,5);R('stoneL',3,63,68,2);
 return b;
}
function utensils(){
 const {b,R,E,L,D}=art(46,34);
 R('ink',2,3,42,5);R('wood',3,4,40,3);R('rim',3,4,40,1);
 for(const x of [8,20,33]){R('steelD',x,8,2,5);D('steelL',x+1,9);}
 L('steelL',9,12,9,24);E('steelD',9,26,5,4);E('steel',8,25,3,2);
 L('woodL',21,12,21,24);R('wood',18,24,7,6);D('rim',19,24);L('steel',34,12,34,20);E('coal',34,25,8,6);E('steelD',34,24,6,4);L('steelL',29,22,38,22);
 return b;
}
function forge(){
 const {b,R,L,P,D,A}=art(88,74);A(7,67,74,4);
 P('ink',[[27,2],[61,2],[61,22],[79,27],[84,38],[84,66],[4,66],[4,38],[10,27],[27,22]]);
 R('stoneD',29,4,30,23);R('stone',10,29,68,33);
 P('stoneD',[[6,39],[12,29],[28,23],[60,23],[76,29],[82,39],[82,63],[6,63]]);
 for(let y=6;y<65;y+=8){const a=y<23?30:9,end=y<23?58:80;R('coal',a,y,end-a,1);for(let x=a+4+(y%3)*3;x<end-4;x+=13){R('coal',x,y+1,1,6);R('stoneL',x+1,y+1,5,1)}}
 P('black',[[18,60],[18,40],[25,34],[63,34],[70,40],[70,60]]);
 P('coal',[[21,58],[21,42],[26,37],[62,37],[67,43],[67,58]]);
 R('rust',23,52,42,7);
 for(const [x,y] of [[26,53],[34,55],[43,53],[53,55],[60,53]]){R('ember',x,y,4,2);R('fire',x+1,y-1,2,2);D('goldL',x+1,y)}
 P('ember',[[34,54],[36,46],[40,50],[45,43],[48,49],[53,54]]);D('fire',46,50);
 R('ink',4,61,80,5);R('stoneL',5,61,78,2);R('copper',66,27,10,3);L('copperL',67,27,75,27);
 return b;
}
function anvil(){
 const {b,R,L,P,A}=art(54,42);A(7,34,41,5);
 P('ink',[[14,23],[40,23],[43,36],[13,36]]);
 P('deep',[[15,24],[39,24],[41,35],[14,35]]);R('wood',17,26,21,8);
 for(const x of [20,29,36])L('grain',x,26,x,34);
 P('ink',[[4,6],[37,6],[50,10],[41,15],[32,16],[31,23],[40,26],[40,29],[13,29],[13,26],[21,23],[21,16],[5,15]]);
 P('steelD',[[5,7],[37,7],[48,10],[40,14],[31,15],[30,24],[38,27],[15,27],[22,23],[22,15],[6,14]]);
 P('steel',[[5,7],[37,7],[47,10],[38,12],[8,12]]);
 L('steelL',6,7,37,7);L('steel',23,16,23,22);R('steelL',15,26,22,1);
 return b;
}
function bellows(){
 const {b,R,L,P,A}=art(56,35);A(6,27,45,5);
 P('ink',[[3,10],[13,3],[32,4],[46,11],[52,12],[52,17],[46,18],[33,29],[14,28],[3,20]]);
 P('wood',[[4,10],[14,4],[31,5],[45,12],[51,13],[51,16],[45,17],[32,28],[14,27],[4,19]]);
 P('coal',[[7,13],[14,7],[31,8],[43,13],[43,17],[31,25],[14,24],[7,18]]);
 for(let x=12;x<37;x+=6){L('steelD',x,10,x+2,23);L('black',x+2,10,x+4,22)}
 L('rim',5,10,15,5);L('woodL',15,5,31,6);R('steel',45,13,8,3);R('ink',4,13,5,4);L('woodL',2,20,8,19);
 return b;
}
function quench(){
 const {b,R,E,L,P,A}=art(54,34);A(4,27,46,5);
 P('ink',[[3,7],[50,7],[47,28],[7,28]]);
 P('wood',[[4,8],[49,8],[46,27],[8,27]]);
 for(const x of [10,20,30,40]){L('grain',x,13,x+1,26);L('woodL',x+1,13,x+2,25)}
 E('deep',27,8,23,5);E('woodL',27,8,21,4);E('water',27,8,19,3);L('waterL',14,8,24,8);L('waterL',31,9,38,9);
 R('steelD',7,20,40,3);R('steel',8,20,38,1);
 return b;
}
function oreIngots(){
 const {b,R,L,P,D}=art(44,33);
 for(const [x,y,k] of [[3,15,'coal'],[11,8,'stoneD'],[18,16,'coal'],[25,13,'stone']]){
  P('ink',[[x,y+5],[x+4,y],[x+10,y+2],[x+13,y+7],[x+9,y+11],[x+2,y+10]]);
  P(k,[[x+1,y+5],[x+4,y+1],[x+9,y+3],[x+12,y+7],[x+9,y+10],[x+2,y+9]]);
  L('steel',x+3,y+5,x+5,y+2);D('copper',x+7,y+6);
 }
 for(const [x,y] of [[24,20],[29,15],[19,24]]){P('ink',[[x,y],[x+9,y],[x+13,y+3],[x+12,y+5],[x,y+5],[x-1,y+3]]);P('steel',[[x,y],[x+9,y],[x+12,y+3],[x,y+3]]);L('steelL',x,y,x+9,y);}
 return b;
}
function toolRack(){
 const {b,R,L,P,D}=art(64,49);
 R('ink',3,3,58,41);R('deep',4,4,56,39);R('wood',6,6,52,35);
 for(const y of [15,24,33])R('grain',6,y,52,1);
 L('rim',6,6,57,6);
 for(const x of [12,25,39,50]){R('steelD',x,8,2,4);D('steelL',x+1,8)}
 L('woodL',13,12,13,31);R('steelD',8,12,11,5);R('steelL',9,12,10,2);
 L('steel',25,12,28,35);L('steelL',25,13,24,27);L('steel',24,27,25,35);D('ink',26,17);
 L('woodL',40,13,40,35);P('steelD',[[34,13],[40,11],[46,13],[45,20],[40,17],[35,20]]);L('steelL',35,13,45,13);
 L('steel',51,14,51,35);P('steelL',[[49,14],[53,14],[54,17],[49,19]]);
 R('woodL',6,40,52,1);
 return b;
}
function workbench(){
 const {b,R,L,P,A}=art(88,42);A(6,34,75,5);
 R('ink',10,17,7,20);R('wood',11,18,5,18);R('ink',71,17,7,20);R('wood',72,18,5,18);
 R('deep',16,28,55,5);R('woodL',16,28,55,1);
 P('ink',[[2,8],[10,2],[77,2],[85,8],[85,20],[2,20]]);
 P('wood',[[3,8],[10,3],[77,3],[84,8],[84,18],[3,18]]);
 L('rim',10,3,77,3);L('grain',4,12,83,12);R('deep',3,18,81,2);
 R('steelD',63,5,15,12);R('steel',64,6,13,7);R('steelL',64,6,13,1);R('coal',67,11,6,5);L('steelL',66,16,81,16);
 R('steel',18,8,16,2);R('woodL',17,6,3,6);L('steelL',19,8,33,8);
 return b;
}
function weaponDisplay(){
 const {b,R,L,P,D}=art(68,56);
 R('ink',4,3,60,50);R('deep',5,4,58,48);R('wood',7,6,54,44);
 for(const y of [15,26,37,48])R('grain',8,y,52,1);
 R('woodL',7,6,54,1);R('sageD',9,9,50,36);
 for(const [x,len,k] of [[20,28,'steelL'],[34,33,'steel'],[48,25,'steelL']]){
  P('steelD',[[x,11],[x-3,16],[x-2,10+len],[x+2,10+len],[x+3,16]]);
  L(k,x,12,x,10+len);R('copper',x-5,10+len,11,2);R('deep',x-1,12+len,3,5);D('goldL',x,16+len);
 }
 R('woodL',7,50,54,1);
 return b;
}
const spec=[
 ['moon_deer_sign',44,36,'wall-overlay','tavern',deerSign],
 ['tavern_bar',112,44,'prop','tavern',bar],
 ['cask',30,38,'prop','tavern',barrel],
 ['bottle_rack',64,56,'prop','tavern',bottleRack],
 ['soup_pot',39,34,'prop-overlay','tavern',soupPot],
 ['soup_bowl',24,21,'prop-overlay','tavern',soupBowl],
 ['tavern_hearth',74,70,'prop','tavern',fireplace],
 ['hanging_utensils',46,34,'wall-overlay','tavern',utensils],
 ['stone_forge',88,74,'prop','smithy',forge],
 ['anvil',54,42,'prop','smithy',anvil],
 ['bellows',56,35,'prop','smithy',bellows],
 ['quench_tub',54,34,'prop','smithy',quench],
 ['ore_ingots',44,33,'prop','smithy',oreIngots],
 ['tool_rack',64,49,'wall-overlay','smithy',toolRack],
 ['forge_workbench',88,42,'prop','smithy',workbench],
 ['weapon_display',68,56,'prop','smithy',weaponDisplay],
];
export const SPECIALTY_ASSETS=Object.freeze(spec.map(([id,w,h,kind,group,fn])=>{
 const b=fn();let maxY=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(b.data[(y*w+x)*4+3])maxY=y;
 return Object.freeze({id,w,h,kind,group,anchor:Object.freeze([Math.floor(w/2),maxY+2])});
}));
export function specialtyAsset(id){const a=spec.find(a=>a[0]===id);if(!a)throw new RangeError('Unknown specialty artwork '+id);return a[5]();}
export function specialtyManifest(){
 return {schema:'pixel-isekai.town-specialty-art.v1',logicalTileSize:16,hdScale:3,scope:'standalone-art-only',
 sharedKit:{manifest:'../town-interiors/town-interior-art.json',group:'town_common',exactReuse:true},
 assets:SPECIALTY_ASSETS.map(({id,w,h,kind,group,anchor})=>({id,file:id+'.png',kind,group,logicalWidth:w,logicalHeight:h,anchor:{x:anchor[0],y:anchor[1]},ox:-anchor[0]||0,oy:-anchor[1]||0,collision:'not-defined'}))};
}
export function writeSpecialtyKit(dir){
 fs.mkdirSync(dir,{recursive:true});
 for(const a of SPECIALTY_ASSETS)writePng(path.join(dir,a.id+'.png'),scaleNearest(specialtyAsset(a.id),3));
 fs.writeFileSync(path.join(dir,'town-specialty-art.json'),JSON.stringify(specialtyManifest(),null,2)+'\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))writeSpecialtyKit(process.argv[2]??'public/assets/environments/town-specialties');
