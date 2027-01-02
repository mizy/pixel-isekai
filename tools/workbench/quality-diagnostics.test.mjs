import {createHash} from 'node:crypto';

import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,dirname} from 'node:path';
import {diagnosticRepository,diagnosticFiles} from './quality-diagnostics.mjs';
const path='chapter-one/A-sixth-modular-focus-atoms/preview/equipment-visual-quality.json';
const data={schema:'equipment-visual-structural-v1',count:1,rows:[{id:'example',structuralScore:100,status:'OBSERVED',socket:true,pairs:4,failedPairs:0}]};
function fixture(){const root=mkdtempSync(join(tmpdir(),'v2-diagnostics-'));const file=join(root,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(data));return {root,file,clean:()=>rmSync(root,{recursive:true,force:true})};}
test('known reports show explicitly scoped structural scores only',()=>{const f=fixture();try{const r=diagnosticRepository(f.root);assert.equal(r.list().length,1);assert.equal(r.detail('equipment').rows[0].score,100);assert.equal(r.detail('equipment').rows[0].status,'OBSERVED');assert.equal(r.detail('terrain'),null);assert.equal(r.report('../secret'),null);}finally{f.clean()}});
test('invalid schema, symlink or invalid score refused',()=>{const f=fixture();try{const r=diagnosticRepository(f.root);writeFileSync(f.file,JSON.stringify({...data,count:2}));assert.equal(r.list().length,0);writeFileSync(f.file,JSON.stringify({...data,rows:[{...data.rows[0],structuralScore:101}]}));assert.equal(r.list().length,0);rmSync(f.file);const outside=join(f.root,'private.json');writeFileSync(outside,JSON.stringify(data));symlinkSync(outside,f.file);assert.equal(r.list().length,0);}finally{f.clean()}});
test('diagnostic routes accept fixed identifiers, not traversal',()=>{const f=fixture();try{const serve=diagnosticFiles(diagnosticRepository(f.root));const res={writeHead:(s)=>res.s=s,end:b=>res.b=b};assert.equal(serve('/quality-diagnostics',res),true);assert.equal(res.s,200);assert.equal(serve('/quality-diagnostics/equipment/summary',res),true);assert.equal(res.s,200);assert.equal(serve('/quality-diagnostics/terrain/report',res),true);assert.equal(res.s,404);assert.equal(serve('/quality-diagnostics/../report',res),false);}finally{f.clean()}});

test('scene prop structure and separately measured shadow score are exposed without approval',()=>{const f=fixture();try{
const file=join(f.root,'scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json');mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify({schema:'scene-prop-structural-v1',count:2,rows:[{id:'prop',structuralScore:90,status:'FAIL',alphaIoU:99.12,shadow:{structuralScore:100,status:'OBSERVED'}},{id:'wall',structuralScore:100,status:'OBSERVED',alphaIoU:99.12,shadow:{structuralScore:null,status:'NOT_APPLICABLE'}}]}));
const r=diagnosticRepository(f.root);assert.equal(r.detail('props').rows[0].status,'FAIL');assert.equal(r.detail('props').rows[0].score,90);assert.match(r.detail('props').rows[0].summary,/99.12% · 阴影 100/);assert.equal(r.detail('props').failed,1);assert.match(r.detail('props').rows[1].summary,/无地面阴影/);
}finally{f.clean()}});

