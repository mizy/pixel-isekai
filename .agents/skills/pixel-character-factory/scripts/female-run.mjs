// Side and oblique projections of a 560 ms stride. Keys start in flight.
// The trailing heel folds towards the skirt while the opposite foot takes weight.
const thigh=[-39,-32,-23,-12,1,14,23,26,20,6,-13,-32,-43,-45];
const knee=[20,14,15,21,20,13,12,25,47,68,78,71,53,33];
export const flightClearance=[46,19,0,0,0,0,22];
export function femaleRun(dir,tracks,wave,headLift){
  const profile=dir==='right',projection=profile?1:.77;
  const depth=dir==='se'?1:dir==='ne'?-1:0;
  const cos=Math.cos,sin=Math.sin;
  for(const [side,sign] of [['near',1],['far',-1]]){
    const offset=sign>0?0:7;
    tracks[side+'.r']=wave((t,p,i)=>projection*thigh[(i+offset)%14]);
    tracks[side+'Boot.r']=wave((t,p,i)=>projection*knee[(i+offset)%14]);
    if(depth)tracks[side+'.y']=wave((t,p)=>depth*sign*14*cos(p+.14));
    // Backstroke opens the elbow. On recovery the forearm leads past the waist.
    tracks[side+'Arm.r']=wave((t,p)=>14+sign*(profile?37:30)*cos(p-.12));
    tracks[side+'Hand.r']=wave((t,p)=>-75+sign*18*cos(p-.6)-5*sin(2*p-.28));
  }
  if(depth){
    // The shoulder line moves across the stance as the opposite hip advances.
    tracks['chest.x']=wave((t,p)=>-depth*10*cos(p-.18));
    for(const [arm,sign] of [['near',1],['far',-1]]){
      tracks[arm+'Arm.r']=wave((t,p)=>16+sign*34*cos(p-.14)+4*sin(2*p-.3));
      tracks[arm+'Hand.r']=wave((t,p)=>-81+sign*19*cos(p-.54)-6*sin(2*p-.28));
    }
  }
  tracks["hip.y"]=wave((t,p)=>-10-16*cos(2*p-.18));
  tracks['chest.r']=wave((t,p)=>projection*(5+.95*cos(2*p-1.85)));
  tracks['chest.y']=wave((t,p)=>-2+2*cos(2*p-2.65));
  tracks['head.r']=wave((t,p)=>projection*(-4.3-.8*cos(2*p-2.08)));
  // Keep the ear over the shoulder. Compensate for the chest rotation in
  // the collar's local frame, independently of the vertical collar clearance.
  tracks["head.y"]=wave((t,p)=>-headLift+1.6*sin(2*p-.6));
  tracks["head.x"]=wave((t,p)=>(profile?-35:-16)-1.6*cos(2*p-1.85));
  tracks['skirt.ffd']=wave((t,p)=>-.48-.39*cos(2*p-1.12)+.13*sin(p-.65)+depth*.48*cos(p-.5));
}

// Facing the camera, a trailing elbow opens out before the wrist sweeps inward.
// Keep both sockets fixed to the chest; the hem follows the opposite hip.
export function frontRun(tracks,wave,facing){
  const {cos,sin}=Math;
  const turn=p=>cos(p-.24);
  tracks['chest.x']=wave((t,p)=>-11*turn(p));
  tracks['chest.r']=wave((t,p)=>-3.8*turn(p));
  tracks['head.r']=wave((t,p)=>3.1*turn(p-.12));
  tracks['head.x']=wave((t,p)=>5*turn(p-.15));
  tracks['skirt.ffd']=wave((t,p)=>.86*turn(p-.46));
  for(const [arm,s] of [['near',1],['far',-1]]){
    const reach=p=>(1-facing*s*cos(p-.1))/2;
    delete tracks[arm+'Arm.y'];
    tracks[arm+'Arm.r']=wave((t,p)=>s*(-22+23*reach(p)-5*sin(2*p-.4)));
    tracks[arm+'Hand.y']=wave((t,p)=>-28*reach(p-.12));
    tracks[arm+'Hand.r']=wave((t,p)=>s*(15+56*reach(p-.28)));
  }
}
