// Project the sampled pose into the unmirrored source cell.
export function sampleAttachments(pose, anchors, { cell, foot }, sampleSkeleton) {
  if (!['up', 'down', 'right'].includes(pose?.dir)) throw new Error('Invalid source view');
  const rig = sampleSkeleton(pose);
  function attachment(name, point) {
    const { x, y } = anchors[name] ?? { x: Math.round(cell / 2 + point.x), y: Math.round(foot + point.y) };
    if (![x, y].every((v) => Number.isInteger(v) && v >= 0 && v < cell))
      throw new Error('Invalid attachment ' + name);
    return { x, y };
  }
  return {
    view: rig.action.view,
    foot: { x: cell / 2, y: foot },
    nearHand: attachment('nearHand', rig.near.hand),
    farHand: attachment('farHand', rig.far.hand),
    cast: attachment('cast', rig.spell),
  };
}
