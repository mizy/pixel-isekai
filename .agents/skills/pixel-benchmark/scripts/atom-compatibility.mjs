import { silhouette } from './atom-metrics.mjs';
import { lowerScore, measure } from './atom-quality.mjs';
export const adjacent=[['face','hair'],['hair','hat'],['coat','skirt'],['socks','shoes']];
/** Quick builds deterministic reciprocal coverage, batch/full exercise every adjacent cross-product.
 * This is candidate compatibility exploration, not a claim that all artistic combinations are legal.
 */
export function pairMatrix(catalog,profile='quick'){
  const pairs=[];
  for(const [a,b] of adjacent){
    const x=Object.keys(catalog[a]??{}).sort(),y=Object.keys(catalog[b]??{}).sort();
    if(!x.length||!y.length)continue;
    const seen=new Set();
    const add=(i,j)=>{
      const key=x[i]+'|'+y[j];if(seen.has(key))return;seen.add(key);
      pairs.push({left:{slot:a,id:x[i]},right:{slot:b,id:y[j]},key:a+'/'+x[i]+' + '+b+'/'+y[j]});
    };
    if(profile!=='quick')for(let i=0;i<x.length;i++)for(let j=0;j<y.length;j++)add(i,j);
    else {
      for(let i=0;i<x.length;i++)for(let k=0;k<Math.min(2,y.length);k++)add(i,(i+k)%y.length);
      for(let j=0;j<y.length;j++)for(let k=0;k<Math.min(2,x.length);k++)add((j+k)%x.length,j);
    }
  }
  return pairs;
}
export function compositeCompatibility(pairPixels,aPixels,bPixels,width,sample){
  const a=silhouette(aPixels,width),b=silhouette(bPixels,width),combo=silhouette(pairPixels,width);
  if(!a.area||!b.area||!combo.area)return {pending:{sample,reason:'empty candidate or single-slot control silhouette'},a,b,combo};
  const delta=Math.max(0,combo.detached-Math.max(a.detached,b.detached))*100;
  // Preserve larger intentionally detached ornaments already present in either single-slot control.
  // Unapproved designs remain diagnostic; this function cannot excuse actual source/coverage failures.
  const m=measure('assembly.compatibility',delta,sample+'/new-detached-percent',{
    score:lowerScore(delta,[.1,1,4]),unit:'percentage point excess detached alpha',reason:'candidate pair vs both single-slot controls'
  });
  return {measurement:m,a,b,combo};
}
