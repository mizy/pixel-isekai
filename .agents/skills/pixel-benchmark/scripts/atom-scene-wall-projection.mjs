// Wall-local alpha projection only; floor contact and physically lit scene are separate contracts.
import assert from 'node:assert/strict';
const fields=['dimensions','notClipped','coverage','lightOffset','opacity'];
function centroid(im){assert(Number.isInteger(im.width)&&Number.isInteger(im.height)&&im.width>0&&im.height>0&&im.data?.length===im.width*im.height*4,'decoded RGBA required');let n=0,x=0,y=0,edge=0,peak=0;for(let j=0;j<im.height;j++)for(let i=0;i<im.width;i++){const a=im.data[(j*im.width+i)*4+3];n+=a;x+=i*a;y+=j*a;peak=Math.max(peak,a);if((i===0||j===0||i===im.width-1||j===im.height-1)&&a>8)edge++;}return {n,x:n?x/n:null,y:n?y/n:null,edge,peak};}
export function auditWallProjection(caster,shadow,d,offset=[2,2.5]){
 assert(Number.isInteger(d)&&d>0&&offset.length===2&&offset.every(Number.isFinite),'declared density and wall offset required');
 const a=centroid(caster),b=centroid(shadow),dx=a.n&&b.n?(b.x-a.x)/d:null,dy=a.n&&b.n?(b.y-a.y)/d:null,ratio=a.n?b.n/a.n:null;
 const facts={dimensions:caster.width===shadow.width&&caster.height===shadow.height,notClipped:b.edge===0,coverage:ratio!==null&&ratio>=.15&&ratio<=.36,lightOffset:dx!==null&&dy!==null&&Math.abs(dx-offset[0])<=.4&&Math.abs(dy-offset[1])<=.5,opacity:b.peak>=30&&b.peak<=90};
 return {density:d,fields:facts,score:20*Object.values(facts).filter(Boolean).length,status:Object.values(facts).every(Boolean)?'OBSERVED':'FAIL',dx,dy,peak:b.peak,alphaRatio:ratio,edge:b.edge};
}
export function isMeasuredWallProjection(p){return p?.status==='OBSERVED'&&p.structuralScore===100&&Array.isArray(p.samples)&&p.samples.length===2&&p.samples.map(s=>s.density).join(',')==='1,4'&&p.samples.every(s=>s.status==='OBSERVED'&&s.score===100&&Object.keys(s.fields??{}).length===fields.length&&fields.every(k=>s.fields[k]===true)&&Number.isFinite(s.dx)&&Number.isFinite(s.dy)&&s.edge===0&&s.peak>=30&&s.peak<=90&&s.alphaRatio>=.15&&s.alphaRatio<=.36);}
