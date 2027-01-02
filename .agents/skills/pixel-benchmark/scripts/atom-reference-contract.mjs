// Expected sample plans are generated from source declarations, fixed profile and
// category rules before reading any result. A candidate contract cannot authorize PASS.
import profiles from '../../../../art-source/actor-parts/bodies/profiles.json' with {type:'json'};
import {interfaceBands} from './atom-material-quality.mjs';
import {motionProfiles,phaseList} from './atom-motion-quality.mjs';
import {metricSpecs} from './atom-quality.mjs';
const native=['down','se','right','ne','up','ne','right','se'];
const dirs=['down','se','right','ne','up','nw','left','sw'];
export function candidateContracts(lib,matrix,profile,referenceDigest,bodyScope=['male','female'],pairedFront=[]){
  const contracts={};
  for(const [slot,items] of Object.entries(lib.catalog))for(const id of Object.keys(items)){
    const expectedSamples=Object.fromEntries(Object.keys(metricSpecs).map(id=>[id,new Set()]));
    const ex={};
    const add=(metric,sample)=>expectedSamples[metric].add(sample);
    for(const dir of native.slice(0,5)){
      add('direction.source',dir);add('geometry.rect',dir);
      for(const bone of Object.keys(lib.items[dir][slot][id]??{}))
        for(const metric of ['texture.integrity','texture.isolated','texture.holes','texture.fringe'])add(metric,dir+'/'+bone);
    }
    if(slot!=='coat')ex['assembly.connection']='not an arm garment; its own interface remains measured by geometry.interface and requiredCoverage';
    if(!['hair','hat','face'].includes(slot))ex['assembly.requiredVisibility']='this slot does not own a head/face region; whole-body compatibility still tested';
    // Face itself requires authored landmark support; no generic substitute.
    for(const body of bodyScope){
      if(['face','hair','hat'].includes(slot))for(const key of ['leftEye','rightEye','mouth'])add('assembly.requiredVisibility',body+'/down/'+key);
      for(let i=0;i<8;i++){
        const pieces=lib.items[native[i]][slot][id],base=body+'/'+dirs[i],tag=base+'/run:.25';
        add('assembly.contribution',base);add('direction.native',base);
        for(const bone of Object.keys(pieces)){
          for(const metric of ['texture.density','geometry.anchor'])add(metric,tag+'/'+bone+'/0');
          if(interfaceBands[slot]?.[bone]){
            add('geometry.interface',tag+'/'+bone);add('assembly.requiredCoverage',tag+'/'+bone);
          }
        }
        if(slot==='coat')for(const side of ['near','far'])for(const k of ['jointGap','shoulderGap'])add('assembly.connection',tag+'/'+side+'/'+k);
        if(profile!=='quick'||[0,1,4].includes(i))add('visual.readability',tag);
        for(const action of Object.keys(motionProfiles[profile])){
          const baseBody=profiles[body].base;
          const n=lib.bases[baseBody].views[native[i]].frames[action]?.length;
          const phases=n?phaseList(action,profile,n):null;
          if(!phases)continue;
          for(let f=0;f<phases.length;f++){
            const t=base+'/'+action+'/'+f;
            add('motion.coverage',t);
            for(const bone of Object.keys(pieces)){
              add('motion.binding',t+'/'+bone+'/0');
              if(f)add('motion.continuity',t+'/'+bone+'/0');
            }
          }
        }
      }
      for(const [a,b] of [[1,7],[2,6],[3,5]])for(const k of ['area','height','width'])
        add('direction.consistency',body+'/'+dirs[a]+'~'+dirs[b]+'/run:.25/'+k);
    }
    for(const p of matrix)if([p.left,p.right].some(u=>u.slot===slot&&u.id===id))
      for(const body of bodyScope)for(const i of (profile==='quick'?[0,1,4]:[0,1,2,3,4,5,6,7]))
        add('assembly.compatibility',p.key+'/'+body+'/'+dirs[i]+'/run:.25/new-detached-percent');
    for(const item of pairedFront.filter(p=>p.target===slot+'/'+id))for(const region of Object.keys(item.regions))add('assembly.requiredVisibility',item.actor+'/paired/down/'+region);
    const expected=Object.fromEntries(Object.entries(expectedSamples).map(([k,v])=>[k,[...v]]));
    contracts[slot+'/'+id]={id:'standard-slot/'+slot,version:1,status:'candidate',profile,bodyScope,
      referenceDigest,expectedSamples:expected,exclusions:ex,
      basis:'existing native body, source declaration, fixed semantic interfaces; human standard approval pending'};
  }
  return contracts;
}
