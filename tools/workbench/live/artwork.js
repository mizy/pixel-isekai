const button=document.getElementById('artwork');
const dialog=document.createElement('dialog');
dialog.id='artViewer';
dialog.setAttribute('aria-labelledby','artTitle');
dialog.innerHTML=`<div class="line"><b id="artTitle"></b><button class="push" id="artZoom">原尺寸</button>
  <button id="artClose">关闭</button></div><div id="artTabs"></div>
  <div id="artSheet"><img alt=""><span role="status"></span></div>`;
const find=selector=>dialog.querySelector(selector);
const tabs=find('#artTabs'),sheet=find('#artSheet'),zoom=find('#artZoom');
document.body.append(dialog);
find('#artClose').onclick=()=>dialog.close();
function resize(full){
  sheet.classList.toggle('full',full);
  zoom.textContent=full?'适应窗口':'原尺寸';
  sheet.scrollTo(0,0);
}
zoom.onclick=()=>resize(!sheet.classList.contains('full'));
function select(entry,tab){
  for(const child of tabs.children)child.setAttribute('aria-pressed',String(child===tab));
  resize(false);
  const image=new Image(),status=find('[role=status]');
  status.textContent='读取中…';
  zoom.disabled=true;
  image.alt=entry.name;
  image.onload=()=>{
    if(!sheet.contains(image))return;
    status.textContent='';
    zoom.disabled=false;
    zoom.title=image.naturalWidth+' × '+image.naturalHeight;
  };
  image.onerror=()=>{
    if(sheet.contains(image))status.textContent='原图读取失败，请刷新资产库';
  };
  image.onclick=zoom.onclick;
  find('img').replaceWith(image);
  image.src=entry.url;
}
export function artwork(name,entries=[]){
  if(dialog.open)dialog.close();
  button.hidden=!entries.length;
  button.onclick=()=>{
    find('#artTitle').textContent=name+' · 原画';
    tabs.replaceChildren();
    for(const entry of entries){
      const tab=document.createElement('button');
      tab.textContent=entry.name;
      tab.onclick=()=>select(entry,tab);
      tabs.append(tab);
    }
    dialog.showModal();
    tabs.firstChild.click();
  };
}
