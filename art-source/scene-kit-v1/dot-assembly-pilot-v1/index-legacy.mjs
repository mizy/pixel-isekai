import assert from'node:assert/strict';import{readFileSync,writeFileSync,readdirSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('./',import.meta.url),base=new URL('../',root),sha=b=>createHash('sha256').update(b).digest('hex');
const approvedSimple=new Set(['dot-we-redcap-cluster','dot-we-moonbell-flowers','dot-we-cattail-reeds','dot-we-moss-fallen-log']);
const batches=['dot-craft-furnishings-v2','dot-village-supply-v2','dot-forest-landmarks-v2','dot-town-garden-v2','dot-wall-hangings-v2','dot-dungeon-fixtures-v2','dot-tabletop-props-v2','dot-wild-ecology-v2','dot-roadside-structure-v2','dot-travel-structures-v2','dot-artisan-textiles-v2','dot-mining-workshop-v2'];
const items=[];for(const batch of batches){const dir=new URL(batch+'/',base),bytes=readFileSync(new URL('asset-manifest.json',dir)),m=JSON.parse(bytes);assert.equal(m.items.length,4);
 for(const p of m.items){items.push({id:p.id,batch,classification:approvedSimple.has(p.id)?'L1-simple-decoration-candidate':'L2-legacy-complete-object',manifestSha256:sha(bytes),art1x:p.art1x,art4x:p.art4x,art1xSha256:sha(readFileSync(new URL(p.art1x,dir))),art4xSha256:sha(readFileSync(new URL(p.art4x,dir))),legacyAnchor:p.anchor??null,sourcePreserved:true,assemblyProtocol:'legacy-unverified-spatial-contract'});}
}
assert.equal(items.length,48);assert.equal(new Set(items.map(x=>x.id)).size,48);
writeFileSync(new URL('legacy-v2-index.json',root),JSON.stringify({scope:'12 existing V2 source manifests, preserve historical bytes; classification advisory, no formal approval or runtime promotion',count:48,items},null,2)+'\n');
console.log(items.reduce((o,x)=>(o[x.classification]=(o[x.classification]??0)+1,o),{}));
