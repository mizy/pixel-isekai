// Validate a declared no-resampling 4-component reflow on original decoded pixels.
// Coordinate receipts never substitute for actual image coverage.
export function auditSourceReflow(original,atlas,receipt){
 const errors=[],valid=(im)=>Number.isInteger(im?.width)&&Number.isInteger(im.height)&&im.width>0&&im.height>0&&im.data?.length===4*im.width*im.height;
 if(!valid(original)||!valid(atlas)||receipt?.rows?.length!==4)return{status:'REVIEW',errors:['source or mapping coverage']};
 const shape=(b,im)=>Array.isArray(b)&&b.length===4&&b.every(Number.isInteger)&&b[0]>=0&&b[1]>=0&&b[2]>b[0]&&b[3]>b[1]&&b[2]<=im.width&&b[3]<=im.height;
 const seenOld=new Uint8Array(original.width*original.height),seenNew=new Uint8Array(atlas.width*atlas.height);
 const results=[];
 for(const row of receipt.rows){
  const a=row.originalBoundingBox,b=row.reflowBoundingBox;
  if(!shape(a,original)||!shape(b,atlas)||a[2]-a[0]!==b[2]-b[0]||a[3]-a[1]!==b[3]-b[1]){errors.push('not an integer translation');continue;}
  let count=0,changed=0,duplicate=0;
  for(let y=b[1];y<b[3];y++)for(let x=b[0];x<b[2];x++){
   const ni=y*atlas.width+x;if(atlas.data[4*ni+3]<128)continue;
   const oi=(y-b[1]+a[1])*original.width+x-b[0]+a[0];
   if(seenNew[ni]||seenOld[oi])duplicate++;
   seenNew[ni]=seenOld[oi]=1;count++;
   for(let c=0;c<4;c++)if(atlas.data[4*ni+c]!==original.data[4*oi+c]){changed++;break;}
  }
  if(!count||count!==row.exactCorePixels||duplicate||changed)errors.push('incorrect mapped core');
  results.push({count,changed,duplicate});
 }
 let oldCore=0,newCore=0,oldUnmapped=0,newUnmapped=0;
 for(let i=0;i<seenOld.length;i++)if(original.data[4*i+3]>=128){oldCore++;if(!seenOld[i])oldUnmapped++;}
 for(let i=0;i<seenNew.length;i++)if(atlas.data[4*i+3]>=128){newCore++;if(!seenNew[i])newUnmapped++;}
 if(oldCore!==newCore||oldUnmapped||newUnmapped)errors.push('incomplete original or destination core');
 return {status:errors.length?'REVIEW':'OBSERVED',errors,oldCore,newCore,oldUnmapped,newUnmapped,rows:results};
}
