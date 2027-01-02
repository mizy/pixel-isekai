import{createHash}from'node:crypto';
const source='scene-kit-v1/dot-mining-workshop-v2/',folder='chapter-one/A-mining-trough-motion-v2/',sha=b=>createHash('sha256').update(b).digest('hex'),validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const frames=a=>a?.length===48&&a.every((x,i)=>x.tick===Math.round(i*2000/48)&&validHash(x.hash))&&new Set(a.map(x=>x.hash)).size===48;
export function measuredTroughMotion(read){
 try{const json=p=>JSON.parse(read(p)),same=(p,h)=>validHash(h)&&sha(read(p))===h,r=json(folder+'preview/native-quality.json'),m=json(folder+'manifest.json'),batch=json(source+'build-receipt.json');
 if(r.schema!=='scene-trough-native-v1'||r.nativeBatch!==batch.batch||r.rows?.length!==2||m.variants?.length!==2||r.contexts?.length!==4||r.crossDensity?.length!==48)return null;
 for(const [i,row]of r.rows.entries()){
  const d=[4,1][i],key='trough-'+d+'x',base=folder+'projects/'+key+'/',a=row.actual,v=m.variants[i],p=json(base+'project.json');
  if(row.key!==key||v.density!==d||row.staticExact!==true||!same(source+'ore-washing-trough-'+d+'x.png',row.sourceSha256)||!same(base+'textures/base.png',row.sourceSha256)||row.sourceSha256!==v.sourceSha256||!same(folder+v.mask,row.maskSha256)||row.maskSha256!==v.maskSha256||!same(base+'project.json',row.projectSha256)||!same(folder+'preview/'+key+'-atlas.png',row.atlasSha256))return null;
  const ids=['base',...Array.from({length:48},(_,j)=>'water-'+String(j).padStart(2,'0'))];
  if(p.width!==64*d||p.height!==64*d||p.parts?.length!==49||!p.parts.every((q,j)=>q.id===ids[j]&&q.texture==='textures/'+ids[j]+'.png'&&same(base+q.texture,q.hash)))return null;
  if(!frames(a?.rows)||a.unique!==48||a.maxAlpha!==0||a.maxOutside!==0||!a.rows.every(x=>x.alpha===0&&x.outside===0&&Number.isInteger(x.changed)&&x.changed>=20*d&&x.changed<=v.support&&Number.isFinite(x.maxDelta)&&x.maxDelta>0&&x.maxDelta<=40&&Number.isFinite(x.adjacent)&&x.adjacent>0))return null;
  const adj=a.rows.map(x=>x.adjacent).sort((a,b)=>a-b);
  if(a.minChanged!==Math.min(...a.rows.map(x=>x.changed))||a.maxDelta!==Math.max(...a.rows.map(x=>x.maxDelta))||a.loop!==a.rows[0].adjacent||a.median!==adj[24]||a.maxAdjacent!==adj.at(-1)||a.loop>2*a.median||a.maxAdjacent>3*a.median||row.negative?.frozenUnique!==1||row.negative?.spilledOutside<=0||row.negative?.scrambledAdjacent<=3*a.median)return null;
 }
 if(!r.crossDensity.every((x,i)=>x.tick===Math.round(i*2000/48)&&x.count===3*m.variants[1].support&&Number.isFinite(x.mae)&&x.mae>=0&&x.mae<=.55&&Number.isFinite(x.max)&&x.max>=0&&x.max<=2))return null;
 for(const [i,x]of r.contexts.entries())if(x.layout!==['grove-off','grove-on','trail-off','trail-on'][i]||x.staticExact!==true||!same(source+'preview/'+x.layout+'.png',x.staticSha256)||x.unique!==48||x.maxOutside!==0||x.maxProtected!==0||!frames(x.frames)||!x.frames.every(f=>f.outside===0&&f.protectedPx===0&&Number.isInteger(f.changed)&&f.changed>30)||x.minChanged!==Math.min(...x.frames.map(f=>f.changed)))return null;
 return r;
 }catch{return null;}
}
