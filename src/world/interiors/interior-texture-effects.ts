/** Actual source material effects. The caller's original source pixels own
 * every animated visual; no simple hand-drawn steam, sparks or glow shapes. */
export type InteriorTexture=Readonly<{img:CanvasImageSource;logicalWidth:number;logicalHeight:number;anchor:Readonly<{x:number;y:number}>}>;
type C=CanvasRenderingContext2D;
export function paintSteamTexture(c:C,texture:InteriorTexture|undefined,x:number,y:number,s:number,time:number,large:boolean){
 if(!texture)return;const count=large?2:1,w=large?10:6,h=large?20:11,period=large?.68:.85;
 c.save();c.imageSmoothingEnabled=false;
 for(let i=0;i<count;i++){
  const p=((time*period+i/count)%1+1)%1,opacity=.61*Math.sin(Math.PI*p),width=(w+2*p)*s,height=(h+4*p)*s,dx=(i-(count-1)/2)*(large?7:4)*s;
  c.globalAlpha=opacity;
  // Rising real translucent source wisp, upper rows sway according to their
  // distance from the vessel; bottom is fixed to the physical soup surface.
  const steps=4,sw=texture.logicalWidth*3,sh=texture.logicalHeight*3;
  for(let j=0;j<steps;j++){const a=j/steps,b=(j+1)/steps,sy=Math.round(a*sh),end=Math.round(b*sh),drift=Math.sin(p*Math.PI*2+j*.5+i)*Math.pow(1-a,1.5)*1.7*s;c.drawImage(texture.img,0,sy,sw,end-sy,x+dx-width/2+drift,y-height-p*3*s+height*a,width,height*(b-a));}
 }
 c.restore();
}
/** Sample original source pixels with a subtle anchored phase deformation.
 * All coordinates are logical sprite pixels, multiplied by the existing x3 atlas contract. */
export function paintInteriorMaterialTexture(c:C,source:InteriorTexture|undefined,x:number,y:number,s:number,region:readonly [number,number,number,number],time:number,mode:'glow'|'ripple'|'flame'|'paper'){
 if(!source)return;const [u,v,w,h]=region;if(u<0||v<0||u+w>source.logicalWidth||v+h>source.logicalHeight)return;
 const l=x+(u-source.anchor.x)*s,t=y+(v-source.anchor.y)*s,pulse=(Math.sin(time*5.2)+Math.sin(time*8.3)*.35)/1.35;
 c.save();c.imageSmoothingEnabled=false;
 if(mode==='glow'){c.globalAlpha=.20+.13*pulse;c.globalCompositeOperation='screen';c.drawImage(source.img,u*3,v*3,w*3,h*3,l,t,w*s,h*s);}
 else if(mode==='paper'){const lift=Math.max(0,Math.sin(time*3.4))*1.6*s;c.drawImage(source.img,u*3,v*3,w*3,h*3,l,t-lift,w*s,h*s);}
 else if(mode==='ripple'){
  const mid=Math.floor(w/2),shift=Math.round(Math.sin(time*2.6));c.globalAlpha=.64;c.drawImage(source.img,u*3,v*3,mid*3,h*3,l,t,(mid+shift)*s,h*s);c.drawImage(source.img,(u+mid)*3,v*3,(w-mid)*3,h*3,l+(mid+shift)*s,t,(w-mid-shift)*s,h*s);
 }else{
  const mid=Math.floor(h/2),shift=Math.round(Math.sin(time*6.1));c.globalAlpha=.75+.13*pulse;c.drawImage(source.img,u*3,v*3,w*3,mid*3,l,t,w*s,(mid+shift)*s);c.drawImage(source.img,u*3,(v+mid)*3,w*3,(h-mid)*3,l,t+(mid+shift)*s,w*s,(h-mid-shift)*s);
 }
 c.restore();
}
