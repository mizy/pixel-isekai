import {actorPreview} from './wardrobe-sources.js';
import {wardrobeRows} from './wardrobe-library.js';
import {artwork} from './artwork.js';
import {audioStudio} from './audio.js';
import {mapLayouts,layoutPlayer} from './map-layouts.js';
import {sceneAssets,sceneBranch,sceneLeaf,scenePlayer} from './scene-assets.js';
import { weaponBranch } from './weapon-branches.js';
import { weaponFormName as formName } from './weapon-branches.js';
import { joinCandidates } from './projects.js';
import { review } from './review.js';
import { cinema } from './cinema.js';
import { domainPlayers } from './domains.js';
import { entries, keyOf, category, assetTitle } from './library.js';
import { official } from './official.js';
import { catalog, asset } from '../catalog.mjs';
import { data, controls } from './controls.js';
import { visual } from './visual.js';
import { labs } from './labs.js';
import { practice } from './practice.js';
const $ = (id) => document.getElementById(id);
const offline = !!window.studioFiles;
const id = offline ? location.hash.slice(1) : location.pathname.slice(1);
if (offline) {
  window.addEventListener('hashchange', () => location.reload());
  $('logo').href = $('close').href = '#';
  $('refresh').hidden = true;
}
const factory = catalog.find((f) => f.id === id);
const hash = location.hash.slice(1);
const nav = document.querySelector('nav');
const factories = offline
  ? catalog.filter((f) => window.studioFiles['/history'].some((r) => r.id === f.id))
  : catalog;
