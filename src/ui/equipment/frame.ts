import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { gold, dim, white, type Paint } from '../inventory/paint';
import type { InventoryView, Rect } from '../inventory/view';

// Chamfered corners keep the inner brass edge visible at non-integral phone scales.
function tile(p:Paint,[x,y,w,h]:Rect,color:string,n=2){
  p.fill(x+n,y,w-2*n,h,color);
  p.fill(x,y+n,w,h-2*n,color);
}

export function socket(p:Paint,r:Rect,on:boolean,accent?:string){
  const [x,y,w,h]=r;
  tile(p,r,on?'#ffda84':accent?'#52637b':'#22354b');
  tile(p,[x+1,y+1,w-2,h-2],on?'#a26b36':'#081222');
  tile(p,[x+2,y+2,w-4,h-4],on?'#4b3540':accent?'#1a2d45':'#0f1b2c');
  p.fill(x+4,y+3,w-8,1,on?'#c1925c':accent?'#384c65':'#172638');
  if(accent)p.fill(x+4,y+h-4,w-8,2,accent+'44');
  if(on)for(const a of [x,x+w-6])for(const b of [y,y+h-3])p.fill(a,b,6,3,'#fff1bb');
}

export function equipmentPaint(p:Paint):Paint{
  function button([x,y,w,h]:Rect,s:string,enabled=true){
    const primary=enabled&&/^(装备|穿上|重新装备|购买|确认|常规打造|铸 |强化 ·)/.test(s);
    const danger=enabled&&s.includes('分解');
    const r:Rect=[x+1,y+2,w-2,h-4];
    const rim=!enabled?'#2c3c52':danger?'#975450':primary?'#ffdf94':'#587590';
    tile(p,r,rim,3);
    tile(p,[x+2,y+3,w-4,h-6],!enabled?'#182439':danger?'#452738':primary?'#efbb64':'#233c55');
    p.fill(x+5,y+4,w-10,1,primary&&!danger?'#ffe8a2':rim);
    p.fill(x+5,y+h-5,w-10,2,primary&&!danger?'#bb7941':'#0d192966');
    p.label(s,x+w/2,y+h/2-7,s.length>9?10:12,!enabled?'#8294ad':danger?'#ffb8aa':primary?'#321e17':white,'center');
  }
  return {...p,button};
}

export function drawArmory(c:CanvasRenderingContext2D,a:Assets,p:Paint,v:InventoryView){
  // Dusk over a pine ridge. The player uses the same outfit and pose atlas as the world.
  const x=151,y=50;
  const bands=['#142342','#1a3052','#234165','#33577a','#557697','#998899','#db9d83','#ffc386'];
  bands.forEach((color,i)=>p.fill(x,y+i*9,91,9,color));
  for(let i=0;i<20;i++)p.fill(x+3+(i*47)%84,y+4+(i*19)%35,1,i%6?1:2,i%3?'#b3dbef':'#fff7cb');
  for(let i=-8;i<=8;i++){
    const w=Math.round(Math.sqrt(70-i*i));
    p.fill(222-w,66+i,w*2,1,'#ffe4a3');
  }
  for(let i=0;i<91;i++){
    const h= Math.round(12+Math.sin(i*.09)*8+Math.cos(i*.25)*3);
    p.fill(x+i,113-h,1,h+10,'#455575');
    const d=Math.round(12+Math.cos(i*.07)*7+Math.cos(i*.37)*2);
    p.fill(x+i,118-d,1,d+6,'#233952');
  }
  for(const [u,h] of [[7,39],[15,26],[75,32],[84,44],[67,20],[24,22]] as const){
    for(let i=0;i<h;i+=2){
      const d=Math.min(6,Math.floor(i/8)+Math.floor(i%10/3));
      p.fill(x+u-d,120-h+i,2*d+1,2,'#102338');
    }
  }
  p.fill(x,119,91,14,'#102033');
  p.fill(x+13,120,65,3,'#4c6379');
  p.fill(x+19,119,53,1,'#f1cd91');
  p.fill(x+22,123,47,2,'#243a53');
  if(v.hero)drawActor(c,v.hero.actor,196,122,{sheets:a.actors,dir:'down',time:0,phase:0,stride:0,moving:false},2.6);
  p.fill(x,50,91,1,'#927959');
  p.fill(x,132,91,1,'#756449');
  p.label('旅者',126,97,10,dim,'center');
  p.label('Lv.'+(v.hero?.level??1),126,111,12,gold,'center');
  tile(p,[248,50,221,211],'#786449',3);
  tile(p,[249,51,219,209],'#101c30');
  p.fill(251,53,215,47,'#1b3048');
  p.fill(255,100,207,1,'#635842');
  for(const u of [250,463])for(const b of [52,255])p.fill(u,b,4,4,'#e7c483');
}
