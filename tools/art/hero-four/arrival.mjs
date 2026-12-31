// 25 fps. Angles relative to parents except shoulders, expressed in world space.
import { sceneMotion } from './scene-motion.mjs';
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

// frame, hip x/y, spine, neck, paired thighs/knees, upper arms/elbows, scarf
const keys=[
 [0,  -90,  0,-12,  8, -26,38,  5,34,  65,-35,-88,-34,-35],
 [15, -54,  0,-25, 16, -54,50,-21,42,  94,-42,-108,-38,-56],
 [23, -27,  0,-17, 14, -51,30,-15,23,  35,-55,-82,-25,-27],
 [26, -20, 14,-12, 18, -39,29,-18,35,  16,-45,-69,-17, -6],
 [29, -11,118, 12, 14, -68,83,-49,86,   6,-46,-82,-12, 29],
 [33,  -3,223,-19, 16, -98,88,-73,63,  29,-27,-79,-16, 12],
 [37,   0,255,-46, 10,-108,56,-90,42,  46,-22,-60,-20, -5],
 [42,  10,201,-74,  9,-120,42,-99,17,  70,-33,-24,-32,  9],
 [48,  15,212,-67, 13,-101,26,-94,21,  62,-34,-13,-30, 16],
 [58,  17,206,-73,  7, -97,21,-93,19,  53,-41,-11,-26, 14],
 [72,  17,206,-72,  8, -97,21,-93,19,  53,-41,-11,-26, 14],
 [82,  17,210,-66, 28,-103,33,-93,19,  47,-34,-24,-42, 11],
 [94,  12,227,-44, 26,-115,63,-91,23,  36,-39,-47,-42,  6],
 [105,  6,249,-20, 13,-127,97,-88,24,  32,-19,-52,-33,  0],
 [114,  6,253,-10,  7,-129,99,-89,25,  30,-24,-49,-66, -5],
 [124,  6,248,-14, 19,-128,98,-89,25,  28,-20,-45,-81,  2],
 [134, 12,240,  5, 12,-121,94,-97,49,  26,-18,-48,-49, 11],
 [142, 38,198, 26, -9,-103,97,-85,98,   3,-26,-57,-34, 15],
 [150, 69,118, 32,-12, -71,78,-49,92, -27,-28,-46,-22, 19],
 [157, 78, 33, 14, -7, -34,42,-15,49, -17,-15,-23,-18, 10],
 [164, 78,  3, -3,  2,  -4, 7,  3, 4,   7,-11,  1,-11, -6],
 [170, 78,  6,  0,  0,   0, 0,  0, 0,   3,-12,  3,-12,  4],
];
const tracks={};
const names=['hip.x','hip.y','chest.r','head.r','near.r','nearBoot.r','far.r','farBoot.r',
  'nearArm.r','nearHand.r','farArm.r','farHand.r','scarf.r'];
for(let i=0;i<=170;i++){
  const j=keys.findIndex(k=>k[0]>=i);
  const a=keys[Math.max(0,j-1)],b=keys[j],u=(i-a[0])/(b[0]-a[0]||1);
  const values=a.map((v,k)=>v+(b[k]-v)*(u+u*(1-u)*(2*u-1)*.65));
  const seat=Math.min(1,Math.max(0,(i-28)/6),Math.max(0,(148-i)/12));
  const brace=Math.min(1,Math.max(0,(i-84)/15),Math.max(0,(141-i)/12));
  values[2]+=seat*(-32+Math.min(1,Math.max(0,(i-37)/10))*78);
  values[2]-=Math.max(0,1-Math.abs(i-29)/4)*63;
  values[2]-=Math.max(0,1-Math.abs(i-150)/9)*32;
  values[2]-=Math.max(0,1-Math.abs(i-33)/4)*73+brace*12;
  values[9]=values[9]*(1-brace)+brace*24;
  values[10]=values[10]*(1-brace)-brace*13;
  for(const [name,v] of [['body.scaleY',1-seat*.32],['nearArm.y',brace*14],['nearHand.scaleY',1+brace*.08]])
    (tracks[name]??=[]).push([40*i,+v.toFixed(3)]);
  values[9]-=values[3];values[11]-=values[3];
  names.forEach((name,k)=>(tracks[name]??=[]).push([40*i,+values[k+1].toFixed(3)]));
}
const { root, preview, frames, save } = await sceneMotion('arrival', {arrival:{duration:6840,tracks}});
save(frames('arrival'), process.argv[2]);
const sheet=createCanvas(1000,800),c=sheet.getContext('2d');
c.fillStyle='#8b8592';c.fillRect(0,0,1000,800);
keys.forEach(([i],j)=>{
  const x=j%5*200,y=Math.floor(j/5)*160;
  c.fillStyle='#ffd19a';c.fillRect(x,y+148,200,1);c.fillText(String(i),x+4,y+16);
  c.drawImage(preview('arrival',i),x+32,y,136,158);
});
writeFileSync(root+'/review.png',sheet.toBuffer('image/png'));
console.log(root);