test('context-only VFX supplement cannot replace or inflate structural status',()=>{const f=fixture();try{
const a=join(f.root,'chapter-one/A-vfx-benchmark-v2/preview/native-vfx-quality.json'),b=join(f.root,'chapter-one/A-vfx-context-benchmark-v2/preview/context-quality.json');mkdirSync(dirname(a),{recursive:true});mkdirSync(dirname(b),{recursive:true});writeFileSync(a,JSON.stringify({schema:'vfx-native-candidate-structural-v1',count:1,effects:[{id:'shadow-rift',score:100,status:'OBSERVED',groups:[{count:25}]}]}));
const groups=['shadow-rift','holy-descent','legend-loot'].flatMap(effect=>['goblin-dark-floor','tower-bright-floor'].flatMap(context=>[844,568].map(width=>({effect,context,width,status:'REVIEW_ONLY',activeFrames:20,weakReviewFrames:3}))));
writeFileSync(b,JSON.stringify({schema:'vfx-context-candidate-review-v1',contract:{candidateOnly:true},count:3,groups,allOutsideUnchanged:true}));const r=diagnosticRepository(f.root),d=r.detail('vfx');assert.equal(d.rows[0].score,100);assert.equal(d.rows[0].status,'OBSERVED');assert.match(d.rows[0].summary,/场景审阅（不计分）：暗底3\/20，亮底3\/20/);assert.equal(d.contextUrl,'/quality-diagnostics/vfx/context-report');
const serve=diagnosticFiles(r),res={writeHead:s=>res.s=s,end:b=>res.b=b};assert.equal(serve('/quality-diagnostics/vfx/context-report',res),true);assert.equal(res.s,200);assert.equal(serve('/quality-diagnostics/props/context-report',res),false);
writeFileSync(b,JSON.stringify({schema:'vfx-context-candidate-review-v1',contract:{candidateOnly:false},count:3,groups,allOutsideUnchanged:true}));assert.equal(r.detail('vfx').contextUrl,null);assert.equal(r.contextReport(),null);
}finally{f.clean()}});

