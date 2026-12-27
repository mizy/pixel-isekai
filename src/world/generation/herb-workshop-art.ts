import type { Building } from '../../data';
import { TILE } from '../../data';

// The shed is a small clay-and-timber drying store, not a storefront.
// Actual opaque walls stop at the real collision footprint.
export function herbWorkshopJob(b:Readonly<Building>){
 const x=b.tx*TILE,y=b.tz*TILE,w=b.tw*TILE,h=b.th*TILE,base=y+h;
 return {x0:x-2,x1:x+w+4,y0:y-7,y1:base+2,y:base,radius:w/2,draw(c:CanvasRenderingContext2D){
  const B=(color:string,dx:number,dy:number,a:number,bh:number)=>{
   c.fillStyle=color;c.fillRect(x+dx,y+dy,a,bh);
  };
  B('rgba(22,22,19,.25)',3,4,w+1,h-3);
  B(b.wallDark,0,0,w,h);B(b.wall,2,4,w-4,h-6);
  B('#c29f72',3,h-18,w-6,16);
  // Mossy olive clay/scalloped shingle roof, no taller house scale.
  B(b.roofDark,-2,-4,w+4,34);B(b.roof,0,-6,w,33);
  B(b.roofLight,4,-5,w-8,2);
  for(let row=1;row<26;row+=5){
   B('#445241',0,row+3,w,1);
   for(let col=3+(row%2)*5;col<w-5;col+=10)B((col+row)%3===0?'#838a71':'#79836a',col,row,6,2);
  }
  B('#3f503d',-1,27,w+2,3);B('#ad9670',2,30,w-4,2);
  // Small pair of muted dry bundles on the wall, not floating pickups.
  B('#63513d',5,34,14,10);B('#8a8261',6,35,5,5);
  B('#9c9070',8,36,3,3);B('#656e55',13,36,5,5);
  B('#796747',10,40,2,2);B('#837653',15,41,2,2);
  B('#554735',24,32,16,16);B('#a3835b',26,35,12,13);
  B('#685337',31,35,2,13);B('#73583e',27,39,10,1);
  B('#ae9266',35,41,2,2);
  B('#4e4736',44,34,11,8);B('#a5a17a',46,36,7,4);
  B('#77744f',49,36,1,4);
  // Inset drying ledge on the right wall, no loose pick-up icons.
  B('#5b4b35',54,34,6,9);B('#8a825e',55,35,4,3);
  B('#6a7553',56,39,3,3);
  // The existing lamp renderer draws the real yard lantern; no second
  // painted fixture is needed on the wall.
  B('#4b4031',0,h-2,w,2);B('#6f5b43',24,h,16,2);
 }};
}
