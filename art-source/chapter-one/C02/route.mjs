// Builds the data-only candidate for the existing game sideRoute factory.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const out=path.dirname(fileURLToPath(import.meta.url));
const herbs=['herb_0','herb_1','herb_2'];
const labels={accept:'接下薇拉的委托',herb_0:'实际采到第一处月光草',herb_1:'实际采到第二处月光草',herb_2:'实际采到第三处月光草',handover_3:'确认交还三株月光草',revisit:'回访薇拉'};
const steps=[{id:'offer',actor:'vera',motion:'talk',text:'昨夜替受伤的旅人配了几份药，储药罐已见底。药园里还有三处月光草。若你顺路，愿意帮我各采一株吗？',next:{accept:'collect_0'}}];
for(let mask=0;mask<8;mask++){
 const picked=herbs.filter((_,i)=>mask&(1<<i)).length;
 const next=Object.fromEntries(herbs.flatMap((event,i)=>mask&(1<<i)?[]:[[event,'collect_'+(mask|(1<<i))]]));
 if(mask===7)next.handover_3='returned';
 const text=mask===0?'从东门进园也行，南门也行。三处药畦各采一株；别把空苗床翻出来。':mask===7?'三处都记下了。到薇拉面前确认交还三株；若药草不足，委托先保留。':`已采 ${picked}/3 处。余下药畦仍在园里；采过的苗床让它休息。`;
 steps.push({id:'collect_'+mask,text,actor:'vera',motion:mask===7?'talk':'',next});
}
steps.push({id:'returned',text:'这些够我给旅人熬下一锅药了。谢谢你帮我留着根。等下一轮新芽长起来，记得来看看。',actor:'vera',motion:'talk',next:{revisit:'closed'}});
steps.push({id:'closed',text:'你看，苗床又冒出了新叶。药罐可以空一阵，药园却不能永远空着。等你回来，我会准备好药茶。',actor:'vera',motion:'talk',next:{},complete:true});
const route={start:'offer',minStage:1,labels,steps};
fs.writeFileSync(path.join(out,'quest.json'),JSON.stringify(route,null,2)+'\n');
fs.writeFileSync(path.join(out,'studio.json'),JSON.stringify([{factory:'quest',target:'missing_herbs',name:'C02 薇拉 · 缺少的药草',kind:'quest',version:'vera-moon-herb-v1',file:'quest.json'}],null,2)+'\n');
