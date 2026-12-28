import type { Rect } from './view';

type Surface = Readonly<{fill(x:number,y:number,w:number,h:number,color:string):void}>;

// Shared satchel skin. All input coordinates remain in INV_UI.
export const journal = Object.freeze({
  paper:'#0e191be6', shade:'#081516b0', edge:'#97b5ac50', ink:'#fffdef', muted:'#c6d5cd',
  teal:'#8ee8d3', accent:'#ffe69a', foil:'#ffdf87', header:'#060e10e8', pale:'#dae4db',
  wash:'#c6f4dd13', selected:'#635a39', gain:'#8cf5ae', loss:'#ff9988', worn:'#166fa5',
  quality:Object.freeze({普通:'#f0f2ec',精良:'#99ed9c',稀有:'#92ceff',史诗:'#e8acff',传奇:'#ffbc5a'}),
});

export function tile(p:Surface,[x,y,w,h]:Rect,color:string,n=2){
  p.fill(x+n,y,w-2*n,h,color);
  p.fill(x,y+n,w,h-2*n,color);
}

export function backdrop(p:Surface,margin:number){
  const w=480+2*margin;
  p.fill(-margin,0,w,270,'#061315db');
  p.fill(-margin,0,w,45,'#030a0dc9');
  p.fill(-margin,45,w,1,journal.edge);
  p.fill(-margin,263,w,1,journal.edge);
}

export function focusRing(p:Surface,[x,y,w,h]:Rect){
  for(const a of [x,x+w-8])for(const b of [y,y+h-2])p.fill(a,b,8,2,journal.accent);
  for(const a of [x,x+w-2])for(const b of [y,y+h-8])p.fill(a,b,2,8,journal.accent);
}

export function slot(p:Surface,r:Rect,on:boolean,bg:string){
  const [x,y,w,h]=r;
  tile(p,r,on?'#ffefaa99':journal.edge);
  p.fill(x+1,y+1,w-2,h-2,bg);
  if(on)focusRing(p,r);
}
