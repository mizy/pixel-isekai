// Optional texture-based plant motion is independent of the source prop structural score.
import {createHash} from 'node:crypto';
const source='scene-kit-v1/dot-wild-ecology-v2/',folder='chapter-one/A-wild-ecology-motion-v2/';
const plants=['moonbell-flowers','cattail-reeds'],keys=plants.flatMap(x=>[x+'-1x',x+'-4x']),layouts=['grove-off','grove-on','trail-off','trail-on'];
const hash=x=>createHash('sha256').update(x).digest('hex'),validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const finite=(x,min=0,max=Infinity)=>Number.isFinite(x)&&x>=min&&x<=max;
const validFrames=(rows)=>rows?.length===48&&rows.every((r,i)=>r.tick===Math.round(i*2000/48)&&validHash(r.hash))&&new Set(rows.map(r=>r.hash)).size===48;
const span=(rows,k)=>Math.max(...rows.map(x=>x[k]))-Math.min(...rows.map(x=>x[k]));
export function measuredPlantMotion(read){
 try{
 const json=path=>JSON.parse(read(path)),same=(p,h)=>validHash(h)&&read(p)&&hash(read(p))===h;
 const r=json(folder+'preview/native-quality.json'),receipt=json(source+'build-receipt.json');
 if(r.schema!=='scene-plant-native-candidate-v1'||r.batch!==receipt.batch||r.rows?.length!==4||r.densityChecks?.length!==2||r.contexts?.length!==4)return null;
 for(const [j,row]of r.rows.entries()){
  const key=keys[j],d=j%2===0?1:4,base=folder+'projects/'+key+'/',a=row.actual,metrics=a?.metrics;
  if(row.key!==key||row.staticExact!==true||!same(source+key+'.png',row.sourceSha256)||!same(base+'project.json',row.projectSha256)||!same(folder+'preview/'+key+'-atlas.png',row.atlasSha256)||!same(base+'textures/static.png',row.sourceSha256)||!validFrames(metrics)||a.unique!==48)return null;
  const project=json(base+'project.json'),parts=['static',...Array.from({length:48},(_,i)=>'wind-'+String(i).padStart(2,'0'))];
  if(project.parts?.length!==49||!project.parts.every((p,i)=>p.id===parts[i]&&p.texture==='textures/'+parts[i]+'.png'&&same(base+p.texture,p.hash))||project.width!==64*d||project.height!==64*d)return null;
  if(!metrics.every(x=>x.rootChanged===0&&x.border===0&&Number.isInteger(x.changed)&&x.changed>0&&finite(x.topCentroid,0,64*d)&&finite(x.lowerCentroid,0,64*d)&&finite(x.massDelta,0,.025)&&finite(x.adjacentDelta,1)))return null;
  const adj=metrics.map(x=>x.adjacentDelta).sort((a,b)=>a-b);
  if(a.maxRootChanged!==0||a.maxBorder!==0||a.minChanged!==Math.min(...metrics.map(x=>x.changed))||a.maxMassDelta!==Math.max(...metrics.map(x=>x.massDelta))||a.topSpanLogical!==span(metrics,'topCentroid')/d||a.lowerSpanLogical!==span(metrics,'lowerCentroid')/d||a.topSpanLogical<1.3||a.lowerSpanLogical>=a.topSpanLogical*.5||a.loopDelta!==metrics[0].adjacentDelta||a.adjacentMedian!==adj[24]||a.adjacentMax!==adj.at(-1)||a.loopDelta>a.adjacentMedian*2.5||a.adjacentMax>a.adjacentMedian*3)return null;
  if(row.negative?.frozenUnique!==1||!finite(row.negative?.rigidRootChanged,1)||!finite(row.negative?.scrambledAdjacentMax,a.adjacentMedian*3+1))return null;
 }
 for(const [i,q]of r.densityChecks.entries()){
  if(q.plant!==plants[i]||q.staticResult?.missing!==0||!Number.isInteger(q.staticResult.rootMissing)||q.staticResult.rootMissing<0||q.samples?.length!==48||!q.samples.every((v,j)=>v.tick===Math.round(j*2000/48)&&Number.isInteger(v.thin)&&v.thin>30&&v.missing===0&&v.rootMissing===q.staticResult.rootMissing&&finite(v.mae,0,.025)&&finite(v.supportMAE,0,.07))||q.negative?.erased!==q.negative?.missing||!finite(q.negative?.missing,31))return null;
 }
 for(const [i,c]of r.contexts.entries()){
  if(c.layout!==layouts[i]||c.staticExact!==true||!same(source+'preview/'+c.layout+'.png',c.staticSha256)||c.unique!==48||!validFrames(c.frames)||c.hashes?.length!==48||!c.frames.every((f,j)=>f.hash===c.hashes[j]&&f.protectedPx===0&&f.outside===0&&f.rootPx===0&&Number.isInteger(f.changed)&&f.changed>100)||c.maxProtected!==0||c.maxOutside!==0||c.maxRoot!==0||c.minChanged!==Math.min(...c.frames.map(x=>x.changed)))return null;
 }
 return {rows:r.rows,contexts:r.contexts,densityChecks:r.densityChecks};
 }catch{return null;}
}
