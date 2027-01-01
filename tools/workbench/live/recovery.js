// Blend only the end of a stopped combo. Queued strikes share an exact
// endpoint, so no recovery pose is inserted between consecutive cuts.
export function settlePose(ready,previous,view,elapsed,time){
  const next=ready.motion(view,-1);
  const z=Math.min(1,Math.max(0,(elapsed-.1)/.24));
  const u=z*z*(3-2*z);
  const old=previous&&u<1?previous.motion(view,1):next;
  const mix=(a,b)=>a+(b-a)*u;
  const from=old===next?next.frames[0]:old.frames.at(-1);
  const breath=Math.sin(time*3.6)*u;
  const frame=next.frames[0].map((row,i)=>{
    const start=from[i][0]===row[0]?from[i]:from.find(r=>r[0]===row[0])??row;
    const r=[...row];
    for(let j=1;j<=3;j++)r[j]=mix(start[j],row[j]);
    if(row[2]<925)r[2]-=breath*5;
    return r;
  });
  const body={...next.body};
  for(const k in body)body[k]=mix(old.body[k]??0,body[k]);
  return {strike:-1,stage:0,swordMotion:{frames:[frame],body,blade:mix(old.blade,next.blade)+.027*breath}};
}
