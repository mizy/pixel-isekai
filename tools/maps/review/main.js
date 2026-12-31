import {createAssetLibrary} from '../../../src/assets/index.ts';
import {createWorld,connectedTiles,chapterOnePlan,readMapPlan,INTERIOR_ART_SOURCES} from '../../../src/world/index.ts';
import {TILE,PLACES,POIS,MAP_TILES,STRONGHOLDS,WORLD_PROPS,BODIES,townRoutes} from '../../../src/data/index.ts';
import {survey,changes} from '../audit.mjs';
import {viewport} from './viewport.js';
const $=id=>document.getElementById(id),view=viewport();
const plans=new Map([['current',chapterOnePlan],['original',readMapPlan({...chapterOnePlan,name:'重绘前',features:[]})]]);
let assets,world,base,original;
const group=(name,entries)=>({name,entries});
let selected='第一章 · 地表-0';
$('home').addEventListener('click',()=>{
  selected='';
  $('tree').querySelectorAll('[aria-current=true]').forEach(el=>el.setAttribute('aria-current','false'));
});
function catalogue(plan){
  const goods={guild:'冒险者公会',tower:'星辉魔法塔',smithy:'晨星铁匠铺',tavern:'醉月鹿酒馆',house:'民居',dungeon:'腐朽地牢'};
  const groups=[
    group('第一章 · 地表',[
      ['晨星镇',159,157,66],['月影湖与渔村',196,62,67],['西北遗迹',76,70,44],['西北溪流',116,88,58],
      ['镇北山道',159,110,46],['药草园',145,190,29],['镇东农田',222,173,72],['东部森林',299,175,155],
      ['腐朽地牢入口',318,157,32],['南路驿站',166,220,35],['月影河桥',159,312,54],
    ]),
    group('山脉与水系',[['西北山泉',118,16,32],['湖口汇流',114,99,42],['西门河桥',112,161,32],
      ['东部支流',288,95,76],['灌渠引水口',254,144,46],['东南分流',298,309,70],['南部山口',159,359,77]]),
    group('街区与城门',[['广场集市',160,160,24],['北门',159,131,26],['南门',159,183,25],['东门',188,161,26],['西门',128,161,26]]),
    group('建筑与门前',world.buildings.map(b=>[goods[b.kind]??b.kind,b.doorX/TILE,b.doorY/TILE,21])),
    group('居民',world.npcSpawns.map(o=>[o.name,o.tx,o.tz,17])),
    group('探索点',POIS.map(o=>[o.name,o.tx,o.tz,24])),
    group('交互与入口',world.objectInteractables.filter(o=>!o.id.startsWith('poi_')).map(o=>[o.label,o.x/TILE,o.y/TILE,20])),
    group('魔物出生点',world.monsterSpawns.map(o=>[o.name??o.kind,o.tx,o.tz,25])),
  ];
  const ops={river:'河道',ridge:'山脊',road:'道路',lane:'街巷',grove:'林地',garden:'庭院',reclaim:'平整河滩',meadow:'清理地面'};
  for(const [kind,label] of Object.entries(ops)){
    const items=plan.features.filter(f=>f.kind===kind).map(f=>{
      const [a,b]=[0,1].map(j=>f.path.map(p=>p[j]));
      const mid=v=>(Math.max(...v)+Math.min(...v))/2;
      const span=v=>Math.max(...v)-Math.min(...v)+2*f.radius+9;
      return [f.id,mid(a),mid(b),Math.max(24,span(a),span(b))];
    });
    if(items.length)groups.push(group('制图 · '+label,items));
  }
  const tree=$('tree');
  function list(){
    tree.replaceChildren();
    const q=$('search').value.trim().toLowerCase();
    const match=q.match(/^(\d+)[ ,，]+(\d+)$/);
    const rows=match&&+match[1]<MAP_TILES&&+match[2]<MAP_TILES?[group('坐标定位',[[q,+match[1],+match[2],24]])]:groups;
    for(const {name,entries} of rows){
      const details=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent=name;
      details.open=!!q||name===rows[0].name;
      details.append(summary);
      for(const [index,[label,x,z,size]] of entries.entries()){
        const key=name+'-'+index;
        if(!name.includes(q)&&!label.toLowerCase().includes(q))continue;
        const b=document.createElement('button'),pos=document.createElement('small');
        pos.textContent=Math.floor(x)+','+Math.floor(z);
        b.append(label,pos);
        b.setAttribute('aria-current',String(key===selected));
        b.onclick=()=>{
          selected=key;
          tree.querySelectorAll('[aria-current=true]').forEach(el=>el.setAttribute('aria-current','false'));
          b.setAttribute('aria-current','true');view.locate(x,z,size,label);
        };
        details.append(b);
      }
      if(details.childElementCount>1)tree.append(details);
    }
    if(!tree.children.length)tree.textContent='没有匹配地点';
  }
  $('search').oninput=list;list();
}
function review(id){
  const plan=plans.get(id);
  const next=createWorld(assets.tileset,assets.env,assets,'full',plan);
  const audit=survey(next,plan,{TILE,PLACES,MAP_TILES,STRONGHOLDS,WORLD_PROPS,BODIES,townRoutes},connectedTiles);
  if(id==='current')base=audit;
  if(id==='original')original=audit;
  if(!original){
    const snapshot=createWorld(assets.tileset,assets.env,assets,'full',plans.get('original'));
    original=survey(snapshot,plans.get('original'),{TILE,PLACES,MAP_TILES,STRONGHOLDS,WORLD_PROPS,BODIES,townRoutes},connectedTiles);
    snapshot.disposeTerrain();snapshot.navigation.dispose();
  }
  const changed=changes(id==='current'?original:base,audit);
  if(world){world.disposeTerrain();world.navigation.dispose()}
  world=next;
  view.set(world,audit,changed);catalogue(plan);
  const {errors,warnings,accessible,isolated}=audit.report;
  const report=$('report'),body=report.querySelector('div');
  report.querySelector('summary').textContent='检查 · '+errors.length+' 错误 / '+warnings.length+' 提醒';
  const p=document.createElement('p');
  p.textContent='出生点可达 '+accessible+' 格 · 孤立 '+isolated+' 格';
  const insight=document.createElement('p');
  insight.textContent='阻挡 '+audit.report.blocked+' 格 · 水体 '+audit.report.waterBodies+' 片';
  const checks=document.createElement('p');
  checks.textContent='建筑 '+audit.report.buildings+' 栋 · 交互 '+audit.report.interactions+' 处 · 巡逻 '+audit.report.patrols+' 段';
  const note=document.createElement('p');
  note.textContent='对比'+(id==='current'?'重绘前':'当前地图')+' · '+changed.reduce((a,b)=>a+b,0)+' 格变化';
  $('diff').title=note.textContent;
  body.replaceChildren(p,insight,checks,note);
  for(const issue of [...errors,...warnings]){
    const b=document.createElement('button');
    b.textContent=issue.message+'　'+issue.x+','+issue.z;
    b.onclick=()=>view.locate(issue.x,issue.z,19,'检查位置');body.append(b);
  }
  $('map').dataset.ready=id;
}
async function start(){
  $('rooms').href=document.referrer?new URL('/map#layouts',document.referrer).href:'/map#layouts';
  $('archive').href=document.referrer?new URL('/map#assets',document.referrer).href:'/map#assets';
  const bundle=createAssetLibrary(0,INTERIOR_ART_SOURCES).acquire();
  let disposed=false;
  window.addEventListener('pagehide',()=>{disposed=true;world?.disposeTerrain();world?.navigation.dispose();bundle.release()},{once:true});
  try { assets=await bundle.ready }
  catch(error){if(disposed&&error.name==='AbortError')return;throw error}
  if(disposed)return;
  review('current');view.locate(159,157,66,'晨星镇');
  $('version').onchange=e=>review(e.target.value);
  $('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>1024*1024)throw Error('配方超过 1 MB');
      const plan=readMapPlan(JSON.parse(await file.text()));
      plans.set('candidate',plan);
      const s=$('version');s.querySelector('[value=candidate]')?.remove();
      s.add(new Option('候选 · '+plan.name,'candidate'));s.value='candidate';
      review(s.value);$('busy').hidden=true;
    }catch(err){$('inspect').textContent='候选无效 · '+err.message}
    finally{e.target.value=''}
  };
  $('busy').hidden=true;
}
start().catch(err=>{$('busy').textContent=err.message;console.error(err)});
