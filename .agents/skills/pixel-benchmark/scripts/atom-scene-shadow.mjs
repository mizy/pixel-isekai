// Actual alpha-layer measurements for scene-factory furniture shadows.
// Game-screen light direction is authored upper-left; not a physical renderer.
const finite=Number.isFinite,vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
function validate(im){if(!Number.isInteger(im?.width)||!Number.isInteger(im?.height)||im.width<1||im.height<1||im.data?.length!==im.width*im.height*4)throw Error('decoded RGBA required');}
export function shadowFacts(im,rect,density){
 validate(im);if(!vec(rect,4)||rect[2]<=0||rect[3]<=0||!finite(density)||density<=0)throw Error('authored receiver rect and density required');
 let mass=0,mx=0,my=0,peak=0,visible=0;
 for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){const a=im.data[(y*im.width+x)*4+3];mass+=a;mx+=a*(rect[0]+(x+.5)/density);my+=a*(rect[1]+(y+.5)/density);peak=Math.max(peak,a);if(a>=10)visible++;}
 return {shape:im.width===rect[2]*density&&im.height===rect[3]*density,peak,visible,mass:mass/(density*density),centroid:mass?[mx/mass,my/mass]:null};
}
const sampleAlpha=(im,rect,density,x,y)=>{
 const i=Math.floor((x-rect[0])*density),j=Math.floor((y-rect[1])*density);return i>=0&&j>=0&&i<im.width&&j<im.height?im.data[(j*im.width+i)*4+3]:0;
};
export function contactSupport(caster,contact,rect,density,anchor,flat){
 validate(caster);validate(contact);if(!vec(rect,4)||!vec(anchor,2)||!finite(density)||density<=0)throw Error('fixed scene anchor');
 let count=0,covered=0;
 if(flat){
  for(let y=0;y<caster.height;y++)for(let x=0;x<caster.width;x++)if(caster.data[(y*caster.width+x)*4+3]>96){count++;if(sampleAlpha(contact,rect,density,(x+.5)/density,(y+.5)/density)>=10)covered++;}
 }else {
  const fy=Math.round(anchor[1]*density),top=Math.max(0,fy-9*density),bottom=Math.min(caster.height-1,fy);
  for(let x=0;x<caster.width;x++){
   let support=0;for(let y=top;y<=bottom;y++)support=Math.max(support,caster.data[(y*caster.width+x)*4+3]);if(support<=76)continue;
   count++;let alpha=0;for(let y=fy-2*density;y<fy+3*density;y++)alpha=Math.max(alpha,sampleAlpha(contact,rect,density,(x+.5)/density,(y+.5)/density));if(alpha>=10)covered++;
  }
 }
 return {count,covered,coverage:count?covered/count:null};
}
export function auditShadowAsset({id,anchor,light,flat=false,castRect,contactRect,caster,cast,contact,density}){
 if(!vec(light,2)||Math.hypot(...light)===0)throw Error('nonzero authored light direction required');
 const ca=shadowFacts(cast,castRect,density),co=shadowFacts(contact,contactRect,density),support=contactSupport(caster,contact,contactRect,density,anchor,flat);
 const delta=ca.centroid&&co.centroid?ca.centroid.map((v,i)=>v-co.centroid[i]):null;
 const direction=delta?-(delta[0]*light[0]+delta[1]*light[1])/Math.hypot(...light):null;
 const away=delta?direction>0&&light.every((v,i)=>Math.abs(v)<1e-6||delta[i]*v<0):false;
 const shape=ca.shape&&co.shape,opacity=ca.peak>15&&co.peak>15,coverage=finite(support.coverage)&&support.coverage>=.9;
 const passes=[[20,shape],[20,opacity],[35,coverage],[25,away]],score=passes.reduce((n,[w,p])=>n+(p?w:0),0);
 return {id,density,flat,structuralScore:score,status:!support.count?'NOT_COVERED':passes.every(([,p])=>p)?'OBSERVED':'FAIL',shape,opacity,coverage,directionAway:away,cast:ca,contact:co,support,delta,direction,note:'Proposed screen-space receiver structural checks only; no judgement of aesthetic light, physical lighting, runtime map or official asset approval.'};
}
