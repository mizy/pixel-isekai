/** Original pixel portrait/body shared by the world prop and the dialogue card. */
export function paintFerryman(ctx:CanvasRenderingContext2D,x:number,y:number){
  const pixel=(dx:number,dy:number,color:string,w:number,h:number)=>{
    ctx.fillStyle=color;ctx.fillRect(Math.round(x+dx),Math.round(y+dy),w,h);
  };
  pixel(-7,-3,'#273344',14,5);
  pixel(-5,-5,'#202839',4,6);pixel(1,-5,'#202839',4,6);
  pixel(-7,-17,'#516476',14,13);pixel(-4,-18,'#b7c6c2',8,6);
  pixel(-5,-22,'#d0b5a0',10,6);pixel(-2,-19,'#303b45',1,1);pixel(2,-19,'#303b45',1,1);
  pixel(-9,-23,'#554b57',18,3);pixel(-5,-27,'#837b78',10,5);
  pixel(9,-22,'#9a8264',2,24);pixel(8,-1,'#c1a78a',4,7);
}
