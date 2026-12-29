import type { EnvAssets } from '../../assets';

/** Art-only replacement keys for the four existing (already solid) market
 * stalls. No new sales/service, footprints, routes or NPC positions. */
export function townLifeStallId(index:number){
  return (['florist-stall','alchemist-stall','bakery-cart','bread-barrel'] as const)[index];
}

/** Five deliberate replacements of existing decorative objects, not a second
 * overlapping prop layer. Original world data and fallback atlas remain. */
export function townLifeDistrictId(cell:number,tx:number,tz:number){
  if(cell===4&&tx===150&&tz===153)return 'tiered-planters';
  if(cell===15&&tx===156.3&&tz===155.7)return 'guild-sign';
  if(cell===5&&tx===155.7&&tz===166.5)return 'reading-bench';
  if(cell===6&&tx===165.2&&tz===158.4)return 'apple-crate';
  if(cell===4&&tx===157&&tz===179.4)return 'herb-trough';
  return null;
}
function tinyGlint(c:CanvasRenderingContext2D,x:number,y:number,pulse:number){
  if(pulse<=0)return;
  c.globalAlpha=pulse*.67;
  c.fillStyle='#e6ffff';c.fillRect(x-1,y,3,1);c.fillRect(x,y-1,1,3);
}
/** Local deformation coordinates refer to the preserved 3× original sprites.
 * Only small isolated cloth/plaque/flower areas move; no building, decoration
 * footprint, shadows, interaction anchors or whole sprite translation.
 * The crop's attachment edge is stationary and the motion loops every 4 s.
 */
type LocalMotion = Readonly<{x:number;y:number;w:number;h:number;anchor:'top'|'bottom';amplitude:number;phase:number}>;
const localMotions:Readonly<Record<string, LocalMotion>> = Object.freeze({
  'bakery-cart': {x:12,y:9,w:142,h:51,anchor:'top',amplitude:1.45,phase:0},
  'guild-sign': {x:25,y:33,w:48,h:53,anchor:'top',amplitude:1.65,phase:1.1},
  'tiered-planters': {x:14,y:5,w:80,h:39,anchor:'bottom',amplitude:1.25,phase:2.2},
  'bread-barrel': {x:68,y:71,w:58,h:61,anchor:'top',amplitude:0.85,phase:1.8},
  'apple-crate': {x:21,y:35,w:35,h:29,anchor:'top',amplitude:0.85,phase:.7},
});
export function localTownMotion(id:string) { return localMotions[id]??null; }
export function paintLocalTownArt(c:CanvasRenderingContext2D, img:HTMLImageElement,
  left:number,top:number,w:number,h:number,id:string,t:number) {
  const m = localTownMotion(id);
  if(!m){c.drawImage(img,left,top,w,h);return;}
  const iw=img.naturalWidth,ih=img.naturalHeight;
  // If a future source image changes resolution or crop, do not distort it.
  if(m.x<0||m.y<0||m.x+m.w>iw||m.y+m.h>ih){c.drawImage(img,left,top,w,h);return;}
  const calc=(x:number,y:number,sw:number,sh:number,dx=0)=>{
    if(sw<=0||sh<=0)return;
    c.drawImage(img,x,y,sw,sh,left+x*w/iw+dx,top+y*h/ih,sw*w/iw,sh*h/ih);
  };
  // Paint undeformed material as four non-overlapping rectangles, then
  // redraw only the selected strips with a smoothly anchored shear. No
  // ghost image is left under moving pixels; all 3× source rows are retained.
  calc(0,0,iw,m.y);
  calc(0,m.y,m.x,m.h);
  calc(m.x+m.w,m.y,iw-m.x-m.w,m.h);
  calc(0,m.y+m.h,iw,ih-m.y-m.h);
  const wind=Math.sin(t*Math.PI/2+m.phase);
  for(let dy=0;dy<m.h;dy+=3){
    const ht=Math.min(3,m.h-dy);
    const p=m.anchor==='top'?dy/Math.max(1,m.h-3):(m.h-dy-ht)/Math.max(1,m.h-3);
    calc(m.x,m.y+dy,m.w,ht,Math.round(wind*m.amplitude*p*2)/2);
  }
}
/** The original 3x art contains its own tiny transparent gutter. Foot and
 * aspect ratio remain stable; slow, local animation is a separate art pass. */
export function townLifeJob(env:EnvAssets|null,id:string|undefined|null,x:number,y:number){
  if(!id||!env)return null;
  const s=env.props['town-life-'+id]?.[0];
  if(!s)return null;
  const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
  if(!w||!h)return null;
  const left=x+s.ox,top=y+s.oy;
  const live=id==='alchemist-stall'||id==='florist-stall'||id==='herb-trough'||localTownMotion(id)!==null;
  return {
    x0:left,x1:left+w,y0:top,y1:top+h,y,
    radius:w*.31, ...(live?{motion:'town' as const}:{}),
    draw(c:CanvasRenderingContext2D,t:number){
      c.save();c.imageSmoothingEnabled=false;paintLocalTownArt(c,s.img,left,top,w,h,id,t);
      if(id==='alchemist-stall'){
        const p=(Math.sin(t*Math.PI/2-1.2)+1)/2,q=(Math.sin(t*Math.PI/2+1.3)+1)/2;
        tinyGlint(c,x-w*.12,y-h*.43,Math.pow(p,4));
        tinyGlint(c,x+w*.12,y-h*.39,Math.pow(q,4));
      }else if(id==='florist-stall'){
        // One small falling petal sweeps down inside the florist silhouette.
        const p=(t%4)/4;
        c.globalAlpha=.78*Math.sin(p*Math.PI);
        c.fillStyle='#f9c5e6';
        c.fillRect(Math.round(x+w*.22+Math.sin(p*Math.PI*2)*3),Math.round(y-h*.39+p*8),2,1);
      }else if(id==='herb-trough'){
        // A tiny drip from the metal tap toward the open green ceramic jar.
        const p=(t*1.5)%1;
        c.globalAlpha=.82*(1-p*.35);c.fillStyle='#c4f6f2';
        c.fillRect(Math.round(x-w*.025),Math.round(y-h*.64+p*h*.13),1,2);
      }
      c.restore();
    },
  };
}

/** Water follows the existing fountain's perspective and anchors. This is
 * persistent gentle movement, separate from the actual fountain heal/burst. */
export function paintTownFountainWater(c:CanvasRenderingContext2D,x:number,y:number,drop:number,t:number){
  c.save();
  for(let i=0;i<3;i++){
    const p=(t*.75+i/3)%1;
    c.globalAlpha=.66*(1-p);c.strokeStyle='#cdfaff';c.lineWidth=.65;
    c.beginPath();c.ellipse(x,y-8+drop,2+p*9,.7+p*2,0,0,Math.PI*2);c.stroke();
    const fall=(t*1.25+i/3)%1;
    c.globalAlpha=.76*(1-fall*.55);c.fillStyle='#d6ffff';
    c.fillRect(Math.round(x+(i-1)*4),Math.round(y-24+drop+fall*11),1,2);
  }
  c.restore();
}
