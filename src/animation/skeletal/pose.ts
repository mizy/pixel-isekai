import type { FramePose } from '../transitions/action';
import { sampleAction } from '../transitions/action';

// 图集只对脚底上方的整体骨盆节点做旧有的单次平移、旋转。
export function sampleBakedRoot(p: Readonly<FramePose>, action: ReturnType<typeof sampleAction>) {
  const { phase, jump, cast, swing, hurt } = action;
  const side = action.view === 'side';
  const beat = Math.sin(action.time * 3);
  const walk = Math.sin(phase * Math.PI * 2);
  const rise = jump * 19 + (p.moving ? Math.abs(walk) * 1.4 : beat * 0.34) + cast * 1.8;
  const dx = (side ? swing * 3 : 0) - hurt * 1.8;
  const rotation =
    (side ? swing * 0.09 : swing * (p.stage === 1 ? -0.19 : 0.19)) +
    (p.moving ? walk * 0.034 : 0) +
    hurt * 0.1;
  return { dx, rise, rotation } as const;
}

export type Point = Readonly<{ x: number; y: number }>;

function child(parent: Point, x: number, y: number): Point {
  return { x: parent.x + x, y: parent.y + y };
}

// 原程序角色以半逻辑像素为单位。整张图集已经烘焙了这些关节，不能再次变形。
export function sampleSkeleton(p: Readonly<FramePose>) {
  const action = sampleAction(p);
  const { view, time, phase, swing, jump, cast, hurt } = action;
  const side = view === 'side';
  const cycle = phase * Math.PI * 2;
  const stride = p.moving ? Math.sin(cycle) : 0;
  const breath = Math.sin(time * 3.6);
  const lift = jump * 36;
  const lean = (p.dash ? 7 : 0) + swing * 4 - hurt * 3;
  const bob = p.moving ? 2 * Math.abs(stride) - 2 : breath * 0.8;
  const root = { x: 0, y: 0 };
  const pelvis = child(root, 0, -15 - lift + bob + Math.abs(swing) * 2);
  const chest = child(pelvis, lean, -6);
  const head = child(chest, 0, Math.round(-46 + breath * 0.6));
  function arm(d: number) {
    const shoulder = child(chest, d * (side ? 2 : 8), -3);
    const reach = (cast || swing) && d === 1 ? (side ? 12 : 2) : 0;
    const raise = d === 1 ? cast * 15 + Math.abs(swing) * 10 : 0;
    const hand = child(shoulder,
      (side ? -stride * d * 8 : d * (12 + stride)) + reach - d * (side ? 2 : 8),
      10 + (side ? 0 : stride * d * 3) - raise,
    );
    return { shoulder, hand, layer: d === 1 ? 'near' : 'far' } as const;
  }
  function leg(d: number) {
    const z = d * stride;
    const toe = child(root,
      side ? z * 9 - 3 * jump : d * (5 + Math.abs(swing) * 3),
      -3 - lift - (p.moving ? Math.max(0, Math.cos(cycle) * d) * 6 : 0)
        - jump * (d === 1 ? 8 : 2) + (side ? 0 : z * 2),
    );
    return { hip: child(pelvis, d * 3, 0), toe, knee: child(toe, -toe.x * 0.44 + (side ? 3 : 0), -5) };
  }
  const near = arm(1);
  const far = arm(-1);
  const angle = (side ? Math.PI / 2 : view === 'back' ? -0.28 : Math.PI - 0.36)
    + (p.stage === 1 ? -1 : 1) * swing * (p.stage === 2 ? 2.5 : 1.7) + action.jumpPhase * Math.PI * 2;
  return {
    action, root, pelvis, chest, head, near, far, legs: [leg(-1), leg(1)],
    weapon: { ...near.hand, angle, layer: near.layer },
    spell: child(chest, 14 - lean, -7),
  } as const;
}
