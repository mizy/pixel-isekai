// Asset-specific authored material readability; not a universal palette or aesthetic score.
import assert from 'node:assert/strict';
const finite=x=>Number.isFinite(x);
function within(x,y,[a,b,w,h],d){return x>=a*d&&y>=b*d&&x<(a+w)*d&&y<(b+h)*d}
export function auditMaterialAccent(im,d,c){
 assert(Number.isInteger(im.width)&&Number.isInteger(im.height)&&im.data?.length===im.width*im.height*4&&Number.isInteger(d)&&d>0);
 for(const r of [c.roi,c.context])assert(r.length===4&&r.every(Number.isInteger)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&(r[0]+r[2])*d<=im.width&&(r[1]+r[3])*d<=im.height);
 assert(c.roi[0]>=c.context[0]&&c.roi[1]>=c.context[1]&&c.roi[0]+c.roi[2]<=c.context[0]+c.context[2]&&c.roi[1]+c.roi[3]<=c.context[1]+c.context[3]);
 assert(c.minCoverage>=0&&c.minCoverage<=1&&c.maxContext>=0&&c.maxContext<=1&&c.minContrast>=0&&c.minContrast<=1&&c.minOpacity>=0&&c.minOpacity<=1);
 assert(c.signature==='jade-cyan-green-dominance-v1','explicit named material signature required');
 let inTotal=0,inOpaque=0,inMatched=0,outTotal=0,outOpaque=0,outMatched=0;
 for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){
  if(!within(x,y,c.context,d))continue;const k=(y*im.width+x)*4,[r,g,b,a]=im.data.slice(k,k+4),inside=within(x,y,c.roi,d),opaque=a>=128,match=opaque&&g-r>8&&b-r>0;
  if(inside){inTotal++;if(opaque)inOpaque++;if(match)inMatched++;}else{outTotal++;if(opaque)outOpaque++;if(match)outMatched++;}
 }
 assert(inTotal>0&&outTotal>0);const coverage=inMatched/inTotal,contextCoverage=outMatched/outTotal,contrast=coverage-contextCoverage,opacity=inOpaque/inTotal,fields={accentPresent:coverage>=c.minCoverage,notSpilling:contextCoverage<=c.maxContext,localContrast:contrast>=c.minContrast,opaqueSupport:opacity>=c.minOpacity};
 return {density:d,status:Object.values(fields).every(Boolean)?'OBSERVED':'FAIL',fields,coverage,contextCoverage,contrast,opacity,inTotal,inOpaque,inMatched,outTotal,outOpaque,outMatched};
}
export function materialAccentStatus(e){
 if(!e||e.status!=='OBSERVED'||!Array.isArray(e.samples)||e.samples.length!==2||e.samples.map(x=>x.density).join(',')!=='1,4')return 'PENDING';
 const c=e.contract;if(!c||c.signature!=='jade-cyan-green-dominance-v1'||!['minCoverage','maxContext','minContrast','minOpacity'].every(k=>finite(c[k])&&c[k]>=0&&c[k]<=1))return 'PENDING';
 if(!e.samples.every(s=>s.status==='OBSERVED'&&['accentPresent','notSpilling','localContrast','opaqueSupport'].every(k=>s.fields?.[k]===true)&&['coverage','contextCoverage','contrast','opacity'].every(k=>finite(s[k]))&&['inTotal','outTotal','inMatched','outMatched','inOpaque','outOpaque'].every(k=>Number.isInteger(s[k])&&s[k]>=0)&&s.inTotal>0&&s.outTotal>0&&s.inMatched<=s.inOpaque&&s.inOpaque<=s.inTotal&&s.outMatched<=s.outOpaque&&s.outOpaque<=s.outTotal&&s.coverage===s.inMatched/s.inTotal&&s.contextCoverage===s.outMatched/s.outTotal&&s.opacity===s.inOpaque/s.inTotal&&s.contrast===s.coverage-s.contextCoverage&&s.coverage>=c.minCoverage&&s.contextCoverage<=c.maxContext&&s.contrast>=c.minContrast&&s.opacity>=c.minOpacity))return 'PENDING';
 return 'OBSERVED';
}

// Explicit author-declared two features; never infer them from a candidate score.
export const dungeonAccents=Object.freeze(Object.fromEntries(Object.entries({'dot-df-jade-chest':{roi:[20,36,10,9],context:[16,32,19,17]},'dot-df-rune-pillar':{roi:[29,18,6,23],context:[24,14,16,30]}}).map(([id,r])=>[id,Object.freeze({...r,minCoverage:.2,maxContext:.08,minContrast:.18,minOpacity:.9,signature:'jade-cyan-green-dominance-v1'})])));
export function alterMaterialAccent(im,d,c,mode){
 assert(['flat','spill'].includes(mode));const data=new Uint8ClampedArray(im.data),[x,y,w,h]=mode==='spill'?c.context:c.roi;
 for(let j=y*d;j<(y+h)*d;j++)for(let i=x*d;i<(x+w)*d;i++){const k=(j*im.width+i)*4;if(data[k+3]<128)continue;const inR=within(i,j,c.roi,d);
  if(mode==='flat'){const n=Math.round(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]);data[k]=data[k+1]=data[k+2]=n;}else if(!inR){data[k]=45;data[k+1]=95;data[k+2]=83;}
 }return {...im,data};
}
