// Candidate art-only renderer. Reuse this sprite-local painting when the
// shared real room/rendering interface opens; never creates gameplay state.
export function paintGallerySprite(c,a,id,x,y,phase){
 const left=x-a.anchor.x,top=y-a.anchor.y,w=a.logicalWidth,h=a.logicalHeight;
 c.save();c.filter='saturate(.68) brightness(.84)';
 if(id==='gallery_hook_strip'||id==='gallery_torn_sheet'){
  // Keep wood backing, top pins and source pixels fixed; only the
  // dangling strap or isolated torn paper tip moves at its bottom.
  const cut=id==='gallery_hook_strip'?20:h-8;
  c.drawImage(a.img,0,0,3*w,3*cut,left,top,w,cut);
  for(let yy=cut;yy<h;yy++){
   const v=(yy-cut)/Math.max(1,h-cut-1),dx=Math.round(v*Math.sin(phase*2.1+x*.016)*1.25);
   c.drawImage(a.img,0,yy*3,w*3,3,left+dx,top+yy,w,1);
  }
 }else{
  c.drawImage(a.img,left,top,w,h);
  if(id==='gallery_velvet_stand'){
   // Static furniture and foot anchor, small cloth edge only.
   c.globalAlpha=.34;const d=Math.round(Math.sin(phase*2.2));
   c.fillStyle='#c1adb0';c.fillRect(left+11,top+27+d,1,2);
   c.fillStyle='#a897a0';c.fillRect(left+14,top+28+d,1,2);
   c.fillStyle='#c1adb0';c.fillRect(left+17,top+28-d,1,1);
  }
 }
 c.restore();
}