test('default bow supplemental control must not inflate candidate coverage',()=>{const f=fixture();try{
const path=join(f.root,'chapter-one/A-equipment-benchmark-v2/preview/bow-default-visual-control.json');mkdirSync(dirname(path),{recursive:true});const data={schema:'bow-default-visual-control-v1',defaultControl:'OBSERVED',candidate:{status:'NOT_COVERED',sourceGuardObserved:true},count:144,rows:Array.from({length:144},()=>({})),observedOverlayContributions:144};writeFileSync(path,JSON.stringify(data));
const r=diagnosticRepository(f.root),a=r.detail('equipment');assert.equal(a.total,1);assert.equal(a.bowCandidateStatus,'NOT_COVERED');assert.equal(a.bowControlUrl,'/quality-diagnostics/equipment/bow-control-report');
const serve=diagnosticFiles(r),res={writeHead:s=>res.s=s,end:b=>res.b=b};assert.equal(serve('/quality-diagnostics/equipment/bow-control-report',res),true);assert.equal(res.s,200);assert.equal(serve('/quality-diagnostics/vfx/bow-control-report',res),false);
writeFileSync(path,JSON.stringify({...data,candidate:{status:'OBSERVED',sourceGuardObserved:true}}));assert.equal(r.defaultBowReport(),null);
}finally{f.clean()}});
test('new village aggregate preserves every old measured row and refuses altered history',()=>{
 const f=fixture();try{
 const a=join(f.root,'scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json'),b=join(f.root,'scene-kit-v1/dot-village-supply-v2/preview/aggregate-quality.json');
 mkdirSync(dirname(a),{recursive:true});mkdirSync(dirname(b),{recursive:true});
 const row={structuralScore:100,status:'OBSERVED',alphaIoU:99.12,shadow:{structuralScore:100,status:'OBSERVED'}};
 const old={schema:'scene-prop-structural-v1',count:28,rows:Array.from({length:28},(_,i)=>({...row,id:'old-'+i}))};
 old.rows[0].status='FAIL';old.rows[0].structuralScore=75;
 const encoded=JSON.stringify(old);writeFileSync(a,encoded);
 const extra={...old,count:32,distinctOriginals:30,addedRows:4,priorRowsSha256:createHash('sha256').update(encoded).digest('hex'),rows:[...old.rows,...Array.from({length:4},(_,i)=>({...row,id:'new-'+i,sourceBatch:'dot-village-supply-v2'}))]};
 writeFileSync(b,JSON.stringify(extra));const r=diagnosticRepository(f.root);assert.equal(r.detail('props').total,32);assert.equal(r.detail('props').failed,1);assert.equal(r.detail('props').rows[0].score,75);
 extra.rows[0]={...row,id:'old-0'};writeFileSync(b,JSON.stringify(extra));assert.equal(r.detail('props').total,28);assert.equal(r.detail('props').failed,1);
 }finally{f.clean();}
});
test('later prop batch cannot bypass or replace trusted prior batch',()=>{
 const f=fixture();try{
 const paths=['scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json','scene-kit-v1/dot-village-supply-v2/preview/aggregate-quality.json','scene-kit-v1/dot-forest-landmarks-v2/preview/aggregate-quality.json','scene-kit-v1/dot-town-garden-v2/preview/aggregate-quality.json'].map(x=>join(f.root,x));paths.forEach(x=>mkdirSync(dirname(x),{recursive:true}));
 const row={structuralScore:100,status:'OBSERVED',alphaIoU:99.12,shadow:{structuralScore:100,status:'OBSERVED'}},old={schema:'scene-prop-structural-v1',count:28,rows:Array.from({length:28},(_,i)=>({...row,id:'old-'+i}))};
 old.rows[0].status='FAIL';old.rows[0].structuralScore=75;
 const add=(a,batch)=>({...a,count:a.count+4,distinctOriginals:a.count+2,addedRows:4,priorRowsSha256:createHash('sha256').update(JSON.stringify(a)).digest('hex'),rows:[...a.rows,...Array.from({length:4},(_,i)=>({...row,id:batch+'-'+i,sourceBatch:batch}))]});
 const village=add(old,'dot-village-supply-v2'),forest=add(village,'dot-forest-landmarks-v2'),garden=add(forest,'dot-town-garden-v2');
 [old,village,forest,garden].forEach((x,i)=>writeFileSync(paths[i],JSON.stringify(x)));const r=diagnosticRepository(f.root);assert.equal(r.detail('props').total,40);assert.equal(r.detail('props').failed,1);
 garden.rows[35]={...garden.rows[35],alphaIoU:96};writeFileSync(paths[3],JSON.stringify(garden));assert.equal(r.detail('props').total,36);
 forest.rows[31]={...forest.rows[31],alphaIoU:96};writeFileSync(paths[2],JSON.stringify(forest));assert.equal(r.detail('props').total,32);
 rmSync(paths[1]);assert.equal(r.detail('props').total,28);
 }finally{f.clean();}
});

test('real new equipment candidate report preserves prior measured facts and pair groups',()=>{
 const f=fixture();try{
 const old=JSON.parse(readFileSync('art-source/'+path)),rel='chapter-one/A-tenth-modular-focus-atoms/preview/equipment-visual-quality.json',newer=JSON.parse(readFileSync('art-source/'+rel)),file=join(f.root,rel);mkdirSync(dirname(file),{recursive:true});
 writeFileSync(f.file,JSON.stringify(old));writeFileSync(file,JSON.stringify(newer));
 const r=diagnosticRepository(f.root);assert.equal(r.detail('equipment').total,32);assert.equal(r.detail('equipment').observed,32);
 const summary=()=>r.detail('equipment').rows.find(a=>a.id==='emerald-astrolabe').summary;assert.match(summary(),/PENDING/);
 const ar='chapter-one/A-tenth-modular-focus-atoms/preview/decorative-openings.json',aPath=join(f.root,ar),evidence=JSON.parse(readFileSync('art-source/'+ar));
 writeFileSync(aPath,JSON.stringify(evidence));assert.match(summary(),/87.5%\/96.9%\/98.0%/);
 evidence.rows[1].real[0].clear=0;writeFileSync(aPath,JSON.stringify(evidence));assert.match(summary(),/PENDING/);

 const altered=structuredClone(newer);altered.rows.find(x=>x.id===old.rows[0].id).structuralScore=99;writeFileSync(file,JSON.stringify(altered));assert.equal(r.detail('equipment').total,28);
 const missing=structuredClone(newer);missing.pairs=missing.pairs.filter(x=>x.top!==old.pairs[0].top||x.lower!==old.pairs[0].lower||x.density!==old.pairs[0].density);missing.pairCount=missing.pairs.length;writeFileSync(file,JSON.stringify(missing));assert.equal(r.detail('equipment').total,28);
 }finally{f.clean();}
});


