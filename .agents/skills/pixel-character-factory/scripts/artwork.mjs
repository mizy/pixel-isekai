import {existsSync,readdirSync,realpathSync} from 'node:fs';
import {join,sep} from 'node:path';

// Index only known source sheets, never review screenshots or runtime frames.
export function actorArtwork(){
  const root=realpathSync('art-source');
  const items=Object.create(null),files=new Map();
  function add(id,name,path){
    const file=join(root,path);
    if(!existsSync(file)||realpathSync(file)!==file)return;
    const url='/actor-art/'+path.split(sep).join('/');
    files.set(url,file);
    (items[id]??=[]).push({name,url});
  }
  function folders(path){
    return readdirSync(join(root,path),{withFileTypes:true})
      .filter(entry=>entry.isDirectory()&&/^[a-z][a-z0-9_-]*$/.test(entry.name))
      .map(entry=>entry.name);
  }
  for(const id of folders('characters')){
    if(id==='male-base')add(id,'素体五向','characters/male-base/standing.png');
    if(id==='female-base'){
      add(id,'素体五向','characters/female-base/base.png');
      add(id,'素体分件','characters/female-base/parts.png');
      add(id,'发型与帽子','characters/female-base/accessories.png');
      add(id,'米拉发饰','characters/female-base/mira.png');
      add(id,'制服分件','characters/female-base/outfit.png');
      add(id,'公会制服五向','characters/female-base/guild.png');
    }
    for(const [key,name] of [['standing/concept','全身原画'],['standing/front','正面与侧面'],['standing/back','背面'],
      ['standing/under','遮挡补件'],['turnaround','分件原图'],['dialogue','对白原画']])
      add(id,name,(key==='dialogue'?'actor-parts/expressions/':'characters/')+id+'/'+key+'.png');
  }
  for(const [key,name] of [['kit','正侧背分件'],['diagonal','斜向分件'],['poses','动作补件']])
    add('hero',name,'characters/hero-four/'+key+'.png');
  const expressions='chapter-one/D.A4-expressions';
  if(existsSync(join(root,expressions)))for(const id of folders(expressions))
    add(id,'表情原图',expressions+'/'+id+'/source/expression-original.png');
  add('ferryman','头像原画','chapter-one/D.A4-ferryman/source/ferryman-portrait-original.png');
  for(const id of folders('creatures'))add(id,'分件原图','creatures/'+id+'/parts.png');
  return {items,files};
}
