import { showSamples } from './quality-samples.js';
export async function quality() {
const $=id=>document.getElementById(id);
    document.title = '原子质量检测 · Pixel Studio';
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/quality.css';
    document.head.append(css);
    document.querySelector('main').replaceChildren($('quality-panel').content.cloneNode(true));
showSamples();
const labels={T:'纹理',G:'几何配准',A:'装配',D:'方向',M:'动态',V:'游戏视效'};
const slots={face:'脸',hair:'头发',hat:'帽子',coat:'上衣',skirt:'裙裤',socks:'袜腿',shoes:'鞋'};
const statusLabels={PASS:'通过',REVIEW:'异常',FAIL:'失败',PENDING:'待定标'};
let runs=[],report=null,current=null,token=0,runToken=0;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const score=a=>a.score??a.candidateScore??a.observedScore;
const form=a=>a.score!==null&&a.score!==undefined?'正式分':a.candidateScore!==null&&a.candidateScore!==undefined?'完整候选分':'部分暂测分';
const num=n=>Number.isFinite(n)?Number(n).toFixed(1):'—';
async function json(url){const r=await fetch(url);if(!r.ok)throw Error('读取失败 · '+r.status);return r.json();}
function notice(text){$('notice').textContent=text;$('notice').hidden=!text;}
function stat(label,value){const d=el('div',undefined,'stat');d.append(el('strong',value),el('span',label));return d;}
function summary(q){
 const counts=q.counts??{},full=q.assets.filter(a=>a.candidateScore!=null||a.score!=null).length;
 $('summary').replaceChildren(stat('原子总数',q.assetCount),stat('正式通过',counts.PASS??0),stat('完整候选评分',full),stat('候选达标',q.assets.filter(a=>a.candidateEligible===true).length),stat('待定标',counts.PENDING??0),stat('失败 / 异常',(counts.FAIL??0)+' / '+(counts.REVIEW??0)));
 notice(q.approvedReferences?'候选分与正式分分别标记；只在门禁 PASS 后入库。':'本批未批准标准参考：候选与暂测分只用于诊断、排序和返工，不能直接入库。');
}
async function reference(run,serial){
 $('reference').hidden=true;$('reference-data').replaceChildren();
 if(!report.provenance?.referenceDigest)return;
 const r=await fetch('/quality-data/'+encodeURIComponent(run)+'/reference');
 if(!r.ok||serial!==runToken)return;
 const data=await r.json();if(serial!==runToken)return;
 const box=$('reference-data');box.append(el('p','参考指纹 '+data.digest,'small'),el('p','实际体型范围：'+data.bodyScope.join(' / ')+'；'+data.pose,'small'),el('p',data.approval.length?'已有明确审核记录':'未批准 · 不得用候选分入库','notice'));
 const img=el('img');img.alt='标准宿主原生八向稽核图';img.src='/quality-data/'+encodeURIComponent(run)+'/reference/preview';box.append(img);$('reference').hidden=false;
}
function matches(a){
 const term=$('search').value.toLowerCase().trim();
 return (!term||(a.id+' '+a.slot+' '+(slots[a.slot]??'')).toLowerCase().includes(term))&&(!$('slot').value||a.slot===$('slot').value)&&(!$('status').value||($('status').value==='CANDIDATE_READY'?a.candidateEligible===true:$('status').value==='CANDIDATE_FIX'?a.candidateScore!=null&&a.candidateEligible===false:a.status===$('status').value));
}
function visibleRows(){
 if(!report)return [];
 const priority={FAIL:0,REVIEW:1,PENDING:2,PASS:3};
 return report.assets.filter(matches).sort((a,b)=>{
  switch($('sort').value){case 'score':return (score(b)??-1)-(score(a)??-1);case 'low':return (score(a)??101)-(score(b)??101);case 'name':return a.id.localeCompare(b.id);default:return priority[a.status]-priority[b.status]||Number(!!a.candidateEligible)-Number(!!b.candidateEligible)||a.coverage-b.coverage||(score(a)??0)-(score(b)??0);}
 });
}
function drawRows(){
 const items=visibleRows();$('count').textContent=items.length+' / '+(report?.assetCount??0);
 const frag=document.createDocumentFragment();
 for(const a of items){
  const key=a.slot+'/'+a.id,b=el('button',undefined,'asset');b.type='button';b.setAttribute('aria-pressed',String(current===key));
  const name=el('div');name.append(el('span',a.id,'name'),el('small',(slots[a.slot]??a.slot)+' · 覆盖 '+num(a.coverage)+'%'));
  const s=el('div',num(score(a)),'score');s.append(el('small',form(a)+(a.candidateScore==null?'':a.candidateEligible?' · 达标':' · 待修')));
  b.append(name,el('span',statusLabels[a.status]??a.status,'tag '+a.status),s);b.onclick=()=>select(a);const row=el('div');row.setAttribute('role','listitem');row.append(b);frag.append(row);
 }
 $('rows').replaceChildren(frag);if(!items.length)$('rows').append(el('p','没有符合筛选条件的原子。','empty'));
}
function renderEvidence(canvas,image,e) {
 const raw=document.createElement('canvas');raw.width=e.crop[2];raw.height=e.crop[3];
 const rc=raw.getContext('2d',{willReadFrequently:true});rc.drawImage(image,...e.crop,0,0,raw.width,raw.height);
 const tile=128, w=raw.width,h=raw.height,pixels=rc.getImageData(0,0,w,h).data;
 // All eight views use the original shared crop. Remove only empty sheet padding,
 // never independently resize a figure (that would hide geometry inconsistencies).
 let minX=tile,minY=h,maxX=-1,maxY=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),distance=Math.abs(pixels[i]-32)+Math.abs(pixels[i+1]-48)+Math.abs(pixels[i+2]-74);
  if(distance>28&&pixels[i+3]>0){const local=x%tile;minX=Math.min(minX,local);maxX=Math.max(maxX,local);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
 }
 if(maxX<0){minX=0;minY=0;maxX=127;maxY=h-1;}
 minX=Math.max(0,minX-5);maxX=Math.min(127,maxX+5);minY=Math.max(0,minY-5);maxY=Math.min(h-1,maxY+5);
 const cw=maxX-minX+1,ch=maxY-minY+1,cols=innerWidth<=760?4:8,stepX=Math.max(64,cw+10),stepY=ch+15;
 canvas.width=cols*stepX;canvas.height=(8/cols)*stepY;const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;c.fillStyle='#20304a';c.fillRect(0,0,canvas.width,canvas.height);
 for(let i=0;i<8;i++)c.drawImage(raw,i*tile+minX,minY,cw,ch,(i%cols)*stepX+Math.floor((stepX-cw)/2),Math.floor(i/cols)*stepY+5,cw,ch);
}
function evidence(parent,a,data,myToken){
 const box=el('div',undefined,'evidence');const e=data.evidence;
 if(!e){box.append(el('p','该批没有八向原生画面记录。','muted'));parent.append(box);return;}
 const canvas=el('canvas');canvas.width=e.crop[2];canvas.height=e.crop[3];canvas.setAttribute('aria-label','原生八方向资产画面');box.append(canvas);parent.append(box);
 const image=new Image();image.onload=()=>{if(myToken!==token)return;renderEvidence(canvas,image,e);};image.onerror=()=>box.replaceChildren(el('p','原生画面读取失败。','muted'));image.src=e.url;
 parent.append(el('p',e.description+' · 下 / 右下 / 右 / 右上 / 上 / 左上 / 左 / 左下','small'));
}
function details(data,myToken){
 const a=data.asset,d=$('detail');d.replaceChildren();
 const top=el('div',undefined,'detail-top'),left=el('div');left.append(el('p',(slots[a.slot]??a.slot)+' · '+statusLabels[a.status],'eyebrow'),el('h2',a.id,'detail-title'),el('p','覆盖 '+num(a.coverage)+'% · 硬失败 '+a.hardFailures.length,'muted'));
 const right=el('div');right.append(el('div',num(score(a)),'score-large'),el('small',form(a),'small'));top.append(left,right);d.append(top);
 evidence(d,a,data,myToken);if(a.status==='PASS'&&a.reference?.status==='approved'&&Number.isFinite(a.score))d.append(el('p','正式通过 · 已获批的精确参考范围','small'));else if(a.candidateScore!=null)d.append(el('p',a.candidateEligible?'候选达标 · 不等同正式PASS':'候选未达入库分数或存在维度底线/硬门禁问题',a.candidateEligible?'small':'notice'));
 if(a.belowFloor?.length)d.append(el('p','维度底线未达：'+a.belowFloor.map(x=>labels[x.dimension]+' '+num(x.score)+' / '+x.required).join('；'),'notice'));d.append(el('h3','六维成绩'));
 for(const [k,label] of Object.entries(labels)){
  const dim=a.dimensions[k],value=dim.score??dim.observed,axis=el('div',undefined,'axis'),bar=el('div',undefined,'bar'),i=el('i');i.style.width=Math.max(0,Math.min(100,value??0))+'%';bar.append(i);
  axis.append(el('span',label+' '+dim.weight+'%'),bar,el('strong',num(value)));d.append(axis);
 }
 d.append(el('h3','指标及最差样本'));
 for(const [k,label] of Object.entries(labels)){
  const dim=a.dimensions[k],section=el('details');if(dim.metrics.some(m=>m.status==='PENDING'||m.status==='PARTIAL'))section.open=true;
  section.append(el('summary',label+' · 测量覆盖 '+num(dim.coverage)+'%'));
  for(const m of dim.metrics){
   const row=el('div',undefined,'metric'),desc=el('div');desc.append(el('p',m.id));
   if(m.worst)desc.append(el('small','最差：'+m.worst.sample+' · 值 '+num(m.worst.value)+' '+m.worst.unit),el('small',m.worst.reason??''));
   if(m.missingSamples?.length)desc.append(el('small','缺失 '+m.missingSamples.length+'：'+m.missingSamples.slice(0,2).join('、')));
   if(m.status==='N/A')desc.append(el('small',m.reason));row.append(desc,el('span',m.score!==undefined?num(m.score):m.status,'tag '+(m.status==='PENDING'?'PENDING':'')));section.append(row);
  }
  d.append(section);
 }
 if(a.hardFailures.length){d.append(el('h3','硬门禁异常'));for(const e of a.hardFailures)d.append(el('p',(e.metric??e.id)+' · '+(e.reason??''),'notice'));}
 d.append(el('p','参考版本：'+(a.reference?.referenceDigest?.slice(0,12)??'未定标')+' · '+(a.reference?.status??'pending'),'small'));
}
async function select(a){
 current=a.slot+'/'+a.id;drawRows();const my=++token;$('detail').replaceChildren(el('p','正在读取详细测量证据…','muted'));
 try{const data=await json('/quality-data/'+encodeURIComponent($('run').value)+'/asset/'+encodeURIComponent(a.slot)+'/'+encodeURIComponent(a.id));if(my===token)details(data,my);}
 catch(e){if(my===token)$('detail').replaceChildren(el('p',e.message,'notice'));}
}
async function loadRun(){
 const my=++runToken;
 ++token;
 $('reference').hidden=true;
 $('summary').replaceChildren();
 $('slot').replaceChildren(new Option('全部',''));
 notice('');
 current=null;report=null;$('rows').replaceChildren(el('p','读取中…','empty'));$('detail').replaceChildren(el('p','选择原子查看详细证据。','muted'));
 try{const q=await json('/quality-data/'+encodeURIComponent($('run').value)+'/summary');if(my!==runToken)return;report=q;summary(q);
 if(q.provenance?.referenceReport)reference($('run').value,my).catch(e=>{
   if(my===runToken)notice('标准参考读取失败 · '+e.message);
 });
 $('slot').replaceChildren(new Option('全部',''),...[...new Set(q.assets.map(a=>a.slot))].sort().map(s=>new Option(slots[s]??s,s)));drawRows();const a=visibleRows()[0];if(a)select(a);}
 catch(e){if(my===runToken)notice(e.message);}
}
for(const id of ['search','slot','status','sort'])$(id).addEventListener(id==='search'?'input':'change',drawRows);
$('run').onchange=loadRun;
try{
 const data=await json('/quality-data');runs=data.runs??[];
 if(!runs.length){$('run').replaceChildren(new Option('没有检测报告',''));notice('先运行 pnpm benchmark atoms <批次名> quick，再打开这里。');$('summary').replaceChildren(stat('已读报告',0));}
 else{$('run').replaceChildren(...runs.map(r=>new Option(r.id+' · '+r.assets+'件 · '+r.profile,r.id)));$('run').value=(runs.find(r=>r.assets>=100)??runs[0]).id;await loadRun();}
}catch(e){notice(e.message);}

