// Independent readback of scene-factory terrain PNGs, not the packer's own
// recorded edgeCheck. Static tiles have no character/motion reference.
const SIDES={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]},opposite={N:'S',E:'W',S:'N',W:'E'};
const bits={N:1,E:2,S:4,W:8};
function validateImage(img){if(!Number.isInteger(img?.width)||!Number.isInteger(img?.height)||img.width<2||img.height<2||img.data?.length!==img.width*img.height*4)throw Error('decoded RGBA required');}
export function edgeMetrics(a,b,side){
 validateImage(a);validateImage(b);if(!SIDES[side]||a.width!==b.width||a.height!==b.height)throw Error('matching tile dimensions required');
 const n=side==='N'||side==='S'?a.width:a.height;
 function idx(img,s,i,inner){const x=s==='W'?inner:s==='E'?img.width-1-inner:i,y=s==='N'?inner:s==='S'?img.height-1-inner:i;return (y*img.width+x)*4;}
 let max=0,sum=0,gradient=0,nChannels=0;
 for(let i=0;i<n;i++){
  const p=idx(a,side,i,0),p1=idx(a,side,i,1),q=idx(b,opposite[side],i,0),q1=idx(b,opposite[side],i,1);
  for(let c=0;c<4;c++){const d=Math.abs(a.data[p+c]-b.data[q+c]);max=Math.max(max,d);sum+=d;if(c<3){gradient+=Math.abs((a.data[p+c]-a.data[p1+c])-(b.data[q1+c]-b.data[q+c]));nChannels++;}}
 }
 return {pixels:n,maxChannelDifference:max,totalDifference:sum,gradientMismatchMean:gradient/nChannels};
}
function integrity(img,density,logical=[48,48]){
 validateImage(img);let transparent=0,empty=0;for(let i=3;i<img.data.length;i+=4){if(img.data[i]<255)transparent++;if(img.data[i]===0)empty++;}
 return {expected:[logical[0]*density,logical[1]*density],actual:[img.width,img.height],dimensions:img.width===logical[0]*density&&img.height===logical[1]*density,transparent,empty,opaque:transparent===0};
}
export function auditTerrain(manifest,images){
 const records=[...manifest.materials.map(x=>({...x,kind:'material'})),...manifest.grassVariants.map(x=>({...x,kind:'variant'})),...manifest.routes.map(x=>({...x,kind:'route'}))];
 const all=new Map(records.map(r=>[r.id,r]));if(all.size!==records.length)throw Error('duplicate terrain ID');
 const results=[];
 for(const r of records){
  const densities=[];
  for(const den of [1,4]){
   const im=images.get(r.id+'/'+den);if(!im)throw Error('missing image '+r.id+'/'+den);
   const shape=integrity(im,den,r.logicalTile??[48,48]),checks=[];
   const compare=(other,side)=>{
    const q=images.get(other+'/'+den);if(!q)throw Error('missing compatible image '+other);
    if(im.width!==q.width||im.height!==q.height){checks.push({other,side,invalidDimensions:true,maxChannelDifference:null});return;}
    checks.push({other,side,...edgeMetrics(im,q,side)});
   };
   if(r.kind==='route'){
    const peers=manifest.routes.filter(x=>x.family===r.family);if(peers.length!==16||new Set(peers.map(x=>x.mask)).size!==16)throw Error('missing cardinal mask coverage '+r.family);
    for(const side of Object.keys(SIDES)){
     for(const x of peers)if(Boolean(r.mask&bits[side])===Boolean(x.mask&bits[opposite[side]]))compare(x.id,side);
     if(!(r.mask&bits[side]))compare('meadow',side);
    }
   }else if(r.kind==='variant'){
    for(const side of Object.keys(SIDES))compare(r.derivedFrom,side);
   }else for(const side of ['E','S'])compare(r.id,side);
   const bad=checks.filter(x=>x.invalidDimensions||x.maxChannelDifference!==0),validChecks=checks.filter(x=>!x.invalidDimensions);
   const worst=validChecks.slice().sort((a,b)=>b.maxChannelDifference-a.maxChannelDifference||b.gradientMismatchMean-a.gradientMismatchMean)[0]??null;
   const gradientWorst=validChecks.length?Math.max(...validChecks.map(x=>x.gradientMismatchMean)):null;
   densities.push({density:den,shape,checks:checks.length,bad:bad.length,worst,gradientWorst,meanGradientMismatch:validChecks.length?validChecks.reduce((n,x)=>n+x.gradientMismatchMean,0)/validChecks.length:null});
  }
  const geometry=densities.every(x=>x.shape.dimensions),texture=densities.every(x=>x.shape.opaque),count=densities.reduce((n,x)=>n+x.checks,0),bad=densities.reduce((n,x)=>n+x.bad,0);
  const score=+(20*(geometry?1:0)+20*(texture?1:0)+60*(count?(count-bad)/count:0)).toFixed(2);
  results.push({id:r.id,kind:r.kind,structuralScore:score,status:geometry&&texture&&!bad?'OBSERVED':'FAIL',geometry,texture,compatibilityEdges:count,badEdges:bad,densities});
 }
 return {schema:'terrain-structural-diagnostic-v1',count:results.length,observed:results.filter(r=>r.status==='OBSERVED').length,failed:results.filter(r=>r.status==='FAIL').length,rows:results,note:'Separate static structural score, not character six-axis score or artistic/lighting certification. Gradient mismatch is reported for review; no uncalibrated hard threshold.'};
}
