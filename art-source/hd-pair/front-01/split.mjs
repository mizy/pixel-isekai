import {createCanvas,loadImage} from '@napi-rs/canvas'
import fs from 'node:fs'
const im=await loadImage('front.png')
const canvas=(w,h)=>createCanvas(w,h).getContext('2d')
const src=canvas(1536,1024)
src.drawImage(im,0,0)
const sheet=canvas(1600,1110)
sheet.fillStyle='#29364b';sheet.fillRect(0,0,1600,1110)
const contains=(p,x,y)=>{
 let inside=false
 for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
 const a=p[i+1],b=p[j+1]
 if((a>y)!=(b>y)&&x<(p[j]-p[i])*(y-a)/(b-a)+p[i])inside=!inside
 }
 return inside
}
const data=src.getImageData(0,0,1536,1024).data
for(const m of [0,1]){
const name=m?'mira':'hero'
fs.mkdirSync(name,{recursive:true})
const masks=m?{
 head:[780,0,1340,0,1340,445,1200,444,1160,417,1122,407,1110,389,1080,393,1043,386,1026,408,989,414,958,442,780,442],
 left:[850,423,984,416,997,416,1015,518,1001,525,998,585,977,620,967,668,949,691,887,698],
 right:[1159,416,1230,425,1300,700,1209,692,1190,672,1181,622,1160,591,1156,526,1142,516],
 leg:[970,740,1068,742,1078,751,1078,1010,947,1010],
 boot:[1078,752,1090,742,1188,741,1200,1010,1078,1010],
 skirt:[890,570,1015,570,1078,582,1140,570,1270,570,1260,800,890,800]
}:{
 head:[180,0,745,0,745,369,533,366,502,378,478,384,439,384,404,374,380,364,180,369],
 scarf:[557,421,610,416,735,407,735,564,641,555,603,498,591,478,601,468],
 left:[203,422,349,427,369,434,383,484,378,534,366,579,355,613,345,660,324,688,267,704,215,685],
 right:[563,426,610,431,661,567,658,696,589,690,565,664,556,610,539,566,534,501,539,465],
 leg:[401,642,448,653,459,655,459,1000,324,1000,354,855,369,793,386,711],
 boot:[459,655,468,643,519,642,526,699,544,781,561,848,602,1000,459,1000],
 coatL:[150,560,406,559,403,641,388,735,354,860,160,905],
 coatR:[507,554,750,547,740,922,560,854,526,714]
}
const parts={}
for(const key of [...Object.keys(masks),'body'])parts[key]=[]
for(let y=0;y<1024;y++)for(let x=m*768;x<(m+1)*768;x++){
 const offset=(y*1536+x)*4
 if(data[offset+3]<24)continue
 let id=Object.keys(masks).find(k=>contains(masks[k],x,y))??'body';if(!m&&id==='body'&&y>680)id=x<458?'coatL':'coatR'
 parts[id].push([x,y,offset])
}
const manifest={}
const slots={head:[194,260,368,430],body:[505,255,226,330],left:[728,260,155,320],right:[900,260,155,320],leg:[1100,260,152,365],boot:[1260,260,152,365],coatL:[1398,335,122,275],coatR:[1532,335,122,275],scarf:[1470,106,200,130],skirt:[1460,260,236,190]}
const rebuilt=new Uint8ClampedArray(data.length)
for(const [id,pixels] of Object.entries(parts)){
 let a=1536,b=1024,d=0,e=0
 for(const [x,y] of pixels){a=Math.min(a,x);b=Math.min(b,y);d=Math.max(d,x);e=Math.max(e,y)}
 const w=d-a+1,h=e-b+1,ctx=canvas(w,h),buf=ctx.createImageData(w,h)
 for(const [x,y,i] of pixels)buf.data.set(data.subarray(i,i+4),((y-b)*w+x-a)*4)
 ctx.putImageData(buf,0,0)
 fs.writeFileSync(name+'/'+id+'.png',ctx.canvas.toBuffer('image/png'))
 manifest[id]=[a,b,w,h]
 const [X,Y,W,H]=slots[id],s=Math.min(W/w,H/h,1)
 sheet.drawImage(ctx.canvas,X-w*s/2,Y+550*m-h*s/2,w*s,h*s)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=4*(y*w+x)
 if(buf.data[i+3])rebuilt.set(buf.data.subarray(i,i+4),4*((b+y)*1536+x+a))
 }
}
for(let y=0;y<1024;y++)for(let x=m*768;x<(m+1)*768;x++){
 const i=(y*1536+x)*4
 if(data[i+3]>=24&&rebuilt[i+3]!==data[i+3])throw Error('missing pixel')
}
fs.writeFileSync(name+'/layout.json',JSON.stringify(manifest))
console.log(name,manifest)
}
sheet.fillStyle='#536881';sheet.fillRect(26,543,1548,2)
fs.writeFileSync('parts.png',sheet.canvas.toBuffer('image/png'))
