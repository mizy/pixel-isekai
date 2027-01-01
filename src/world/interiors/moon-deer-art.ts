// Static scene art only. No session state, passage/interaction, NPC or save logic.
import source from './moon-deer-layout.json';
import guildSource from './morningstar-guild-layout.json';
import smithySource from './morningstar-smithy-layout.json';
import towerSource from './star-tower-layout.json';
import type { InteriorId } from '../../data';
import type { InteriorTarget } from './interior-target-types';
import { paintInteriorFocus, interiorFocusMaterial } from './interior-focus';
import { paintSteamTexture, paintInteriorMaterialTexture } from './interior-texture-effects';
import { interiorBase } from './interior-bases';
import { interiorOcclusionWindow, type ArtPoint, type ArtRect, interiorPlayerHead } from './interior-visibility';
export type InteriorArtImage = Readonly<{ img: CanvasImageSource; logicalWidth: number; logicalHeight: number; artWidth: number; artHeight: number; pad:number; anchor: Readonly<{x:number;y:number}> }>;
export type InteriorArtImages = Readonly<Record<string, InteriorArtImage>>;
export type InteriorArtActor = Readonly<{ x:number; y:number; paint(ctx:CanvasRenderingContext2D):void }>;
type Point = readonly [number,number];
type Rect = readonly [number,number,number,number];
type Placement = Readonly<{id:string;art?:string;at:Point;scale?:number;top?:readonly Placement[]}>;
// A visual variant never changes a physical prop ID or owner footprint.
const visualId=(p:Placement)=>p.art??p.id;
type InteriorArtMotion=Readonly<{time:number;receptionNear:boolean;focus?:InteriorTarget|null;player?:ArtPoint;animate?:boolean}>;
export type InteriorArtLayout = Readonly<{
 id:InteriorId;scope:string;logicalTileSize:number;hdScale:number;canvasSize:Point;previewOffset:Point;floor:Rect;door:Readonly<{at:Point;width:number}>;entry:Point;service:Point;actors:Readonly<Record<string,Point>>;
 walls:readonly (readonly [string,number])[];floorMaterial:string;kitchen?:Readonly<{material:string;rect:Rect}>;rugs:readonly Readonly<{rect:Rect;color:string;art?:string}>[];wallHangs:readonly Placement[];props:readonly Placement[];lights:readonly Readonly<{at:Point;radius:number;color:string}>[];staticArchitecture:readonly string[];effectAssets?:readonly string[];
}>;
export type MoonDeerArtLayout = InteriorArtLayout & Readonly<{id:'moon-deer-tavern';actors:Readonly<Record<'rosa'|'pip',Point>>;kitchen:NonNullable<InteriorArtLayout['kitchen']>;exterior:Readonly<{building:readonly number[];entry:Point;rosa:Point;pip:Point;note:string}>;designNotes:readonly string[]}>;
export type GuildArtLayout = InteriorArtLayout & Readonly<{id:'morningstar-guild';actors:Readonly<Record<'mira',Point>>;quest:Point}>;
export type SmithyArtLayout = InteriorArtLayout & Readonly<{id:'morningstar-smithy';actors:Readonly<Record<'geln',Point>>;forge:Point}>;
export type TowerArtLayout = InteriorArtLayout & Readonly<{id:'star-tower';actors:Readonly<Record<'luna',Point>>}>;
function freeze<T>(value:T):T {
 if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const child of Object.values(value))freeze(child);
  Object.freeze(value);
 }
 return value;
}
/** Coordinate contract: visual canvas has positive north-wall headroom; proposed
 * entry/service are foot anchors, the core owner alone decides collision/warp. */
