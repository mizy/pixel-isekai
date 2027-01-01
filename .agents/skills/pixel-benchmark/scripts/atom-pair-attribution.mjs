// Independent four-way causal diagnostic; never changes a metric, score, hard gate or
// approved reference. Values are the actual detached-alpha fraction (0..1) from
// the same native renderer, host, direction, action and phase for all four variants.
const finite = x => Number.isFinite(x) && x >= 0 && x <= 1;
const pp = x => +(x * 100).toFixed(4);
export function attributePair({standard,swapLeft,swapRight,both}, {tolerance = .01} = {}) {
  if (![standard,swapLeft,swapRight,both,tolerance].every(finite) || tolerance <= 0) {
    return {status:'PENDING',reason:'missing/invalid independent four-way observation'};
  }
  const current = {standard:pp(standard),swapLeft:pp(swapLeft),swapRight:pp(swapRight),both:pp(both)};
  const left = swapLeft-standard, right = swapRight-standard;
  const interaction = both-Math.max(swapLeft,swapRight,standard);
  const isolatedExcess = {left:pp(left),right:pp(right),interaction:pp(interaction)};
  const exceeds = value => value > tolerance + 1e-9;
  const flags = {left:exceeds(left),right:exceeds(right),interaction:exceeds(interaction)};
  if (exceeds(standard)) return {status:'PENDING',reason:'candidate control already detached; inspect host/pose before assigning cause',current,isolatedExcess,flags};
  let route;
  if (!exceeds(both-standard)) {
    route=flags.left||flags.right?'PAIR_RESCUES_SINGLE':'NO_OBSERVED_REGRESSION';
  } else if (flags.left && flags.right) route=flags.interaction?'BOTH_AND_INTERACTION':'BOTH_INDEPENDENT';
  else if (flags.left) route=flags.interaction?'LEFT_AND_INTERACTION':'LEFT_SINGLE';
  else if (flags.right) route=flags.interaction?'RIGHT_AND_INTERACTION':'RIGHT_SINGLE';
  else route='INTERACTION_ONLY';
  return {status:'OBSERVED',route,current,isolatedExcess,flags,tolerancePercentPoint:pp(tolerance)};
}
export function attributeFootwearRecord(record, options) {
  const names = ['standard pair','sock swap only','shoe swap only','both swaps'];
  const frames = names.map(label=>record.frames?.find(f=>f.label===label));
  if(frames.some(f=>!f))return {status:'PENDING',reason:'four matched frame sets required',samples:[]};
  const dirs=['down','se','right','ne','up','nw','left','sw'];
  const samples=dirs.map(direction=>{
    const facts=frames.map(f=>f.directions?.find(d=>d.direction===direction));
    if(facts.some(f=>!f||!Number.isFinite(f.area)||f.area<=0))return {direction,status:'PENDING',reason:'matched observable direction absent'};
    const [standard,swapLeft,swapRight,both]=facts.map(f=>f.detached);
    return {direction,...attributePair({standard,swapLeft,swapRight,both},options)};
  });
  const routeCounts={};
  for(const x of samples)routeCounts[x.route??x.status]=(routeCounts[x.route??x.status]??0)+1;
  return {host:record.body,left:'socks/'+record.socks,right:'shoes/'+record.shoes,worstDirection:record.direction,
    worst:samples.find(s=>s.direction===record.direction),routeCounts,samples,
    note:'Diagnostic attribution on candidate control only; pair restrictions remain until explicitly calibrated.'};
}
