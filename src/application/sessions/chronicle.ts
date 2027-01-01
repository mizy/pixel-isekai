import { streetFacts, type StreetEntry, type StreetFact, type StreetSave } from '../../saves';
import { createDistrict } from './district';

export function createChronicle(clock:Readonly<{day():number;hours():number}>) {
  let entries:readonly StreetEntry[]=[];
  let parked:StreetSave['visit'];
  let active:ReturnType<typeof createDistrict>|undefined;
  let page:number|null=null;
  function record(kind:StreetFact){
    const day=clock.day();
    if(kind==='resume'&&!['aid','clear'].includes(entries.at(-1)?.kind??''))return;
    if(entries.some(e=>e.day===day&&e.kind===kind))return;
    entries=Object.freeze([...entries,Object.freeze({kind,day,hour:clock.hours()})].slice(-64));
  }
  function enter(){
    const district=createDistrict(clock.hours(),parked);
    parked=undefined;
    active=district;
    const off=district.on(record);
    return Object.freeze({...district,dispose(){
      if(active!==district)return;
      parked=district.snapshot();
      active=undefined;
      off();
      district.dispose();
    }});
  }
  function midnight(){
    if((active?.snapshot()??parked)?.spent)record('reset');
    parked=undefined;
    active?.reset();
  }
  function restore(data?:StreetSave){
    entries=Object.freeze((data?.entries??[]).map(e=>Object.freeze({...e})));
    parked=data?.visit;
    page=null;
  }
  function snapshot():StreetSave|undefined{
    const visit=active?.snapshot()??parked;
    return visit||entries.length?{entries,visit}:undefined;
  }
  function read(){
    if(page===null)return;
    const pages=Math.max(1,Math.ceil(entries.length/6));
    const lines=entries.slice(page*6,page*6+6).map(({day,hour,kind})=>{
      const minutes=Math.floor(hour*60);
      const time=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
      return Object.freeze({date:'第'+day+'日 '+time,text:streetFacts[kind]});
    });
    return Object.freeze({page,pages,lines:Object.freeze(lines)});
  }
  function turn(next:number|null){
    page=next===null?null:Math.max(0,Math.min(next,Math.ceil(entries.length/6)-1));
  }
  return Object.freeze({enter,midnight,restore,snapshot,read,turn});
}
