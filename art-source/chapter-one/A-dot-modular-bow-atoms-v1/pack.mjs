// 2D fantasy pixel-art atlas placement in an existing game sprite coordinate
// frame. These are visual pixel anchors, not physical construction dimensions.
import {createCanvas,loadImage} from '@napi-rs/canvas';import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import{createHash}from'node:crypto';
const d='art-source/chapter-one/A-dot-modular-bow-atoms-v1/',source=await loadImage(d+'source.png'),sha=b=>createHash('sha256').update(b).digest('hex'),densities=[1,4,8,16];
const specs=[
 {id:'forest-upper',theme:'forest',slot:'upper',cell:[0,0,512,512],a:[145,60],b:[410,444],A:[2.5,7.5],B:[7,21.2]},
 {id:'forest-grip',theme:'forest',slot:'grip',cell:[512,0,512,512],a:[782,94],b:[782,444],A:[7,19.7],B:[7,28.3]},
 {id:'forest-lower',theme:'forest',slot:'lower',cell:[1024,0,512,512],a:[1360,61],b:[1110,440],A:[7,26.8],B:[2.5,40.5]},
 {id:'moon-upper',theme:'moon',slot:'upper',cell:[0,512,512,512],a:[147,548],b:[410,933],A:[2.5,7.5],B:[7,21.2]},
 {id:'moon-grip',theme:'moon',slot:'grip',cell:[512,512,512,512],a:[780,579],b:[780,922],A:[7,19.7],B:[7,28.3]},
 {id:'moon-lower',theme:'moon',slot:'lower',cell:[1024,512,512,512],a:[1360,552],b:[1101,943],A:[7,26.8],B:[2.5,40.5]}
];
for(const folder of ['parts','combinations','preview'])mkdirSync(d+folder,{recursive:true});
function cleanCell(cell){const [x0,y0,w,h]=cell,c=createCanvas(w,h),g=c.getContext('2d');g.drawImage(source,x0,y0,w,h,0,0,w,h);const px=g.getImageData(0,0,w,h),a=px.data,seen=new Uint8Array(w*h);let best=[];
 for(let k=0;k<w*h;k++){if(a[k*4+3]<90||seen[k])continue;const q=[k];seen[k]=1;for(let i=0;i<q.length;i++){let z=q[i],x=z%w,y=Math.floor(z/w);for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){let p=yy*w+xx;if(a[p*4+3]>=90&&!seen[p]){seen[p]=1;q.push(p)}}}if(q.length>best.length)best=q;}
 const keep=new Uint8Array(w*h);for(const k of best){let x=k%w,y=Math.floor(k/w);for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++)keep[yy*w+xx]=1;}
 let l=w,t=h,r=-1,b=-1,removed=0;for(let k=0;k<w*h;k++){let z=k*4;if(!a[z+3])continue;if(!keep[k]){a[z+3]=0;removed++;continue}let x=k%w,y=Math.floor(k/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 g.putImageData(px,0,0);return{canvas:c,box:[x0+l,y0+t,r-l+1,b-t+1],removed};}
const generated=new Map(),items=[];
for(const s of specs){const c=cleanCell(s.cell),sx=s.slot==='grip'?5.6/c.box[2]:(s.B[0]-s.A[0])/(s.b[0]-s.a[0]),sy=(s.B[1]-s.A[1])/(s.b[1]-s.a[1]),ox=s.A[0]-s.a[0]*sx,oy=s.A[1]-s.a[1]*sy,files={},images={},hashes={};const pos=[ox+s.cell[0]*sx,oy+s.cell[1]*sy,s.cell[2]*sx,s.cell[3]*sy];for(const den of densities){const canvas=createCanvas(15*den,46*den),g=canvas.getContext('2d');if(s.slot==='grip')g.drawImage(c.canvas,...pos.map(v=>v*den));else{
  // Preserve the generated pixel artwork at both authored visual endpoints;
  // relax the overly narrow middle silhouette for legibility at tiny game scale.
  for(let j=0;j<46*den;j++){const y=(j+.5)/den,syAt=(y-pos[1])/sy;if(syAt<0||syAt>=s.cell[3])continue;const t=Math.max(0,Math.min(1,(y-s.A[1])/(s.B[1]-s.A[1]))),bulge=Math.sin(Math.PI*t)**2,spread=1+.22*bulge,shift=1.9*bulge;const center=s.A[0]+(s.B[0]-s.A[0])*t;const x=(center+(pos[0]-center)*spread+shift)*den;const sampleY=Math.max(0,(j/den-pos[1])/sy),sampleH=Math.min(s.cell[3]-sampleY,1/(den*sy));if(sampleH>0)g.drawImage(c.canvas,0,sampleY,s.cell[2],sampleH,x,j,pos[2]*spread*den,1);}
 }const file='parts/'+s.id+'-'+den+'x.png',buf=canvas.toBuffer('image/png');writeFileSync(d+file,buf);files[den+'x']=file;hashes[den+'x']=sha(buf);images[den]=canvas;}generated.set(s.id,images);items.push({...s,cleanSourceBox:c.box,removed:c.removed,position:pos,files,hashes});}
const combinations=[];for(const theme of ['forest','moon'])for(const grip of ['forest','moon']){const id=theme+'-'+grip,files={},hashes={};for(const den of densities){const c=createCanvas(15*den,46*den),g=c.getContext('2d');for(const part of [theme+'-upper',theme+'-lower',grip+'-grip'])g.drawImage(generated.get(part)[den],0,0);const file='combinations/'+id+'-'+den+'x.png',b=c.toBuffer('image/png');writeFileSync(d+file,b);files[den+'x']=file;hashes[den+'x']=sha(b);}combinations.push({id,upper:theme+'-upper',lower:theme+'-lower',grip:grip+'-grip',files,hashes});}
const manifest={schema:'dot-modular-bow-visual-atoms-v1',scope:'Reusable fantasy game artwork only; independent bow upper/lower graphical pieces and grip decoration in default reed shortbow pixel sprite coordinates, dynamic overlay separate.',sourceHash:sha(readFileSync(d+'source.png')),logicalCanvas:[15,46],visualPivot:[7,24],visualLineTips:[[2.5,7.5],[2.5,40.5]],densities,items,combinations};writeFileSync(d+'asset-manifest.json',JSON.stringify(manifest,null,2)+'\n');
const board=createCanvas(4*190,480),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='15px sans-serif';for(const [i,c] of combinations.entries()){const im=await loadImage(d+c.files['16x']);g.drawImage(im,i*190+20,24,150,460);g.fillText(c.id,i*190+8,18);}
writeFileSync(d+'preview/assembly.png',board.toBuffer('image/png'));console.log(combinations.map(c=>c.id));
