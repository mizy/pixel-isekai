// Paired entry/exit keys let the player stop on any beat or carry straight on.
// Local translations are in the 336-unit leg rig, rotations are in degrees.
const ready=[0,0,4,-9,-54,-21,114,0];
const low=[98,92,31,-28,-58,40,146,.56];
const coil=[42,106,24,14,-58,-40,155,.48];
const high=[52,15,-12,-97,-132,47,20,.52];
const key=(t,[x,y,pitch,arm,elbow,off,blade,stride],twist,drag,aim=1)=>
  [t,x,y,pitch,arm,elbow,off,drag,stride,0,twist,arm*.7+twist*.45,elbow-arm+9,blade,aim];
const clamp=u=>Math.min(1,Math.max(0,u));
const smooth=u=>clamp(u)**2*(3-2*clamp(u));
const moves=[
  ['破阵突斩',46,174,27,123,0,'#52efff',[
    key(-1,ready,0,0,0),key(-.72,[-68,92,-14,28,-118,-74,36,.21],-19,26,.4),
    key(-.34,[38,96,32,-43,-137,54,12,.59],-15,-43,.65),
    key(0,[148,74,28,-86,-92,78,94,.86],21,-76),
    key(.34,[166,108,39,-34,-62,88,157,.85],29,-84),
    key(1,low,19,-36,.75)]],
  ['回身横扫',18,270,41,154,0,'#54ffda',[
    key(-1,low,19,-36,.75),key(-.7,[28,64,-8,-24,-122,-68,45,.38],-24,53,.54),
    key(-.37,[-24,56,9,-83,-107,45,80,.45],-32,76),
    key(0,[111,63,19,-87,-93,83,91,.74],28,-84),
    key(.38,[90,78,24,-64,-75,59,121,.68],32,-77),
    key(1,coil,12,-33,.75)]],
  ['挑空追斩',19,134,38,145,1,'#89baff',[
    key(-1,coil,12,-33,.75),key(-.48,[9,142,39,6,-28,24,177,.54],28,27,.82),
    key(0,[122,83,10,-49,-77,67,95,.71],-11,-36),
    key(.32,[130,10,-9,-85,-125,82,27,.63],-24,-74),
    key(.65,[86,-9,-16,-107,-136,56,5,.52],-19,-58,.76),
    key(1,high,-13,-22,.6)]],
  ['凌空震地',40,382,79,380,3,'#ffba51',[
    key(-1,high,-13,-22,.6),key(-.83,[9,100,18,-58,-132,-37,49,.4],10,22,.68),
    key(-.52,[-61,53,-23,-94,-137,-76,7,.32],-28,61,.45),
    key(-.28,[-49,17,-31,-112,-127,-41,-6,.52],-25,83,.61),
    key(-.13,[50,34,9,-108,-123,29,28,.71],-8,6,.87),
    key(0,[145,110,38,-78,-86,79,113,.86],26,-70),
    key(.14,[164,152,48,-31,-51,81,149,.87],37,-89),
    key(.42,[148,151,44,-28,-48,59,154,.85],29,-50),
    key(.77,[48,76,18,-12,-56,17,133,.42],12,24,.36),
    key(1,ready,0,0,0)]],
];
export const breakthrough={name:'破阵 · 四连',steps:moves.map(([name,distance,wind,hold,recover,reaction,color,keys],stage)=>{
  const last=stage===3;
  return {name,distance,reaction,color,keys,breaker:true,kind:'single',last,
    hitAt:wind*.00086,dur:(wind+recover)*.00086,effect:last?'fall':'arc',
    trait:{hold:hold*.00086,trailStart:[-.47,-.74,-.41,-.32][stage],trailEnd:.42,echo:true,charge:last},
    ease:p=>p<0?(1+p)**(stage===1?1:1.28)-1:1-(1-p)**1.6,
    turn:p=>stage===1?Math.round(8*smooth((p+.96)/.96))%8:0,
    offset(p){
      const u=clamp(1+p);
      const travel=smooth((u-(last?.18:.13))/(last?.79:.84));
      const flight=clamp((u-.19)/.81);
      return {x:distance*travel,y:last?-53*4*flight*(1-flight):stage===0?-4*Math.sin(Math.PI*travel):0};
    },
  };
})};
