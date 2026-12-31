// Degrees relative to parent. Positive turns clockwise in screen space.
const channels = 'hip.x hip.y torso.r head.r upper.r glove.r arm.r hand.r thigh.r boot.r leg.r shoe.r coat.r scarf.r'.split(' ')
const rest = [0,0,0,0,5,-9,-8,-10,2,0,-5,3,0,0]
function clip(duration, keys) {
  return {duration, tracks:Object.fromEntries(channels.map((name,i)=>[name,
    keys.map(([time,pose])=>[Math.round(duration*time),pose[i]])]))}
}
function gait(run) {
  const keys=[]
  for(let i=0;i<=24;i++){
    const t=i/24*Math.PI*2, a=Math.cos(t), lift=Math.sin(t), swing=run?49:30
    const near=Math.max(0,-lift), far=Math.max(0,lift)
    const thigh=-a*swing-near*(run?29:14), leg=a*swing-far*(run?29:14)
    const boot=-thigh*.67+near*(run?61:31), shoe=-leg*.67+far*(run?61:31)
    const reach=(a,b)=>11*Math.cos(a*Math.PI/180)-Math.sin(a*Math.PI/180)+9*Math.cos((a+b)*Math.PI/180)
    const y=20-Math.max(reach(thigh,boot),reach(leg,shoe))-(run?4:0)*a*a
    keys.push([i/24,[0,y,run?15+2*lift:5+lift,run?-10:-4,
      swing*a+15,run?-65+12*a:-22+9*a,-swing*a+15,run?-65-12*a:-22-9*a,
      thigh,boot,leg,shoe,(run?21:8)+6*Math.sin(2*t-.6),(run?29:12)+8*Math.sin(2*t-.9)]])
  }
  return clip(run?560:880,keys)
}
const squat=[-2,5,18,-13,48,-15,29,-17,-42,82,-38,77,24,9]
const flying=[1,-21,8,-7,-91,-35,55,-32,-62,72,22,48,-10,-24]
const guard=[-1,2,9,-6,-34,-98,-52,-84,16,3,-26,18,6,14]
const recoil=[-5,1,-19,-14,26,-39,32,-26,-24,20,7,-3,-18,-9]
export const clips={
  idle:clip(1920,[[0,rest],[.43,[0,-.6,-2,-1,2,-11,-11,-12,2,0,-5,3,3,10]],[.7,[0,-.3,-1,1,4,-11,-10,-12,2,0,-5,3,2,4]],[1,rest]]),
  walk:gait(false),run:gait(true),
  jump:clip(1120,[[0,rest],[.16,squat],[.26,[0,-9,4,-12,-58,-34,45,-20,-26,15,8,12,24,29]],[.48,flying],[.71,[1,-8,4,4,-42,-21,43,-18,-21,12,11,19,-19,-29]],[.79,squat],[1,rest]]),
  dodge:clip(800,[[0,rest],[.22,guard],[.43,[-13,4,34,-20,56,-30,21,-38,-48,36,21,41,48,35]],[.65,[-9,3,16,-11,32,-22,-25,-56,-32,24,18,17,28,22]],[1,rest]]),
  guard:clip(1120,[[0,rest],[.19,guard],[.58,guard],[.68,[-4,3,5,-8,-24,-104,-41,-97,17,7,-28,22,12,22]],[.81,guard],[1,rest]]),
  hurt:clip(800,[[0,rest],[.14,recoil],[.28,[-6,2,-12,-6,33,-48,21,-36,-31,26,8,0,-7,-18]],[.57,[-1,2,15,-4,-17,-26,7,-28,-21,34,12,3,10,14]],[1,rest]]),
  punch:clip(800,[[0,rest],[.2,[-4,2,-9,6,48,-119,-35,-62,9,13,-17,4,4,4]],[.35,[5,2,18,-11,-114,6,-4,-106,-28,19,17,9,28,24]],[.42,[5,2,17,-10,-110,5,0,-104,-28,19,17,9,24,29]],[.68,guard],[1,rest]]),
  kick:clip(960,[[0,rest],[.22,[0,1,3,-8,-13,-109,-25,-96,-67,117,3,0,11,6]],[.4,[0,0,-21,18,55,-52,-25,-86,-99,1,0,0,-3,-16]],[.48,[0,0,-16,12,54,-59,-21,-83,-91,4,0,0,-6,-17]],[.69,[0,1,4,-8,-7,-97,-21,-86,-64,108,3,0,8,6]],[1,rest]]),
  recover:clip(1920,[[0,rest],[.12,recoil],[.29,[-4,11,18,14,-22,-38,-36,-14,2,91,-69,72,34,-12]],[.43,[-4,13,33,17,-46,-4,-39,-9,3,106,-78,81,27,-18]],[.64,[-4,13,32,14,-46,-4,-39,-9,3,106,-78,81,27,-18]],[.83,squat],[1,rest]]),
  bow:clip(1440,[[0,rest],[.35,[0,0,35,17,-33,-19,-51,-25,2,0,-5,3,6,-18]],[.59,[0,0,37,17,-32,-21,-52,-25,2,0,-5,3,4,-24]],[1,rest]])
}