test('fountain water evidence is supplementary, requires actual direction and frozen-source identity',()=>{
 const f=fixture();try{
 const rel=['scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json','scene-kit-v1/dot-village-supply-v2/preview/aggregate-quality.json','scene-kit-v1/dot-forest-landmarks-v2/preview/aggregate-quality.json','scene-kit-v1/dot-town-garden-v2/preview/aggregate-quality.json','scene-kit-v1/dot-town-garden-v2/carved-fountain-4x.png','chapter-one/A-garden-fountain-motion-v2/preview/native-quality.json','chapter-one/A-garden-fountain-motion-v2/preview/context-quality.json'];
 for(const path of rel){const dest=join(f.root,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,readFileSync('art-source/'+path));}
 const r=diagnosticRepository(f.root),row=()=>r.detail('props').rows.find(x=>x.id==='dot-tg-carved-fountain');
 assert.equal(r.detail('props').total,40);assert.equal(row().score,100);assert.match(row().summary,/48帧/);
 const report=JSON.parse(readFileSync('art-source/'+rel[5]));report.direction.actual[0].downMse=report.direction.actual[0].upMse+1;writeFileSync(join(f.root,rel[5]),JSON.stringify(report));assert.match(row().summary,/PENDING/);assert.equal(row().score,100);
 writeFileSync(join(f.root,rel[5]),readFileSync('art-source/'+rel[5]));writeFileSync(join(f.root,rel[4]),'unrelated');assert.match(row().summary,/PENDING/);
 }finally{f.clean();}
});
test('four real wall projection candidates extend forty preserved rows, with no ground shadows or fabricated missing wall evidence',()=>{
 const f=fixture();try {
 const rel=['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json'].map(x=>'scene-kit-v1/'+x);
 for(const p of rel){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const r=diagnosticRepository(f.root),d=r.detail('props');assert.equal(d.total,44);assert.equal(d.failed,2);assert(d.rows.slice(-4).every(x=>x.score===100&&/无地面阴影.*墙面独立投影 100/.test(x.summary)));
 const last=join(f.root,rel.at(-1)),data=JSON.parse(readFileSync(last));data.rows.at(-1).wallProjection.samples[0].fields.lightOffset=false;writeFileSync(last,JSON.stringify(data));assert.equal(r.detail('props').total,40);
 }finally{f.clean()}
});
test('dungeon material supplemental diagnostics preserve 44 prior rows and fail closed on wrong source or missing sample',()=>{
 const f=fixture();try{
 const paths=['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json',...['jade-chest','rune-pillar'].flatMap(s=>[1,4].map(d=>'dot-dungeon-fixtures-v2/'+s+'-'+d+'x.png'))].map(x=>'scene-kit-v1/'+x);
 for(const p of paths){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const r=diagnosticRepository(f.root),row=()=>r.detail('props').rows.find(x=>x.id==='dot-df-jade-chest');assert.equal(r.detail('props').total,48);assert.equal(r.detail('props').failed,2);assert.equal(row().score,100);assert.match(row().summary,/青绿存在\/无溢色（不计分）/);
 const p=join(f.root,paths[5]),a=JSON.parse(readFileSync(p));a.materialEvidence['dot-df-jade-chest'].samples[0].coverage=0;writeFileSync(p,JSON.stringify(a));assert.match(row().summary,/PENDING/);assert.equal(row().score,100);
 writeFileSync(p,readFileSync('art-source/'+paths[5]));writeFileSync(join(f.root,paths[6]),'wrong source');assert.match(row().summary,/PENDING/);
 }finally{f.clean();}
});
test('brazier optional dynamic evidence preserves candidate structural score and flags measured overlap, never a global pass',()=>{
 const f=fixture();try{
 const files=[...['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/ritual-brazier-4x.png'].map(x=>'scene-kit-v1/'+x),...['source/flame-atlas.png','preview/native-quality.json','preview/context-quality.json'].map(x=>'chapter-one/A-dungeon-brazier-motion-v2/'+x)];
 for(const p of files){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const r=diagnosticRepository(f.root),row=()=>r.detail('props').rows.find(x=>x.id==='dot-df-ritual-brazier');assert.equal(row().score,100);assert.match(row().summary,/48帧.*REVIEW 119px/);
 const file=join(f.root,files.at(-1)),value=JSON.parse(readFileSync(file));value.rows[4].maxNeighborChanged=0;writeFileSync(file,JSON.stringify(value));assert.match(row().summary,/PENDING/);assert.equal(row().score,100);
 writeFileSync(file,readFileSync('art-source/'+files.at(-1)));writeFileSync(join(f.root,files[7]),'not original flame atlas');assert.match(row().summary,/PENDING/);
 }finally{f.clean();}
});
test('dungeon declared new spatial/luma evidence does not inflate old score or silently approve changed source/context',()=>{
 const f=fixture();try{
 const rel=[...['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/jade-chest-1x.png','dot-dungeon-fixtures-v2/jade-chest-4x.png','dot-dungeon-fixtures-v2/rune-pillar-1x.png','dot-dungeon-fixtures-v2/rune-pillar-4x.png','dot-dungeon-fixtures-v2/preview/accent-detail-quality.json'].map(x=>'scene-kit-v1/'+x),...['goblin-dark-floor','tower-bright-floor'].map(x=>'chapter-one/A-vfx-context-benchmark-v2/preview/'+x+'.png')];
 for(const p of rel){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const r=diagnosticRepository(f.root),row=()=>r.detail('props').rows.find(x=>x.id==='dot-df-rune-pillar');assert.equal(row().score,100);assert.match(row().summary,/独立空间\/亮度专项通过/);
 const file=join(f.root,rel[10]),v=JSON.parse(readFileSync(file));v.rows[1].samples[0].displayLuma.q25=0;writeFileSync(file,JSON.stringify(v));assert.match(row().summary,/独立空间\/亮度：PENDING/);assert.equal(row().score,100);
 writeFileSync(file,readFileSync('art-source/'+rel[10]));writeFileSync(join(f.root,rel[11]),'other background');assert.match(row().summary,/独立空间\/亮度：PENDING/);
 }finally{f.clean();}
});
test('tabletop scene extension retains prior 48 rows and verifies actual host source evidence without ground-map approval',()=>{
 const f=fixture();try{
 const rel=['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json','dot-tabletop-props-v2/preview/aggregate-quality.json','dot-tabletop-props-v2/tea-service-4x.png','dot-interior-atoms-20270101/writing-desk-4x.png','dot-interior-atoms-20270101/cream-sideboard-4x.png','dot-tabletop-props-v2/tea-service-1x.png','dot-interior-atoms-20270101/writing-desk-1x.png','dot-interior-atoms-20270101/cream-sideboard-1x.png','dot-tabletop-props-v2/shadows/tea-service-cast-1x.png','dot-tabletop-props-v2/shadows/tea-service-contact-1x.png'].map(x=>'scene-kit-v1/'+x);
 for(const p of rel){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const r=diagnosticRepository(f.root),row=()=>r.detail('props').rows.find(x=>x.id==='dot-tp-tea-service');assert.equal(r.detail('props').total,52);assert.equal(r.detail('props').failed,2);assert.match(row().summary,/两种实际桌面顶面支撑：通过/);assert.equal(row().score,100);
 writeFileSync(join(f.root,rel[8]),'wrong furniture');assert.match(row().summary,/顶面支撑：PENDING/);
 const p=join(f.root,rel[6]),a=JSON.parse(readFileSync(p));a.rows.at(-1).surfaceSupport.hosts[0].negative.status='OBSERVED';writeFileSync(p,JSON.stringify(a));assert.equal(r.detail('props').total,48);
 }finally{f.clean();}
});
test('tabletop duplicate subpixel phases and mutated high-density outside-surface changes cannot retain green evidence',()=>{
 const f=fixture();try{
 const rel=['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json','dot-tabletop-props-v2/preview/aggregate-quality.json','dot-tabletop-props-v2/tea-service-4x.png','dot-interior-atoms-20270101/writing-desk-4x.png','dot-interior-atoms-20270101/cream-sideboard-4x.png','dot-tabletop-props-v2/tea-service-1x.png','dot-interior-atoms-20270101/writing-desk-1x.png','dot-interior-atoms-20270101/cream-sideboard-1x.png','dot-tabletop-props-v2/shadows/tea-service-cast-1x.png','dot-tabletop-props-v2/shadows/tea-service-contact-1x.png'].map(x=>'scene-kit-v1/'+x);
 for(const p of rel){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const repo=diagnosticRepository(f.root),p=join(f.root,rel[6]),base=JSON.parse(readFileSync(p)),row=()=>repo.detail('props').rows.find(x=>x.id==='dot-tp-tea-service');assert.match(row().summary,/顶面支撑：通过/);
 const dup=structuredClone(base);for(const x of dup.rows.at(-1).lowSupport)x.subpixel=Array(4).fill(x.subpixel[0]);writeFileSync(p,JSON.stringify(dup));assert.match(row().summary,/顶面支撑：PENDING/);
 const spill=structuredClone(base);spill.rows.at(-1).surfaceSupport.hosts[0].changedOutsideSurface=1;writeFileSync(p,JSON.stringify(spill));assert.equal(repo.detail('props').total,48);
 }finally{f.clean();}
});
test('thin foliage extension preserves 52 rows and requires exact source provenance for independent coverage',()=>{
 const f=fixture();try{
 const names=['dot-prop-edge-repair-v2/preview/prop-library-quality.json','dot-village-supply-v2/preview/aggregate-quality.json','dot-forest-landmarks-v2/preview/aggregate-quality.json','dot-town-garden-v2/preview/aggregate-quality.json','dot-wall-hangings-v2/preview/aggregate-quality.json','dot-dungeon-fixtures-v2/preview/aggregate-quality.json','dot-tabletop-props-v2/preview/aggregate-quality.json','dot-wild-ecology-v2/preview/aggregate-quality.json',...['cattail-reeds-1x.png','cattail-reeds-4x.png','preview/cattail-reeds-original-low.png','source/wild-ecology.png'].map(f=>'dot-wild-ecology-v2/'+f)].map(x=>'scene-kit-v1/'+x);
 for(const p of names){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const repo=diagnosticRepository(f.root),r=()=>repo.detail('props').rows.find(x=>x.id==='dot-we-cattail-reeds');assert.equal(repo.detail('props').total,56);assert.equal(repo.detail('props').failed,2);assert.equal(r().score,100);assert.match(r().summary,/细叶alpha覆盖 100.0%/);
 const p=join(f.root,names[7]),v=JSON.parse(readFileSync(p));v.thinEvidence.actual.partialMAE=1;writeFileSync(p,JSON.stringify(v));assert.match(r().summary,/细叶alpha覆盖：PENDING/);assert.equal(r().score,100);
 writeFileSync(p,readFileSync('art-source/'+names[7]));writeFileSync(join(f.root,names[8]),'wrong leaf source');assert.match(r().summary,/细叶alpha覆盖：PENDING/);
 }finally{f.clean();}
});
test('roadside local gap/support receipt preserves previous 56 rows and requires real source and two visual contexts',()=>{
 const f=fixture();try{
 const base='scene-kit-v1/',batch='dot-roadside-structure-v2/',previous=['dot-prop-edge-repair-v2/preview/prop-library-quality.json',...['dot-village-supply-v2','dot-forest-landmarks-v2','dot-town-garden-v2','dot-wall-hangings-v2','dot-dungeon-fixtures-v2','dot-tabletop-props-v2','dot-wild-ecology-v2','dot-roadside-structure-v2'].map(x=>x+'/preview/aggregate-quality.json')],files=[...previous,batch+'preview/structure-detail.json',batch+'split-rail-fence-1x.png',batch+'split-rail-fence-4x.png','dot-seamless-terrain-20270101/materials/meadow-4x.png','dot-seamless-terrain-20270101/materials/deepwater-4x.png'].map(x=>base+x);
 for(const p of files){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const repo=diagnosticRepository(f.root),row=()=>repo.detail('props').rows.find(x=>x.id==='dot-rs-split-rail-fence');assert.equal(repo.detail('props').total,60);assert.equal(repo.detail('props').failed,2);assert.equal(row().score,100);assert.match(row().summary,/局部孔隙\/支撑双密度.*通过/);
 const p=join(f.root,base+batch+'preview/structure-detail.json'),v=JSON.parse(readFileSync(p));v.contexts[0].variants[1].regions[0].meanBackgroundDelta=0;writeFileSync(p,JSON.stringify(v));assert.match(row().summary,/PENDING/);assert.equal(row().score,100);
 writeFileSync(p,readFileSync('art-source/'+base+batch+'preview/structure-detail.json'));writeFileSync(join(f.root,base+batch+'split-rail-fence-4x.png'),'changed');assert.match(row().summary,/PENDING/);
 }finally{f.clean();}
});
test('travel batch preserves old 60 rows and independent stair/readability evidence without changing structural score',()=>{
 const f=fixture();try{
 const base='scene-kit-v1/',batch='dot-travel-structures-v2/',earlier=['dot-prop-edge-repair-v2/preview/prop-library-quality.json',...['dot-village-supply-v2','dot-forest-landmarks-v2','dot-town-garden-v2','dot-wall-hangings-v2','dot-dungeon-fixtures-v2','dot-tabletop-props-v2','dot-wild-ecology-v2','dot-roadside-structure-v2','dot-travel-structures-v2'].map(n=>n+'/preview/aggregate-quality.json')],files=[...earlier,batch+'preview/stair-readability.json',batch+'preview/structure-detail.json',batch+'stone-stairs-1x.png',batch+'stone-stairs-4x.png','dot-seamless-terrain-20270101/materials/meadow-4x.png','dot-seamless-terrain-20270101/materials/deepwater-4x.png'].map(x=>base+x);
 for(const p of files){const d=join(f.root,p);mkdirSync(dirname(d),{recursive:true});writeFileSync(d,readFileSync('art-source/'+p));}
 const repo=diagnosticRepository(f.root),row=()=>repo.detail('props').rows.find(x=>x.id==='dot-ts-stone-stairs');assert.equal(repo.detail('props').total,64);assert.equal(repo.detail('props').failed,2);assert.equal(row().score,100);assert.match(row().summary,/局部孔隙\/支撑双密度.*通过/);assert.match(row().summary,/台阶踏面\/立面相对明暗.*通过/);
 const p=join(f.root,base+batch+'preview/stair-readability.json'),v=JSON.parse(readFileSync(p));v.samples[0].bands[0].tread.luma=.01;writeFileSync(p,JSON.stringify(v));assert.match(row().summary,/台阶踏面\/立面：PENDING/);assert.equal(row().score,100);writeFileSync(p,readFileSync('art-source/'+base+batch+'preview/stair-readability.json'));writeFileSync(join(f.root,base+batch+'stone-stairs-4x.png'),'wrong source');assert.match(row().summary,/台阶踏面\/立面：PENDING/);
 }finally{f.clean();}
});