export const MOON_DEER_ART_LAYOUT=freeze(source as unknown as MoonDeerArtLayout);
export const MOON_DEER_ART_PATH='assets/ai/interiors/moon-deer/';
export const MORNINGSTAR_GUILD_ART_LAYOUT=freeze(guildSource as unknown as GuildArtLayout);
export const MORNINGSTAR_GUILD_ART_PATH='assets/ai/interiors/morningstar-guild/';
export const MORNINGSTAR_SMITHY_ART_LAYOUT=freeze(smithySource as unknown as SmithyArtLayout);
export const MORNINGSTAR_SMITHY_ART_PATH='assets/ai/interiors/morningstar-smithy/';
export const STAR_TOWER_ART_LAYOUT=freeze(towerSource as unknown as TowerArtLayout);
export const STAR_TOWER_ART_PATH='assets/ai/interiors/star-tower/';
export function interiorArtIds(layout:InteriorArtLayout){return Object.freeze([...new Set([layout.floorMaterial,...(layout.kitchen?[layout.kitchen.material]:[]),...layout.walls.map(([id])=>id),...layout.staticArchitecture,...(layout.effectAssets??[]),...layout.wallHangs.map(visualId),...layout.props.flatMap(p=>[visualId(p),...(p.top??[]).map(visualId)])])].sort())}
export const MOON_DEER_ART_IDS=interiorArtIds(MOON_DEER_ART_LAYOUT);
export const MORNINGSTAR_GUILD_ART_IDS=interiorArtIds(MORNINGSTAR_GUILD_ART_LAYOUT);
export const MORNINGSTAR_SMITHY_ART_IDS=interiorArtIds(MORNINGSTAR_SMITHY_ART_LAYOUT);
export const STAR_TOWER_ART_IDS=interiorArtIds(STAR_TOWER_ART_LAYOUT);
const idsByRoom=Object.freeze({'moon-deer-tavern':MOON_DEER_ART_IDS,'morningstar-guild':MORNINGSTAR_GUILD_ART_IDS,'morningstar-smithy':MORNINGSTAR_SMITHY_ART_IDS,'star-tower':STAR_TOWER_ART_IDS});
export const INTERIOR_ART_LAYOUTS=Object.freeze({'moon-deer-tavern':MOON_DEER_ART_LAYOUT,'morningstar-guild':MORNINGSTAR_GUILD_ART_LAYOUT,'morningstar-smithy':MORNINGSTAR_SMITHY_ART_LAYOUT,'star-tower':STAR_TOWER_ART_LAYOUT});
export const MORNINGSTAR_GUILD_OPTIONAL_ART_IDS=Object.freeze([...new Set(MORNINGSTAR_GUILD_ART_LAYOUT.rugs.flatMap(g=>g.art?[g.art]:[]))]);
export const MOON_DEER_OPTIONAL_ART_IDS=Object.freeze(MOON_DEER_ART_LAYOUT.rugs.flatMap(g=>g.art?[g.art]:[]));
export const STAR_TOWER_OPTIONAL_ART_IDS=Object.freeze(STAR_TOWER_ART_LAYOUT.rugs.flatMap(g=>g.art?[g.art]:[]));
export const INTERIOR_ART_SOURCES=freeze({'moon-deer-tavern':{ids:MOON_DEER_ART_IDS,path:MOON_DEER_ART_PATH,optionalIds:MOON_DEER_OPTIONAL_ART_IDS},'morningstar-guild':{ids:MORNINGSTAR_GUILD_ART_IDS,path:MORNINGSTAR_GUILD_ART_PATH,optionalIds:MORNINGSTAR_GUILD_OPTIONAL_ART_IDS},'morningstar-smithy':{ids:MORNINGSTAR_SMITHY_ART_IDS,path:MORNINGSTAR_SMITHY_ART_PATH},'star-tower':{ids:STAR_TOWER_ART_IDS,path:STAR_TOWER_ART_PATH,optionalIds:STAR_TOWER_OPTIONAL_ART_IDS}});

