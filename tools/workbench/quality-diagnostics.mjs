// Read-only structural diagnostics for other art-factory categories.
// Explicit fixed source report paths, never a user-supplied filesystem path.
import {createHash} from 'node:crypto';
import {existsSync,realpathSync,readFileSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
const defs={
 equipment:{name:'装备原子',score:'装备结构候选分',scope:'实际高清装备像素、连接点、下部握点、兼容搭配；原生动作另经MZ复验，不是正式登记。',path:'chapter-one/A-sixth-modular-focus-atoms/preview/equipment-visual-quality.json',preview:'chapter-one/A-sixth-modular-focus-atoms/preview/equipment-native-new-combos.png',schema:'equipment-visual-structural-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'连接点 '+(r.socket?'正常':'异常')+' · 搭配 '+r.pairs+' · 失败 '+r.failedPairs},
 terrain:{name:'地表构件',score:'地表结构候选分',scope:'现有1×/4×实际像素尺寸、透明孔、精确接边；内侧梯度诊断，不是美术或正式地图验收。',path:'scene-kit-v1/dot-seamless-terrain-20270101/benchmark-v2-terrain.json',preview:'scene-kit-v1/dot-seamless-terrain-20270101/benchmark-v2-terrain-negative.png',schema:'terrain-structural-diagnostic-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'兼容边 '+r.compatibilityEdges+' · 异常 '+r.badEdges},
 shadow:{name:'家具阴影',score:'阴影结构候选分',scope:'真实接触支撑、实际alpha、尺寸及声明的屏幕光向；不宣称艺术或物理照明认证。',path:'scene-kit-v1/dot-interior-lighting-polish/benchmark-v2-shadow.json',preview:'scene-kit-v1/dot-interior-lighting-polish/benchmark-v2-shadow-negatives.png',schema:'scene-shadow-structural-v1',rows:'assets',scoreKey:'structuralScore',summary:r=>'双密度最低接触覆盖 '+(100*Math.min(...r.samples.map(s=>s.support.coverage??0))).toFixed(2)+'%'},
 props:{name:'场景道具版本',score:'道具结构候选分',scope:'26种独立道具及2个修复版本：实测透明边、地面/悬挂/墙面锚、双密度及原生源尺寸；墙挂无地面阴影，不是正式美术审批或地图。原失败保留。',path:'scene-kit-v1/dot-prop-edge-repair-v2/preview/prop-library-quality.json',preview:'scene-kit-v1/dot-prop-edge-repair-v2/preview/edge-before-after.png',schema:'scene-prop-structural-v1',rows:'rows',scoreKey:'structuralScore',summary:r=>'双密度轮廓 '+r.alphaIoU.toFixed(2)+'% · '+(r.shadow.status==='NOT_APPLICABLE'?'墙挂/悬挂无地面阴影':'阴影 '+r.shadow.structuralScore.toFixed(0))+(r.replaces?' · 替代候选 '+r.replaces:'')},
 vfx:{name:'动态特效',score:'动态结构候选分',scope:'实际MZ帧、声明锚点、首尾、边界及独立序列纹理；不等同流体真实性、美学或正式技能接入。',path:'chapter-one/A-vfx-benchmark-v2/preview/native-vfx-quality.json',preview:'chapter-one/A-vfx-benchmark-v2/preview/native-vfx-phases.png',schema:'vfx-native-candidate-structural-v1',rows:'effects',scoreKey:'score',summary:r=>'真实帧 '+r.groups.reduce((n,g)=>n+g.count,0)+' · '+r.groups.length+' 条动画'}
};
const limit=16*1024*1024;
const propAdditions=[
 {batch:'dot-village-supply-v2',from:28,to:32,originals:30},
 {batch:'dot-forest-landmarks-v2',from:32,to:36,originals:34}
];
function propAggregate(root,prior,bytes){
 let result=null;
 for(const def of propAdditions){
  const candidate=safeRead(root,'scene-kit-v1/'+def.batch+'/preview/aggregate-quality.json');if(!candidate)break;
  try{const r=JSON.parse(candidate);
   const valid=r.schema===prior.schema&&prior.count===def.from&&r.count===def.to&&r.distinctOriginals===def.originals&&r.addedRows===4&&r.rows?.length===def.to&&r.priorRowsSha256===createHash('sha256').update(bytes).digest('hex')&&JSON.stringify(r.rows.slice(0,def.from))===JSON.stringify(prior.rows)&&r.rows.slice(def.from).every(x=>x.sourceBatch===def.batch&&x.status==='OBSERVED')&&new Set(r.rows.map(x=>x.id)).size===r.rows.length;
   if(!valid)break;result=r;prior=r;bytes=candidate;
  }catch{break;}
 }
 return result;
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
  try{const baseReport=JSON.parse(buf.toString('utf8')),extra=id==='props'?propAggregate(root,baseReport,buf):null,report=extra??baseReport,source=report[def.rows];if(report.schema!==def.schema||!Array.isArray(source)||report.count!==source.length||new Set(source.map(r=>r.id)).size!==source.length)return null;
   const context=id==='vfx'?contextEvidence(root):null,bow=id==='equipment'?bowControl(root):null;
   const rows=source.map(r=>{let summary=def.summary(r);const passage=id==='props'&&r.id==='dot-fl-broken-arch'?report.semanticEvidence?.[r.id]:null;if(passage?.notIncludedInOfficialScore===true&&passage.original?.length===2&&passage.original.every(x=>[1,4].includes(x.density)&&x.status==='OBSERVED'&&x.coverage>=.99)&&passage.filledNegative?.length===2&&passage.filledNegative.every(x=>x.status==='REVIEW'))summary+=' · 透明通道独立审阅（不计分）：'+passage.original.map(x=>(x.coverage*100).toFixed(0)+'%').join('/');const group=context?.groups.filter(g=>g.effect===r.id&&g.width===568)??[];if(group.length===2)summary+=' · 场景审阅（不计分）：'+group.map(g=>(g.context==='goblin-dark-floor'?'暗底':'亮底')+g.weakReviewFrames+'/'+g.activeFrames).join('，');return {id:r.id,score:r[def.scoreKey],status:r.status,summary};});
   if(rows.some(r=>typeof r.id!=='string'||!Number.isFinite(r.score)||r.score<0||r.score>100||!['OBSERVED','REVIEW','FAIL','NOT_COVERED'].includes(r.status)))return null;
   return {id,name:def.name,scope:extra?extra.distinctOriginals+'种独立道具及2个修复版本：早期28行原始实测保留，新增候选分批校验，地面/悬挂/墙面锚和双密度，未正式审批。':def.scope,scoreName:def.score,total:rows.length,observed:rows.filter(r=>r.status==='OBSERVED').length,review:rows.filter(r=>r.status==='REVIEW').length,failed:rows.filter(r=>r.status==='FAIL').length,pending:rows.filter(r=>r.status==='NOT_COVERED').length,rows,report,rawUrl:'/quality-diagnostics/'+id+'/report',previewUrl:safeRead(root,def.preview)?'/quality-diagnostics/'+id+'/preview':null,contextUrl:context?'/quality-diagnostics/vfx/context-report':null,contextPreviewUrl:context&&safeRead(root,contextPreviewPath)?'/quality-diagnostics/vfx/context-preview':null,bowControlUrl:bow?'/quality-diagnostics/equipment/bow-control-report':null,bowControlPreviewUrl:bow&&safeRead(root,bowPreviewPath)?'/quality-diagnostics/equipment/bow-control-preview':null,bowCandidateStatus:bow?'NOT_COVERED':null};
  }catch{return null;}
 }
 function list(){return Object.keys(defs).map(entry).filter(Boolean).map(({report,rows,...r})=>r);}
 function detail(id){const e=entry(id);if(!e)return null;const {report,...r}=e;return r;}
 function report(id){return entry(id)?.report??null;}
 function preview(id){if(!entry(id))return null;return safeRead(root,defs[id].preview);}
 function contextReport(){return entry('vfx')?contextEvidence(root):null;}
 function contextPreview(){return contextReport()?safeRead(root,contextPreviewPath):null;}
 function defaultBowReport(){return entry('equipment')?bowControl(root):null;}
 function defaultBowPreview(){return defaultBowReport()?safeRead(root,bowPreviewPath):null;}
 return {list,detail,report,preview,contextReport,contextPreview,defaultBowReport,defaultBowPreview};
}
export function diagnosticFiles(repository=diagnosticRepository()){
 return (path,res)=>{
  let data,type='application/json;charset=utf-8';if(path==='/quality-diagnostics')data=JSON.stringify({categories:repository.list()});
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
