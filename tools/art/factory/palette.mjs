// Extract representative colours locally from an approved design sheet.
export function swatches(rgba){
 const bins=new Map();
 for(let n=0;n<rgba.length;n+=4){
  const [r,g,b,a]=rgba.subarray(n,n+4);
  if(a<160||Math.min(r,g,b)>239)continue;
  const key=(r>>5)*64+(g>>5)*8+(b>>5);
  const bin=bins.get(key)??[0,0,0,0];
  bin[0]+=r;bin[1]+=g;bin[2]+=b;bin[3]++;bins.set(key,bin)
 }
 return [...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,12).map(bin=>
  '#'+bin.slice(0,3).map(x=>Math.round(x/bin[3]).toString(16).padStart(2,'0')).join(''));
}
export function reference(panel,field,draw){
 const input=panel.querySelector('[name=reference]'),box=panel.querySelector('[data-chips]');
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  box.replaceChildren();
  try{
   const bmp=await createImageBitmap(file,{resizeWidth:160,resizeHeight:160});
   const c=new OffscreenCanvas(160,160).getContext('2d');
   c.drawImage(bmp,0,0);bmp.close();
   const colors=swatches(c.getImageData(0,0,160,160).data);
   for(const color of colors){
    const b=document.createElement('button');
    b.title=color;b.setAttribute('aria-label',color);b.style.cssText='width:32px;background:'+color;
    b.onclick=()=>{field(field('target').value).value=color;draw()};
    box.append(b)
   }
   if(!colors.length)box.textContent='原画没有可用颜色';
  }catch{box.textContent='无法读取图片'}
 }
}
