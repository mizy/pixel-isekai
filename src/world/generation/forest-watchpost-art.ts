import type { Building } from '../../data';
import { TILE } from '../../data';

// Distinct small timber hut, not the standard large town house atlas.
// Every wall and the facade base are aligned to the real 4×3 blocked body.
export function forestWatchpostJob(b:Readonly<Building>){
 const x=b.tx*TILE,y=b.tz*TILE,w=b.tw*TILE,h=b.th*TILE,base=y+h;
 return {x0:x-2,x1:x+w+6,y0:y-14,y1:base+3,y:base,radius:w/2,draw(c:CanvasRenderingContext2D){
  const B=(color:string,dx:number,dy:number,a:number,bh:number)=>{
    c.fillStyle=color;c.fillRect(x+dx,y+dy,a,bh);
  };
  B('rgba(13,23,25,.28)',4,5,w+2,h-2);
  B(b.wallDark,0,0,w,h);B(b.wall,2,6,w-4,h-8);
  const front=h-16;
  B('#685137',2,front,w-4,14);B('#b28d5b',4,front+1,w-8,12);
  for(const offset of [4,17,45,58])B('#594634',offset,front,3,14);
  B('#38332d',2,h-3,w-4,3);
  // Timber gable on a roof whose eaves overhang the wall by two pixels.
  B(b.roofDark,-2,-3,w+4,front+4);
  B(b.roof,0,-1,w,front);
  B('#45533a',0,-1,w,3);
  for(let row=3;row<front-1;row+=5){
   B(b.roofDark,0,row,w,1);
   for(let col=3+(row%2)*3;col<w-5;col+=10)B(b.roofLight,col,row-2,5,1);
  }
  B('#a0aa78',4,0,w-8,1);B('#40513a',0,front-2,w,3);
  B('#40392d',w-13,-12,7,16);B('#756f62',w-12,-11,5,3);B('#262d29',w-11,-13,3,2);
  // Closed central door, window and threshold; no interactable or highlight.
  B('#493426',w/2-7,front+1,14,15);B('#78583b',w/2-5,front+3,10,12);
  B('#4c392a',w/2,front+3,1,12);B(b.accent,w/2+3,front+9,2,2);
  B('#3a3530',9,front+4,11,8);B('#baaa73',11,front+5,7,5);
  B('#574731',14,front+5,1,5);
  B('#554a38',w/2-8,h-1,16,3);B('#907d60',w/2-6,h,12,1);
 }};
}
