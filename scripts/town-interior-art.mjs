// Original town interior materials. Independent art only, no map or game logic.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeBuf,C,px,rect,line,ellipse,scaleNearest,writePng,hash} from './pixel-buffer.mjs';
const palette=Object.freeze({
 ink:'292731',dark:'44383b',woodDeep:'5e4439',wood:'90674b',woodMid:'a67650',woodLight:'c09061',
 rim:'ddad76',grain:'76533f',floor:'9a7658',floorDark:'87664e',floorLight:'b28b65',seam:'795d49',
 stone:'aea397',stoneLight:'c3b9ac',stoneDark:'938980',mortar:'8b8078',
 plaster:'cab99b',plasterShade:'a99980',blueDeep:'20344e',blue:'345b88',blueLight:'567a9e',
 gold:'b58c4d',goldLight:'e2bd78',goldDark:'8a6b46',iron:'727887',steel:'a7b4bd',
 paper:'e2cfaa',paperShade:'b8a58a',script:'776b67',window:'b7a169',amber:'e2ae63',
 glassDark:'846c51',red:'9d655c',sage:'71876e',shadow:'252631'
});
export const TOWN_SCALE=3;
const colors=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));
function art(w,h){
 const b=makeBuf(w,h),R=(k,x,y,w,h)=>rect(b,x,y,w,h,colors[k]),
 L=(k,x,y,a,d)=>line(b,x,y,a,d,colors[k]),D=(k,x,y)=>px(b,x,y,colors[k]),
 E=(k,x,y,rx,ry)=>ellipse(b,x,y,rx,ry,colors[k]),
 A=(k,x,y,w,h,a=.38)=>rect(b,x,y,w,h,C(palette[k],a));
 function P(k,p){
  for(let y=Math.min(...p.map(a=>a[1]));y<=Math.max(...p.map(a=>a[1]));y++){
   const xs=[];for(let i=0;i<p.length;i++){const [a,c]=p[i],[d,f]=p[(i+1)%p.length];if((c>y)!==(f>y))xs.push(a+(d-a)*(y-c)/(f-c));}
   xs.sort((a,b)=>a-b);
   for(let i=0;i+1<xs.length;i+=2)for(let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++)D(k,x,y);
  }
  for(let i=0;i<p.length;i++)L(k,...p[i],...p[(i+1)%p.length]);
 }
 return {b,R,L,D,E,P,A};
}
function woodFloor(variant){
 const {b,R,L,D}=art(16,16);
 R('floor',0,0,16,16);
 // Identical boundaries and plank rows across the three tile variants.
 for(const y of [0,8,15])R('seam',0,y,16,1);
 for(const y of [1,9])R('floorLight',0,y,16,1);
 for(const y of [7,14])R('floorDark',0,y,16,1);
 for(let y=2;y<14;y++)for(let x=1;x<15;x++){
   if(y===7||y===8||y===9)continue;
   const r=hash(x*11,y*7+variant*41);if(r>.98)D('floorLight',x,y);else if(r<.02)D('floorDark',x,y);
 }
 const a=variant===0?4:variant===1?10:7;
 L('floorDark',a,2,a,6);L('floorLight',a+1,2,a+1,6);
 L('floorDark',13-a,10,13-a,13);
 L('floorLight',2,4,4,4);L('floorDark',8,12,12,12);
 if(variant===2){D('grain',5,5);D('grain',6,5);D('woodLight',6,6);}
 return b;
}
function stoneFloor(variant){
 const {b,R,L,D}=art(16,16);R('mortar',0,0,16,16);R('stone',1,1,14,14);
 R('stoneLight',2,2,12,1);R('stoneLight',2,3,1,10);R('stoneDark',2,13,12,1);R('stoneDark',13,4,1,9);
 if(variant){L('stoneDark',4,5,7,8);L('stoneDark',7,8,9,8);L('stoneLight',8,9,10,9);}
 else{D('stoneLight',6,7);D('stoneDark',11,11);}
 return b;
}
function wallTile(){
 const {b,R,L,D}=art(16,32);
 R('woodDeep',0,0,16,32);R('plaster',0,4,16,20);R('plasterShade',0,20,16,2);R('wood',0,1,16,3);
 R('rim',0,1,16,1);R('woodDeep',0,4,16,1);
 R('woodDeep',0,23,16,3);R('wood',0,26,16,4);R('woodLight',0,26,16,1);R('ink',0,30,16,2);
 // Old plaster repairs, only interior of tile.
 L('plasterShade',3,9,6,9);L('plasterShade',8,15,12,15);D('stoneLight',5,13);
 return b;
}
function timberPost(){
 const {b,R,L}=art(14,35);R('ink',2,2,10,31);R('woodDeep',3,3,8,29);
 R('wood',4,3,5,29);R('woodLight',4,4,1,26);R('woodDeep',8,4,2,26);
 for(const y of [4,27]){R('woodDeep',2,y,10,5);R('woodLight',3,y,8,1);R('iron',11,y+2,1,2);}
 L('grain',6,12,6,22);
 return b;
}
function warmWindow(){
 const {b,R,L,P,D}=art(36,34);
 P('ink',[[2,30],[2,9],[8,3],[27,3],[33,9],[33,30]]);
 P('woodDeep',[[3,29],[3,9],[9,4],[26,4],[32,9],[32,29]]);
 P('woodLight',[[5,28],[5,10],[10,6],[25,6],[30,10],[30,28]]);
 R('glassDark',8,10,20,17);R('window',9,11,18,15);
 P('amber',[[10,12],[16,12],[16,18],[10,18]]);P('amber',[[20,20],[26,20],[26,25],[20,25]]);
 R('woodDeep',17,9,3,19);R('wood',18,9,1,18);R('woodDeep',7,18,22,2);
 R('rim',5,28,26,2);R('ink',3,30,30,2);
 L('woodLight',7,9,11,5);D('rim',10,12);
 return b;
}
function archTrim(){
 const {b,P,L,R}=art(48,42);
 // Transparent opening; never establishes a real passage or collision.
 P('ink',[[2,39],[2,14],[7,7],[16,2],[31,2],[40,7],[45,14],[45,39],[38,39],[38,16],[34,11],[29,9],[18,9],[13,11],[9,16],[9,39]]);
 P('woodDeep',[[3,38],[3,14],[8,8],[16,3],[31,3],[39,8],[44,14],[44,38],[39,38],[39,15],[35,10],[30,8],[17,8],[12,10],[8,15],[8,38]]);
 L('woodLight',4,15,9,9);L('rim',9,9,17,4);L('rim',17,4,30,4);L('woodLight',31,4,38,8);
 R('wood',4,16,3,22);R('wood',40,16,3,22);R('iron',4,25,3,2);R('iron',40,25,3,2);
 R('woodDeep',2,37,7,3);R('woodDeep',39,37,7,3);
 return b;
}
function longTable(){
 const {b,R,L,P,A}=art(66,36);
 A('shadow',5,27,56,6);
 R('ink',10,16,5,16);R('woodDeep',11,16,3,15);R('woodLight',11,17,1,12);
 R('ink',51,16,5,16);R('woodDeep',52,16,3,15);R('woodLight',52,17,1,12);
 R('woodDeep',14,25,37,3);R('woodLight',14,25,37,1);
 P('ink',[[2,8],[11,2],[55,2],[63,8],[63,19],[2,19]]);
 P('wood',[[3,8],[11,3],[54,3],[62,8],[62,17],[3,17]]);
 R('woodDeep',3,16,59,2);L('rim',11,3,54,3);L('woodLight',4,8,61,8);
 L('grain',6,12,60,12);L('woodLight',7,13,59,13);L('grain',14,5,38,5);
 return b;
}
function bench(){
 const {b,R,L,P,A}=art(52,22);
 A('shadow',5,16,42,4);
 R('ink',6,9,5,10);R('woodDeep',7,9,3,9);R('wood',8,11,1,6);
 R('ink',41,9,5,10);R('woodDeep',42,9,3,9);R('wood',43,11,1,6);
 P('ink',[[2,6],[8,2],[45,2],[49,6],[49,11],[2,11]]);
 P('wood',[[3,6],[8,3],[44,3],[48,6],[48,9],[3,9]]);
 L('rim',8,3,44,3);L('woodLight',4,6,47,6);R('woodDeep',3,10,45,1);
 return b;
}
function stool(){
 const {b,R,L,P,A}=art(24,24);
 A('shadow',4,19,16,3);L('ink',7,10,4,21);L('wood',7,10,5,20);L('ink',16,10,19,21);L('wood',16,10,18,20);
 R('woodDeep',7,15,10,2);P('ink',[[3,7],[7,3],[16,3],[21,7],[19,12],[4,12]]);
 P('wood',[[4,7],[8,4],[16,4],[20,7],[18,10],[5,10]]);
 L('rim',8,4,16,4);R('woodDeep',5,10,13,1);
 return b;
}
function cabinet(){
 const {b,R,L,P,D,A}=art(44,48);
 A('shadow',5,41,34,5);R('ink',3,5,38,37);
 P('woodDeep',[[3,5],[8,2],[36,2],[40,5],[40,8],[3,8]]);
 R('wood',5,7,34,33);R('woodLight',5,7,34,2);R('woodDeep',5,9,2,30);R('woodDeep',37,9,2,30);
 for(const y of [10,21]){R('dark',8,y,28,10);R('woodDeep',8,y+9,28,2);R('rim',9,y+9,26,1);}
 for(const [x,y,w,h,k] of [[10,11,5,8,'blue'],[16,12,5,7,'red'],[22,10,6,9,'sage'],[30,13,4,6,'paperShade'],[11,24,10,5,'paper'],[24,23,8,6,'blue']]){
  R('woodDeep',x,y,w,h);R(k,x+1,y,w-1,h-1);D('rim',x+1,y+1);
 }
 R('woodDeep',9,33,26,6);R('woodLight',10,34,24,4);R('woodDeep',22,34,1,4);
 D('goldDark',19,36);D('goldDark',25,36);R('woodDeep',6,40,32,2);
 R('ink',6,41,4,4);R('ink',34,41,4,4);
 return b;
}
function crate(){
 const {b,R,L,P,A}=art(32,28);
 A('shadow',4,22,24,4);P('ink',[[2,7],[8,2],[24,2],[29,7],[29,23],[2,23]]);
 P('wood',[[3,7],[8,3],[23,3],[28,7],[28,21],[3,21]]);
 R('woodDeep',3,8,25,2);R('woodMid',4,10,23,10);
 L('grain',5,13,26,13);L('grain',5,17,26,17);
 R('woodDeep',4,9,3,12);R('woodDeep',24,9,3,12);L('woodLight',8,3,23,3);L('woodLight',5,9,5,20);
 L('woodDeep',7,11,23,19);L('woodLight',7,10,23,18);R('iron',5,11,1,1);R('iron',26,11,1,1);
 return b;
}
function rug(){
 const {b,R,L,P}=art(48,112);
 P('blueDeep',[[3,2],[44,2],[45,108],[2,108]]);R('blue',4,3,40,105);
 R('goldDark',4,4,40,2);R('goldDark',4,105,40,2);R('goldDark',4,4,2,102);R('goldDark',42,4,2,102);
 R('blueDeep',8,8,32,94);R('blue',9,9,30,92);
 for(let y=12;y<99;y+=8){L('blueLight',10,y,13,y);L('blueLight',34,y,37,y);}
 for(let x=5;x<44;x+=4){R('gold',x,2,2,1);R('gold',x,108,2,2);}
 // Long woven runner, never an interaction symbol or a blocking strip.
 return b;
}
function shieldAt(P,R,L,cx,cy,simple=false){
 P('goldDark',[[cx-12,cy-10],[cx-5,cy-11],[cx,cy-13],[cx+5,cy-11],[cx+12,cy-10],[cx+11,cy+2],[cx+7,cy+10],[cx,cy+15],[cx-7,cy+10],[cx-11,cy+2]]);
 P('gold',[[cx-11,cy-9],[cx-5,cy-10],[cx,cy-12],[cx+5,cy-10],[cx+11,cy-9],[cx+10,cy+2],[cx+6,cy+9],[cx,cy+13],[cx-6,cy+9],[cx-10,cy+2]]);
 P('blue',[[cx-8,cy-7],[cx,cy-9],[cx+8,cy-7],[cx+7,cy+3],[cx+4,cy+7],[cx,cy+10],[cx-4,cy+7],[cx-7,cy+3]]);
 L('goldLight',cx-10,cy-9,cx-4,cy-10);L('blueLight',cx-7,cy-6,cx-2,cy-7);
 if(!simple){R('steel',cx-1,cy-6,3,11);R('iron',cx,cy-6,1,11);R('goldLight',cx-4,cy-1,9,2);R('woodDeep',cx-1,cy+4,3,4);R('steel',cx-1,cy+7,3,1);}
}
function crest(){
 const {b,R,L,P}=art(30,34);shieldAt(P,R,L,15,15);return b;
}
function banner(){
 const {b,R,L,P,D}=art(36,49);
 R('woodDeep',3,2,30,3);R('gold',3,2,30,1);
 P('ink',[[5,5],[30,5],[30,36],[18,46],[5,36]]);
 P('blueDeep',[[6,6],[29,6],[29,35],[18,44],[6,35]]);
 P('blue',[[8,7],[27,7],[27,34],[18,42],[8,34]]);
 L('gold',7,6,7,35);L('gold',28,6,28,35);L('gold',7,35,18,43);L('gold',28,35,18,43);
 // Morning-star flag matches the original blue-roof exterior's small pennants.
 P('goldLight',[[18,11],[20,18],[26,18],[21,23],[23,30],[18,26],[13,30],[15,23],[10,18],[16,18]]);
 D('rim',18,18);
 return b;
}
function questBoard(){
 const {b,R,L,P,D,A}=art(50,52);
 A('shadow',5,45,40,5);R('ink',5,8,5,41);R('woodDeep',6,9,3,39);
 R('ink',40,8,5,41);R('woodDeep',41,9,3,39);
 R('ink',3,3,44,39);R('wood',4,4,42,37);R('rim',4,4,42,2);R('woodDeep',6,7,38,31);
 R('wood',8,8,34,28);L('grain',9,18,41,18);L('grain',9,28,41,28);
 for(const [x,y,w,h] of [[11,10,12,11],[26,10,13,10],[14,24,10,10],[28,23,12,10]]){
  P('paperShade',[[x,y],[x+w-1,y],[x+w-2,y+h-1],[x+1,y+h-1]]);
  R('paperShade',x+1,y+1,w-3,h-3);D('iron',x+Math.floor(w/2),y+1);
  for(let i=0;i<3;i++)L('script',x+3,y+3+i*2,x+w-4-i%2,y+3+i*2);
 }
 R('woodDeep',3,39,44,2);R('woodLight',5,39,40,1);
 return b;
}
function counter(){
 const {b,R,L,P,A,D}=art(86,42);
 A('shadow',4,33,78,6);
 P('ink',[[2,10],[12,3],[73,3],[83,10],[83,35],[2,35]]);
 P('woodDeep',[[3,10],[12,4],[73,4],[82,10],[82,33],[3,33]]);
 R('wood',5,15,76,16);R('woodDeep',5,15,76,2);R('woodDeep',5,30,76,2);
 for(const x of [9,31,53,75]){R('woodDeep',x,17,2,13);R('woodLight',x+2,17,1,13);}
 for(const x of [13,35,57]){
  R('woodMid',x,19,17,9);R('woodLight',x,19,17,1);R('grain',x,27,17,1);
 }
 P('wood',[[3,10],[12,4],[73,4],[82,10],[82,14],[3,14]]);L('rim',12,4,73,4);L('woodLight',4,10,81,10);
 R('woodDeep',4,13,78,2);R('woodLight',5,13,76,1);
 // Small blue-gold guild panel centered on the counter face.
 R('blueDeep',35,20,16,8);R('gold',35,20,16,1);R('gold',35,27,16,1);
 P('goldLight',[[43,21],[45,23],[43,26],[41,23]]);
 R('woodDeep',3,32,80,2);D('rim',7,32);D('rim',78,32);
 return b;
}
function ledger(){
 const {b,R,L,P,D}=art(28,18);
 P('woodDeep',[[2,7],[12,3],[14,4],[23,3],[25,13],[14,15],[12,14],[3,15]]);
 P('paperShade',[[3,7],[12,4],[14,6],[22,4],[24,12],[14,14],[12,13],[4,14]]);
 P('paper',[[4,7],[11,5],[13,7],[13,13],[11,12],[5,13]]);
 P('paper',[[15,7],[21,5],[23,12],[15,13]]);
 L('script',6,8,10,7);L('script',6,10,10,9);L('script',16,8,20,7);L('script',17,10,20,9);
 L('woodDeep',14,6,14,13);L('wood',22,13,25,7);D('gold',24,7);
 return b;
}
function sconce(){
 const {b,R,L,P,E}=art(18,28);
 P('ink',[[4,5],[9,2],[14,5],[14,18],[9,24],[4,18]]);
 R('iron',7,5,4,14);R('steel',7,5,1,14);
 R('woodDeep',5,17,8,3);R('gold',5,17,8,1);R('woodDeep',8,10,2,8);
 // A small opaque warm flame; the game owner decides whether to add light.
 P('amber',[[9,4],[11,8],[12,11],[10,15],[7,15],[6,12],[8,9]]);
 P('goldLight',[[9,8],[10,11],[9,14],[8,12]]);
 return b;
}
function noticePapers(){
 const {b,P,L,D}=art(28,18);
 P('paperShade',[[2,8],[14,3],[17,11],[7,15]]);
 P('paper',[[3,8],[13,4],[16,11],[7,14]]);
 P('paperShade',[[13,7],[23,6],[25,13],[15,15]]);
 P('paper',[[14,8],[22,7],[24,12],[15,14]]);
 L('script',6,8,12,6);L('script',17,10,22,9);D('red',22,12);
 return b;
}
function mugSet(){
 const {b,R,L,E,D}=art(28,18);
 for(const [x,y] of [[3,5],[15,7]]){
  E('woodDeep',x+4,y+7,5,2);
  R('ink',x,y+2,8,6);R('woodMid',x+1,y+3,6,4);
  E('woodLight',x+4,y+2,4,2);E('woodDeep',x+4,y+2,3,1);
  R('woodDeep',x+8,y+4,3,3);R('woodLight',x+9,y+4,1,1);
  L('rim',x+1,y+4,x+1,y+6);D('paperShade',x+3,y+1);
 }
 return b;
}
function cloakRack(){
 const {b,R,L,P,D}=art(38,35);
 R('ink',2,3,34,5);R('wood',3,4,32,3);R('rim',3,4,32,1);
 for(const x of [8,20,30]){R('iron',x,7,2,4);D('steel',x+1,9);}
 P('ink',[[6,11],[12,10],[17,17],[16,29],[7,30],[3,23]]);
 P('blueDeep',[[7,12],[12,11],[16,18],[15,28],[8,29],[4,23]]);
 P('blue',[[7,13],[11,12],[13,20],[12,27],[8,28],[5,22]]);
 L('blueLight',8,13,9,24);
 P('ink',[[19,12],[25,11],[28,16],[31,30],[19,31],[17,24]]);
 P('sage',[[20,13],[24,12],[27,17],[29,29],[20,30],[18,24]]);
 L('woodLight',21,15,23,25);L('woodDeep',26,20,27,27);
 return b;
}
const spec=Object.freeze([
 ['wood_floor',16,16,'tile','town_common',[0,0],()=>woodFloor(0)],
 ['wood_floor_worn',16,16,'tile','town_common',[0,0],()=>woodFloor(1)],
 ['wood_floor_knot',16,16,'tile','town_common',[0,0],()=>woodFloor(2)],
 ['stone_floor',16,16,'tile','town_common',[0,0],()=>stoneFloor(0)],
 ['stone_floor_crack',16,16,'tile','town_common',[0,0],()=>stoneFloor(1)],
 ['timber_wall',16,32,'wall-tile','town_common',[0,32],wallTile],
 ['timber_post',14,35,'wall-overlay','town_common',[7,33],timberPost],
 ['warm_window',36,34,'wall-overlay','town_common',[18,32],warmWindow],
 ['arch_trim',48,42,'wall-overlay','town_common',[24,40],archTrim],
 ['long_table',66,36,'prop','town_common',[33,34],longTable],
 ['bench',52,22,'prop','town_common',[26,20],bench],
 ['stool',24,24,'prop','town_common',[12,22],stool],
 ['book_cabinet',44,48,'prop','town_common',[22,46],cabinet],
 ['wood_crate',32,28,'prop','town_common',[16,26],crate],
 ['wall_sconce',18,28,'wall-overlay','town_common',[9,25],sconce],
 ['notice_papers',28,18,'floor-decal','town_common',[14,16],noticePapers],
 ['mug_set',28,18,'prop-overlay','town_common',[14,17],mugSet],
 ['cloak_rack',38,35,'wall-overlay','town_common',[19,33],cloakRack],
 ['blue_rug',48,112,'floor-decal','guild',[24,110],rug],
 ['guild_crest',30,34,'wall-overlay','guild',[15,31],crest],
 ['guild_banner',36,49,'wall-overlay','guild',[18,47],banner],
 ['quest_board',50,52,'prop','guild',[25,50],questBoard],
 ['reception_counter',86,42,'prop','guild',[43,40],counter],
 ['ledger',28,18,'prop-overlay','guild',[14,16],ledger],
]);
export const TOWN_ASSETS=Object.freeze(spec.map(([id,w,h,kind,group,anchor])=>Object.freeze({id,w,h,kind,group,anchor:Object.freeze(anchor)})));
export function townAsset(id){
 const item=spec.find(v=>v[0]===id);if(!item)throw new RangeError('Unknown interior artwork '+id);return item[6]();
}
export function townManifest(){
 return {schema:'pixel-isekai.town-interior-art.v1',logicalTileSize:16,hdScale:TOWN_SCALE,scope:'standalone-art-only',
 assets:TOWN_ASSETS.map(({id,w,h,kind,group,anchor})=>({id,file:id+'.png',kind,group,logicalWidth:w,logicalHeight:h,
 anchor:{x:anchor[0],y:anchor[1]},ox:-anchor[0]||0,oy:-anchor[1]||0,collision:'not-defined'}))};
}
export function writeTownKit(dir){
 fs.mkdirSync(dir,{recursive:true});
 for(const {id} of TOWN_ASSETS)writePng(path.join(dir,id+'.png'),scaleNearest(townAsset(id),TOWN_SCALE));
 fs.writeFileSync(path.join(dir,'town-interior-art.json'),JSON.stringify(townManifest(),null,2)+'\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2]??'public/assets/environments/town-interiors';writeTownKit(dir);
 console.log('Wrote',TOWN_ASSETS.length,'independent assets to',dir);
}
