// 侧身站姿。胸口、肩、手肘和头部使用父骨局部角度，双脚保留原绑定。
import { sceneMotion } from './scene-motion.mjs';

const scene = await sceneMotion('guild');
const result = Object.fromEntries(Object.keys(scene.clips).map((id) => ['right-' + id, scene.frames(id, 100)]));
scene.save(result, process.argv[2]);
console.log(scene.root);
