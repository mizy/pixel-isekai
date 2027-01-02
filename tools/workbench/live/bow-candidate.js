// Isolated Studio display adapter. Preserve the existing game's animated
// bow overlays by replacing only the sampled visual body layer. No game
// state/animation code changes or reuse for an incompatible sprite frame.
export function bowCandidate(rig,held) {
  const {part,density=1,source}=held;
  if(part.width!==15*density||part.height!==46*density||part.pivotX!==7*density||part.pivotY!==24*density)
    throw Error('弓外观候选需要芦羽短弓原视觉框');
  const body=rig?.layers.find(l=>l.name==='near-blade');
  if(!body)return rig;
  if(body.part.width!==15||body.part.height!==46||body.part.pivotX!==7||body.part.pivotY!==24)
    throw Error('原生弓部件框改变，重新校准候选');
  const layer={...body,part,source,scaleX:body.scaleX/density,scaleY:body.scaleY/density};
  return {...rig,layers:rig.layers.map(l=>l===body?layer:l)};
}
