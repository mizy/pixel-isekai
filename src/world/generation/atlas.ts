import { reliefColor } from './relief';
import { TILE } from '../../data';
import { T, hash2, NS } from './tiles';
import type { districts } from './districts';

type Layout = Pick<ReturnType<typeof districts>, 'ground'|'buildings'|'fronts'|'stalls'|'walls'|'districts'>
  & Partial<Pick<ReturnType<typeof districts>, 'props'|'heights'>>;

const palette: Readonly<Record<number,string>> = Object.freeze({
  [T.GRASS]:'#74a45d',[T.GRASS_TUFT]:'#6d9c54',[T.GRASS_FLOWER]:'#89ae5a',
  [T.FOREST]:'#306550',[T.DIRT]:'#d4a467',[T.DIRT_DARK]:'#c89455',
  [T.COBBLE]:'#efe0bb',[T.COBBLE_DARK]:'#ddcca9',[T.STONE]:'#d7c6a7',
  [T.STONE_DARK]:'#c4b69d',[T.WATER]:'#369fc6',[T.WATER_DEEP]:'#226494',
  [T.BRIDGE]:'#c58745',[T.SAND]:'#eac880',[T.HERB_SOIL]:'#875c39',
  [T.HERB_CROP]:'#9dc755',[T.RUIN_FLOOR]:'#827694',[T.WOOD]:'#a5774a',
  [T.VOID_A]:'#101223',[T.VOID_B]:'#1a1c32',[T.VOID_EDGE]:'#483c62',
  [T.CROP]:'#e4b548',[T.FLOWERS]:'#9db763',[T.RUNE]:'#8be3ee',
});

