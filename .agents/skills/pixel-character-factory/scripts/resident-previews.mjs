import {registry} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import {readFileSync,readdirSync,existsSync,realpathSync} from 'node:fs';
import {resolve,join,sep,basename} from 'node:path';

export function residentPreviews(){
  const items=[],files=new Map(),errors=[];
  const root=resolve('.verify/residents');
  const runs=JSON.parse(process.env.STUDIO_HD_RUNS||'{}');
  const ids=Object.keys(runs).length?Object.keys(runs):existsSync(root)?readdirSync(root):[];
  if(!ids.length)return {items,files,errors};
  const profiles=registry();
  const base=realpathSync('.verify')+sep;
  for(const id of ids.sort()){
    if(!/^[a-z][a-z0-9_-]{1,48}$/.test(id))continue;
    try{
      const temp=Object.hasOwn(runs,id);
      const file=temp?resolve('art-source/characters',id,'profile.json'):realpathSync(join(root,id,'current.json'));
      if(!temp&&!file.startsWith(base))throw Error('无效路径');
      const meta=JSON.parse(readFileSync(file,'utf8'));
      const standard=!temp && profiles.find(p=>p.reference===meta.standard && p.id===meta.body && id.startsWith(p.reference.toLowerCase()+'-'));
      if(!temp&&!standard&&meta.body!=='quadruped')continue;
      if(temp)meta.run=basename(runs[id]);
      if(meta.id!==id||!meta.run.startsWith(id+'-hd-')||!/^[a-zA-Z0-9_-]+$/.test(meta.run))throw Error('身份不匹配');
      const url='/resident-preview/'+meta.run+'/';
      for(const name of [id+'.webp',id+'.json',...(standard?[]:['portrait.png'])]){
        const source=realpathSync(resolve('.verify',meta.run,name));
        if(!source.startsWith(base+meta.run+sep))throw Error('无效文件');
        files.set(url+name,source);
      }
      const artwork=[];
      for(const [key,name] of [['concept','全身原画'],['front','正面与侧面'],['back','背面'],['under','遮挡补件'],['dialogue','对白原画']]){
        const relative='originals/'+key+'.png';
        const path=resolve('.verify',meta.run,relative);
        if(!existsSync(path))continue;
        if(realpathSync(path)!==base+meta.run+sep+relative)throw Error('无效原画路径');
        files.set(url+relative,path);
        artwork.push({name,url:url+relative});
      }
      const originals=artwork.length?artwork:undefined;
      if(!standard&&meta.body!=='quadruped'){
        for(const name of ['face.json','dialogue.webp','wear.png','wardrobe.json',...['down','se','right','ne','up'].map(d=>'rest-'+d+'.png')]){
          if((name==='wear.png'||name==='wardrobe.json'||name.startsWith('rest-'))&&!existsSync(resolve('.verify',meta.run,name)))continue;
          const source=realpathSync(resolve('.verify',meta.run,name));
          if(!source.startsWith(base+meta.run+sep))throw Error('无效近景文件');
          files.set(url+name,source);
        }
        items.push({id:'actor',value:id,name:meta.name,builtin:true,ok:true,category:'城镇居民',
          version:'动画近景',run:'dialogue-'+id,preview:{kind:'dialogue',url,originals}});
      }
      items.push({id:'actor',value:id,name:meta.name,builtin:true,ok:true,category:standard?'试装候选':'城镇居民',
        version:standard?meta.standard+' · '+(standard.height/standard.head)+' 头身':'高清分件',run:'resident-'+id,preview:{kind:'hd',url,originals,body:meta.body}});
    }catch(e){errors.push(id+' 高清候选读取失败 '+e.message)}
  }
  return {items,files,errors};
}
