import {isRecord} from '../validation/fields';

export const streetFacts = Object.freeze({
  alarm:'书记员在路上发现史莱姆，向巡卫示警。',
  evade:'书记员避开史莱姆，退向安全处。',
  respond:'巡卫接到示警，转身搜寻史莱姆。',
  strike:'巡卫看清史莱姆，挺枪迎击。',
  help:'史莱姆仍在街上，巡卫呼喊求援。',
  clear:'巡卫用长枪击退史莱姆，街道恢复安全。',
  aid:'你出手驱走史莱姆，解了街上的围困。',
  resume:'危险解除，书记员继续赶路。',
  reset:'午夜画布重置，街上的遭遇随旧日消散。',
});
export type StreetFact=keyof typeof streetFacts;
export type StreetEntry=Readonly<{day:number;hour:number;kind:StreetFact}>;
type Actor=Readonly<{id:string;x:number;y:number;traits:Readonly<Record<string,string|number|boolean>>}>;
export type StreetSave=Readonly<{
  entries:readonly StreetEntry[];
  visit?:Readonly<{visitor?:Readonly<{space:string;x:number;y:number}>;
    tick:number;elapsed:number;delay:number;spent:boolean;actors:readonly Actor[]}>;
}>;

export function readStreet(raw:unknown):StreetSave|undefined{
  if(!isRecord(raw)||!Array.isArray(raw.entries))return;
  const entries:StreetEntry[]=[];
  for(const e of raw.entries.slice(-64)){
    if(!isRecord(e)||typeof e.day!=='number'||!Number.isSafeInteger(e.day)||e.day<1||
      typeof e.hour!=='number'||!(e.hour>=0&&e.hour<24)||typeof e.kind!=='string'||!Object.hasOwn(streetFacts,e.kind))continue;
    if(!entries.some(v=>v.day===e.day&&v.kind===e.kind))entries.push({day:e.day,hour:e.hour,kind:e.kind as StreetFact});
  }
  const v=raw.visit;
  if(!isRecord(v)||typeof v.tick!=='number'||!Number.isSafeInteger(v.tick)||v.tick<1||
    typeof v.elapsed!=='number'||!(v.elapsed>=0&&v.elapsed<.1)||typeof v.delay!=='number'||!(v.delay>=0&&v.delay<5)||
    typeof v.spent!=='boolean'||!Array.isArray(v.actors)||v.actors.length>4)return {entries};
  const actors:Actor[]=[];
  for(const a of v.actors){
    if(!isRecord(a)||typeof a.id!=='string'||!['street/resident/clerk','street/resident/vendor','watch','slime'].includes(a.id)||
      actors.some(b=>b.id===a.id)||typeof a.x!=='number'||typeof a.y!=='number'||![a.x,a.y].every(n=>n>=0&&n<2048)||!isRecord(a.traits))return {entries};
    const traits:Record<string,string|number|boolean>={};
    for(const [k,val] of Object.entries(a.traits)){
      if(['faceX','faceY','glance','away','observed','alarmX','alarmY','alarmSeconds','hp','age'].includes(k)&&typeof val==='number'&&Math.abs(val)<4096)traits[k]=val;
      if(['activity','alarmId','warnedBy'].includes(k)&&typeof val==='string'&&val.length<64)traits[k]=val;
      if(['escaping','witnessed'].includes(k)&&typeof val==='boolean')traits[k]=val;
    }
    if(a.id==='slime'&&(!v.spent||typeof traits.hp!=='number'||traits.hp<=0||traits.hp>30))return {entries};
    actors.push({id:a.id,x:a.x,y:a.y,traits});
  }
  if(actors.filter(a=>a.id!=='slime').length!==3)return {entries};
  const pos=v.visitor;
  const visitor=isRecord(pos)&&typeof pos.space==='string'&&['street','grain','glen','rosa','market','guild'].includes(pos.space)
    &&typeof pos.x==='number'&&typeof pos.y==='number'&&[pos.x,pos.y].every(n=>n>=0&&n<2048)
    ?{space:pos.space,x:pos.x,y:pos.y}:undefined;
  return {entries,visit:{visitor,tick:v.tick,elapsed:v.elapsed,delay:v.delay,spent:v.spent,actors}};
}
