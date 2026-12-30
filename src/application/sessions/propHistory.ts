import { BODIES, WORLD_PROPS, worldPropKey, type BodyPlacement } from '../../data';
import type { BodyEvent } from '../../world';
import type { SaveData } from '../../saves';

type Change=NonNullable<SaveData['worldProps']>[number];
type Blocked=(x:number,y:number,radius:number)=>boolean;

// Only authored persistent fixtures participate. Scene IDs are never serialized.
export function createPropHistory(){
  const changes=new Map<string,Change>();
  function restore(saved:SaveData['worldProps']){
    changes.clear();
    for(const entry of saved??[])changes.set(entry.id,Object.freeze({...entry}));
  }
  function placements(blocked:Blocked){
    const values:BodyPlacement[]=[];
    const anchors=new Map<BodyPlacement,string>();
    for(const origin of WORLD_PROPS){
      const id=worldPropKey(origin);
      const entry=changes.get(id);
      if(entry?.gone)continue;
      let p:BodyPlacement=origin;
      if(entry&&origin.kind==='crate'){
        const radius=BODIES.crate.radius;
        if(blocked(entry.x,entry.y,radius)||WORLD_PROPS.some(o=>o!==origin&&!changes.get(worldPropKey(o))?.gone&&
          Math.hypot(entry.x-o.x,entry.y-o.y)<radius+BODIES[o.kind].radius))changes.delete(id);
        else p={kind:origin.kind,x:entry.x,y:entry.y};
      }
      values.push(p);
      if(origin.kind!=='stone')anchors.set(p,id);
    }
    return {
      values,
      bind(scene:{read():readonly BodyEvent['body'][];on(fn:(e:BodyEvent)=>void):()=>void}){
        const ids=new Map<number,string>();
        for(const body of scene.read()){
          const p=values.find(v=>v.kind===body.appearance&&v.x===body.x&&v.y===body.y);
          const id=p&&anchors.get(p);
          if(id)ids.set(body.id,id);
        }
        return scene.on(({kind,body})=>{
          const id=ids.get(body.id);
          if(!id)return;
          if(kind==='destroyed')changes.set(id,Object.freeze({id,gone:true}));
          if(kind==='rest'&&body.appearance==='crate')
            changes.set(id,Object.freeze({id,gone:false,x:body.x,y:body.y}));
        });
      },
    };
  }
  return Object.freeze({restore,placements,snapshot:()=>changes.size?Object.freeze([...changes.values()]):undefined});
}