/** Bounds of the same source material used by the actual focus renderer. */
export function interiorFocusBounds(layout:InteriorArtLayout,focus:InteriorTarget|null):readonly ArtRect[]{
 if(!focus)return [];
 if(focus==='pip'||focus==='geln'){const p=layout.actors[focus];return p?[interiorPlayerHead({x:p[0],y:p[1]})]:[];}
 if(focus==='exit'){const [x,y]=layout.door.at;return [{x:x-12,y:y-2,w:24,h:7}];}
 return [...layout.wallHangs,...layout.props.flatMap(p=>[p,...(p.top??[])])].flatMap(p=>interiorFocusMaterial(focus,visualId(p))?[{x:p.at[0]-14,y:p.at[1]-17,w:28,h:15}]:[]);
}

function asset(images:InteriorArtImages,id:string):InteriorArtImage {
 const a=images[id];if(!a)throw Error('Missing interior art: '+id);return a;
}
function rect(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string){c.fillStyle=color;c.fillRect(x,y,w,h);}
function oval(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function put(c:CanvasRenderingContext2D,images:InteriorArtImages,id:string,x:number,y:number,s=1){const a=asset(images,id);c.drawImage(a.img,x-a.anchor.x*s,y-a.anchor.y*s,a.logicalWidth*s,a.logicalHeight*s);}
function tile(c:CanvasRenderingContext2D,images:InteriorArtImages,id:string,[x,y,w,h]:Rect){const a=asset(images,id);c.save();c.beginPath();c.rect(x,y,w,h);c.clip();for(let yy=y;yy<y+h;yy+=a.logicalHeight)for(let xx=x;xx<x+w;xx+=a.logicalWidth)c.drawImage(a.img,xx,yy,a.logicalWidth,a.logicalHeight);c.restore();}
function rug(c:CanvasRenderingContext2D,[x,y,w,h]:Rect,co:string){rect(c,x+1,y+2,w,h,'#704c3a66');rect(c,x,y,w,h,co);rect(c,x+2,y+2,w-4,h-4,'#ddbc77');rect(c,x+5,y+5,w-10,h-10,co);for(let xx=x+14;xx<x+w-8;xx+=17){rect(c,xx,y+h/2-1,7,3,'#e5c47e');rect(c,xx+2,y+h/2-3,3,7,'#e5c47e');}}
/** The optional texture is visual only, with the original identical rectangle
 * and independent legacy fallback. No new obstacle, floor, target or state. */
function paintRug(c:CanvasRenderingContext2D,images:InteriorArtImages,g:InteriorArtLayout['rugs'][number]){
 const [x,y,w,h]=g.rect,a=g.art?images[g.art]:undefined;
 if(!a||a.logicalWidth!==w||a.logicalHeight!==h||a.artWidth!==w||a.artHeight!==h||a.pad!==0||a.anchor.x!==0||a.anchor.y!==0){rug(c,g.rect,g.color);return;}
 rect(c,x+1,y+2,w,h,'#704c3a66');c.drawImage(a.img,x,y,w,h);
}
/** Paint room base, cabinetry on the north wall and low background details. */
function paintInteriorBase(c:CanvasRenderingContext2D,images:InteriorArtImages,layout:InteriorArtLayout,motion?:InteriorArtMotion,facade?:HTMLImageElement|null):void{
 const [west,north,w,h]=layout.floor,east=west+w,south=north+h;tile(c,images,layout.floorMaterial,layout.floor);
 let x=west;for(const [id,width] of layout.walls){if(id==='wall_window'){
  const rose=layout.id==='star-tower'&&facade&&facade.naturalWidth>=226&&facade.naturalHeight>=601;
  if(rose){
   // The round stained-glass rose is the same existing exterior atlas,
   // cropped and inset in the existing north-wall bay. Keep wall and exit
   // geometry: no new window, asset, lighting volume or network request.
   put(c,images,'wall_north_panel',x+width/2,north);
   const cx=x+width/2,cy=north-33,r=22;
   oval(c,cx,cy,r+1,r+1,'#5c3f46');
   c.save();c.beginPath();c.ellipse(cx,cy,r,r,0,0,Math.PI*2);c.clip();
   c.drawImage(facade,168,544,58,57,cx-r,cy-r,r*2,r*2);c.restore();
  }else{const a=asset(images,id);c.drawImage(a.img,a.pad*3,a.pad*3,a.artWidth*3,a.artHeight*3,x,north-64,width,64);}
 }else put(c,images,id,x+width/2,north);x+=width;}
 for(let y=north;y<=south-16;y+=16){put(c,images,'wall_west_run',west+1,y+16);put(c,images,'wall_east_run',east-1,y+16);}
 put(c,images,'wall_west_end',west+1,north+23);put(c,images,'wall_east_end',east-1,north+23);put(c,images,'column',west+1,south-3,.64);put(c,images,'column',east-1,south-3,.64);
 rect(c,west+7,north,w-14,3,'#532d252f');if(layout.kitchen)tile(c,images,layout.kitchen.material,layout.kitchen.rect);for(const g of layout.rugs)paintRug(c,images,g);for(const d of layout.wallHangs){
  const id=visualId(d),[x,y]=d.at,s=d.scale??1;
  if(id==='guild_compass_banner'&&motion?.animate!==false&&motion)hangingCloth(c,asset(images,id),x,y,s,motion.time);
  else put(c,images,id,x,y,s);
  if(motion){if(motion.animate!==false)interiorDetail(c,id,x,y,s,motion.time,images[id],images.tavern_steam_texture);paintInteriorFocus(c,motion.focus,id,x,y,s,motion.time,motion.animate===false?undefined:images[id],motion.animate===false?undefined:images.tavern_steam_texture);}
 }
}
/** Small room-local movement derived from the existing source sprite.
 * The rod, top hem and wall attachment stay fixed; only cloth beneath moves.
 */
function hangingCloth(c:CanvasRenderingContext2D,a:InteriorArtImage,x:number,y:number,s:number,t:number){
 const w=a.logicalWidth,h=a.logicalHeight,left=x-a.anchor.x*s,top=y-a.anchor.y*s;
 const cut=Math.min(h,8),wind=Math.sin(t*Math.PI/2+x*.021);
 c.drawImage(a.img,0,0,w*3,cut*3,left,top,w*s,cut*s);
 for(let yy=cut;yy<h;yy++){
  const p=(yy-cut)/Math.max(1,h-cut-1),dx=Math.round(wind*2*p*2)/2;
  c.drawImage(a.img,0,yy*3,w*3,3,left+dx*s,top+yy*s,w*s,s);
 }
}
/** Open book: the page edge rises briefly; the binding and desk do not. */
function pageEdge(c:CanvasRenderingContext2D,a:InteriorArtImage,x:number,y:number,s:number,t:number){
 const w=a.logicalWidth,h=a.logicalHeight,left=x-a.anchor.x*s,top=y-a.anchor.y*s,spine=Math.floor(w*.5);
 const pulse=Math.max(0,Math.sin(t*Math.PI/2))**4;
 c.drawImage(a.img,0,0,spine*3,h*3,left,top,spine*s,h*s);
 for(let xx=spine;xx<w;xx++){
  const p=(xx-spine)/Math.max(1,w-spine-1),dy=Math.round(pulse*1.7*p*2)/2;
  c.drawImage(a.img,xx*3,0,3,h*3,left+xx*s,top-dy*s,s,h*s);
 }
}
/** Existing heat/liquid/glass only; ambient effects have no gameplay state,
 * no prompt, no collision, no extra light volume, and no rewards. */
export function interiorDetail(c:CanvasRenderingContext2D,id:string,x:number,y:number,s:number,t:number,source?:InteriorArtImage,steam?:InteriorArtImage){
 if(id==='tavern_soup_cauldron'||id==='tavern_soup_bowl')paintSteamTexture(c,steam,x,y-(id==='tavern_soup_cauldron'?28:8)*s,s,t,id==='tavern_soup_cauldron');
 else if(id==='wall_lantern')paintInteriorMaterialTexture(c,source,x,y,s,[12,18,6,8],t,'glow');
 else if(id==='smithy_water_barrel')paintInteriorMaterialTexture(c,source,x,y,s,[10,7,14,4],t,'ripple');
}
/** Local material motion only; no game/interaction state, and no new light
 * sources in the world. The armillary's little brass rings pivot separately
 * while the stone pedestal and physical foot remain perfectly still. */
function armillary(c:CanvasRenderingContext2D,a:InteriorArtImage,x:number,y:number,s:number,t:number){
 const w=a.logicalWidth,h=a.logicalHeight,left=x-a.anchor.x*s,top=y-a.anchor.y*s;
 const cut=a.pad+Math.round(a.artHeight*.69),px=w*s/2,py=(a.pad+a.artHeight*.30)*s;
 c.drawImage(a.img,0,(cut-1)*3,w*3,(h-cut+1)*3,left,top+(cut-1)*s,w*s,(h-cut+1)*s);
 c.save();c.translate(left+px,top+py);c.rotate(Math.sin(t*Math.PI/2)*.11);
 c.drawImage(a.img,0,0,w*3,cut*3,-px,-py,w*s,cut*s);c.restore();
}
function propMotion(c:CanvasRenderingContext2D,id:string,x:number,y:number,s:number,motion:InteriorArtMotion,source:InteriorArtImage){
 if(id==='smithy_v2_hearth')paintInteriorMaterialTexture(c,source,x,y,s,[20,40,22,8],motion.time,'flame');
 else if(id==='tower_v2_crystal')paintInteriorMaterialTexture(c,source,x,y,s,[8,6,6,12],motion.time,'glow');
}
/** Blend caller-supplied visual actor nodes with room props by foot Y. No actor
 * enumeration, animation, physics or game state ownership here. */
function paintInteriorFurnishings(c:CanvasRenderingContext2D,images:InteriorArtImages,layout:InteriorArtLayout,actors:readonly InteriorArtActor[]=[],motion?:InteriorArtMotion):void{
 const nodes=[...layout.props.map(p=>({y:p.at[1],prop:p})),...actors.map(actor=>({y:actor.y,actor}))];
 for(const n of nodes.sort((a,b)=>a.y-b.y)){
  if('actor'in n){n.actor.paint(c);continue;}
  const p=n.prop,[x,y]=p.at,s=p.scale??1,id=visualId(p),a=asset(images,id);oval(c,x,y-1,a.artWidth*.36*s,4,'#44292d4d');
  const paintProp=()=>{
  if(id==='tower_v2_armillary'&&motion?.animate!==false&&motion)armillary(c,a,x,y,s,motion.time);
  else put(c,images,id,x,y,s);
  if(motion){if(motion.animate!==false){propMotion(c,id,x,y,s,motion,a);interiorDetail(c,id,x,y,s,motion.time,images[id],images.tavern_steam_texture);}paintInteriorFocus(c,motion.focus,id,x,y,s,motion.time,motion.animate===false?undefined:images[id],motion.animate===false?undefined:images.tavern_steam_texture);}
  for(const t of p.top??[]){
   const tid=visualId(t);
   if(tid==='guild_v2_desk_bell'&&motion?.animate!==false&&motion?.receptionNear){
    // The real Mira reception zone gets a subtle locally animated brass bell.
    // No new prompt, reward, interaction state or service owner.
    const [tx,ty]=t.at,pulse=Math.sin(motion.time*Math.PI*2/1.6);
    c.save();c.translate(tx,ty);c.rotate(pulse*.06);put(c,images,tid,0,0,t.scale??1);c.restore();
   }else if(tid==='tower_v2_open_tome'&&motion?.animate!==false&&motion)pageEdge(c,asset(images,tid),...t.at,t.scale??1,motion.time);
   else put(c,images,tid,...t.at,t.scale??1);
   if(motion){if(motion.animate!==false)interiorDetail(c,tid,...t.at,t.scale??1,motion.time,images[tid],images.tavern_steam_texture);paintInteriorFocus(c,motion.focus,tid,...t.at,t.scale??1,motion.time,motion.animate===false?undefined:images[tid],motion.animate===false?undefined:images.tavern_steam_texture);}
  }};
  const foot=interiorBase(layout.id,p.id),sprite={x:x-a.anchor.x*s,y:y-a.anchor.y*s,w:a.logicalWidth*s,h:a.logicalHeight*s};
  const fade=motion?.player&&foot?interiorOcclusionWindow(sprite,y-foot[1]*s,y,motion.player):null;
  if(!fade){paintProp();continue;}
  // Clip only the actual overlapping upper furniture area; the unchanged
  // physical bottom and neighboring scenery remain fully opaque.
  c.save();c.beginPath();c.rect(0,0,...layout.canvasSize);c.rect(fade.x,fade.y,fade.w,fade.h);c.clip('evenodd');paintProp();c.restore();
  c.save();c.beginPath();c.rect(fade.x,fade.y,fade.w,fade.h);c.clip();c.globalAlpha=.30;paintProp();c.restore();
 }
}
/** Front walls and a purely visual warm/cool light pass. */
function paintInteriorForeground(c:CanvasRenderingContext2D,images:InteriorArtImages,layout:InteriorArtLayout,motion?:InteriorArtMotion):void{
 const [west,north,w,h]=layout.floor,east=west+w,south=north+h,door=layout.door,[dx]=door.at;
 for(const [l,r] of [[west,dx-door.width/2],[dx+door.width/2,east]]){c.save();c.beginPath();c.rect(l,south-25,r-l,35);c.clip();for(let x=l;x<r;x+=64)put(c,images,'wall_foreground_cutaway',x+32,south+7);c.restore();}
 rect(c,dx-door.width/2,south,door.width,7,'#dbc29b');rect(c,dx-door.width/2,south,door.width,2,'#edd8b3');
 if(motion)paintInteriorFocus(c,motion.focus,'door_threshold',dx,south,1,motion.time);
 c.save();c.globalCompositeOperation='screen';for(const light of layout.lights){const [x,y]=light.at,r=light.radius,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,light.color);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}c.restore();
}
/** Pixels are drawn through the caller's camera and scale. All gameplay remains
 * with the area/session owner; this function is an art-only composition. */
