// Coordinates are relative to the moving floor origin, in leg lengths.
const leg=336*38.25*2.6/1130;
const ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const stance={
  single:[.24,-.26,.085],sword:[.34,-.38,.14],polearm:[.31,-.35,.12],
  fist:[.32,-.32,.135],bow:[.34,-.35,.1],
};

// Transfer weight off the trailing foot only after the lead foot has landed.
// Each strike ends in the same support configuration as the next windup.
export function plantFeet(body,kind,phase,{distance,offset,start,end,land}){
  const [front,back,dip]=stance[kind];
  const u=1+Math.min(0,phase);
  const lead=ease((u-.06)/.53),rear=ease((u-.59)/.41);
  const close=ease((phase-.37)/.63);
  const travel=distance/leg,root=offset(phase).x/leg;
  const step=kind==='bow'?0:kind==='polearm'?.68:.54;
  body.stride=front+step*mix(mix(start,land,lead),end,close)+travel*lead-root;
  body.rearStride=back+travel*rear-root;
  // Limit separation on long lunges so the rear thigh cannot detach.
  const spread=body.stride-body.rearStride;
  if(spread>1.38){
    const excess=spread-1.38;
    body.stride-=excess*(1-rear);
    body.rearStride+=excess*rear;
  }
  body.lift=distance?.105*Math.sin(Math.PI*lead):0;
  body.rearLift=distance?.073*Math.sin(Math.PI*rear):0;
  if(distance&&phase>0)body.lift=.09*Math.abs(land-end)*Math.sin(Math.PI*close);
  body.open=.21+step*mix(mix(start,land,lead),end,close)*.26;
  // Keep the hip above the support polygon. The legs can reach at most
  // one leg length even while the root advances during the stroke.
  const reach=Math.sqrt(1-(1-dip)**2);
  const low=body.stride-reach-.12,high=body.rearStride+reach+.17;
  const center=low>high?(low+high)/2:Math.min(high,Math.max(low,body.x));
  body.x=mix(body.x,center,.77);
  const span=Math.min(.84,Math.max(body.stride-body.x,body.x-body.rearStride));
  body.y=Math.max(.08,dip+body.y*(kind==='sword'?.48:.62),1-Math.sqrt(1-span**2)-.045);
  body.pitch=body.pitch*.82+(kind==='bow'?0:.07);
}
