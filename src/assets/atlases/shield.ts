// Render each view once into the shared character texture. The rim and raised boss
// have independent depth so they stay visible with the face almost edge-on.
export function bindShield(c: CanvasRenderingContext2D, top: number) {
  const iron = ['#1b1c32','#343850','#515970','#7b8595','#b1bac1','#ede4c8'];
  const brass = ['#402537','#68402e','#956137','#c98b43','#efbc68','#ffe8a1'];
  const oak = ['#321e30','#52303a','#704039','#92523a','#ae693e','#d28b50'];
  const shade = (colors:string[], n:number) => colors[Math.max(0,Math.min(5,Math.floor(n)))];
  function paint(slot:number, width:number, reverse=false) {
    const left=slot*48;
    const depth=Math.sqrt(1-width*width);
    const face=depth*(reverse?-2:2);
    for (let y=0;y<48;y++) for (let x=0;x<48;x++) {
      const u=x-23.5, v=y-23.5;
      const a=(u-face)/width;
      const r=Math.hypot(a,v);
      const light=(-a*.46-v*.86)/Math.max(1,r);
      const plank=Math.floor((a+18)/7);
      const grain=Math.sin(Math.floor(a)*17+Math.floor(v/6)*.5);
      let color:string|undefined;
      if (Math.hypot(Math.max(0,Math.abs(u)-2*depth)/width,v)<=22)
        color=shade(iron,1.7-v*.04);
      if (r<21) {
        color=shade(iron,3+light*2.5);
        if (r<19.3) color=shade(brass,3.4+light*2);
        if (r<18) color=iron[1];
        if (r<16.5) {
          color=shade(oak,3.6-v*.065+grain*.65-(plank%2)*.5-(reverse?1:0));
          if (Math.abs(a+18-plank*7)<1) color=oak[1];
          if (reverse) {
            if (Math.abs(v)<3 || Math.abs(Math.abs(a)-10)<2) color=oak[0];
            if (Math.abs(v)<2) color=shade(oak,3-v);
          } else {
            const spoke=Math.min(Math.abs(a),Math.abs(v));
            if (spoke<2.5) color=iron[0];
            if (spoke<1.6) color=shade(iron,3-v*.09);
            if (Math.abs(r-13)<1.6 && spoke<1.4) color=brass[4];
          }
        }
        if (!reverse && r<9) color=iron[0];
        if (!reverse && r<7.8) color=shade(brass,3+light*2);
      }
      if (!reverse) {
        const boss=Math.hypot((u-face-2*depth)/(.55+.45*width),v);
        if (boss<6.3) color=iron[0];
        if (boss<5.3) color=shade(iron,5.8-Math.hypot(u-face-2*depth+1.5,v+2)*.66);
      }
      if (!color) continue;
      c.fillStyle=color;
      c.fillRect(left+x,top+y,1,1);
    }
    return Object.freeze({x:left,y:top,width:48,height:48,pivotX:24,pivotY:24,u:0,v:0});
  }
  return Object.freeze({
    face:paint(0,1), reverse:paint(1,1,true), side:paint(2,.27),
    frontAngle:paint(3,.68), backAngle:paint(4,.68,true),
  });
}
