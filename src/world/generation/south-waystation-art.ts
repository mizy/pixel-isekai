import { TILE,type Building } from '../../data';
import { southWaystationKind } from './south-waystation';
import { tileToWorld } from './tiles';

// Programmatic native pixel art at actual collision size. The inn and the
// smaller service/storage barn have different silhouettes, not reskins
// of the large commercial town-house atlas.
export function southWaystationBuildingJob(b:Readonly<Building>){
 const x=b.tx*TILE,y=b.tz*TILE,w=b.tw*TILE,h=b.th*TILE,base=y+h;
 const inn=southWaystationKind(b)==='inn';
 return {x0:x-2,x1:x+w+5,y0:y-14,y1:base+3,y:base,radius:w/2,draw(c:CanvasRenderingContext2D){
  const B=(color:string,dx:number,dy:number,a:number,bh:number)=>{
    c.fillStyle=color;c.fillRect(x+dx,y+dy,a,bh);
  };
  const front=h-21;
  B('rgba(18,23,20,.25)',3,5,w+2,h-2);
  B(b.wallDark,0,1,w,h-1);B(b.wall,2,5,w-4,h-7);
  B(b.wallDark,0,front-2,w,4);
  B(inn?'#d8bc8b':'#aa875a',3,front+3,w-6,15);
  B('#4e4438',1,h-4,w-2,4);
  if(inn){
    // Stone footing and recessed dark shuttered windows on the stucco
    // facade. The actual door is shut, not an interaction marker.
    for(let i=3;i<w;i+=11)B('#968265',i,h-5,9,3);
    for(const start of [9,w-21]){
      B('#4b4940',start,front+5,13,10);
      B('#a39c76',start+2,front+6,9,7);
      B('#625a49',start+6,front+6,1,7);
      B('#695141',start-2,front+5,2,10);B('#695141',start+13,front+5,2,10);
      B('#d3b579',start+1,front+14,11,1);
    }
    for(const off of [2,24,w-27,w-5])B('#87664a',off,front+2,3,18);
    B('#4e392b',w/2-9,front+4,18,17);B('#866244',w/2-7,front+6,14,15);
    B('#5c4534',w/2,front+6,1,15);B(b.accent,w/2+5,front+13,2,2);
    B('#725b44',w/2-11,h-1,22,3);B('#c1a77d',w/2-9,h,18,1);
  }else{
    // Long vertical barn boards and a broad, double-leaf locked door.
    for(let i=5;i<w-3;i+=7)B('#76573e',i,front+4,1,15);
    B('#43382d',w/2-14,front+2,28,20);B('#8d6745',w/2-12,front+4,24,17);
    B('#5b4833',w/2-1,front+3,2,18);
    for(let i=0;i<5;i++){
      B('#c4a275',w/2-11+i*2,front+6+i*2,3,2);
      B('#c4a275',w/2+8-i*2,front+6+i*2,3,2);
    }
    B('#d2ae73',w/2-3,front+13,2,2);B('#d2ae73',w/2+2,front+13,2,2);
    B('#3d3730',8,front+7,7,6);B('#a59c73',10,front+8,3,2);
    B('#5e4b36',w/2-15,h-1,30,3);B('#bda27c',w/2-13,h,26,1);
  }
  // Distinct roofing: dark blue slate with staggered tiles vs warm wood
  // strips on the barn. Only a tiny eave overhang outside the real body.
  B(b.roofDark,-2,-3,w+4,front+5);B(b.roof,0,-1,w,front);
  if(inn){
    B('#304c53',0,-1,w,5);B(b.roofLight,4,1,w-8,1);
    for(let row=5;row<front-1;row+=6){
      B(b.roofDark,0,row,w,1);
      for(let col=3+((row%12)>5?5:0);col<w-6;col+=11){
        B(b.roofLight,col,row-3,5,1);B('#3c5c60',col+6,row-3,1,3);
      }
    }
    B('#53473b',w-15,-12,8,17);B('#9a8873',w-14,-11,6,3);
    B('#6b5c4a',w-14,-4,6,2);B('#3a3530',w-13,-13,4,2);
  }else{
    for(let row=4;row<front;row+=7){
      B(b.roofDark,0,row,w,2);B(b.roofLight,3,row-2,w-6,1);
      for(let i=6;i<w-3;i+=19)B('#795343',i,row-5,1,5);
    }
    B('#554438',0,0,w,3);B('#cd9a6a',5,1,w-10,1);
    B('#64433a',w/2-10,6,20,10);B('#9c6d4e',w/2-8,7,16,8);
    for(let i=0;i<3;i++)B('#493d32',w/2-6,8+i*2,12,1);
  }
  B(b.roofDark,-2,front-2,w+4,3);B(inn?'#8ba29b':'#c68b5f',1,front-2,w-2,1);
 }};
}

// All ground details are low-contrast flat marks on the actual wood
// working pads; they are neither new POIs nor physical obstacle silhouettes.
export function southWaystationWorkJobs(buildings:readonly Building[]){
 if(!buildings.some(b=>southWaystationKind(b)==='inn')||!buildings.some(b=>southWaystationKind(b)==='shed'))return [];
 const marks=[{tx:165,tz:225,kind:'rack'},{tx:165,tz:226,kind:'rope'},
  {tx:169,tz:225,kind:'repair'},{tx:169,tz:226,kind:'ruts'}] as const;
 return marks.map(m=>{
  const x=Math.round(tileToWorld(m.tx)),y=Math.round(tileToWorld(m.tz));
  return {x0:x-7,x1:x+7,y0:y-7,y1:y+7,y,radius:0,ground:true as const,draw(c:CanvasRenderingContext2D){
    const B=(col:string,dx:number,dy:number,w:number,h:number)=>{c.fillStyle=col;c.fillRect(x+dx,y+dy,w,h);};
    if(m.kind==='rack'){
      B('#70513b',-6,-5,12,10);B('#bd9764',-5,-4,10,8);
      for(let i=-4;i<=4;i+=3)B('#7c613e',i,-3,1,6);
      B('#d8b37d',-5,-4,10,1);B('#524438',-5,3,10,1);
    }else if(m.kind==='rope'){
      B('#716148',-5,-4,10,8);B('#bea371',-4,-4,8,1);
      B('#bea371',-5,-3,2,6);B('#bea371',3,-3,2,6);B('#bea371',-4,3,8,1);
      B('#a48358',-2,-1,4,2);B('#a48358',4,2,3,1);
    }else if(m.kind==='repair'){
      B('#7c6549',-6,-5,12,10);B('#c4a376',-5,-4,10,8);
      B('#6c767a',-3,-2,6,2);B('#79603f',2,-1,2,4);
      B('#6d5542',-4,2,7,1);B('#e0c795',-4,-3,8,1);
    }else{
      B('#7e6a51',-5,-6,2,12);B('#7e6a51',3,-6,2,12);
      for(let i=-4;i<=4;i+=4){B('#bfa577',-5,i,2,1);B('#bfa577',3,i,2,1);}
    }
  }};
 });
}
