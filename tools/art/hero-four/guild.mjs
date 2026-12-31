// 侧身站姿。胸口、肩、手肘和头部使用父骨局部角度，双脚保留原绑定。
import { sceneMotion } from './scene-motion.mjs';

const rest=[0,0,0,3,-12,3,-12,5];
const clips={
  lower:[rest,[3,6,3,6,-10,5,-8,7],[6,16,10,9,-13,8,-12,12],[4,12,6,6,-14,6,-12,8],rest],
  pockets:[rest,[4,8,4,18,-32,1,-10,8],[7,15,6,30,-47,2,-14,11],
    [5,13,4,22,-40,14,-23,8],[7,14,5,4,-15,30,-49,9],[6,17,4,2,-13,24,-41,7],
    [4,12,3,-15,-40,-9,-28,6],[3,9,3,-12,-34,-5,-18,7],rest],
  hunger:[rest,[3,5,1,7,-34,5,-25,4],[14,12,7,4,-80,-4,-57,14],
    [10,9,4,8,-84,1,-56,12],[12,14,6,9,-83,0,-62,13],rest],
  recoil:[rest,[-10,-8,-3,15,-52,-14,-48,-9],[-6,-5,-2,8,-37,-8,-37,-4],rest],
  nod:[rest,[-3,-5,-10,0,-13,1,-13,-3],[-2,-4,-8,2,-11,1,-11,0],
    [4,20,2,5,-9,4,-11,9],[2,8,1,4,-10,4,-10,6],rest],
};
const channels=['chest.r','head.r','chest.y','nearArm.r','nearHand.r','farArm.r','farHand.r','scarf.r'];
const extra={};
for(const [id,keys] of Object.entries(clips)){
  const tracks={};
  keys.forEach((row,i)=>row.forEach((v,j)=>(tracks[channels[j]]??=[]).push([400*i,v])));
  extra[id]={duration:400*(keys.length-1)+40,tracks};
}
const scene = await sceneMotion('guild', extra);
const result = Object.fromEntries(Object.keys(clips).map(id => ['right-' + id, scene.frames(id, 100)]));
scene.save(result, process.argv[2]);
console.log(scene.root);
