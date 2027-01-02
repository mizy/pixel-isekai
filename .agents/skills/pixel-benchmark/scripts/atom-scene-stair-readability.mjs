// Local art-direction reading of declared tread and riser contrasts, not a depth or walkability test.
export const stairContract=Object.freeze({id:'dot-ts-stone-stairs',x:[26,38],bands:[[[31,33],[33,36]],[[36,38],[38,41]],[[41,43],[43,46]],[[47,49],[49,52]],[[52,54],[54,57]]],minRelativeContrast:.20,minOpaqueCoverage: .95});
const luminance=(data,i)=>(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722)/255;
const median=a=>{const v=[...a].sort((a,b)=>a-b);return v.length?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:0};
function band(im,d,[y0,y1]){
 const values=[];let total=0;for(let y=y0*d;y<y1*d;y++)for(let x=stairContract.x[0]*d;x<stairContract.x[1]*d;x++){const i=(y*im.width+x)*4;total++;if(im.data[i+3]>=224)values.push(luminance(im.data,i));}return{luma:median(values),coverage:values.length/total,count:values.length,total};
}
export function auditStair(im,density){
 if(![1,4].includes(density)||im.width!==64*density||im.height!==64*density)return{density,status:'PENDING',bands:[]};
 const bands=stairContract.bands.map(([top,bottom])=>{const tread=band(im,density,top),riser=band(im,density,bottom),relativeContrast=tread.luma? (tread.luma-riser.luma)/Math.max(tread.luma,riser.luma):0;
 return {top,bottom,tread,riser,relativeContrast,status:relativeContrast>=stairContract.minRelativeContrast&&Math.min(tread.coverage,riser.coverage)>=stairContract.minOpaqueCoverage?'OBSERVED':'FAIL'};});
 return{density,bands,status:bands.every(b=>b.status==='OBSERVED')?'OBSERVED':'FAIL'};
}
export function alterStair(im,density,mode){
 const data=Uint8ClampedArray.from(im.data);
 if(['dim','warm'].includes(mode)){for(let i=0;i<data.length;i+=4){for(let c=0;c<3;c++)data[i+c]*=mode==='dim'?.72:[1.08,.97,.84][c];}return{...im,data};}
 if(!['flat','inverted'].includes(mode))throw Error('unsupported stair variation');
 for(let y=31;y<57;y++){const l=band(im,density,[y,y+1]).luma,target=mode==='flat'?.51:1-l,delta=(target-l)*255;
  for(let yy=y*density;yy<(y+1)*density;yy++)for(let x=stairContract.x[0]*density;x<stairContract.x[1]*density;x++)for(let c=0;c<3;c++){const i=(yy*im.width+x)*4+c;data[i]=Math.max(0,Math.min(255,data[i]+delta));}
 }
 return{...im,data};
}
export function evaluateStair(low,high,hashes,genericScore){
 const samples=[auditStair(low,1),auditStair(high,4)],variants=['dim','warm','flat','inverted'].map(mode=>{const l=alterStair(low,1,mode),h=alterStair(high,4,mode);return{mode,samples:[auditStair(l,1),auditStair(h,4)],genericScore:genericScore(l,h)}});
 return{schema:'scene-stair-readability-v1',id:stairContract.id,contract:stairContract,sourceHashes:hashes,samples,variants,status:samples.every(s=>s.status==='OBSERVED')?'OBSERVED':'FAIL'};
}
export function stairReadabilityStatus(row){
 if(row?.schema!=='scene-stair-readability-v1'||row.id!==stairContract.id||row.status!=='OBSERVED'||JSON.stringify(row.contract)!==JSON.stringify(stairContract)||!['low','high'].every(k=>/^[a-f0-9]{64}$/.test(row.sourceHashes?.[k]))||row.samples?.length!==2||row.variants?.length!==4)return'PENDING';
 function check(s,d,expected){return s?.density===d&&s.bands?.length===5&&s.status===expected&&s.bands.every((b,i)=>{
 const [top,bottom]=stairContract.bands[i],valid=(z,rect)=>{const total=(rect[1]-rect[0])*(stairContract.x[1]-stairContract.x[0])*d*d;return z.total===total&&Number.isInteger(z.count)&&z.count>=0&&z.count<=total&&z.coverage===z.count/total&&z.coverage>=stairContract.minOpaqueCoverage&&Number.isFinite(z.luma)&&z.luma>=0&&z.luma<=1;};
 if(JSON.stringify(b.top)!==JSON.stringify(top)||JSON.stringify(b.bottom)!==JSON.stringify(bottom)||!valid(b.tread,top)||!valid(b.riser,bottom))return false;
 const contrast=b.tread.luma?(b.tread.luma-b.riser.luma)/Math.max(b.tread.luma,b.riser.luma):0;return b.relativeContrast===contrast&&b.status===(contrast>=stairContract.minRelativeContrast?'OBSERVED':'FAIL')&&(expected==='OBSERVED'?b.status==='OBSERVED':b.status==='FAIL');
 });}
 return row.samples.every((x,i)=>check(x,[1,4][i],'OBSERVED'))&&row.variants.every((v,i)=>v.mode===['dim','warm','flat','inverted'][i]&&v.genericScore===100&&v.samples?.length===2&&v.samples.every((x,j)=>check(x,[1,4][j],i<2?'OBSERVED':'FAIL')))?'OBSERVED':'PENDING';
}
