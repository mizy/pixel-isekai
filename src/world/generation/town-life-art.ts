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
/** The original 3x art contains its own tiny transparent gutter. Foot and
 * aspect ratio remain stable; slow, local animation is a separate art pass. */
export function townLifeJob(env:EnvAssets|null,id:string|undefined|null,x:number,y:number){
  if(!id||!env)return null;
  const s=env.props['town-life-'+id]?.[0];
  if(!s)return null;
  const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
  if(!w||!h)return null;
  const left=x+s.ox,top=y+s.oy;
  const live=id==='alchemist-stall'||id==='florist-stall'||id==='herb-trough';
  return {
    x0:left,x1:left+w,y0:top,y1:top+h,y,
    radius:w*.31, ...(live?{motion:'town' as const}:{}),
    draw(c:CanvasRenderingContext2D,t:number){
      c.save();c.imageSmoothingEnabled=false;c.drawImage(s.img,left,top,w,h);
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