function link(parent, href, text) {
  const a = document.createElement('a');
  a.href = offline ? '#' + href.slice(1) : href;
  a.textContent = text;
  parent.append(a);
  return a;
}
for (const f of factories) link(nav, '/' + f.id, f.label).setAttribute('aria-current', String(id === f.id));
const soundPage=['audio','bgm','sfx'].includes(id);
if(!offline)link(nav,'/quality','质量检测');
if(!offline)link(nav,'/audio','声音').setAttribute('aria-current',String(soundPage));
if(!offline)link(nav,'/cinema','演出').setAttribute('aria-current',String(id==='cinema'));
if(!offline)link(nav,'/review#opening','剧情验收').setAttribute('aria-current',String(id==='review'));
nav.querySelector('[aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
let rows = [], current, serial = 0, player, originals,
  paused = false,
  seconds = 0,
  dirty = false;
function actions(parent, text, detail, fn, selected) {
  const button = document.createElement('button'),
    sub = document.createElement('small');
  sub.textContent = detail;
  button.append(text, sub);
  button.onclick = fn;
  button.setAttribute('aria-current', String(selected));
  parent.append(button);
}
const title = (f, value) => f.labels[f.values.indexOf(value)] ?? value;
const outfit = { cell: 0, coat: 'base', trousers: 'base', coatName: '默认上衣', trousersName: '默认长裤' };
const folded = new Set();
const selectedForms=new Map();
function branchFor(row){
  if(id==='weapon'&&row&&!row.offhand&&row.preview?.kind!=='project')
    return weaponBranch(row.base??row.value);
}
function branchForms(parent,branch,row){
  const box=document.createElement('div');
  box.className='branch-forms';
  const title=document.createElement('small');
  title.textContent='攻击招式';
  box.append(title);
  for(const form of branch.forms){
    const button=document.createElement('button');
    button.textContent=formName(form);
    button.dataset.form=form;button.dataset.branch=branch.key;
    button.setAttribute('aria-pressed',String(branchFor(current)?.key===branch.key&&(selectedForms.get(branch.key)??branch.forms[0])===form));
    button.onclick=()=>{
      selectedForms.set(branch.key,form);
      const pick=$('comboTemplate');
      if(player&&branchFor(current)?.key===branch.key&&pick){
        pick.value=form;
        pick.dispatchEvent(new Event('input',{bubbles:true}));
      }else show(row);
    };
    box.append(button);
  }
  parent.append(box);
}
const match = (text) => text.toLowerCase().includes($('filter').value.trim().toLowerCase());
function home() {
  $('grid').replaceChildren();
  if(!offline&&match('声音工厂 BGM 场景配乐 音效 战斗 环境声')){
    const tile=link($('grid'),'/audio','');
    tile.className='tile';
    tile.innerHTML='<em>BGM · 音效</em><strong>声音工厂　↗</strong><span>场景配乐 · 战斗音效 · 环境声</span>';
  }
  if(!offline&&match('剧情验收 序章演出 主线任务 阶段试玩')){
    const tile=link($('grid'),'/review#opening','');
    tile.className='tile';
    tile.innerHTML='<em>分段试玩 · 临时存档</em><strong>剧情验收　↗</strong><span>序章演出 · 主线任务</span>';
  }
  if(!offline&&match('演出工厂 第一章 二十枚铜币 格伦授剑')){
    const tile=link($('grid'),'/cinema','');
    tile.className='tile';
    tile.innerHTML='<em>实机预演 · 25 fps</em><strong>演出工厂　↗</strong><span>二十枚铜币 · 格伦授剑</span>';
  }
  for (const f of factories) {
    const records = entries(f, rows);
    if (!match([f.label, f.title, ...f.labels, ...records.map((r) => assetTitle(f, r))].join(' '))) continue;
    const a = link($('grid'), '/' + f.id, '');
    a.className = 'tile';
    const em = document.createElement('em'),
      name = document.createElement('strong'),
      desc = document.createElement('span');
    em.textContent = records.length + ' 项资产';
    name.textContent = f.label + '工厂　↗';
    desc.textContent = [...records.slice(0, 5).map((r) => assetTitle(f, r))].join(' · ') || f.title;
    a.append(em, name, desc);
  }
}
function list() {
  const library = $('library'),
    runs = $('runs');
  library.replaceChildren();
  runs.replaceChildren();
  const active = current && keyOf(current);
  const groups = new Map();
  const visible=entries(factory,rows);
  if(id==='scene'||id==='map')visible.sort((a,b)=>Number(!!(b.sceneAsset||b.layoutSpace))-Number(!!(a.sceneAsset||a.layoutSpace)));
  for (const row of visible) {
    const key = keyOf(row),
      group = category(factory, row),
      name = assetTitle(factory, row);
    const records = rows.filter((r) => keyOf(r) === key);
    const moves=branchFor(row);
    if (!match([group, name, key, ...(moves?.forms.map(formName)??[]), ...records.flatMap((r) => [r.run, r.value, asset(r).group])].join(' ')))
      continue;
    if(row.sceneAsset)sceneBranch(library,groups,folded,row,!!$('filter').value,current);
    else if (!groups.has(group)) {
      const branch = document.createElement('details'),
        heading = document.createElement('summary');
      heading.textContent = group;
      branch.open = !folded.has(group) || !!$('filter').value;
      heading.onclick = () => (branch.open ? folded.add(group) : folded.delete(group));
      branch.append(heading);
      if(moves)branchForms(branch,moves,row);
      library.append(branch);
      groups.set(group, branch);
    }
    const leaf = document.createElement('button');
    leaf.dataset.source = row.preview&&!row.registered ? 'candidate' : row.builtin ? 'game' : 'archive';
    leaf.textContent = name;
    if(row.sceneAsset)sceneLeaf(leaf,row);
    if(row.layoutSpace)leaf.dataset.source='layout';
    if(records.some(r=>r.preview&&!r.registered)){
      leaf.dataset.pending='true';
    }
    leaf.dataset.key = key;
    leaf.setAttribute('aria-current', String(active === key));
    leaf.onclick = () => show(primary(row));
    groups.get(group).append(leaf);
  }
  if (!library.children.length) library.textContent = '没有匹配的资产';
  const selected = rows.filter((r) => (!r.builtin || r.preview) && keyOf(r) === active);
  $('versions').hidden = !selected.length;
  $('history').replaceChildren(
    ...selected.map(
      (r) =>
        new Option(
          r.preview ? r.variant+' · '+r.version : (r.ok ? '' : '失败 · ') +
            (id === 'actor' ? asset(r).group : title(factory, r.value)) +
            ' · ' +
            r.run,
          r.run,
        ),
    ),
  );
  const original = rows.find((r) => r.builtin && !r.preview && keyOf(r) === active);
  if (original) $('history').prepend(new Option('当前游戏资源', original.run));
  if (current) $('history').value = current.run;
  $('groups').hidden = true;
  if (active && (id === 'actor' || selected.some(r=>r.preview))) {
    const types = new Map();
    for (const r of rows.filter((r) => r.ok && keyOf(r) === active)) {
      const code = r.builtin ? r.run : r.value;
      if (!types.has(code))
        types.set(
          code,
          r.preview ? r.variant+' · '+r.version : r.builtin ? (r.value === 'hero-sword' ? '铁剑三连击' : id==='actor'?'游戏动作':'游戏资源') : asset(r).group + ' · 工程',
        );
    }
    $('groups').replaceChildren(...Array.from(types, ([v, name]) => new Option(name, v)));
    $('groups').value = current.builtin ? current.run : current.value;
    $('groups').hidden = types.size < 2;
  }
  for (const r of selected) {
    const date = r.registered?'已入库':r.preview ? '候选' : new Date(r.time).toLocaleString('zh-CN', { hour12: false });
    actions(
      runs,
      r.preview ? r.variant : (r.ok ? '' : '失败 · ') + title(factory, r.value),
      date + '　' + r.run,
      () => show(r),
      r.run === current?.run,
    );
  }
}
function primary(row){
  if(row.category==='城镇居民'||id!=='actor'||row.preview||row.creature||row.cell===0)return row;
  const hd=rows.find(r=>r.preview?.kind==='hd'&&r.value===row.value);
  if(hd)return hd;
  const actions=rows.filter(r=>r.registered&&r.preview?.kind==='project'&&r.value===row.value);
  return actions.find(r=>!r.run.includes('/D.A2'))??actions[0]??row;
}
function pause(value) {
  paused = value;
  $('pause').textContent = paused ? '继续' : '暂停';
}
const ctx = $('big').getContext('2d');
function error(e) {
  player = undefined;
  $('hint').textContent = e.message;
  delete $('big').dataset.ready;
}
async function show(row) {
  const request = ++serial;
  player?.dispose?.();
  current = row;
  player = undefined;
  seconds = 0;
  pause(false);
  delete $('big').dataset.ready;
  ctx.clearRect(0, 0, 1080, 680);
  $('tip').hidden = true;
  $('controls').replaceChildren();
  $('hint').textContent = '正在读取资产…';
  $('name').textContent = assetTitle(factory, row);
  artwork($('name').textContent,id==='actor'?row.preview?.originals??originals?.[keyOf(row)]:undefined);
  const master = rows.find((r) => r.builtin && !r.preview && keyOf(r) === keyOf(row))??row;
  $('portrait').hidden = true;
  const w = master?.weapon;
  $('facts').textContent = w
    ? w.desc + ' · 攻击 +' + w.atkBonus + ' · 攻速 ×' + w.speed
    : master?.offhand ? '铁剑搭配木盾 · 切换副手可对比单手剑与剑盾动作' : (master?.outfit?.desc ?? '');
  $('facts').hidden = !$('facts').textContent;
  $('practice').disabled = true;

  $('history').value = row.run;
  $('info').textContent = row.check || row.error || '';
  $('description').textContent = row.summary || '暂无资料';
  $('save').href = '/result/' + row.run;
  $('recipe').href = '/source/' + row.run + '/recipe.json';
  $('recipe').hidden = $('save').hidden = !row.ok || row.builtin;
  $('transport').hidden = true;
  if (!offline) history.replaceState(null, '', '#' + row.run);
  list();
  if (!row.ok) {
    $('hint').textContent = '该版本不可用，请切换版本';
    return;
  }
  try {
    const d = row.builtin ? (offline?row:actorPreview(row,k=>refresh(k).catch(error))) : await data('/source/' + row.run + '/recipe.json');
    if (offline) {
      $('save').hidden = true;
      $('recipe').href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(d));
    }
    const panel = document.createDocumentFragment();
    const ui = controls(panel);
    if (request !== serial) return;
    if (id === 'dress' && !['project','wardrobe'].includes(row.preview?.kind)) {
      if (!row.slot) {
        delete outfit.coatArt; delete outfit.trousersArt;
        outfit.cell = row.cell ?? 0;
        outfit.coat = outfit.trousers = row.outfit ? 'base' : row.value;
        outfit.coatName = '默认上衣';
        outfit.trousersName = '默认长裤';
        for (const piece of rows.filter((r) => r.slot && r.value === outfit.coat))
          outfit[piece.slot + 'Name'] = piece.name;
      } else {
        outfit[row.slot+'Art']=row.pieceId;
        outfit[row.slot] = row.art||row.preview ? 'base' : row.value;
        outfit[row.slot + 'Name'] = row.name;
        $('name').textContent = [outfit.coatName, outfit.trousersName].filter(Boolean).join(' · ');
      }
    }
    const instance = row.layoutSpace ? await layoutPlayer(row,ui,panel,key=>show(rows.find(v=>v.run===key))) :
      row.sceneAsset ? await scenePlayer(row,ui,panel,()=>{if(serial===request)dirty=true}) : await (row.preview && !['effect','quest'].includes(row.preview.kind) ? visual : (row.builtin ? domainPlayers[id] : labs[id]) ?? visual)(d, ui, d.room ? d.motions : rows, outfit);
    if (serial !== request) return;
    $('controls').replaceChildren(panel);if(d.preview?.kind==='wardrobe'){$('direction').value=d.preview.reference?'down':'';$('clip').value=d.preview.reference?'reception':d.preview.target?'idle':'run'}
    $('hint').textContent = '';
    const facts=$('facts').textContent;
    const describe=()=>{
      $('mode').textContent = (row.registered?'已入库 · ':row.preview ? '待审 · ' : '')+(instance.source ?? '实时渲染');
      $('facts').textContent=instance.summary??facts;
      $('facts').hidden=!$('facts').textContent;
    };
    const pick=$('comboTemplate'),branch=branchFor(row);
    pick?.addEventListener('input',()=>{
      if(branch){
        selectedForms.set(branch.key,pick.value);
        for(const button of $('library').querySelectorAll('[data-form]')){
          if(button.dataset.branch===branch.key)
            button.setAttribute('aria-pressed',String(button.dataset.form===pick.value));
        }
      }
      describe();
    });
    if(pick&&branch&&selectedForms.has(branch.key)){
      pick.value=selectedForms.get(branch.key);
      pick.dispatchEvent(new Event('input',{bubbles:true}));
    }
    describe();
    $('tip').hidden = !$('direction');
    $('transport').hidden = !instance.duration;
    player = instance;instance.mount?.();
    $('practice').disabled = (id==='weapon'&&!instance.drawBase)||!!row.preview && (!instance.drawClip || !instance.clips?.length);
    dirty = true;
  } catch (e) {
    if (request === serial) error(e);
  }
}
let last = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (player && !document.body.classList.contains('playing') && (dirty || (!paused && player.duration))) {
    try {
      const duration = player.duration;
      if (!paused && duration) seconds = (seconds + dt * Number($('speed').value)) % duration;
      const t = duration ? Math.min(1, seconds / duration) : 0;
      ctx.save();
      ctx.clearRect(0, 0, 1080, 680);
      ctx.scale(2, 2);
      if(id==='weapon')player.playing=!paused;
      const caption = player.paint(ctx, t);
      if(player.thumbnail){
        const thumb=$('portrait');
        thumb.hidden=false;
        const g=thumb.getContext('2d');
        g.clearRect(0,0,thumb.width,thumb.height);
        player.thumbnail(g,t,thumb.width);
      }
      $('count').textContent = (caption ?? '') + '　' + seconds.toFixed(2) + ' s';
      $('seek').value = Math.round(t * 1000);
      $('big').dataset.ready = current.run;
      dirty = false;
    } catch (e) {
      error(e);
    } finally {
      ctx.restore();
    }
  }
  requestAnimationFrame(frame);
}
$('pause').onclick = () => pause(!paused);
$('seek').oninput = () => {
  if (player) {
    pause(true);
    seconds = (player.duration * $('seek').value) / 1000;
    dirty = true;
  }
};
$('controls').oninput = (e) => {
  dirty = true;
  if (e.target.tagName === 'SELECT' && e.target.id !== 'direction' && !e.target.id.startsWith('wardrobe')) seconds = 0;
};
$('controls').onclick = () => (dirty = true);
$('big').onpointerdown = (e) => {
  if (!player) return;
  const b = e.target.getBoundingClientRect(),
    x = (e.clientX - b.left) / b.width,
    y = (e.clientY - b.top) / b.height;
  const pick = $('direction');
  if (pick) {
    const keys = pick.dataset.views.split(',');
    pick.value = pick.value
      ? ''
      : (keys[(Math.floor(y * 2) * Math.ceil(keys.length/2)) + Math.floor(x * Math.ceil(keys.length/2))] ?? '');
  } else player.point?.(x * 540, y * 340);
  dirty = true;
};
$('groups').onchange = () =>
  show(rows.find((r) => r.ok && (r.builtin ? r.run : r.value) === $('groups').value));
