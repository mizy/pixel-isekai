import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { TILE } from '../../data';

/** Match only the six original decorative residences with exact footprints.
 * Other world houses, doors, collision and region layout are untouched. */
export function townResidenceSpec(b:Readonly<Building>){
 if(b.kind!=='house')return null;
 if(b.tx===132&&b.tz===139&&b.tw===7&&b.th===7)return {id:'plum-dormer',door:15.51,chimney:-31};
 if(b.tx===172&&b.tz===133&&b.tw===7&&b.th===7)return {id:'green-herb-home',door:-36,chimney:null};
 if(b.tx===162&&b.tz===133&&b.tw===7&&b.th===6)return {id:'indigo-balcony',door:1.48,chimney:null};
 if(b.tx===130&&b.tz===166&&b.tw===7&&b.th===7)return {id:'terracotta-rainbarrel',door:1.23,chimney:null};
 if(b.tx===130&&b.tz===175&&b.tw===7&&b.th===7)return {id:'violet-bay-window',door:-9.12,chimney:null};
 if(b.tx===180&&b.tz===171&&b.tw===6&&b.th===6)return {id:'slate-river-cottage',door:.57,chimney:44};
 return null;
}
/** A lightweight animated overlay, independent from the large static house
 * texture: two slow chimney wisps indicate homes are lived in. */
function chimneyWisp(x:number,y:number,base:number){
 return {x0:x-6,x1:x+14,y0:y-19,y1:y+3,y:base+.01,radius:0,
   motion:'town' as const,
   draw(c:CanvasRenderingContext2D,t:number){
     c.save();
     for(let i=0;i<3;i++){
       const p=(t/4+i/3)%1;
       const xx=Math.round(x+p*8+Math.sin(p*Math.PI*2+i)*2), yy=Math.round(y-p*15);
       c.globalAlpha=.22*Math.sin(p*Math.PI);
       c.fillStyle='#d3d8d8';c.fillRect(xx-1,yy-1,3+Math.round(p*3),2+Math.round(p*2));
       c.fillStyle='#e5e1d6';c.fillRect(xx,yy-2,2+Math.round(p*2),2);
     }
     c.restore();
   },
 };
}
export function townResidenceArt(b:Readonly<Building>,env:EnvAssets|null){
 const spec=townResidenceSpec(b);if(!spec||!env)return null;
 const s=env.buildings['town-residence-'+spec.id];if(!s)return null;
 const center=(b.tx+b.tw/2)*TILE,base=(b.tz+b.th)*TILE;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
 if(!w||!h)return null;
 const x=center+s.ox,y=base+s.oy;
 return {
  door:center+spec.door,
  body:{x0:x,x1:x+w,y0:y,y1:y+h,y:base,radius:b.tw*TILE/2,
    draw(c:CanvasRenderingContext2D){c.imageSmoothingEnabled=true;c.drawImage(s.img,x,y,w,h);}},
  smoke:spec.chimney===null?null:chimneyWisp(center+spec.chimney,y+2,base),
 };
}
