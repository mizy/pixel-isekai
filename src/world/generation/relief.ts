import { TILE } from '../../data';
import { hash2, NS, T } from './tiles';

// A single height field drives the atlas, long ridges and the close-up rock faces.
const rock=Object.freeze(['#192536','#25334a','#34425a','#46526a','#566579','#73808a','#929891','#b8b8a3','#d5cfad','#ebe1bf']);
const moss=Object.freeze(['#1c3037','#233c40','#2b4947','#385551','#486454','#577558','#72875a','#899962','#a2ac71']);
function slope(h:Uint8Array,i:number) {
  return (h[i+1]!-h[i-1]!)*.33+(h[i+NS]!-h[i-NS]!)*.58;
}
function shade(height:number,light:number,grain:number){
  const palette=height<39+grain*6?moss:rock;
  const level=4.35+Math.max(-3.3,Math.min(3.3,light*.086))+Math.max(0,height-152)*.025+grain;
  return palette[Math.min(palette.length-1,Math.max(0,Math.floor(level)))]!;
}
export function reliefColor(h:Uint8Array,i:number,grain=0) {
  return shade(h[i]!,slope(h,i),grain);
}

// World-space samples shared across adjacent chunks avoid 16px lighting steps.
function corner(h:Uint8Array,i:number){
  return .25*(slope(h,i)+slope(h,i-1)+slope(h,i-NS)+slope(h,i-NS-1));
}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export function paintRelief(c:CanvasRenderingContext2D,h:Uint8Array,tx:number,tz:number){
  const i=tz*NS+tx;
  if(!h[i])return;
  const x=tx*TILE,y=tz*TILE;
  const a=corner(h,i),b=corner(h,i+1),d=corner(h,i+NS),e=corner(h,i+NS+1);
  for(let row=0;row<8;row++){
    const v=y+row*2,fy=(row+.5)/8;
    const west=mix(a,d,fy),east=mix(b,e,fy);
    const low=row<4?-NS:NS;
    const zWeight=Math.abs(fy-.5);
    const center=mix(h[i]!,h[i+low]!,zWeight);
    const l=mix(h[i-1]!,h[i+low-1]!,zWeight),r=mix(h[i+1]!,h[i+low+1]!,zWeight);
    for(let col=0;col<8;col++){
      const u=x+col*2,fx=(col+.5)/8;
      const height=mix(center,col<4?l:r,Math.abs(fx-.5));
      const bed=v+.48*u+5*Math.sin(u*.051+Math.sin(v*.052))+2*Math.sin(.16*v+.13*u);
      const band=Math.floor(bed/11);
      const crack=(u-.26*v+13*Math.sin(band*4.13))/25;
      const facet=hash2(Math.floor(crack),band);
      const edge=bed-band*11;
      const noise=hash2(u,v);
      let grain=(facet-.5)*2.5+(noise-.5)*.7;
      if(edge<1.8)grain+=1.1;
      if(edge>9||crack-Math.floor(crack)<.055)grain-=1.7;
      c.fillStyle=shade(height,mix(west,east,fx),grain);
      c.fillRect(u,v,2,2);
      if(noise<.055){
        c.fillStyle=shade(height,mix(west,east,fx),grain+2);
        c.fillRect(u,v,2,1);
      }
    }
  }
}

// Round only the corners of the shallows next to two cliffs. The centre and
// the open sides always show the water that the collision map describes.
export function paintSpring(c:CanvasRenderingContext2D,h:Uint8Array,tx:number,tz:number,tile:number){
  if(tile!==T.WATER&&tile!==T.WATER_DEEP)return;
  const i=tz*NS+tx;
  for(const sx of [-1,1])for(const sz of [-1,1]){
    if(!h[i+sx]||!h[i+sz*NS])continue;
    for(let j=0;j<7;j++){
      const length=8-j+Math.floor(hash2(tx+sx*j,tz+sz)*3);
      const x=tx*TILE+(sx<0?0:TILE-length),y=tz*TILE+(sz<0?j:TILE-j-1);
      c.fillStyle=reliefColor(h,i+sx,hash2(tx+j,tz)-1);
      c.fillRect(x,y,length,1);
      c.fillStyle=j%3?'#408997':'#92dbca';
      c.fillRect(x+(sx<0?length-1:0),y,2,1);
    }
  }
}
