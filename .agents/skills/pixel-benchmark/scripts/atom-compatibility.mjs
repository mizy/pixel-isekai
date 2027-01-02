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
  const a=aPixels?.area!==undefined?aPixels:silhouette(aPixels,width),b=bPixels?.area!==undefined?bPixels:silhouette(bPixels,width),combo=silhouette(pairPixels,width);
  if(!a.area||!b.area||!combo.area)return {pending:{sample,reason:'empty candidate or single-slot control silhouette'},a,b,combo};
  const delta=Math.max(0,combo.detached-Math.max(a.detached,b.detached))*100;
  // Preserve larger intentionally detached ornaments already present in either single-slot control.
  // Unapproved designs remain diagnostic; this function cannot excuse actual source/coverage failures.
  const m=measure('assembly.compatibility',delta,sample+'/new-detached-percent',{
    score:lowerScore(delta,[.1,1,4]),unit:'percentage point excess detached alpha',reason:'candidate pair vs both single-slot controls'
  });
  return {measurement:m,a,b,combo};
}

// Keep the unified atom runner focused on the legacy/native rendering contract.
export async function pairCompatibilityBench({lib,profile,hosts,render,directions,extra,selected=()=>true,bodyScope=['male','female']}) {
  const matrix=pairMatrix(lib.catalog,profile).filter(p=>[p.left,p.right].some(x=>selected(x.slot+'/'+x.id))),pairs=[],cache=new Map();
  const start=performance.now();
  function single(cell,slot,id,i){
    const key=[cell,slot,id,i].join(':');
    if(!cache.has(key))cache.set(key,silhouette(render(cell,{[slot]:id},i),192));
    return cache.get(key);
  }
  for(const pair of matrix){
    const a=pair.left,b=pair.right,slots={[a.slot]:a.id,[b.slot]:b.id};
    const records=[];await lib.prepare(slots);
    const views=profile==='quick'?[0,1,4]:[0,1,2,3,4,5,6,7];
    for(const [k,cell] of hosts.entries())for(const i of views){
      const body=bodyScope[k],tag=pair.key+'/'+body+'/'+directions[i]+'/run:.25';
      const result=compositeCompatibility(render(cell,slots,i),single(cell,a.slot,a.id,i),single(cell,b.slot,b.id,i),192,tag);
      if(result.measurement)for(const item of [a,b]){const key=item.slot+'/'+item.id;(extra[key]??=[]).push(result.measurement);}
      records.push({host:body,direction:directions[i],...result});
    }
    pairs.push({...pair,records});
  }
  return {matrix,pairs,pairMs:performance.now()-start};
}
