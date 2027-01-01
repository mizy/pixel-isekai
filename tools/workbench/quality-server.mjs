// Local read-only quality explorer. Only known benchmark artifacts may be served.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { diagnosticFiles } from './quality-diagnostics.mjs';
const safeRun=/^[a-zA-Z0-9_-]{1,100}$/;
const safePart=/^[a-zA-Z0-9_-]{1,100}$/;
const summaryLimit=12*1024*1024, evidenceLimit=30*1024*1024;

export function qualityRepository(base=resolve('.verify/atoms')){
  function file(run,relative,limit=summaryLimit){
    if(!safeRun.test(run)||!existsSync(base))return null;
    const root=realpathSync(base),dir=resolve(root,run);
    if(!existsSync(dir)||realpathSync(dir)!==dir||!dir.startsWith(root+sep))return null;
    const path=resolve(dir,relative);
    if(!path.startsWith(dir+sep)||!existsSync(path)||realpathSync(path)!==path)return null;
    const info=statSync(path);
    return info.isFile()&&info.size<=limit?{path,info}:null;
  }
  function summary(run){
    const f=file(run,'quality.json');
    if(!f)return null;
    const q=JSON.parse(readFileSync(f.path,'utf8'));
    if(!String(q.schema).startsWith('atom-quality-v2')||!Array.isArray(q.assets)||q.assets.length!==q.assetCount)return null;
    return q;
  }
  function runs(){
    if(!existsSync(base))return [];
    const out=[];
    for(const dir of readdirSync(base,{withFileTypes:true})){
      if(!dir.isDirectory()||!safeRun.test(dir.name))continue;
      try {
        const f=file(dir.name,'quality.json'),q=summary(dir.name);
        if(q)out.push({id:dir.name,time:f.info.mtime.toISOString(),assets:q.assetCount,profile:q.provenance?.profile??'quick',counts:q.counts,revision:q.revision});
      } catch { /* interrupted or old corrupt reports are not selectable */ }
    }
    return out.sort((a,b)=>b.time.localeCompare(a.time)||a.id.localeCompare(b.id));
  }
  function asset(run,slot,id){
    if(!safePart.test(slot)||!safePart.test(id))return null;
    const q=summary(run),row=q?.assets.find(a=>a.slot===slot&&a.id===id);
    if(!row)return null;
    const relative='quality-details/'+slot+'--'+id+'.json.gz';
    if(row.detail!==relative)return null;
    const f=file(run,relative,evidenceLimit);
    if(!f)return null;
    const data=JSON.parse(gunzipSync(readFileSync(f.path),{maxOutputLength:evidenceLimit}).toString('utf8'));
    if(data.slot!==slot||data.id!==id)return null;
    const old=file(run,'report.json',evidenceLimit);
    let evidence=null;
    if(old){
      const r=JSON.parse(readFileSync(old.path,'utf8')).rows?.find(x=>x.id==='ATM-003'&&x.target===slot+'/'+id);
      const page=r?.metrics?.page,line=r?.metrics?.line;
      if(Number.isInteger(page)&&page>0&&Number.isInteger(line)&&line>=1&&line<=12&&file(run,'parts-'+page+'.png',evidenceLimit))
        evidence={page,line,url:'/quality-data/'+run+'/asset/'+slot+'/'+id+'/preview',crop:[280,(line-1)*138,1024,128],description:'原生实际八方向单件画面，非所有指标的最差帧'};
    }
    return {asset:data,evidence};
  }
  function preview(run,slot,id){
    const a=asset(run,slot,id);
    if(!a?.evidence)return null;
    const f=file(run,'parts-'+a.evidence.page+'.png',evidenceLimit);
    return f?readFileSync(f.path):null;
  }
  function reference(run,image=false){
    if(!summary(run))return null;
    const f=file(run,image?'quality-reference.png':'quality-reference.json',evidenceLimit);
    if(!f)return null;
    const raw=readFileSync(f.path);
    return image?raw:JSON.parse(raw.toString('utf8'));
  }
  return {runs,summary,asset,preview,reference};
}

const staticFiles=new Map([['/quality','quality.html'],['/quality.css','quality.css'],['/quality.js','quality.js']]);
export function qualityFiles(repository=qualityRepository(),special=diagnosticFiles()){
  return (path,res)=>{
    if(path.startsWith('/quality-diagnostics')&&special(path,res))return true;
    let content,type='application/json;charset=utf-8',status=200;
    if(staticFiles.has(path)){
      const filename=staticFiles.get(path);
      content=readFileSync(new URL('./live/'+filename,import.meta.url));
      type=filename.endsWith('.html')?'text/html;charset=utf-8':filename.endsWith('.css')?'text/css;charset=utf-8':'text/javascript;charset=utf-8';
    } else if(path==='/quality-data')content=JSON.stringify({runs:repository.runs()});
    else if(path.startsWith('/quality-data/')){
      const ref=path.match(/^\/quality-data\/([a-zA-Z0-9_-]{1,100})\/reference(\/preview)?$/);
      if(ref){
        const result=repository.reference(ref[1],!!ref[2]);
        if(result){content=ref[2]?result:JSON.stringify(result);if(ref[2])type='image/png';}
        else {status=404;content=JSON.stringify({error:'没有独立参考图'});}
        res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});res.end(content);return true;
      }
      const match=path.match(/^\/quality-data\/([a-zA-Z0-9_-]{1,100})(?:\/summary|\/asset\/([a-zA-Z0-9_-]{1,100})\/([a-zA-Z0-9_-]{1,100})(\/preview)?)$/);
      if(!match)return false;
      const [,run,slot,id,img]=match;
      const result=img?repository.preview(run,slot,id):slot?repository.asset(run,slot,id):repository.summary(run);
      if(!result){status=404;content=JSON.stringify({error:'没有此报告或资产证据'});}
      else if(img){content=result;type='image/png';}
      else content=JSON.stringify(result);
    }else return false;
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});
    res.end(content);
    return true;
  };
}
