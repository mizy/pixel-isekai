// Independent static scene prop quality. Measures actual decoded alpha, not art taste.
const round=n=>Math.round(n*100)/100;
const assert=(c,m)=>{if(!c)throw Error(m)};
function facts(im,density){
 assert(Number.isInteger(im?.width)&&Number.isInteger(im?.height)&&im.width>0&&im.height>0&&im.data?.length===im.width*im.height*4,'decoded RGBA required');
 let occupied=0,opaque=0,edge=0,minX=Infinity,minY=Infinity,maxX=-1,maxY=-1;
 for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){
  const a=im.data[(y*im.width+x)*4+3];if(a>=10&&(x<density||x>=im.width-density||y<density||y>=im.height-density))edge++;
  if(a>=10)occupied++;if(a<128)continue;opaque++;minX=Math.min(x,minX);minY=Math.min(y,minY);maxX=Math.max(x,maxX);maxY=Math.max(y,maxY);
 }
 const bbox=opaque?[minX/density,minY/density,(maxX+1)/density,(maxY+1)/density]:null;
 return {shape:[im.width/density,im.height/density],occupied:occupied/(im.width*im.height),opaque:opaque/(im.width*im.height),edge,bbox};
}
export function auditSceneProp({id,low,high,canvas,anchor,sourceSize,density=4,mount='ground'}){
 assert(Array.isArray(canvas)&&canvas.length===2&&canvas.every(x=>Number.isInteger(x)&&x>0),'positive logical canvas required');
 assert(Array.isArray(anchor)&&anchor.length===2&&anchor.every(Number.isFinite),'explicit source anchor required');
 assert(Number.isInteger(density)&&density>=2,'integer production density required');
 assert(['ground','top','center'].includes(mount),'explicit scene mount role required');
 const a=facts(low,1),b=facts(high,density);
 const dimensions=[a,b].every(x=>x.shape.every((n,i)=>n===canvas[i]));
 const matte=[a,b].every(x=>x.edge===0&&x.opaque>=.1&&x.occupied<=.85);
 const center=b.bbox?(b.bbox[0]+b.bbox[2])/2:null,vertical=b.bbox?(mount==='ground'?b.bbox[3]:mount==='top'?b.bbox[1]:(b.bbox[1]+b.bbox[3])/2):null;
 const anchorDelta=center===null?null:[round(center-anchor[0]),round(vertical-anchor[1])];
 const anchored=anchorDelta!==null&&Math.abs(anchorDelta[0])<=1&&Math.abs(anchorDelta[1])<=1;
 let intersection=0,union=0;
 if(dimensions)for(let y=0;y<canvas[1];y++)for(let x=0;x<canvas[0];x++){
   const av=low.data[(y*low.width+x)*4+3]>=128;let sum=0;
   for(let j=0;j<density;j++)for(let i=0;i<density;i++)sum+=high.data[((y*density+j)*high.width+x*density+i)*4+3];
   const bv=sum/(density*density)>=128;if(av&&bv)intersection++;if(av||bv)union++;
 }
 const iou=union?intersection/union:0,registered=dimensions&&iou>=.95;
 const w=b.bbox?(b.bbox[2]-b.bbox[0])*density:Infinity,h=b.bbox?(b.bbox[3]-b.bbox[1])*density:Infinity;
 const sourceNative=Array.isArray(sourceSize)&&sourceSize.length===2&&sourceSize.every(Number.isFinite)&&sourceSize[0]>=w&&sourceSize[1]>=h;
 const fields={dimensions,matte,anchored,registered,sourceNative};
 const structuralScore=20*dimensions+25*matte+25*anchored+20*registered+10*sourceNative;
 return {id,mount,structuralScore,status:Object.values(fields).every(Boolean)?'OBSERVED':'FAIL',fields,alphaIoU:round(iou*100),anchorDelta,low:a,high:b,sourceSize};
}
