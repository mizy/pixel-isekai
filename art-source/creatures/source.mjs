import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Editable inputs only. The chapter exporter composes these with the direction and clip tracks.
export function creatureSources(){
  const root='art-source/creatures/';
  const read=file=>JSON.parse(readFileSync(root+file));
  return Object.fromEntries(Object.entries(read('sources.json')).map(([id,{file,project}])=>{
    const hash=createHash('sha256').update(readFileSync(root+file)).digest('hex');
    return [id,{file,hash,rig:read(project)}];
  }));
}
