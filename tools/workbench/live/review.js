import { stages } from '../review-stages.js';

const groups={opening:'序章演出',main:'主线任务'};
const section=row=>row.group===groups.main?'main':'opening';

export function review(){
  const entries=[...stages];
  const $=id=>document.getElementById(id);
  const style=document.createElement('link');
  style.rel='stylesheet';style.href='/review.css';document.head.append(style);
  const main=document.querySelector('main');
  main.className='review';
  $('title').textContent='剧情验收';
  const filter=$('filter'),grid=$('grid');
  filter.placeholder='搜索阶段或操作提示';
  const tabs=document.createElement('div');
  tabs.className='line chapters';
  tabs.innerHTML='<button id="tab-opening">序章演出</button><button id="tab-main">主线任务</button><small class="push">临时存档 · 不影响正式进度</small>';
  grid.before(tabs);
  const note=document.createElement('p');
  tabs.after(note);
  const stage=document.createElement('div');
  stage.id='trial';
  stage.hidden=true;
  stage.innerHTML='<div class="line"><button id="leave" title="返回阶段列表 (F2)">← 剧情验收</button><b></b><button id="again" class="push">重来</button></div><div id="session"></div>';
  main.append(stage);
  let frame,origin,revision=0;
  function leave(){
    const row=entries.find(r=>r.id===location.hash.slice(1));
    if(!row)return;
    if(history.state?.from===section(row))history.back();
    else location.replace('#'+section(row));
  }
  $('leave').onclick=leave;
  $('again').onclick=render;
  window.addEventListener('message',e=>{
    if(frame&&e.origin===origin&&e.source===frame.contentWindow&&e.data?.type==='review-return'&&
      e.data.id===location.hash.slice(1))leave();
  });
  window.addEventListener('keydown',e=>{
    if(!stage.hidden&&e.key==='F2'){e.preventDefault();leave()}
  });
  for(const key of Object.keys(groups)){
    $('tab-'+key).onclick=()=>{
      filter.value='';
      if(location.hash==='#'+key)render();
      else location.hash=key;
    };
  }
  function menu(group){
    $('title').textContent='剧情验收';
    document.title=$('title').textContent+' · Pixel Studio';
    for(const key of Object.keys(groups)){
      $('tab-'+key).setAttribute('aria-pressed',String(group===key));
    }
    note.textContent=group==='main'?'选择起点试玩，自动准备该阶段的装备和任务进度。':
      '选择起点进入实机演出。按 E 或轻触推进，长按 Esc 跳过，F2 返回。';
    const rows=entries.filter(row=>section(row)===group);
    grid.replaceChildren();
    for(const [i,row] of rows.entries()){
      if(!(row.name+row.hint+row.id).toLowerCase().includes(filter.value.trim().toLowerCase()))continue;
      const link=document.createElement('a');
      link.className='tile';
      link.href='#'+row.id;
      if(row.id==='canvas')link.id='start';
      const num=document.createElement('em'),label=document.createElement('strong'),hint=document.createElement('span');
      num.textContent=String(i+1).padStart(2,'0');
      label.textContent=row.id==='canvas'?'从吸入画布开始':row.name;
      hint.textContent=row.hint;
      link.append(num,label,hint);
      link.onclick=e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
        e.preventDefault();
        history.pushState({from:group},'',link.href);
        render();
      };
      grid.append(link);
    }
    $('total').textContent=grid.childElementCount+' 个起点';
    if(!grid.childElementCount)grid.textContent='当前分组没有匹配的起点';
  }
  const groupFor=id=>id==='main'?'main':'opening';
  async function render(){
    const token=++revision;
    const id=location.hash.slice(1);
    const row=entries.find(r=>r.id===id);
    frame?.remove();frame=null;
    document.body.classList.toggle('in-trial',!!row);
    stage.hidden=!row;
    if(!row){
      menu(groupFor(id));
      return;
    }
    document.title=row.name+' · 剧情验收 · Pixel Studio';
    stage.querySelector('b').textContent=row.name;
    const box=$('session');
    $('leave').textContent='← 剧情验收';
    box.textContent='正在载入游戏…';
    try{
      const res=await fetch('/screen-host');
      if(!res.ok)throw Error();
      const host=await res.json();
      if(token!==revision)return;
      origin=host.origin;
      const url=new URL('/',origin);
      url.searchParams.set('at',row.id);
      url.searchParams.set('studio',location.origin);
      frame=document.createElement('iframe');
      frame.title=row.name+' · 实机试玩';
      frame.src=url.href;
      frame.onload=()=>frame?.focus();
      box.replaceChildren(frame);
    }catch{
      if(token===revision)box.textContent='未能启动实机试玩，请点重来。';
    }
  }
  filter.oninput=()=>menu(groupFor(location.hash.slice(1)));
  window.addEventListener('hashchange',render);
  render();
}
