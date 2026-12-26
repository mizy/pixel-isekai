export function paintCat(c: CanvasRenderingContext2D,x:number,y:number,t:number) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  c.fillStyle='#362242';
  c.fillRect(-6,-5,12,6);
  c.fillStyle='#ffa956';
  c.fillRect(-5,-5,10,5);
  c.fillRect(0,-8,7,6);
  c.fillRect(0,-10,2,3);
  c.fillRect(5,-10,2,3);
  c.fillRect(-7,-6,3,3);
  c.fillRect(-8,-8+Math.round(Math.sin(t*5)),2,4);
  c.fillStyle='#362242';
  for(const i of [1,5]) c.fillRect(i,-6,1,2);
  c.restore();
}

