// Each painter owns a small, immutable-after-baking sheet. Sampling a pose never
// consumes gameplay randomness or advances a second clock.
const size=64;
function grain(x:number,y:number) {
  let n=Math.imul(x,374761393)+Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x:number,y:number) {
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
  return (grain(i,j)*(1-u)+grain(i+1,j)*u)*(1-v)+(grain(i,j+1)*(1-u)+grain(i+1,j+1)*u)*v;
}
function dustSheet(ctx:CanvasRenderingContext2D) {
  const sheet=ctx.canvas.ownerDocument?.createElement('canvas')??new OffscreenCanvas(size*3,size);
  sheet.width=size*3;sheet.height=size;
  const c=sheet.getContext('2d')!;
  const image=c.createImageData(sheet.width,size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(i+.5)/32-1,y=(j+.5)/32-1;
    const n=noise(i/12,j/9)*.56+noise(i/5,j/4)*.28+grain(i,j)*.16;
    const rim=Math.max(0,1-x*x-y*y);
    // Dark umber underside, sunlit ochre tips and broken, curling wisps.
    const lift=n-y*.32;
    const curl=y-.48*x*x+.18+.34*(n-.5);
    const alpha=[
      Math.min(1,Math.max(0,(rim+n*.95-.83)*2.1))*rim,
      Math.exp(-curl*curl*96)*rim*Math.max(0,n*2-.36),
      Math.min(1,Math.max(0,(rim+n*.6-.87)*6)),
    ];
    for(let k=0;k<3;k++){
      const p=4*(j*sheet.width+i+k*size);
      image.data[p]=k===1?255:110+lift*202;
      image.data[p+1]=k===1?236:58+lift*187;
      image.data[p+2]=k===1?182:33+lift*109;
      image.data[p+3]=alpha[k]*255;
    }
  }
  c.putImageData(image,0,0);
  return sheet;
}

export function createEliteDust(){
  let sheet:ReturnType<typeof dustSheet>|undefined;
  return function paint(c:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,low:boolean){
    sheet??=dustSheet(c);
    const texture=sheet;
    const strength=.52+.48*t, time=t*(.68+.86*t);
    c.save();
    c.translate(x,y);
    c.imageSmoothingEnabled=true;
    // Each stamp fits inside the live strike. Keep a clear channel through
    // the actor's upper body and leave the ground visible between gusts.
    function stamp(k:number,a:number,d:number,w:number,h:number,angle:number,opacity:number){
      const u=Math.cos(a)*d,v=Math.sin(a)*d;
      const scale=r*Math.min(1,2*(1-d)/Math.hypot(w,h));
      c.save();
      c.translate(u*r,v*r);
      c.rotate(angle);
      c.globalAlpha=opacity * (v < 0 && Math.abs(u) < .42 ? .18 : 1);
      c.drawImage(texture,k*size,0,size,size,-w*scale/2,-h*scale/2,w*scale,h*scale);
      c.restore();
    }
    for(let i=0;i<(low?13:21);i++){
      const seed=grain(i,3),age=(grain(i,9)+time*(.68+seed*.31))%1;
      const a=i*2.4+.52*seed+age*.39;
      const d=.84-age*(.26+seed*.37);
      const fade=Math.sin(age*Math.PI);
      stamp(0,a,d,.62+seed*.38,.38+age*.29,a+.97,strength*fade);
      if(i%3===0)stamp(1,a,d,.75,.43,a+.91,.91*fade*strength);
    }
    for(let i=0;i<(low?16:30);i++){
      const age=(grain(i,1)+time*(.78+grain(i,2)*.45))%1;
      const a=i*2.4+grain(i,4)+age*.29;
      stamp(2,a,.96-.67*age,.07+grain(i,7)*.08,.064,a+.39,Math.sin(Math.PI*age)*(.74+.26*t));
    }
    c.restore();
  };
}
