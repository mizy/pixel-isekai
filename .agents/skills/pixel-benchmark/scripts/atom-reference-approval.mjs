// Explicit reference approval, separate from generated candidate measurements.
// Never derives an approved reference from a benchmark score.
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync,readdirSync } from 'node:fs';
import {join} from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
const here=(name)=>new URL(name,import.meta.url);
const rules=['atoms.mjs','atom-reference-approval.mjs','atom-reference-contract.mjs','atom-layers.mjs','atom-metrics.mjs','atom-arms.mjs','atom-body.mjs','atom-material-quality.mjs','atom-visibility.mjs','atom-registration.mjs','atom-motion-quality.mjs','atom-compatibility.mjs','atom-quality.mjs','atom-quality-legacy.mjs'];
const baseFiles=['src/assets/atlases/bodies.json','public/assets/actors/bodies/male-base.json','public/assets/actors/bodies/male-base.webp','public/assets/actors/bodies/female-base.json','public/assets/actors/bodies/female-base.webp','public/assets/actors/motions/male.json','public/assets/actors/motions/female.json','public/assets/web/dawn-hero.webp','public/assets/actors/production.webp'];
export function referenceFingerprint(animationRevision){
  const h=createHash('sha256');
  // Length-delimited inputs to prevent accidental concatenation ambiguities.
  const push=(id,data)=>{h.update(id+'\0'+data.length+'\0');h.update(data);};
  for(const p of baseFiles)push(p,readFileSync(p));
  const visit=(dir)=>{
    for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const p=join(dir,entry.name);
      if(entry.isDirectory())visit(p);
      else if(entry.isFile()&&/\.(ts|tsx|js|mjs|json)$/.test(p))push(p,readFileSync(p));
    }
  };
  visit('src/animation');visit('src/assets/loading');visit('src/data');
  push('native workspace scene/frame loader',readFileSync('tools/workbench/frames.mjs'));
  const faces=JSON.parse(readFileSync('src/assets/atlases/face-expressions.json'));
  const baseExpressions=Object.fromEntries(['male','female'].map(k=>[k,faces.parts[k]]));
  push('standard expression landmarks',Buffer.from(JSON.stringify(baseExpressions)));
  const semantic=JSON.parse(readFileSync(here('atom-semantic-contracts.json')));
  push('standard semantic',Buffer.from(JSON.stringify({regions:semantic.regions,hosts:semantic.referenceHosts})));
  for(const f of rules)push(f,readFileSync(here(f)));
  push('MZ Animate revision',Buffer.from(animationRevision??'unknown'));
  return h.digest('hex');
}
export function loadReferenceApprovals(){
  return JSON.parse(readFileSync(here('atom-reference-approvals.json')));
}
export function applyReferenceApprovals(contracts,manifest,{animationRevision}={}){
  if(manifest.schema!=='atom-reference-approvals-v1'||!Array.isArray(manifest.approved))throw Error('invalid approval manifest');
  const ids=new Set();
  for(const a of manifest.approved){
    if(!/^[a-f0-9]{64}$/.test(a.digest)||!Array.isArray(a.slots)||!a.slots.length||
      !Array.isArray(a.profiles)||!a.profiles.length||!a.profiles.every(p=>['quick','batch','full'].includes(p))||
      !Array.isArray(a.bodyScope)||a.bodyScope.slice(0,2).join(',')!=='male,female'||new Set(a.bodyScope).size!==a.bodyScope.length||a.bodyScope.some(b=>!['male','female','sturdy','child','tall'].includes(b))||
      !a.approvedBy||!a.evidence||!a.approvedAt||!Number.isFinite(Date.parse(a.approvedAt)))
      throw Error('approval missing independent review evidence / scope');
    for(const slot of a.slots)for(const profile of a.profiles){
      const key=[a.digest,slot,profile].join('/');
      if(ids.has(key))throw Error('duplicate approval scope '+key);ids.add(key);
    }
  }
  // Unknown dependency revision cannot be approved.
  if(!animationRevision)return contracts;
  return Object.fromEntries(Object.entries(contracts).map(([key,c])=>{
    const a=manifest.approved.find(r=>r.digest===c.referenceDigest&&r.slots.includes(key.split('/')[0])&&r.profiles.includes(c.profile)&&r.bodyScope.join(',')===c.bodyScope?.join(','));
    return [key,a?{...c,status:'approved',approval:{by:a.approvedBy,at:a.approvedAt,evidence:a.evidence},basis:'explicit reviewed reference for specified scope'}:c];
  }));
}
export function writeReferenceReview(out,{controls,digest,profile,animationRevision,hosts,slots,approval,bodyScope=['male','female']}){
  const c=createCanvas(8*128+98,controls.length*158),ctx=c.getContext('2d');
  const src=createCanvas(192,192),s=src.getContext('2d');ctx.fillStyle='#20304a';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='white';ctx.font='14px sans-serif';
  for(const [j,frames] of controls.entries()){
    ctx.fillText(bodyScope[j],8,j*158+68);
    for(const [i,rgba] of frames.entries()){
      const im=s.createImageData(192,192);im.data.set(rgba);s.putImageData(im,0,0);
      ctx.imageSmoothingEnabled=false;ctx.drawImage(src,98+i*128,j*158,128,128);
    }
  }
  writeFileSync(out+'quality-reference.png',c.toBuffer('image/png'));
  writeFileSync(out+'quality-reference.json',JSON.stringify({digest,profile,animationRevision,bodyScope,hosts,slots,
    pose:'真实 standard bare body · run .25 · eight directions',approval,
    referenceSource:'frozen native base textures, motions, standard landmark/region definitions and scoring rules',
    exclusions:['male','female','sturdy','child','tall'].filter(x=>!bodyScope.includes(x)).join(',')+' not in this baseline; no original illustration library'},null,2)+'\n');
}
