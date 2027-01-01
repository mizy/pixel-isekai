import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createInteriorRoom,interiorTargetAt,INTERIOR_ART_LAYOUTS}=await load('src/world/index.ts');
const {paintInteriorFocus}=await load('src/world/interiors/interior-focus.ts');
// Captured at original 6062b37 before extraction, every integer foot point
// including the one-pixel exterior, actual target plus radius-5 collision.
const original={
 'moon-deer-tavern':[70713,'81e882a30ad57613bacf08b7571aace6f4ef04d1326c316fc0246c7d2021476d'],
 'morningstar-guild':hallGrid(),
 'morningstar-smithy':[83657,'bb5f18219fc3c03d342b2d7de8ce2aabe83f25c35e6aec402a96e902cc950aa4'],
 'star-tower':[83657,'5eb1d4f9e1600b96a758a0e90d675666803a582e7def45e662e444eddec47fbf'],
};
// The extended hall has an independent floor and furniture specification.
function hallGrid(){
 const sizes={guild_map_basket:[22,13],guild_floor_lantern:[11,8],bench:[43,14],round_table:[39,22],
   chair_front:[17,13],guild_reception_counter:[66.56,16],guild_scroll_archive:[40,16],guild_strategy_table:[62,27],
   guild_training_display:[34,16],guild_dispatch_chest:[27,17]};
 const obstacles=[[193,205,133,142]];
 for(const {id,at:[x,y]} of INTERIOR_ART_LAYOUTS['morningstar-guild'].props){
   const [width,h]=sizes[id];obstacles.push([x-width/2,x+width/2,y-h,y]);
 }
 const solids=new Uint8Array(608*352);
 for(let y=80;y<336;y++)for(let x=21;x<587;x++)if(!obstacles.some(([l,r,t,b])=>x>=l&&x<=r&&y>=t&&y<=b))solids[y*608+x]=1;
 const hash=createHash('sha256');
 for(let y=-1;y<=353;y++)for(let x=-1;x<=609;x++){
   const target=Math.abs(x-184)<=24&&y>=322?'exit':y>=167&&Math.hypot(x-198,y-180)<=27?'mira':
     Math.hypot(x-62,y-114)<=22?'board':'-';
   const i=y*608+x;
   const clear=[-5,5,-3040,3040,-3045,-3035,3035,3045].every(d=>solids[i+d]);
   hash.update(target+','+(clear?'0':'1')+';');
 }
 return [611*355,hash.digest('hex')];
}
test('201: exact target and foot-collision grids for all four interiors including the extended guild',()=>{
 for(const id of Object.keys(original)){
  const room=createInteriorRoom(id),h=createHash('sha256');let count=0;
  for(let y=-1;y<=room.height+1;y++)for(let x=-1;x<=room.width+1;x++){
   const p={x,y},target=room.target(p);assert.equal(interiorTargetAt(id,p),target);
   h.update((target??'-')+','+(room.circleBlocked(x,y,5)?'1':'0')+';');count++;
  }
  assert.deepEqual([count,h.digest('hex')],original[id]);
 }
});
test('201: exact noninteger radius and front/back boundaries, priority and empty space',()=>{
 for(const [id,l] of Object.entries(INTERIOR_ART_LAYOUTS)){
  const [x,y]=l.door.at,r=l.door.width/2;
  assert.equal(interiorTargetAt(id,{x:x+r,y:y-14}),'exit');
  assert.notEqual(interiorTargetAt(id,{x:x+r+.01,y:y-14}),'exit');
  assert.notEqual(interiorTargetAt(id,{x,y:y-14.01}),'exit');
  assert.equal(interiorTargetAt(id,{x:0,y:0}),null);
  const [sx,sy]=l.service,limit=id==='moon-deer-tavern'||id==='morningstar-guild'?27:24;
  assert.ok(interiorTargetAt(id,{x:sx+limit,y:sy}));
  assert.equal(interiorTargetAt(id,{x:sx+limit+.01,y:sy}),null);
  assert.equal(interiorTargetAt(id,{x:sx,y:sy-13.01}),null);
 }
 const r=createInteriorRoom('moon-deer-tavern');
 assert.equal(r.target({x:92,y:182}),'pip');assert.equal(r.target({x:211,y:180}),'rosa');
 assert.equal(createInteriorRoom('morningstar-guild').target({x:62,y:114}),'board');
 assert.equal(createInteriorRoom('morningstar-smithy').target({x:71,y:166}),'anvil');
});
const marks=['bar_counter','tavern_serving_tray','guild_v2_desk_bell','guild_v2_notice_board','smithy_v2_hearth','tower_v2_open_tome','door_threshold','tower_v2_bookshelf','tavern_soup_bowl'];
const frames=(focus,t)=>{const a=[];const texture={img:{id:'actual-steam'},logicalWidth:12,logicalHeight:24,anchor:{x:6,y:22}},source={img:{id:'actual-paper'},logicalWidth:54,logicalHeight:51,anchor:{x:27,y:49}};const c={fillStyle:'',globalAlpha:1,save(){},restore(){},fillRect(...r){a.push({art:this.art,color:this.fillStyle,alpha:this.globalAlpha,r});},drawImage(im,...r){a.push({art:this.art,texture:im.id,alpha:this.globalAlpha,r});}};for(const art of marks){c.art=art;paintInteriorFocus(c,focus,art,100,100,1,t,source,texture);}return a;};
test('202–206: one immutable current focus, all other material marks inert; paper and serving steam genuinely change',()=>{
 const expected={rosa:['bar_counter','tavern_serving_tray'],mira:['guild_v2_desk_bell'],board:['guild_v2_notice_board'],anvil:['smithy_v2_hearth'],luna:['tower_v2_open_tome'],exit:['door_threshold'],pip:[],geln:[]};
 for(const [k,v] of Object.entries(expected))assert.deepEqual([...new Set(frames(k,.7).map(a=>a.art))],v);
 assert.deepEqual(frames(null,1),[]);assert.deepEqual(frames(undefined,1),[]);
 assert.notDeepEqual(frames('board',0),frames('board',.9));
 assert.notDeepEqual(frames('rosa',0),frames('rosa',.7));
 for(const target of ['mira','board','exit','anvil','luna'])assert.ok(frames(target,.5).some(a=>a.color==='#ffe2a0'));
});