$('history').onchange = () => show(rows.find((r) => r.run === $('history').value));
const held = new Set();
window.addEventListener('blur', () => held.clear());
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('keydown', (e) => {
  const pick = $('direction'),
    key = e.key.toLowerCase();
  if (!pick || e.repeat || e.ctrlKey || e.metaKey ||
    e.altKey || e.target.tagName === 'INPUT' ||
    document.body.classList.contains('playing')
  )
    return;
  if (!['w', 'a', 's', 'd'].includes(key)) return;
  held.add(key);
  const x = Number(held.has('d')) - Number(held.has('a')),
    y = Number(held.has('s')) - Number(held.has('w'));
  if (!x && !y) return;
  const dir = (y < 0 ? ['nw', 'up', 'ne'] : y > 0 ? ['sw', 'down', 'se'] : ['left', '', 'right'])[x + 1];
  const keys = pick.dataset.views.split(',');
  pick.value = keys.includes(dir) ? dir : x < 0 ? 'left' : 'right';
  dirty = true;
});
async function refresh(key) {
  rows.find(r=>r.releaseLayout)?.releaseLayout();
  const base = (factory ? [factory] : factories).flatMap(f=>official(f.id));
  const imports=offline ? {items:[],errors:[]} : await data('/submissions');
  originals=imports.artwork;if(!offline&&id==='actor')base.unshift(...['female','male'].map(body=>({id:'actor',value:body+'-base',run:'actor-'+body+'-base',name:(body==='male'?'男':'女')+'性素体',category:'素体与换装',builtin:true,ok:true,variant:'标准素体',version:'换装对照',preview:{kind:'wardrobe',body,open:k=>refresh(k).catch(error)}})));
  $('status').textContent=imports.errors.join(' · ');
  const candidates=joinCandidates(base, imports.items.filter(r=>!factory || r.id===id));
  for (const room of base.filter(r=>r.room))
    room.motions=joinCandidates(room.cast, imports.items.filter(r=>r.preview.kind==='motions'));
  rows = [
    ...base, ...candidates,
    ...(await data('/history')).filter((r) => !factory || r.id === id),
  ];
  if (!offline && (id==='scene'||id==='map')){
    try{
      const additions=await (id==='map'?mapLayouts:sceneAssets)(key,k=>refresh(k).catch(error));
      rows.push(...additions);
      const target=additions.find(r=>r.openRequested);
      if(target)key=target.run;
    }catch(e){$('status').textContent+=' 场景批次读取失败 '+e.message}
  }
  if(!offline&&id==='actor')for(const item of wardrobeRows(rows,k=>refresh(k).catch(error),originals,imports.wardrobe))item.category==='试装候选'?rows.splice(1,0,item):rows.push(item);
  if(!offline&&id==='dress')rows.push({id,value:'female-base',name:'角色服装库',run:'dress-wardrobe',category:'试穿组合',builtin:true,ok:true,variant:'分件库',version:'实时换装',preview:{kind:'wardrobe',originals:originals?.['female-base'],open:k=>location.assign('/actor#'+k)}});
  const ok = rows.filter((r) => r.ok);
  if (!factory) return home();
  const items = entries(factory, rows);
  $('total').textContent =
    id === 'dress'
      ? items.filter((r) => r.outfit || r.style || r.preview).length +
        ' 项装备 · ' +
        items.filter((r) => r.category === '试穿组合').length +
        ' 种组合'
      : items.length + (id === 'actor' ? ' 个角色' : ' 项资产');
  const row =
    rows.find((r) => r.run === (key||'actor-female-base')) ??
    items.find((r) => r.run === key) ??
    (key === 'practice' ? ok.find((r) => r.value === 'hero-sword') : undefined) ??
    items.find((r) => r.value === 'hero-four' || (id === 'weapon' && r.value === 'iron_sword')) ??
    items[0];
  if (row) await show(key?row:primary(row));
  else {
    $('hint').textContent = '暂无可预览资产';
    list();
  }
}
$('filter').oninput = () => (factory ? list() : home());
$('refresh').onclick = async () => { (await import('./actors.js')).resetAssembly();return refresh(current?.run); };
async function init() {
  if(!offline && id==='map' && !hash){
    window.addEventListener('hashchange',()=>location.reload());
    document.title='地图工厂 · Pixel Studio';
    const main=document.querySelector('main'),frame=document.createElement('iframe');
    const res=await fetch('/screen-host');
    if(!res.ok)throw Error('无法载入地图');
    const {origin}=await res.json();
    frame.title='第一章地图审核';
    frame.src=origin+'/tools/maps/review/index.html';
    frame.style.cssText='display:block;border:0;width:100%;min-height:235px';
    const header=document.querySelector('header');
    const fit=()=>{frame.style.height='calc(100dvh - '+(header.offsetHeight+2)+'px)'};
    new ResizeObserver(fit).observe(header);
    fit();
    main.replaceChildren(frame);
    return;
  }
  if(!offline&&id==='review')return review();
  if(!offline&&soundPage)return audioStudio(id);
  if(!offline&&id==='cinema')return cinema().catch(e=>{ $('shot').textContent=e.message });
  if (!offline && !factory && (hash === 'practice' || catalog.some((f) => f.id === hash))) {
    location.replace(hash === 'practice' ? '/actor#practice' : '/' + hash);
    return;
  }
  if (factory) {
    $('space').hidden = false;
    $('grid').hidden = true;
    $('title').textContent = factory.label + '工厂';
    document.title = factory.label + '工厂 · Pixel Studio';
    $('practice').hidden = !['actor','weapon'].includes(id);
    if (!$('practice').hidden) {
      practice($, () => ({ player, current }));
    }
    if(id==='weapon')window.addEventListener('pagehide',()=>player?.dispose?.());
    requestAnimationFrame(frame);
  }
  if (!offline && factory) window.addEventListener('hashchange',()=>{
    if(id==='map'&&!location.hash)return location.reload();
    if (document.body.classList.contains('playing')) $('practice').click();
    refresh(location.hash.slice(1)).catch(error);
  });
  await refresh(hash);
  if (id === 'actor' && hash === 'practice') $('practice').click();
}
init().catch(error);