// Static world art is painted once. Small regional surfaces retain their native pixel grid.
export function paintAtlas(layout: Layout, size:number) {
  const {ground,buildings,fronts,stalls,walls,props}=layout;
  const canvas=document.createElement('canvas');
  const k=size===NS?4:1;
  canvas.width=canvas.height=size*k;
  const c=canvas.getContext('2d')!;
  function rect(color:string,x:number,y:number,w:number,h:number) {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  function water(t:number) {return t===T.WATER||t===T.WATER_DEEP;}
  function road(t:number) {return t>=T.DIRT&&t<=T.STONE_DARK;}
  for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
    const i=z*size+x,t=ground[i]!,u=x*k,v=z*k;
    if(layout.heights?.[i]){
      rect(reliefColor(layout.heights,i,(hash2(x,z)-.5)*1.4),u,v,k,k);
      continue;
    }
    rect(palette[t]??'#649659',u,v,k,k);
    if(k===1)continue;
    const r=hash2(x,z);
    if(water(t)||road(t)) {
      const wet=water(t);
      const edge=(a:number)=>wet?!water(a)&&a!==T.BRIDGE:!road(a)&&a!==T.BRIDGE;
      const color=wet?'#9ce3d8':'#987b54';
      if(edge(ground[i-size]!))rect(color,u,v,k,1);
      if(edge(ground[i+size]!))rect(color,u,v+k-1,k,1);
      if(edge(ground[i-1]!))rect(color,u,v,1,k);
      if(edge(ground[i+1]!))rect(color,u+k-1,v,1,k);
      if(r<0.16)rect(wet?'#74cedd':'#ffeaca',u+1,v+1,2,1);
    } else if(t===T.BRIDGE) {
      rect('#70472d',u,v,k,1);
      rect('#ffd182',u,v+1,k,1);
      if(ground[i-1]!==t)rect('#573933',u,v,1,k);
      if(ground[i+1]!==t)rect('#573933',u+k-1,v,1,k);
    } else if(t===T.CROP||t===T.HERB_CROP)rect('#976132',u,v,1,k);
    else if(t<=T.FOREST && r<0.28)rect(t===T.FOREST?'#478256':'#98bc67',u+1,v+1,2,1);
  }
  if(k===1)return canvas;
  function crown(x:number,y:number,pink=false){
    rect('#254e40',x-4,y-6,9,6);
    rect(pink?'#843959':'#305f42',x-3,y-9,7,10);
    rect(pink?'#df719a':'#498645',x-3,y-8,6,6);
    rect(pink?'#ffc4d2':'#a1c854',x-2,y-8,4,2);
  }
  for (const [id,x,z] of layout.districts) {
    if (id===8 || id===9) crown(Math.round((x+.5)*k),Math.round((z+.5)*k),id===9);
  }
  for(const p of props??[]) {
    const x=Math.round(p.x*k/TILE),y=Math.round(p.y*k/TILE);
    if(p.kind==='tree'){
      crown(x,y);
    } else if(p.kind==='fountain'){
      rect('#564e50',x-6,y-10,12,10);
      rect('#fff0b5',x-5,y-9,10,8);
      rect('#44bada',x-4,y-8,8,6);
    }
  }
  function turret(x:number,y:number) {
    rect('#343347',x-4,y-5,8,9);
    rect('#d9c5a4',x-3,y-2,6,5);
    rect('#773737',x-4,y-5,8,4);
    rect('#e47745',x-2,y-7,4,4);
    rect('#573337',x-1,y-1,2,3);
  }
  for(const {tx,tz,tw,th} of walls) {
    const x=tx*k,y=tz*k,w=tw*k,h=th*k;
    rect('#343449',x,y,w,h+1);
    rect('#b3a7a0',x+1,y+1,w-1,h-1);
    for(let i=0;i<Math.max(w,h);i+=6)rect('#eee0bf',x+(tw>1?i:0),y+(th>1?i:0),3,2);
    if(th>1 && (tz===132||tz===163)) {
      turret(x+2,(tz-1)*k+2);
      turret(x+2,(tz===132?159:183)*k+2);
    }
  }
  function roof(x:number,y:number,w:number,h:number,base:string,light:string,dark:string) {
    rect('#454132',x+1,y+2,w,h);
    rect('#312b37',x,y,w,h);
    rect('#ffe0a0',x+2,y+h-5,w-4,4);
    rect('#492f34',x+Math.floor(w/2)-2,y+h-5,4,5);
    rect(dark,x+1,y+2,w-2,h-7);
    rect(base,x+2,y+1,w-4,h-8);
    rect(light,x+3,y+1,w-6,2);
    rect(dark,x+2,y+Math.floor((h-5)/2),w-4,2);
    rect(light,x+3,y+Math.floor((h-5)/2),w-6,1);
    if(w>=22) {
      const middle=x+Math.floor(w/2);
      for(let row=0;row<4;row++) {
        rect('#302936',middle-row*2,y+2+row*2,2+row*4,3);
        rect(light,middle-row*2+1,y+2+row*2,1+row*4,2);
      }
      rect(dark,middle-5,y+10,12,6);
      rect('#ffdb7e',middle-2,y+10,6,4);
      rect('#563936',middle,y+10,2,4);
      for(let i=3;i<w-4;i+=6) {
        if(Math.abs(i-w/2)>4)rect('#694937',x+i,y+h-5,3,3);
      }
      rect('#503c40',x+w-8,y-2,4,6);
      rect('#fee0a3',x+w-8,y-2,4,2);
    }
  }
  for(const b of buildings) {
    const x=b.tx*k,y=b.tz*k,w=b.tw*k,h=b.th*k;
    roof(x,y,w,h,b.roof,b.roofLight,b.roofDark);
    if(b.kind==='guild') {
      for(const side of [x+4,x+w-10]){
        rect('#243352',side,y+h-14,6,12);
        rect('#f4c25b',side+1,y+h-13,4,9);
        rect('#3d6891',side+2,y+h-12,2,6);
      }
    }
    if(b.kind==='tower')turret(x+w/2,y+3);
  }
  for(const [cell,x,z,w] of fronts) {
    const left=(x-Math.floor(w/2))*k;
    if(cell===6){
      turret((x-2)*k+2,z*k+1);
      turret((x+2)*k+2,z*k+1);
    } else {
      const blue=cell===2||cell===5;
      roof(left,(z-2)*k,w*k,12,blue?'#4475a0':'#c65936',blue?'#80bed2':'#ffb259',blue?'#274275':'#873732');
    }
  }
  for(const s of stalls) {
    rect('#583937',s.tx*k,s.tz*k,12,8);
    for(let i=0;i<5;i++)rect(i%2?s.color:'#ffe4ae',s.tx*k+1+i*2,s.tz*k+1,2,5);
  }
  return canvas;
}
