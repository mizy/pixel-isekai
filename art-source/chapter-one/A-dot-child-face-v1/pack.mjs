import {createCanvas,loadImage} from '@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const d='art-source/chapter-one/A-dot-child-face-v1/',folder='art-source/actor-parts/faces/',src=await loadImage(d+'source.png'),mira=JSON.parse(readFileSync(folder+'common.json')).find(x=>x.id==='mira'),dirs=['down','se','right','ne','up'];const result={slot:'face',id:'dot-sunny-child-face',name:'小晴·榛金眼雀斑笑脸',views:{}},atlas=createCanvas(5*480,480),g=atlas.getContext('2d'),records=[];
for(const [i,v] of dirs.entries()){
 const x0=Math.round(i*src.width/5),w=Math.round((i+1)*src.width/5)-x0,h=src.height,c=createCanvas(w,h),ctx=c.getContext('2d');ctx.drawImage(src,x0,0,w,h,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h),a=pixels.data,mask=new Uint8Array(w*h),seen=new Uint8Array(w*h);for(let k=0;k<w*h;k++)mask[k]=a[k*4+3]>=128?1:0;
 let best=[];for(let k=0;k<mask.length;k++){if(!mask[k]||seen[k])continue;seen[k]=1;const q=[k];for(let j=0;j<q.length;j++){let n=q[j],x=n%w,y=Math.floor(n/w);for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){let p=yy*w+xx;if(mask[p]&&!seen[p]){seen[p]=1;q.push(p)}}}if(q.length>best.length)best=q;}
 const keep=new Uint8Array(w*h);for(const p of best){let x=p%w,y=Math.floor(p/w);for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++)keep[yy*w+xx]=1;}
 let l=w,t=h,r=-1,b=-1,removed=0;for(let k=0;k<w*h;k++){let z=k*4;if(!a[z+3])continue;const x=k%w,y=Math.floor(k/w);const neon=(a[z]>220&&a[z+1]>200&&a[z+2]<65)||(a[z]>235&&a[z+1]<65&&a[z+2]<65);if(!keep[k]||neon&&a[z+3]<180){a[z+3]=0;removed++;continue}l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 ctx.putImageData(pixels,0,0);const width=r-l+1,height=b-t+1;if(width>470||height>470||width<100||height<100)throw Error(v+' invalid dimensions '+width+'x'+height);
 const uv=[i*480+4,4,width,height];g.drawImage(c,l,t,width,height,...uv);
 const old=mira.views[v].head;const std=JSON.parse(readFileSync('art-source/characters/references/profiles/standards/candidate/C0/rig.json')).views[v].layers.find(l=>l.name==='head');const units=1.392;const box=std.bounds.slice(2).map(n=>Math.round(n*units));const legacyBox=[-box[0]/2,-box[1],...box];result.views[v]={head:{uv,box:legacyBox,mode:'replace',native:{uv,box:legacyBox,mode:'replace'}}};
 records.push({dir:v,sourceCell:[x0,0,w,h],crop:[l,t,width,height],removed,uv});
}
const output=folder+'dot-sunny-child-face';writeFileSync(output+'.png',atlas.toBuffer('image/png'));writeFileSync(output+'.json',JSON.stringify([result],null,2)+'\n');
writeFileSync(d+'source-provenance.json',JSON.stringify({sourceHash:createHash('sha256').update(readFileSync(d+'source.png')).digest('hex'),reference:'C0 standard isolated head and sunny-hair independent slot',records},null,2)+'\n');
console.log(records)
