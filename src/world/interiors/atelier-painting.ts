// Production field painter; assets and visual actor callbacks belong to its caller.
import raw from './atelier-art-sources.json';
import { ATELIER_LAYOUTS, type AtelierRoom, type AtelierDoor, type AtelierLayout, type AtelierKey } from './atelier-room';
type C=CanvasRenderingContext2D;
type ArtSpec=Readonly<{path:string;width:number;height:number;anchor:readonly [number,number];sha256:string;bytes:number}>;
export type AtelierArtImages=Readonly<Record<string,CanvasImageSource>>;
export type AtelierActor=Readonly<{x:number;y:number;paint(ctx:C):void}>;
export type AtelierPaintOptions=Readonly<{time:number;restored?:boolean}>;
const freeze=<T>(x:T):T=>{if(x!==null&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
export const ATELIER_ART_SOURCES=freeze(raw as unknown as Readonly<Record<string,ArtSpec>>);
const idsFor=(l:AtelierLayout)=>Object.freeze([...new Set(['paper_floor','paper_crease','paper_pigment','wall','door_trim',...[l.props,l.wallHangs,l.decals,l.surfaceProps].flat().map(p=>p.id)])].sort());
const resourceIds=Object.freeze(Object.fromEntries(Object.entries(ATELIER_LAYOUTS).map(([key,l])=>[key,idsFor(l)]))) as Readonly<Record<AtelierKey,readonly string[]>>;
export function atelierResourceIds(room:AtelierRoom):readonly string[]{return resourceIds[room.key];}
const fill=(c:C,x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
const floorAt=(l:AtelierLayout,x:number,y:number)=>l.floor.some(([l,t,w,h])=>x>=l&&x<l+w&&y>=t&&y<t+h);
/** Fixed tile selection makes authored walkways deterministic across cameras. */
function tile(c:C,images:AtelierArtImages,id:string,x:number,y:number,w=16,h=16){c.drawImage(images[id],x,y,w,h);}
// Authored texture masks in logical source pixels. The timber, mounting pins,
// tabletop, legs and collision foot remain the original unmoving artwork.
const ATELIER_TEXTURE_MASKS=freeze({
 gallery_hook_strip:[18,18,12,18],gallery_torn_sheet:[10,28,24,9],gallery_velvet_stand:[8,17,21,13],
 // Original new pane reflection and loose lower-right paper. Glass frame,
 // mounting pins, support and all pixels outside these masks stay fixed.
 window:[8,9,7,7],pinned_studies:[33,19,15,10],
} as const);
type MotionId=keyof typeof ATELIER_TEXTURE_MASKS;
function textureFrameSpec(id:string){
 if(id==='window')return {frequency:1.35,frames:16};
 if(id==='pinned_studies')return {frequency:1.85,frames:16};
 const frequency=id==='gallery_velvet_stand'?2.35:Object.hasOwn(ATELIER_TEXTURE_MASKS,id)?2.1:0;
 return {frequency,frames:frequency?24:1};
}
export function atelierTextureMotionRects(room:AtelierRoom){
 return [...room.layout.wallHangs,...room.layout.props].flatMap(p=>{
  if(!Object.hasOwn(ATELIER_TEXTURE_MASKS,p.id))return [];
  const a=ATELIER_ART_SOURCES[p.id],[x,y,w,h]=ATELIER_TEXTURE_MASKS[p.id as MotionId];return [{id:p.id,x:p.at[0]-a.anchor[0]+x,y:p.at[1]-a.anchor[1]+y,w,h}];
 });
}
function texturedAtelierMotion(c:C,img:CanvasImageSource,id:MotionId,l:number,t:number,w:number,h:number,time:number){
 const [x,y,mw,mh]=ATELIER_TEXTURE_MASKS[id];
 // Render the real sprite once outside the authored moving region. The
 // foreground never has a second static ghost of the moving paper/cloth.
 c.save();c.beginPath();c.rect(l,t,w,h);c.rect(l+x,t+y,mw,mh);c.clip('evenodd');c.drawImage(img,l,t,w,h);c.restore();
 c.save();c.beginPath();c.rect(l+x,t+y,mw,mh);c.clip();
 if(id==='window'||id==='pinned_studies'){
  // Shift sampled original high-resolution pixels by at most 2 or 3 source
  // pixels. Fade at glass edges and keep the pinned page's upper/left edge
  // still. Sampling a complete source cell avoids transparent seam gaps.
  const glass=id==='window',frequency=textureFrameSpec(id).frequency;
  for(let row=0;row<mh;row++)for(let col=0;col<mw;col+=2){
   const sw=Math.min(2,mw-col),v=row/Math.max(1,mh-1),u=(col+sw/2)/mw;
   const weight=glass?Math.sin(Math.PI*v)*Math.sin(Math.PI*u):v*v*Math.min(1,col/4);
   const shift=Math.round(Math.sin(time*frequency+row*.21)*weight*(glass?2:3));
   c.drawImage(img,(x+col)*3-shift,(y+row)*3,sw*3,3,l+x+col,t+y+row,sw,1);
  }
 }else if(id==='gallery_velvet_stand'){
  // Sample the actual brocade and thread texture with a slow, edge-pinned
  // ripple. No painted rectangles, replacement pixels or geometry particles.
  const mid=Math.floor(mh/2);
  for(let col=0;col<mw;col+=3){
   const sw=Math.min(3,mw-col),u=(col+sw/2)/mw,weight=Math.sin(Math.PI*u),dy=Math.round(Math.sin(time*2.35+col*.26)*weight*1.35),split=mid+dy;
   c.drawImage(img,(x+col)*3,y*3,sw*3,mid*3,l+x+col,t+y,sw,split);
   c.drawImage(img,(x+col)*3,(y+mid)*3,sw*3,(mh-mid)*3,l+x+col,t+y+split,sw,mh-split);
  }
 }else{
  for(let row=0;row<mh;row++){
   const v=row/Math.max(1,mh-1),dx=Math.round(v*v*Math.sin(time*2.1+l*.016)*1.25);
   c.drawImage(img,x*3,(y+row)*3,mw*3,3,l+x+dx,t+y+row,mw,1);
  }
 }
 c.restore();
}
function sprite(c:C,images:AtelierArtImages,id:string,x:number,y:number,time:number,restored:boolean){
 const a=ATELIER_ART_SOURCES[id],w=a.width,h=a.height,l=x-a.anchor[0],t=y-a.anchor[1],img=images[id];
 c.save();c.filter=restored?'saturate(.94) brightness(1.04)':id.startsWith('atelier_')?'saturate(.42) brightness(.81)':'saturate(.68) brightness(.86)';
 if(Object.hasOwn(ATELIER_TEXTURE_MASKS,id))texturedAtelierMotion(c,img,id as MotionId,l,t,w,h,time);
 else c.drawImage(img,l,t,w,h);
 c.restore();
}
type EdgeSide=AtelierDoor['side'];
type WallSegment=Readonly<{side:EdgeSide;edge:number;tileStart:number;start:number;end:number}>;
function createWalls(l:AtelierLayout):readonly WallSegment[]{
 const walls:WallSegment[]=[];
 function edge(side:EdgeSide,e:number,t:number){
  const horizontal=side==='north'||side==='south';let spans:readonly (readonly [number,number])[]=[[t,t+16]];
  for(const d of l.doors){if(d.side!==side||d.at[horizontal?1:0]!==e)continue;
   const center=d.at[horizontal?0:1],lo=center-d.width/2,hi=center+d.width/2;
   spans=spans.flatMap(([a,b])=>b<=lo||a>=hi?[[a,b] as const]:[[a,Math.min(b,lo)] as const,[Math.max(a,hi),b] as const].filter(([u,v])=>v>u));
  }
  for(const [start,end] of spans)walls.push(Object.freeze({side,edge:e,tileStart:t,start,end}));
 }
 for(const [x,y,w,h] of l.floor)for(let yy=y;yy<y+h;yy+=16)for(let xx=x;xx<x+w;xx+=16){
  if(!floorAt(l,xx+8,yy-1))edge('north',yy,xx);
  if(!floorAt(l,xx+8,yy+16))edge('south',yy+16,xx);
  if(!floorAt(l,xx-1,yy+8))edge('west',xx,yy);
  if(!floorAt(l,xx+16,yy+8))edge('east',xx+16,yy);
 }
 return Object.freeze(walls);
}
const wallsByRoom=Object.freeze(Object.fromEntries(Object.entries(ATELIER_LAYOUTS).map(([key,l])=>[key,createWalls(l)]))) as Readonly<Record<AtelierKey,readonly WallSegment[]>>;
/** Exact subtraction of each door's longitudinal interval from the floor-union boundary. */
export function atelierWallSegments(room:AtelierRoom):readonly WallSegment[]{return wallsByRoom[room.key];}
function bases(c:C,room:AtelierRoom,images:AtelierArtImages,restored=false){
 const l=room.layout,m=l.material;fill(c,0,0,room.width,room.height,'#151a27');
 for(const [x,y,w,h] of l.floor)for(let yy=y;yy<y+h;yy+=16)for(let xx=x;xx<x+w;xx+=16){
  const near=!floorAt(l,xx-1,yy+8)||!floorAt(l,xx+16,yy+8)||!floorAt(l,xx+8,yy-1)||!floorAt(l,xx+8,yy+16),n=((xx/16)*13+(yy/16)*7+(xx/16)*(yy/16)*5)%29;
  const original=near&&n<3?'paper_pigment':n<(near?11:3)?'paper_crease':'paper_floor';
  const protectedLane=l.clear.some(([x0,y0,w0,h0])=>xx<x0+w0&&xx+16>x0&&yy<y0+h0&&yy+16>y0);
  // Recover old paper pigment only at the deep hall perimeter; the entire
  // central reserve and extant route retain their original tile pixels.
  if(restored&&near&&!protectedLane&&n<12){c.save();c.filter='saturate(1.55) brightness(1.10)';tile(c,images,'paper_pigment',xx,yy);c.restore();}
  else tile(c,images,original,xx,yy);
 }
 // Boundary segments derive once from the exact floor union and portal span.
 for(const {side,edge,tileStart,start,end} of atelierWallSegments(room)){
  const span=end-start;
  if(side==='north'){c.save();c.beginPath();c.rect(start,edge-m.north,span,m.north);c.clip();tile(c,images,'wall',tileStart,edge-m.north,16,m.north);c.restore();fill(c,start,edge,span,3,'#30364c45');}
  if(side==='west'){fill(c,edge-m.side,start,m.side,span,'#394055');fill(c,edge-m.side,start,2,span,'#777c88');fill(c,edge,start,3,span,'#30364c45');}
  if(side==='east'){fill(c,edge,start,m.side,span,'#394055');fill(c,edge+m.side-2,start,2,span,'#777c88');fill(c,edge-3,start,3,span,'#30364c45');}
 }
}
function threshold(c:C,d:AtelierDoor,lip:number){
 const [x,y]=d.at,w=d.width;
 if(d.side==='north'||d.side==='south'){
  const yy=d.side==='south'?y:y-lip;
  fill(c,x-w/2,yy,w,lip,'#a6a4ac');fill(c,x-w/2,yy,w,2,'#c6c4c8');fill(c,x-w/2+3,yy+4,w-6,1,'#73798a');
 }else{const xx=d.side==='east'?x:x-lip;fill(c,xx,y-w/2,lip,w,'#a6a4ac');fill(c,xx,y-w/2,2,w,'#c6c4c8');fill(c,xx+4,y-w/2+3,1,w-6,'#73798a');}
}
function southLip(c:C,room:AtelierRoom){const lip=room.layout.material.lip;
 for(const {side,edge,start,end} of atelierWallSegments(room)){if(side!=='south')continue;const span=end-start;fill(c,start,edge,span,lip,'#404858');fill(c,start,edge,span,2,'#9193a1');fill(c,start,edge+lip-2,span,2,'#262e40');}
}
function doorFrame(c:C,img:CanvasImageSource,d:AtelierDoor,near:boolean){
 const [x,y]=d.at,a=ATELIER_ART_SOURCES.door_trim,w=a.width,h=a.height;
 c.save();
 if(d.side==='east'||d.side==='west'){
  // Side cutaway: the two visible jambs follow the exact vertical threshold.
  const sign=d.side==='east'?1:-1,xx=x+(sign>0?0:-9),top=y-d.width/2,bottom=y+d.width/2;
  // A recessed side opening with the same weathered material as the south
  // frame, not a white line or a new interactable. Center remains open.
  fill(c,xx,top,9,d.width,'#32384b');fill(c,xx+(sign>0?0:5),top,4,d.width,'#98959b');fill(c,xx,top-5,9,6,'#6b6975');fill(c,xx,bottom-1,9,6,'#5d5c6c');fill(c,xx+1,top-5,7,1,'#a6a1a0');fill(c,xx+1,bottom-1,7,1,'#a6a1a0');
 }else{
  const top=y-a.anchor[1]+(d.side==='south'?7:0),left=x-a.anchor[0];
  if(d.side==='south'&&near){const edge=6;c.drawImage(img,0,0,edge*3,h*3,left,top,edge,h);c.drawImage(img,(w-edge)*3,0,edge*3,h*3,left+w-edge,top,edge,h);}
  else c.drawImage(img,left,top,w,h);
 }
 c.restore();
}
type FrameSet=Readonly<{frames:readonly HTMLCanvasElement[];frequency:number}>;
export type AtelierCanvasFactory=(pixelWidth:number,pixelHeight:number)=>HTMLCanvasElement;
export type AtelierPreparedArt=Readonly<{key:AtelierKey;base:HTMLCanvasElement;restoredBase:HTMLCanvasElement|null;foreground:HTMLCanvasElement;doorTrim:HTMLCanvasElement;plain:Readonly<Record<string,FrameSet>>;restored:Readonly<Record<string,FrameSet>>}>;
function bake(factory:AtelierCanvasFactory,w:number,h:number,draw:(c:C)=>void){
 const canvas=factory(w*3,h*3);if(canvas.width!==w*3||canvas.height!==h*3)throw Error('Atelier canvas size mismatch');const c=canvas.getContext('2d');if(!c)throw Error('Atelier 2D preparation failed');c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=false;draw(c);return canvas;
}
/** Prepare static layers and original texture-animation frames ONCE per
 * caller-owned field resource lifetime. No global mutable cache or DOM creation.
 * Caller releases the returned canvases together with its images on exit. */
export function prepareAtelierArt(room:AtelierRoom,images:AtelierArtImages,factory:AtelierCanvasFactory):AtelierPreparedArt{
 for(const id of atelierResourceIds(room))if(!images[id])throw Error('Missing atelier field art: '+id);
 const l=room.layout,trim=ATELIER_ART_SOURCES.door_trim;
 const doorTrim=bake(factory,trim.width,trim.height,c=>{c.filter='saturate(.68) brightness(.88)';c.drawImage(images.door_trim,0,0,trim.width,trim.height);});
 const background=(color:boolean)=>bake(factory,room.width,room.height,c=>{bases(c,room,images,color);for(const d of l.doors){threshold(c,d,l.material.lip);if(d.side==='north')doorFrame(c,doorTrim,d,false);}});
 const base=background(false),restoredBase=room.key==='deep'?background(true):null;
 const foreground=bake(factory,room.width,room.height,c=>southLip(c,room));
 const plain:Record<string,FrameSet>={},restored:Record<string,FrameSet>={};
 for(const id of new Set([l.wallHangs,l.decals,l.props,l.surfaceProps].flat().map(p=>p.id))){
  const a=ATELIER_ART_SOURCES[id],{frequency,frames:n}=textureFrameSpec(id);
  const frames=(color:boolean)=>Object.freeze({frequency,frames:Object.freeze(Array.from({length:n},(_,i)=>bake(factory,a.width,a.height,c=>sprite(c,images,id,a.anchor[0],a.anchor[1],frequency?i*2*Math.PI/(n*frequency):0,color))))});
  plain[id]=frames(false);if(room.key==='deep')restored[id]=frames(true);
 }
 return Object.freeze({key:room.key,base,restoredBase,foreground,doorTrim,plain:Object.freeze(plain),restored:Object.freeze(restored)});
}
function preparedSprite(c:C,art:AtelierPreparedArt,id:string,x:number,y:number,time:number,restored:boolean){
 const a=ATELIER_ART_SOURCES[id],l=x-a.anchor[0],t=y-a.anchor[1],b=(restored?art.restored:art.plain)[id];
 if(!b)throw Error('Missing prepared atelier sprite: '+id);
 const phase=b.frequency?(time*b.frequency+(id==='gallery_velvet_stand'?0:l*.016))/(2*Math.PI):0,i=Math.floor((((phase%1)+1)%1)*b.frames.length);
 c.drawImage(b.frames[i],l,t,a.width,a.height);
}
/** Single real draw path: source texture frames and background are already
 * baked by the caller, leaving only actor depth, frame selection and cutaway. */
export function paintAtelierRoom(c:C,room:AtelierRoom,art:AtelierPreparedArt,actors:readonly AtelierActor[],options:AtelierPaintOptions){
 if(art.key!==room.key)throw Error('Prepared atelier art belongs to another field');
 const l=room.layout,restored=room.key==='deep'&&options.restored===true,time=options.time;
 c.save();c.imageSmoothingEnabled=false;c.filter='none';c.drawImage(restored&&art.restoredBase?art.restoredBase:art.base,0,0,room.width,room.height);
 for(const p of l.wallHangs)preparedSprite(c,art,p.id,...p.at,time,restored);
 for(const p of l.decals)preparedSprite(c,art,p.id,...p.at,time,restored);
 const nodes=[...l.props.map(p=>({y:p.at[1],prop:p})),...l.surfaceProps.map(p=>({y:p.at[1]+18,prop:p})),...actors.map(actor=>({y:actor.y,actor}))];
 for(const n of nodes.sort((a,b)=>a.y-b.y)){
  if('actor'in n){n.actor.paint(c);continue;}
  const p=n.prop;preparedSprite(c,art,p.id,...p.at,time,restored);
 }
 c.drawImage(art.foreground,0,0,room.width,room.height);
 for(const d of l.doors)if(d.side!=='north'){
  const horizontal=d.side==='south',near=actors.some(a=>horizontal?Math.abs(a.x-d.at[0])<=d.width/2+5&&Math.abs(a.y-d.at[1])<=40:Math.abs(a.y-d.at[1])<=d.width/2+5&&Math.abs(a.x-d.at[0])<=40);
  doorFrame(c,art.doorTrim,d,near);
 }
 c.restore();
}
