// Shared visual layer for the three existing paper-world candidates only.
// Does not create regions, collisions, doors, actors, interactions or saves.
export const PAPER_THRESHOLDS = Object.freeze({ north:32, side:8, lip:10, width:48, trimAnchor:7 });
export function paintPaperThreshold(B,at,west,south,width,doorX,trim=true){
  const span=24,lip=10;
  B(west,south,doorX-span-west,lip,'#33394c');
  B(doorX+span,south,west+width-doorX-span,lip,'#33394c');
  B(west,south,doorX-span-west,2,'#5b6072');
  B(doorX+span,south,west+width-doorX-span,2,'#5b6072');
  if(trim)at('door_trim',doorX,south+7);
}
// The existing paper texture remains unchanged; only a lower edge moves.
// The upper pin/binding and original foot anchor never move. All coordinates
// use original 3x source pixels, with no new rendered particle or reward cue.
export function paintPaperMotion(c,a,id,x,y,phase){
  if(id!=='pinned_studies'&&id!=='torn_folio')return false;
  const w=a.logicalWidth,h=a.logicalHeight,left=x-a.anchor.x,top=y-a.anchor.y;
  const cut=id==='pinned_studies'?12:h-7;
  const wind=Math.sin(phase*2.1+x*.014);
  c.drawImage(a.img,0,0,w*3,cut*3,left,top,w,cut);
  for(let row=cut;row<h;row++){
    const f=(row-cut)/Math.max(1,h-cut-1);
    const dx=id==='pinned_studies'?Math.round(wind*f*1.5):0;
    const dy=id==='torn_folio'?-Math.round(Math.max(0,wind)*f*1.4):0;
    c.drawImage(a.img,0,row*3,w*3,3,left+dx,top+row+dy,w,1);
  }
  return true;
}
export function paperMotionRegionHash(c,rect){
  const [x,y,w,h]=rect.map(v=>v*3);
  const bytes=c.getImageData(x,y,w,h).data;
  let hash=2166136261;for(const byte of bytes)hash=Math.imul(hash^byte,16777619);
  return (hash>>>0).toString(16);
}

// Candidate-only cutaway: a near, centered player can see the threshold and
// both jambs, while the top of the arch is cut away rather than covering feet.
export function paintPaperDoorCutaway(c,a,x,y,near){
  const start=near?20:0,w=a.logicalWidth,h=a.logicalHeight;
  c.drawImage(a.img,0,start*3,w*3,(h-start)*3,
    x-a.anchor.x,y-a.anchor.y+start,w,h-start);
}
