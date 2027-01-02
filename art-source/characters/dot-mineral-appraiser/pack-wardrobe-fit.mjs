// Reusable clothing interface (not a second original character or a different drawing).
// Keeps original-specific neck/forearm/leg joint bindings in the exact reconstruction,
// but lets a different native body supply its own skin and standard bone interfaces.
import{createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
const D='art-source/characters/dot-mineral-appraiser/',m=JSON.parse(readFileSync(D+'assembly-completed.json')),dirs=['down','se','right','ne','up'],nearDir=[1,0,0,1,1];
const coatRef=JSON.parse(readFileSync('art-source/actor-parts/coats/dot-adventure-child.json')).find(x=>x.id==='dot-evelyn-coat'),sockRef=JSON.parse(readFileSync('art-source/actor-parts/socks/common.json')).find(x=>x.id==='navy');
const inputs={coat:coatRef,socks:sockRef},atlases={coat:createCanvas(1920,1000),socks:createCanvas(1920,900)},entries=Object.fromEntries(Object.entries(inputs).map(([s,r])=>[s,{slot:s,id:'dot-mineral-appraiser-'+s+'-wardrobe',name:'矿石鉴定师·'+(s==='coat'?'通用衣身袖':'通用袜裤'),views:{}}]));
let audit=[];
for(const [i,d]of dirs.entries()){
 const v=m.views[d],parts=Object.fromEntries(v.parts.map(p=>[p.id,p])),x=i*384+2,y={coat:2,socks:2},n=nearDir[i],f=1-n;
 async function src(k){return await loadImage(D+'parts/'+d+'/'+k+'.png');}
 function put(s,k,img,cut,reference){
  const [x0,y0,w,h]=cut,uv=[x,y[s],w,h];
  if(w>=380||uv[1]+h>atlases[s].height)throw Error('atlas overflow '+d+k);
  atlases[s].getContext('2d').drawImage(img,...cut,...uv);y[s]+=h+4;
  audit.push({slot:s,view:d,bone:k,sourceCrop:cut,sourcePixels:[img.width,img.height],uv,interface:reference.box,reference:inputs[s].id});
  return {...reference,uv};
 }
 const cv={},sv={};
 const coat=await src('coat'),cref=coatRef.views[d].body;
 // Register against the central torso hem, not the hanging side pouch's bbox.
 // The earlier bbox fit ended the actual vest above the waist during turns.
 const cc=createCanvas(coat.width,coat.height),cg=cc.getContext('2d');cg.drawImage(coat,0,0);const rgba=cg.getImageData(0,0,coat.width,coat.height).data;
 const center=Math.round(v.center-parts.coat.rect[0]),bottoms=[];
 for(let x=Math.max(0,center-8);x<Math.min(coat.width,center+9);x++){let max=0;for(let y=0;y<coat.height;y++)if(rgba[(y*coat.width+x)*4+3]>=128)max=y;bottoms.push(max+1);}
 const hem=bottoms.sort((a,b)=>a-b)[Math.floor(bottoms.length/2)];if(hem<coat.height*.55)throw Error('no central torso hem '+d);
 const targetH=cref.box[3]+23,scaleY=targetH/hem,scaleX=cref.box[2]/coat.width*(d==='down'||d==='up'?1.15:1);
 const reference={...cref,box:[-center*scaleX,cref.box[1],coat.width*scaleX,coat.height*scaleY],hideBelow:d==='down'||d==='up'?110:52};
 cv.body=put('coat','body',coat,[0,0,coat.width,coat.height],reference);
 audit.at(-1).centralHemSource=hem;audit.at(-1).targetTorsoHeight=targetH;
 for(const [side,k]of [['near',n],['far',f]]){
  const sl=await src('sleeve'+k);const old=coatRef.views[d][side+'Arm'],sb=old.box;
  const support=d==='down'||d==='up'?{...old,box:[sb[0]-8,sb[1]-3,sb[2]+16,sb[3]+6]}:old;
  cv[side+'Arm']=put('coat',side+'Arm',sl,[0,0,sl.width,sl.height],support);
  const leg=await src('leg'+k),r=sockRef.views[d],lower=r[side+'Boot'];
  if(lower){
   const split=Math.round(leg.height*.55),overlap=Math.round(leg.height*.07);
   const a=[0,0,leg.width,split+overlap],b=[0,split-overlap,leg.width,leg.height-split+overlap];
   sv[side]=put('socks',side,leg,a,r[side]);sv[side+'Boot']=put('socks',side+'Boot',leg,b,lower);
  }else sv[side]=put('socks',side,leg,[0,0,leg.width,leg.height],r[side]);
 }
 entries.coat.views[d]=cv;entries.socks.views[d]=sv;
}
for(const[s,folder]of[['coat','coats'],['socks','socks']]){
 const p='art-source/actor-parts/'+folder+'/dot-mineral-appraiser-wardrobe';writeFileSync(p+'.json',JSON.stringify([entries[s]],null,2)+'\n');writeFileSync(p+'.png',atlases[s].toBuffer('image/png'));
}
writeFileSync(D+'wardrobe-fit-source.json',JSON.stringify({source:'same completed original upper sleeves and trousers, standard existing interface',derived:true,originalCounts:0,entries:audit},null,2)+'\n');
