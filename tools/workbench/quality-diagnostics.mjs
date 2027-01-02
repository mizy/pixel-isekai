// Read-only structural diagnostics for other art-factory categories.
// Explicit fixed source report paths, never a user-supplied filesystem path.
import {measuredThinAlpha} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-alpha-area.mjs';
import {tabletopSupportStatus} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-tabletop.mjs';
import {materialDetailStatus} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-material-detail.mjs';
import {materialAccentStatus,dungeonAccents} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-material-accent.mjs';
import {isMeasuredWallProjection} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-wall-projection.mjs';
import {openingCoverage} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-semantic.mjs';
import {createHash} from 'node:crypto';
import {measuredTroughMotion} from './trough-motion-evidence.mjs';
import {measuredPlantMotion} from './plant-motion-evidence.mjs';
import {structureDetails,structureDetailStatus} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-structure-detail.mjs';
import {stairReadabilityStatus} from '../../.agents/skills/pixel-benchmark/scripts/atom-scene-stair-readability.mjs';
import {existsSync,realpathSync,readFileSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import sampleGroups from './quality-samples.json' with {type:'json'};
const sampleFiles=new Set(Object.values(sampleGroups).flatMap(group=>group.images));
const defs={
 equipment:{name:'装备原子',score:'装备结构候选分',scope:'实际高清装备像素、连接点、下部握点、兼容搭配；原生动作另经MZ复验，不是正式登记。',path:'chapter-one/A-sixth-modular-focus-atoms/preview/equipment-visual-quality.json',preview:'chapter-one/A-sixth-modular-focus-atoms/preview/equipment-native-new-combos.png',schema:'equipment-visual-structural-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'连接点 '+(r.socket?'正常':'异常')+' · 搭配 '+r.pairs+' · 失败 '+r.failedPairs},
 terrain:{name:'地表构件',score:'地表结构候选分',scope:'现有1×/4×实际像素尺寸、透明孔、精确接边；内侧梯度诊断，不是美术或正式地图验收。',path:'scene-kit-v1/dot-seamless-terrain-20270101/benchmark-v2-terrain.json',preview:'scene-kit-v1/dot-seamless-terrain-20270101/benchmark-v2-terrain-negative.png',schema:'terrain-structural-diagnostic-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'兼容边 '+r.compatibilityEdges+' · 异常 '+r.badEdges},
 shadow:{name:'家具阴影',score:'阴影结构候选分',scope:'真实接触支撑、实际alpha、尺寸及声明的屏幕光向；不宣称艺术或物理照明认证。',path:'scene-kit-v1/dot-interior-lighting-polish/benchmark-v2-shadow.json',preview:'scene-kit-v1/dot-interior-lighting-polish/benchmark-v2-shadow-negatives.png',schema:'scene-shadow-structural-v1',rows:'assets',scoreKey:'structuralScore',summary:r=>'双密度最低接触覆盖 '+(100*Math.min(...r.samples.map(s=>s.support.coverage??0))).toFixed(2)+'%'},
 props:{name:'场景道具版本',score:'道具结构候选分',scope:'26种独立道具及2个修复版本：实测透明边、地面/悬挂/墙面锚、双密度及原生源尺寸；墙挂无地面阴影，不是正式美术审批或地图。原失败保留。',path:'scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json',preview:'scene-kit-v1/dot-prop-edge-repair-v2/preview/edge-before-after.png',schema:'scene-prop-structural-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'双密度轮廓 '+r.alphaIoU.toFixed(2)+'% · '+(r.shadow.status==='NOT_APPLICABLE'?'墙挂/悬挂无地面阴影':'阴影 '+r.shadow.structuralScore.toFixed(0))+(r.replaces?' · 替代候选 '+r.replaces:'')},
 vfx:{name:'动态特效',score:'动态结构候选分',scope:'实际MZ帧、声明锚点、首尾、边界及独立序列纹理；不等同流体真实性、美学或正式技能接入。',path:'chapter-one/A-vfx-benchmark-v2/preview/native-vfx-quality.json',preview:'chapter-one/A-vfx-benchmark-v2/preview/native-vfx-phases.png',schema:'vfx-native-candidate-structural-v1',rows:'effects',scoreKey:'score',summary:r=>'真实帧 '+r.groups.reduce((n,g)=>n+g.count,0)+' · '+r.groups.length+' 条动画'}
};
const limit=16*1024*1024;
const newestEquipmentPath='chapter-one/A-tenth-modular-focus-atoms/preview/equipment-visual-quality.json';
function newerEquipment(root,prior){
 const bytes=safeRead(root,newestEquipmentPath);if(!bytes)return null;
 try{const r=JSON.parse(bytes),exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(r.schema!==prior.schema||prior.count!==28||r.count!==32||r.rows?.length!==32||r.observed!==32||r.failed!==0||r.failedPairs!==0||r.pairs?.length!==r.pairCount||!prior.pairs?.length||new Set(r.rows.map(x=>x.id)).size!==32)return null;
  const previousPairs=new Map(r.pairs.map(p=>[[p.top,p.lower,p.density].join('/'),p]));if(previousPairs.size!==r.pairs.length)return null;
  if(!prior.rows.every(o=>{const n=r.rows.find(x=>x.id===o.id);return n&&['samples','structuralScore','status','geometry','texture','socket','grip','seam','densityBoundsSpread'].every(k=>exact(n[k],o[k]));})||!prior.pairs.every(o=>exact(previousPairs.get([o.top,o.lower,o.density].join('/')),o)))return null;
  return r;
 }catch{return null;}
}
function focusApertures(root){
 const b=safeRead(root,'chapter-one/A-tenth-modular-focus-atoms/preview/decorative-openings.json');if(!b)return null;
 try{const r=JSON.parse(b),rows=r.rows,roi=[[33,13,1,1],[30,14,1,1],[34,14,1,1],[29,17,1,1]];
  if(rows?.length!==4||!rows.every((a,i)=>{const d=[1,4,8,16][i],min=[null,.85,.95,.95][i];return a.density===d&&a.threshold===min&&a.status===(i?'OBSERVED':'LOW_DENSITY_DIAGNOSTIC')&&a.real?.length===4&&a.filled?.length===4&&a.real.every((v,j)=>JSON.stringify(v.roi)===JSON.stringify(roi[j])&&v.total===d*d&&Number.isInteger(v.clear)&&v.clear>=0&&v.clear<=v.total&&v.coverage===v.clear/v.total&&(min===null||v.coverage>=min))&&a.filled.every((v,j)=>JSON.stringify(v.roi)===JSON.stringify(roi[j])&&v.total===d*d&&v.clear===0&&v.coverage===0);}))return null;
  return rows;
 }catch{return null;}
}
const propAdditions=[
 {batch:'dot-village-supply-v2',from:28,to:32,originals:30},
 {batch:'dot-forest-landmarks-v2',from:32,to:36,originals:34},
 {batch:'dot-town-garden-v2',from:36,to:40,originals:38},
 {batch:'dot-wall-hangings-v2',from:40,to:44,originals:42},
 {batch:'dot-dungeon-fixtures-v2',from:44,to:48,originals:46},
 {batch:'dot-tabletop-props-v2',from:48,to:52,originals:50},
 {batch:'dot-wild-ecology-v2',from:52,to:56,originals:54},
 {batch:'dot-roadside-structure-v2',from:56,to:60,originals:58},
 {batch:'dot-travel-structures-v2',from:60,to:64,originals:62},
 {batch:'dot-artisan-textiles-v2',from:64,to:68,originals:66},
 {batch:'dot-mining-workshop-v2',from:68,to:72,originals:70}
];
function propAggregate(root,prior,bytes){
 let result=null;
 for(const def of propAdditions){
  const candidate=safeRead(root,'scene-kit-v1/'+def.batch+'/preview/aggregate-quality.json');if(!candidate)break;
  try{const r=JSON.parse(candidate);
   const valid=r.schema===prior.schema&&prior.count===def.from&&r.count===def.to&&r.distinctOriginals===def.originals&&r.addedRows===4&&r.rows?.length===def.to&&r.priorRowsSha256===createHash('sha256').update(bytes).digest('hex')&&JSON.stringify(r.rows.slice(0,def.from))===JSON.stringify(prior.rows)&&r.rows.slice(def.from).every(x=>x.sourceBatch===def.batch&&x.status==='OBSERVED'&&(def.batch!=='dot-wall-hangings-v2'||(x.mount==='top'&&x.shadow?.status==='NOT_APPLICABLE'&&isMeasuredWallProjection(x.wallProjection)))&&(def.batch!=='dot-tabletop-props-v2'||(x.supportPlane==='tabletop'&&tabletopSupportStatus(x.surfaceSupport)==='OBSERVED')))&&new Set(r.rows.map(x=>x.id)).size===r.rows.length;
   if(!valid)break;result=r;prior=r;bytes=candidate;
  }catch{break;}
 }
 return result;
}
function measuredDensityColor(root,id,row){
 const base='scene-kit-v1/dot-mining-workshop-v2/',slug=id.slice(7),l=safeRead(root,base+slug+'-1x.png'),h=safeRead(root,base+slug+'-4x.png'),proof=safeRead(root,base+'preview/density-color.json'),sha=b=>createHash('sha256').update(b).digest('hex');
 if(!l||!h||!proof||!row||row.sourceHashes?.low!==sha(l)||row.sourceHashes?.high!==sha(h))return null;
 try{const p=JSON.parse(proof);if(p.schema!=='scene-density-color-v1'||JSON.stringify(p.rows.find(x=>x.id===id))!==JSON.stringify(row))return null;
 const a=row.actual,neg=row.negativeCases;
 if(a?.status!=='OBSERVED'||!Number.isInteger(a.tested)||a.tested<100||!Number.isFinite(a.q95)||a.q95<0||a.q95>5||!Number.isFinite(a.maxPatch)||a.maxPatch<0||a.maxPatch>7||!Number.isInteger(a.large)||a.large<0||a.large/a.tested>.01||neg?.map(x=>x.mode).join(',')!=='wash,local-shift'||!neg.every(n=>n.changed>0&&n.structuralScore===100&&n.quality.status==='REVIEW'))return null;
 return a;}catch{return null;}
}
function roadsideDetail(root,row){
 if(structureDetailStatus(row)!=='OBSERVED')return null;
 const base='scene-kit-v1/'+(row.id.startsWith('dot-ts-')?'dot-travel-structures-v2':'dot-roadside-structure-v2')+'/',slug=row.id.slice(7),sha=b=>createHash('sha256').update(b).digest('hex');
 const l=safeRead(root,base+slug+'-1x.png'),h=safeRead(root,base+slug+'-4x.png'),raw=safeRead(root,base+'preview/structure-detail.json');
 if(!l||!h||!raw||sha(l)!==row.sourceHashes.low||sha(h)!==row.sourceHashes.high)return null;
 try{const report=JSON.parse(raw),contexts=report.contexts?.filter(x=>x.id===row.id),contract=structureDetails[row.id];
 if(report.schema!=='scene-structure-detail-v1'||JSON.stringify(report.rows?.find(r=>r.id===row.id))!==JSON.stringify(row)||contexts?.length!==2||!contexts.every((c,i)=>{
  const name=['meadow','deepwater'][i],b=safeRead(root,'scene-kit-v1/dot-seamless-terrain-20270101/materials/'+name+'-4x.png');
  return b&&c.background===name&&c.backgroundSha===sha(b)&&c.source1xSha===row.sourceHashes.low&&c.variants?.length===3&&c.variants.every((v,j)=>v.mode===['original','fill-gap','erase-support'][j]&&/^[a-f0-9]{64}$/.test(v.renderedSha)&&v.regions?.length===contract.length&&v.regions.every((r,idx)=>{
   const original=c.variants[0].regions[idx].meanBackgroundDelta,k=contract[idx];return r.name===k.name&&r.kind===k.kind&&Number.isFinite(r.meanBackgroundDelta)&&r.meanBackgroundDelta>=0&&r.meanBackgroundDelta<=255&&(j===0||(j===1&&k.kind==='clear'?r.meanBackgroundDelta>original+10:j===2&&k.kind==='solid'?r.meanBackgroundDelta===0&&original>10:r.meanBackgroundDelta===original));
  }));
 }))return null;return row;}catch{return null;}
}
function stairReadability(root,r){
 if(stairReadabilityStatus(r)!=='OBSERVED')return null;
 const folder='scene-kit-v1/dot-travel-structures-v2/',l=safeRead(root,folder+'stone-stairs-1x.png'),h=safeRead(root,folder+'stone-stairs-4x.png'),p=safeRead(root,folder+'preview/stair-readability.json'),sha=b=>createHash('sha256').update(b).digest('hex');
 try{return l&&h&&p&&sha(l)===r.sourceHashes.low&&sha(h)===r.sourceHashes.high&&JSON.stringify(JSON.parse(p))===JSON.stringify(r)?r:null;}catch{return null;}
}
function ecologyThin(root,e){
 if(measuredThinAlpha(e)!=='OBSERVED')return null;
 const names={low:'cattail-reeds-1x.png',high:'cattail-reeds-4x.png',originalLow:'preview/cattail-reeds-original-low.png',atlas:'source/wild-ecology.png'},sha=b=>createHash('sha256').update(b).digest('hex');
 return Object.entries(names).every(([k,rel])=>{const b=safeRead(root,'scene-kit-v1/dot-wild-ecology-v2/'+rel);return b&&sha(b)===e.sourceHashes?.[k];})?e:null;
}
function measuredTabletop(root,r){
 const e=r.surfaceSupport;if(tabletopSupportStatus(e)!=='OBSERVED'||!/^dot-tp-(scribe-kit|potion-rack|bread-honey|tea-service)$/.test(r.id))return false;
 const sha=b=>createHash('sha256').update(b).digest('hex'),img=safeRead(root,'scene-kit-v1/dot-tabletop-props-v2/'+r.id.slice(7)+'-4x.png');
 if(!img||sha(img)!==e.propSourceSha256)return false;
 if(!e.hosts.every((h,i)=>{const b=safeRead(root,'scene-kit-v1/dot-interior-atoms-20270101/'+(i?'cream-sideboard':'writing-desk')+'-4x.png');return b&&sha(b)===h.hostSourceSha256;}))return false;
 const low=safeRead(root,'scene-kit-v1/dot-tabletop-props-v2/'+r.id.slice(7)+'-1x.png');return !!low&&r.lowSupport?.length===2&&r.lowSupport.every((v,i)=>{const h=safeRead(root,'scene-kit-v1/dot-interior-atoms-20270101/'+(i?'cream-sideboard':'writing-desk')+'-1x.png'),cast=safeRead(root,'scene-kit-v1/dot-tabletop-props-v2/shadows/'+r.id.slice(7)+'-cast-1x.png'),contact=safeRead(root,'scene-kit-v1/dot-tabletop-props-v2/shadows/'+r.id.slice(7)+'-contact-1x.png');return h&&cast&&contact&&v.host===(i?'sideboard':'desk')&&v.sourceHashes?.host===sha(h)&&v.sourceHashes?.prop===sha(low)&&v.sourceHashes?.cast===sha(cast)&&v.sourceHashes?.contact===sha(contact)&&v.result?.status==='OBSERVED'&&v.result.rows.foot.total>=2&&v.changed>2&&v.changedOpaque===0&&v.changedOutsideSurface===0&&v.subpixel?.length===4&&v.subpixel.map(h=>[h.dx,h.dy].join(',')).join(';')==='-0.25,-0.25;-0.25,0.25;0.25,-0.25;0.25,0.25'&&v.subpixel.every(h=>h.result.status==='OBSERVED'&&h.result.rows.foot.total>=2&&Object.values(h.result.rows).every(x=>x.outside===0&&x.unbacked===0))&&Object.values(v.result.rows).every(x=>x.outside===0&&x.unbacked===0)&&v.negative?.status==='FAIL';});
}
function dungeonAccent(root,id,r){
 const names={'dot-df-jade-chest':'jade-chest','dot-df-rune-pillar':'rune-pillar'},name=names[id];if(!name||materialAccentStatus(r)!=='OBSERVED'||JSON.stringify(r.contract)!==JSON.stringify(dungeonAccents[id]))return null;
 const raw=safeRead(root,'scene-kit-v1/dot-dungeon-fixtures-v2/'+name+'-1x.png'),high=safeRead(root,'scene-kit-v1/dot-dungeon-fixtures-v2/'+name+'-4x.png');if(!raw||!high||createHash('sha256').update(raw).digest('hex')!==r.sourceHashes?.low||createHash('sha256').update(high).digest('hex')!==r.sourceHashes?.high)return null;return r;
}
function dungeonDetail(root,id,accent){
 const bytes=safeRead(root,'scene-kit-v1/dot-dungeon-fixtures-v2/preview/accent-detail-quality.json');if(!bytes||!accent)return null;
 try{const q=JSON.parse(bytes),r=q.rows?.find(x=>x.id===id);if(q.schema!=='scene-material-detail-v2'||materialDetailStatus(r)!=='OBSERVED'||r.oldPresenceSame!==true||r.negativeStructuralScore!==100||JSON.stringify(r.sourceHashes)!==JSON.stringify(accent.sourceHashes)||JSON.stringify(r.samples.map(s=>s.presence))!==JSON.stringify(accent.samples)||q.context?.actualOneXOverlays!==24)return null;
 const rows=q.context.rows?.filter(x=>x.id===id),names=['goblin-dark-floor','tower-bright-floor'];if(rows?.length!==2||!rows.every((c,i)=>{
  const b=safeRead(root,'chapter-one/A-vfx-context-benchmark-v2/preview/'+names[i]+'.png');return b&&c.background===names[i]&&c.backgroundSha===createHash('sha256').update(b).digest('hex')&&c.source1xSha===accent.sourceHashes.low&&c.variants?.length===6&&c.variants.every((v,j)=>v.mode===['original','cool','warm','dim','stripe','near-black'][j]&&v.status===(j<4?'OBSERVED':'FAIL')&&v.details?.status===v.status&&v.outside===0&&v.opaque>100&&v.opaqueChanged===0&&/^[a-f0-9]{64}$/.test(v.renderedSha));
 }))return null;return r;
 }catch{return null;}
}
function brazierMotion(root){
 const folder='chapter-one/A-dungeon-brazier-motion-v2/',source=safeRead(root,'scene-kit-v1/dot-dungeon-fixtures-v2/ritual-brazier-4x.png'),atlas=safeRead(root,folder+'source/flame-atlas.png'),base=safeRead(root,folder+'preview/native-quality.json'),ctx=safeRead(root,folder+'preview/context-quality.json');if(!source||!atlas||!base||!ctx)return null;
 try{
 const sha=b=>createHash('sha256').update(b).digest('hex'),r=JSON.parse(base),c=JSON.parse(ctx),validHash=x=>/^[a-f0-9]{64}$/.test(x),names=['isolated-1x','isolated-4x','vault-off','vault-on','entry-off','entry-on','entry-clear-off','entry-clear-on'];
 if(r.schema!=='scene-brazier-native-v1'||r.sourceSha256!==sha(source)||r.flameAtlasSha256!==sha(atlas)||r.staticExact!==true||r.loopExact!==true)return null;
 for(const a of [r.full,r.onlyFlame,r.onlyEmber]){
  if(!a||a.distinct!==48||a.smallDistinct!==48||a.maxOutside!==0||a.maxFront!==0||a.maxAlphaOutside!==0||a.rows?.length!==48||!a.rows.every((x,i)=>x.tick===Math.round(i*2000/48)&&validHash(x.hash)&&validHash(x.smallHash)&&x.outside===0&&x.front===0&&x.alphaOut===0)||new Set(a.rows.map(x=>x.hash)).size!==48||new Set(a.rows.map(x=>x.smallHash)).size!==48)return null;
 }
 if(r.full.distinctFlameTextures!==48||r.full.distinctEmberTextures!==48||r.full.minVisibleFlame<=100||r.full.minVisibleEmber<=10||r.full.loopBoundary>r.full.medianAdjacent*2.5||r.negative?.freeze?.distinct!==1||r.negative?.missingEmber?.visibleEmber!==0||!(r.negative?.shiftedFlame?.front>0&&r.negative.shiftedFlame.outside>0))return null;
 if(c.schema!=='scene-brazier-context-v1'||c.baseSha!==r.sourceSha256||c.contexts!==8||c.frames!==384||c.observedContexts!==6||c.reviewContexts!==2||c.rows?.length!==8||!c.rows.every((v,i)=>v.name===names[i]&&v.frameCount===48&&v.uniques===48&&v.staticRestored===true&&v.maxFront===0&&v.maxOutside===0&&v.samplingHaloPixels===1&&v.frameHashes?.length===48&&v.frameHashes.every(validHash)&&new Set(v.frameHashes).size===48&&((i===4||i===5)?v.status==='REVIEW_NEIGHBOR_OVERLAP'&&v.maxNeighborChanged>0:v.status==='OBSERVED'&&v.maxNeighborChanged===0)))return null;
 return {maxNeighborChanged:Math.max(...c.rows.map(v=>v.maxNeighborChanged))};
 }catch{return null;}
}
const waterPath='chapter-one/A-garden-fountain-motion-v2/preview/native-quality.json';
function fountainWater(root){
 const bytes=safeRead(root,waterPath),source=safeRead(root,'scene-kit-v1/dot-town-garden-v2/carved-fountain-4x.png'),ctx=safeRead(root,'chapter-one/A-garden-fountain-motion-v2/preview/context-quality.json');if(!bytes||!source||!ctx)return null;
 try{const r=JSON.parse(bytes),a=r.actual,d=r.direction;
  if(r.schema!=='scene-water-native-candidate-v1'||r.sourceSha256!==createHash('sha256').update(source).digest('hex')||r.staticExact!==true||r.loopExact!==true||a.count!==48||a.unique!==48||a.gameUnique!==48||a.alphaChanged!==0||a.outsideChanged!==0||a.maxAnchorDrift!==0||a.wrongLayers!==0||a.distinctPoolTextures!==48||a.distinctStreamTextures!==48||a.rows?.length!==48||!a.rows.every((v,i)=>v.tick===Math.round(i*2000/48)&&/^[a-f0-9]{64}$/.test(v.hash)&&/^[a-f0-9]{64}$/.test(v.gameSizeHash)&&Number.isInteger(v.poolChanged)&&v.poolChanged>=200&&Number.isInteger(v.streamChanged)&&v.streamChanged>=100)||new Set(a.rows.map(v=>v.hash)).size!==48||new Set(a.rows.map(v=>v.gameSizeHash)).size!==48||a.minPoolChanged!==Math.min(...a.rows.map(v=>v.poolChanged))||a.minStreamChanged!==Math.min(...a.rows.map(v=>v.streamChanged))||!Number.isFinite(a.loopBoundaryDelta)||!Number.isFinite(a.medianAdjacentDelta)||a.medianAdjacentDelta<=0||a.loopBoundaryDelta>a.medianAdjacentDelta*2.3)return null;
  if(d.actual?.length!==2||d.reversed?.length!==2||!d.actual.every((x,i)=>{const y=d.reversed[i];return x.supportPixels>50&&x.supportPixels===y.supportPixels&&JSON.stringify(x.roi)===JSON.stringify(y.roi)&&[x.upMse,x.sameMse,x.downMse,y.upMse,y.sameMse,y.downMse].every(v=>Number.isFinite(v)&&v>=0)&&x.downMse<x.upMse&&x.downMse<x.sameMse&&x.downPreferred===true&&y.upMse<y.downMse&&y.upMse<y.sameMse&&y.downPreferred===false;})||r.negative?.freeze?.unique!==1||r.negative?.freeze?.gameUnique!==1||r.negative?.removeStream?.minStreamChanged!==0||r.negative?.removeStream?.wrongLayers!==48||r.negative?.removePool?.minPoolChanged!==0)return null;
  const c=JSON.parse(ctx),names=['isolated-1x','isolated-4x','atelier-on','atelier-off','market-on','market-off'];
  if(c.schema!=='scene-water-context-v1'||c.cases?.length!==6||!c.cases.every((v,i)=>v.name===names[i]&&v.blend===(i?'source-over':'source-atop')&&v.frames===48&&v.distinct===48&&v.outside===0&&v.alphaDelta===0&&v.offRestores===true&&v.minChanged>0)||c.negative?.name!=='isolated-1x-source-over-control'||!(c.negative.alphaDelta>0))return null;
  return r;
 }catch{return null;}
}
const bowPath='chapter-one/A-equipment-benchmark-v2/preview/bow-default-visual-control.json',bowPreviewPath='chapter-one/A-equipment-benchmark-v2/preview/bow-default-visual-control.png';
function bowControl(root){
 const bytes=safeRead(root,bowPath);if(!bytes)return null;
 try{const r=JSON.parse(bytes);return r.schema==='bow-default-visual-control-v1'&&['OBSERVED','REVIEW'].includes(r.defaultControl)&&r.candidate?.status==='NOT_COVERED'&&r.candidate.sourceGuardObserved===true&&r.count===144&&r.rows?.length===144&&Number.isInteger(r.observedOverlayContributions)&&r.observedOverlayContributions>=0&&r.observedOverlayContributions<=144&&r.defaultControl===(r.observedOverlayContributions===144?'OBSERVED':'REVIEW')?r:null;}catch{return null;}
}
const contextPath='chapter-one/A-vfx-context-benchmark-v2/preview/context-quality.json',contextPreviewPath='chapter-one/A-vfx-context-benchmark-v2/preview/on-off-narrow.png';
function contextEvidence(root){
 const bytes=safeRead(root,contextPath);if(!bytes)return null;
 try{const r=JSON.parse(bytes);if(r.schema!=='vfx-context-candidate-review-v1'||r.contract?.candidateOnly!==true||!Array.isArray(r.groups)||r.count!==3||r.groups.length!==12||r.groups.some(g=>g.status!=='REVIEW_ONLY'||!Number.isInteger(g.activeFrames)||!Number.isInteger(g.weakReviewFrames)||g.weakReviewFrames<0||g.weakReviewFrames>g.activeFrames)||!r.allOutsideUnchanged)return null;
 const keys=new Set(r.groups.map(g=>g.effect+'/'+g.context+'/'+g.width));if(keys.size!==12)return null;
 for(const effect of ['shadow-rift','holy-descent','legend-loot'])for(const context of ['goblin-dark-floor','tower-bright-floor'])for(const width of [844,568])if(!keys.has(effect+'/'+context+'/'+width))return null;
 return r;}catch{return null;}
}
function safeRead(root,rel){
 if(!existsSync(root))return null;const base=realpathSync(root),p=resolve(base,rel);
 if(!p.startsWith(base+sep)||!existsSync(p)||realpathSync(p)!==p)return null;
 const stat=statSync(p);if(!stat.isFile()||stat.size>limit)return null;
 return readFileSync(p);
}
export function diagnosticRepository(root=resolve('art-source')){
 function entry(id){
  if(!Object.hasOwn(defs,id))return null;const def=defs[id],buf=safeRead(root,def.path);
  if(!buf)return null;
  try{const baseReport=JSON.parse(buf.toString('utf8')),extra=id==='props'?propAggregate(root,baseReport,buf):null,equipmentExtra=id==='equipment'?newerEquipment(root,baseReport):null,report=equipmentExtra??extra??baseReport,source=report[def.rows];if(report.schema!==def.schema||!Array.isArray(source)||report.count!==source.length||new Set(source.map(r=>r.id)).size!==source.length)return null;
   const context=id==='vfx'?contextEvidence(root):null,bow=id==='equipment'?bowControl(root):null,apertures=id==='equipment'&&equipmentExtra?focusApertures(root):null,water=id==='props'?fountainWater(root):null,breeze=id==='props'?measuredPlantMotion(rel=>safeRead(root,rel)):null,trough=id==='props'?measuredTroughMotion(rel=>safeRead(root,rel)):null;
   const rows=source.map(r=>{let summary=def.summary(r);if(id==='props'&&r.id==='dot-mw-ore-washing-trough')summary+=trough?' · 可选水面反射：双密度48帧，固定槽壁（不计分）':' · 可选水面反射：PENDING';if(id==='props'&&r.id.startsWith('dot-mw-')){const m=measuredDensityColor(root,r.id,report.densityColorEvidence?.[r.id]);summary+=m?' · 双密度颜色保真（不计分）：P95 '+m.q95.toFixed(2):' · 双密度颜色保真：PENDING';}if(id==='props'&&['dot-df-jade-chest','dot-df-rune-pillar'].includes(r.id)){const a=dungeonAccent(root,r.id,report.materialEvidence?.[r.id]);summary+=a?' · 青绿存在/无溢色（不计分）：'+a.samples.map(x=>(x.coverage*100).toFixed(1)+'%').join('/'):' · 青绿存在/无溢色：PENDING';const detail=dungeonDetail(root,r.id,a);summary+=detail?' · 独立空间/亮度专项通过（不计分）':' · 独立空间/亮度：PENDING';}if(id==='props'&&r.id==='dot-we-cattail-reeds'){const t=ecologyThin(root,report.thinEvidence);summary+=t?' · 细叶alpha覆盖 '+(100*t.actual.thinRetained).toFixed(1)+'%（不计分）':' · 细叶alpha覆盖：PENDING';}if(id==='props'&&['dot-we-cattail-reeds','dot-we-moonbell-flowers'].includes(r.id))summary+=breeze?' · 可选微风：双密度48帧/根部固定/四实际布局（不计分）':' · 可选微风：PENDING';if(id==='props'&&Object.hasOwn(structureDetails,r.id))summary+=roadsideDetail(root,report.travelStructureEvidence?.[r.id]??report.roadsideStructureEvidence?.[r.id])?' · 局部孔隙/支撑双密度（不计分）：通过':' · 局部孔隙/支撑：PENDING';if(id==='props'&&r.id==='dot-ts-stone-stairs')summary+=stairReadability(root,report.stairEvidence)?' · 台阶踏面/立面相对明暗（不计分）：通过':' · 台阶踏面/立面：PENDING';if(id==='props'&&r.supportPlane==='tabletop')summary+=' · 两种实际桌面顶面支撑：'+(measuredTabletop(root,r)?'通过':'PENDING')+'（不计分）';if(id==='props'&&r.wallProjection?.status==='OBSERVED')summary+=' · 墙面独立投影 '+r.wallProjection.structuralScore.toFixed(0);if(id==='equipment'&&r.id==='emerald-astrolabe')summary+=apertures?' · 高清孔隙审阅（不计分）：'+apertures.slice(1).map(a=>(100*Math.min(...a.real.map(v=>v.coverage))).toFixed(1)+'%').join('/'):' · 高清孔隙审阅：PENDING';if(id==='props'&&r.id==='dot-fl-broken-arch'){const passage=report.semanticEvidence?.[r.id];summary+=openingCoverage(passage)==='OBSERVED'?' · 透明通道独立审阅（不计分）：'+passage.original.map(x=>(x.coverage*100).toFixed(0)+'%').join('/'):' · 透明通道独立审阅：PENDING（未验证）';}if(id==='props'&&r.id==='dot-df-ritual-brazier'){const fire=brazierMotion(root);summary+=fire?' · 可选火焰48帧：独立动态通过，拥挤布局REVIEW '+fire.maxNeighborChanged+'px（不计分）':' · 火盆动态专项：PENDING';}if(id==='props'&&r.id==='dot-tg-carved-fountain')summary+=water?' · 可选独立水流：48帧 / 双流向审阅通过（不计分）':' · 水流动态审阅：PENDING';const group=context?.groups.filter(g=>g.effect===r.id&&g.width===568)??[];if(group.length===2)summary+=' · 场景审阅（不计分）：'+group.map(g=>(g.context==='goblin-dark-floor'?'暗底':'亮底')+g.weakReviewFrames+'/'+g.activeFrames).join('，');return {id:r.id,score:r[def.scoreKey],status:r.status,summary};});
   if(rows.some(r=>typeof r.id!=='string'||!Number.isFinite(r.score)||r.score<0||r.score>100||!['OBSERVED','REVIEW','FAIL','NOT_COVERED'].includes(r.status)))return null;
   return {id,name:def.name,scope:extra?extra.distinctOriginals+'种独立道具及2个修复版本：早期28行原始实测保留，新增候选分批校验，地面/悬挂/墙面锚和双密度，未正式审批。':def.scope,scoreName:def.score,total:rows.length,observed:rows.filter(r=>r.status==='OBSERVED').length,review:rows.filter(r=>r.status==='REVIEW').length,failed:rows.filter(r=>r.status==='FAIL').length,pending:rows.filter(r=>r.status==='NOT_COVERED').length,rows,report,rawUrl:'/quality-diagnostics/'+id+'/report',previewUrl:safeRead(root,equipmentExtra?'chapter-one/A-tenth-modular-focus-atoms/preview/equipment-native-new-combos.png':def.preview)?'/quality-diagnostics/'+id+'/preview':null,contextUrl:context?'/quality-diagnostics/vfx/context-report':null,contextPreviewUrl:context&&safeRead(root,contextPreviewPath)?'/quality-diagnostics/vfx/context-preview':null,bowControlUrl:bow?'/quality-diagnostics/equipment/bow-control-report':null,bowControlPreviewUrl:bow&&safeRead(root,bowPreviewPath)?'/quality-diagnostics/equipment/bow-control-preview':null,bowCandidateStatus:bow?'NOT_COVERED':null};
  }catch{return null;}
 }
 function list(){return Object.keys(defs).map(entry).filter(Boolean).map(({report,rows,...r})=>r);}
 function detail(id){const e=entry(id);if(!e)return null;const {report,...r}=e;return r;}
 function report(id){return entry(id)?.report??null;}
 function preview(id){const e=entry(id);if(!e)return null;return safeRead(root,id==='equipment'&&e.total===32?'chapter-one/A-tenth-modular-focus-atoms/preview/equipment-native-new-combos.png':defs[id].preview);}
 function contextReport(){return entry('vfx')?contextEvidence(root):null;}
 function contextPreview(){return contextReport()?safeRead(root,contextPreviewPath):null;}
 function defaultBowReport(){return entry('equipment')?bowControl(root):null;}
 function defaultBowPreview(){return defaultBowReport()?safeRead(root,bowPreviewPath):null;}
 function sample(file){
   return sampleFiles.has(file) && file.endsWith('.png') ? safeRead(root,file) : null;
 }
 return {sample,list,detail,report,preview,contextReport,contextPreview,defaultBowReport,defaultBowPreview};
}
export function diagnosticFiles(repository=diagnosticRepository()){
 return (path,res)=>{
  let data,type='application/json;charset=utf-8';if(path==='/quality-diagnostics')data=JSON.stringify({categories:repository.list()});
  else if(path.startsWith('/quality-diagnostics/samples/')){
   data=repository.sample(path.slice('/quality-diagnostics/samples/'.length));
   type='image/png';
  }
  else if(path==='/quality-diagnostics/equipment/bow-control-report'){const r=repository.defaultBowReport();if(r)data=JSON.stringify(r);}
  else if(path==='/quality-diagnostics/equipment/bow-control-preview'){data=repository.defaultBowPreview();type='image/png';}
  else if(path==='/quality-diagnostics/vfx/context-report'){const r=repository.contextReport();if(r)data=JSON.stringify(r);}
  else if(path==='/quality-diagnostics/vfx/context-preview'){data=repository.contextPreview();type='image/png';}
  else{const m=path.match(/^\/quality-diagnostics\/(equipment|terrain|shadow|props|vfx)\/(summary|report|preview)$/);if(!m)return false;
   const value=m[2]==='summary'?repository.detail(m[1]):m[2]==='report'?repository.report(m[1]):repository.preview(m[1]);
   if(value){if(m[2]==='preview'){data=value;type='image/png';}else data=JSON.stringify(value);}}
  res.writeHead(data?200:404,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});res.end(data??JSON.stringify({error:'没有可验证的专项报告'}));return true;
 };
}
