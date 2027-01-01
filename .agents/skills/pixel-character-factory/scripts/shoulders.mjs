import assert from 'node:assert/strict';

// Compare shoulders in the chest's local coordinates, ignoring body roll and bob.
export function frontStride(pack){
  let drift=0;
  for(const key of ['down-walk','down-run']){
    const frames=pack.clips[key],reference={};
    const swing=frames.map(rows=>{
      const parts=Object.fromEntries(rows.map(([i,...point])=>[pack.parts[i].id,point]));
      const [x,y,angle]=parts.body,r=angle*Math.PI/180;
      for(const arm of ['nearArm','farArm']){
        const [u,v]=parts[arm],dx=u-x,dy=v-y;
        const ax=dx*Math.cos(r)+dy*Math.sin(r),ay=dy*Math.cos(r)-dx*Math.sin(r);
        const [ox,oy]=reference[arm]??=[ax,ay];
        drift=Math.max(drift,Math.hypot(ax-ox,ay-oy));
      }
      return parts.nearHand[1]-parts.farHand[1];
    });
    assert(drift<1,key+' 肩点相对胸廓滑移 '+drift);
    assert(swing[0]>0&&swing[frames.length/2]<0,key+' 落脚时应由对侧手先前摆');
  }
  return drift;
}
