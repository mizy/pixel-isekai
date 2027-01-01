import '../../../src/style.css';
import { startBrowser } from '../../../src/application/index.ts';
import { stages,prepare } from '../review-stages.js';

const params=new URLSearchParams(location.search);
const id=params.get('at'),studio=params.get('studio');
const entry=stages.find(row=>row.id===id);
if(!entry||parent===window||!/^http:\/\/127\.0\.0\.1:\d+$/.test(studio))throw Error('请从 Pixel Studio 选择验收起点');
document.title=entry.name+' · 剧情验收';
window.addEventListener('keydown',event=>{
  if(event.key!=='F2')return;
  event.preventDefault();
  parent.postMessage({type:'review-return',id},studio);
});
startBrowser({trial:prepare(id)});
