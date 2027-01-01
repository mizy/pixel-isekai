import {readFileSync} from 'node:fs';

export function creaturePacks(){
  const index=JSON.parse(readFileSync('src/assets/atlases/creatures.json'));
  return Object.fromEntries(Object.keys(index).map(id=>[
    id,JSON.parse(readFileSync('public/assets/chapter-one/'+id+'.json')),
  ]));
}

export function serveCreatures(t,entries=creaturePacks()){
  const original=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async (url,...rest)=>{
    const id=String(url).match(/(?:^|\/)chapter-one\/([a-z_]+)\.json$/)?.[1];
    if(!id)return original(url,...rest);
    return {ok:!!entries[id],json:async()=>structuredClone(entries[id])};
  });
}
