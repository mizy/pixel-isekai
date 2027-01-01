import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const out=path.dirname(fileURLToPath(import.meta.url)),labels={accept:'接下罗莎的委托',ask_pip:'询问酒客老皮',ask_tom:'询问镇民托姆',inspect_pack:'从可达侧调查旅人包旁',return_clasp:'确认归还月纹铜扣',revisit:'回访罗莎'};
const steps=[{id:'offer',actor:'rosa',motion:'talk',text:'有位赶早路的旅人，把一枚小小的月纹铜扣托我保管。刚才收桌时却不见了。老皮坐得近，托姆也帮过忙；愿意帮我问问他们吗？',next:{accept:'ask_0'}}];
for(let mask=0;mask<4;mask++){
 const next={};if(!(mask&1))next.ask_pip='ask_'+(mask|1);if(!(mask&2))next.ask_tom='ask_'+(mask|2);if(mask===3)next.inspect_pack='found';
 const text=mask===0?'先问老皮和托姆，次序不限。老皮在酒馆桌边，托姆白天常沿镇里的路散步。':mask===1?'老皮：我记得那枚铜扣从桌边滚下去了。托姆早些时候搬过旅人的包，你去问问他。':mask===2?'托姆：我把旅人的包挪到了酒馆左下角靠墙的地方。当时听见一点叮响，老皮也许看清了。':'两条线索都对上了：酒馆左下角的旅人包旁，沿可走的右侧靠近查看，不用挤进包的碰撞体。';
 steps.push({id:'ask_'+mask,actor:mask===1?'pip':mask===2?'tom':mask===0?'rosa':'',motion:mask===3?'':'talk',text,next});
}
steps.push({id:'found',actor:'',motion:'',text:'你在旅人包右侧的地面发现了一枚月纹铜扣。包仍留在原处；带着扣子回到罗莎的柜台，确认归还。',next:{return_clasp:'returned'}});
steps.push({id:'returned',actor:'rosa',motion:'talk',text:'是它！旅人说这枚扣子是老家留下的。我把它装进柜台的小信封里，等他回来再亲手给他。谢谢你。',next:{revisit:'closed'}});
steps.push({id:'closed',actor:'rosa',motion:'talk',text:'那枚铜扣已经收好了。下回旅人来喝汤，我会记得先把它还给他。',next:{},complete:true});
const route={start:'offer',minStage:1,labels,steps};
fs.writeFileSync(path.join(out,'quest.json'),JSON.stringify(route,null,2)+'\n');
fs.writeFileSync(path.join(out,'studio.json'),JSON.stringify([{factory:'quest',target:'tavern_lost_item',name:'C03 罗莎 · 酒馆的失物',kind:'quest',version:'rosa-lost-clasp-v1',file:'quest.json'}],null,2)+'\n');