// Independently scoped diagnostics: extend this quality explorer, not the
// character scoring formula or formal approval mechanism.
let specialty=[],specialData=null,specialToken=0;
const diagnosticLabels={OBSERVED:'结构候选',REVIEW:'异常',FAIL:'失败',NOT_COVERED:'未覆盖'};
function renderSpecialCards(){
 const fragment=document.createDocumentFragment();
 for(const c of specialty){const button=el('button',undefined,'diagnostic-card');button.type='button';button.setAttribute('aria-pressed',String($('diagnostic-category').value===c.id));button.append(el('span',c.name),el('b',c.observed+'/'+c.total),el('small','结构候选 · 异常/失败 '+(c.review+c.failed)));button.onclick=()=>{$('diagnostic-category').value=c.id;loadSpecial();};fragment.append(button);}
 $('diagnostic-cards').replaceChildren(fragment);
}
function showSpecial(){
 const c=specialData;if(!c)return;const d=$('diagnostic-detail');d.replaceChildren(el('h3',c.name+' · '+c.scoreName),el('p',c.scope,'small'));
 const links=el('div',undefined,'diagnostic-links');for(const [title,url] of [['实际机器回执',c.rawUrl],['实际验证画面',c.previewUrl],['场景可读性审阅（不计分）',c.contextUrl],['双场景开关对比',c.contextPreviewUrl],['默认弓视觉对照（不计分）',c.bowControlUrl],['默认弓八向画面',c.bowControlPreviewUrl]])if(url){const a=el('a',title);a.href=url;a.target='_blank';a.rel='noopener';links.append(a);}d.append(links);if(c.bowCandidateStatus==='NOT_COVERED')d.append(el('p','默认弓视觉对照已测，替换弓候选未覆盖；不计入装备原子统计或正式验收。','small'));
 const list=el('div',undefined,'diagnostic-list'),term=$('diagnostic-search').value.toLowerCase().trim(),items=c.rows.filter(r=>r.id.toLowerCase().includes(term)).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id));
 d.append(el('p',items.length+' / '+c.total+' 项 · 仅结构测量，正式审批未声明','small'));
 for(const r of items){const row=el('div',undefined,'diagnostic-row'),name=el('div');name.append(el('strong',r.id),el('small',r.summary));row.append(name,el('span',diagnosticLabels[r.status]??r.status,'tag '+(r.status==='OBSERVED'?'PASS':r.status==='NOT_COVERED'?'PENDING':r.status)),el('strong',num(r.score)));list.append(row);}if(!items.length)list.append(el('p','没有匹配项','empty'));d.append(list);
}
async function loadSpecial(){const my=++specialToken;renderSpecialCards();specialData=null;$('diagnostic-detail').replaceChildren(el('p','正在读取真实专项回执…','small'));try{const c=await json('/quality-diagnostics/'+encodeURIComponent($('diagnostic-category').value)+'/summary');if(my!==specialToken)return;specialData=c;showSpecial();}catch(e){if(my===specialToken)$('diagnostic-detail').replaceChildren(el('p',e.message,'notice'));}}
$('diagnostic-category').onchange=loadSpecial;$('diagnostic-search').oninput=showSpecial;
try{const {categories}=await json('/quality-diagnostics');specialty=categories??[];$('diagnostic-count').textContent=specialty.length?'· '+specialty.length+' 类': '· 暂无回执';$('diagnostic-category').replaceChildren(...specialty.map(c=>new Option(c.name,c.id)));if(specialty.length){$('diagnostic-category').value=specialty[0].id;renderSpecialCards();await loadSpecial();}else $('diagnostic-detail').replaceChildren(el('p','没有可验证的专项回执。','small'));}catch(e){$('diagnostic-detail').replaceChildren(el('p','专项报告读取失败：'+e.message,'notice'));}

}
