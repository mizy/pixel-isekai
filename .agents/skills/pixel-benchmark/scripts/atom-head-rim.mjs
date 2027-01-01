// Source-local top scalp contour, visible head support only. Actual existing native draw.
import {createCanvas} from '@napi-rs/canvas';
import {texturePoint} from './atom-visibility.mjs';
export function rimSampler(drawSkin){
 const w=320,h=640,c=createCanvas(w,h),g=c.getContext('2d');
 function render(rig,layers){g.clearRect(0,0,w,h);drawSkin(g,{...rig,layers,trail:0,flash:0,echoes:[]});return g.getImageData(0,0,w,h).data;}
 return rig=>{
  const i=rig.layers.findIndex(l=>l.name==='head');if(i<0)return {support:0,covered:0,coverage:0};
  const head=rig.layers[i],face=render(rig,[head]),hair=render(rig,rig.layers.slice(i+1).filter(l=>l.name==='hair'));
  const alpha=(b,u,v)=>{const [px,py]=texturePoint(head,u,v),x=Math.floor(px),y=Math.floor(py);return x>=0&&y>=0&&x<w&&y<h?b[(y*w+x)*4+3]:0};
  let support=0,covered=0;
  for(let j=0;j<=50;j++){const u=.12+.76*j/50;let edge=null;for(let k=0;k<=60;k++){const v=k*.005;if(alpha(face,u,v)>=128){edge=v;break;}}
   if(edge===null)continue;for(const depth of [0,.025]){const v=edge+depth;if(alpha(face,u,v)>=128){support++;if(alpha(hair,u,v)>=128)covered++;}}
  }
  return {support,covered,coverage:support?covered/support*100:0};
 };
}
// Source-aware diagnostic only: deliberate shaved/receding hairlines can use a
// different declared contract; do not interpret this threshold as universal art approval.
export function rimGate(result,{minSupport=80,minCoverage=96}={}){
 if(!Number.isInteger(result?.support)||result.support<minSupport||!Number.isInteger(result?.covered)||result.covered<0||result.covered>result.support||!Number.isFinite(result.coverage)||Math.abs(result.coverage-result.covered/result.support*100)>1e-8)return 'PENDING';
 return result.coverage>=minCoverage?'OBSERVED':'REVIEW';
}