export function paintInteriorArt(c:CanvasRenderingContext2D,images:InteriorArtImages,layout:InteriorArtLayout,actors:readonly InteriorArtActor[]=[],motion?:InteriorArtMotion,facade?:HTMLImageElement|null):void{
 for(const id of idsByRoom[layout.id])if(!images[id])throw Error((layout.id==='moon-deer-tavern'?'Missing Moon Deer interior art: ':'Missing '+layout.id+' interior art: ')+id);const visual=motion?.animate===false?{...motion,time:0,receptionNear:false}:motion;c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';paintInteriorBase(c,images,layout,visual,facade);paintInteriorFurnishings(c,images,layout,actors,visual);paintInteriorForeground(c,images,layout,visual);c.restore();
}
export const paintMoonDeerBase=(c:CanvasRenderingContext2D,images:InteriorArtImages)=>paintInteriorBase(c,images,MOON_DEER_ART_LAYOUT);
export const paintMoonDeerFurnishings=(c:CanvasRenderingContext2D,images:InteriorArtImages,actors:readonly InteriorArtActor[]=[])=>paintInteriorFurnishings(c,images,MOON_DEER_ART_LAYOUT,actors);
export const paintMoonDeerForeground=(c:CanvasRenderingContext2D,images:InteriorArtImages)=>paintInteriorForeground(c,images,MOON_DEER_ART_LAYOUT);
export const paintMoonDeerInnArt=(c:CanvasRenderingContext2D,images:InteriorArtImages,actors:readonly InteriorArtActor[]=[])=>paintInteriorArt(c,images,MOON_DEER_ART_LAYOUT,actors);
