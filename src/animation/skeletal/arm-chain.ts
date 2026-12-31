import type { SkinLayer } from './humanoid';
import type { Point } from './pose';
const heading=(a:Point,b:Point)=>Math.atan2(b.y-a.y,b.x-a.x);
const dist=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y);
export function chain(layers:SkinLayer[],key:string,wrist:Point,shift=0){
  const a=layers.findIndex(l=>l.name===key+'Arm'||l.name===key+'-sleeve');
  const b=layers.findIndex(l=>l.name===key+'Hand'||l.name===key+'-glove'||(key==='near'&&l.name==='fist'));
  if(a<0||b<0)return;
  const upper={...layers[a],x:layers[a].x+shift},lower=layers[b];
  const u=dist(layers[a],lower),v=dist(lower,wrist);
  const initial=heading(layers[a],lower);
  if(u<.001||v<.001)return;
  return {shoulder:upper,length:u+v,reachable(goal:Point){
    const angle=heading(upper,goal);
    const length=Math.min((u+v)*.998,Math.max(Math.abs(u-v)+.001,dist(upper,goal)));
    return {x:upper.x+length*Math.cos(angle),y:upper.y+length*Math.sin(angle)};
  },solve(goal:Point,sign:number){
    const r=Math.max(.001,dist(upper,goal));
    const turn=heading(upper,goal)+sign*Math.acos(Math.max(-1,Math.min(1,(r*r+u*u-v*v)/(2*r*u))));
    const elbow={x:upper.x+u*Math.cos(turn),y:upper.y+u*Math.sin(turn)};
    layers[a]={...upper,rotation:upper.rotation+turn-initial};
    layers[b]={...lower,...elbow,rotation:lower.rotation+heading(elbow,goal)-heading(lower,wrist)};
    return elbow;
  }};
}
