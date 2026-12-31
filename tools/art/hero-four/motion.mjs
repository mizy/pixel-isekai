export const actions = {
  idle: ['待机', 40],
  walk: ['行走', 20],
  run: ['奔跑', 14],
  jump: ['跳跃', 24],
  dash: ['冲刺', 16],
  guard: ['格挡', 22],
  attack: ['直拳', 16],
  kick: ['踢击', 20],
  cast: ['施法', 26],
  hurt: ['受击', 16],
  recover: ['跪地起身', 36],
  bow: ['鞠躬', 30],
  cheer: ['欢呼', 32],
};
export function clip(id, dir) {
  const diagonal = dir === 'se' ? 1 : dir === 'ne' ? -1 : 0,
    side = dir === 'right' || !!diagonal,
    back = dir === 'up',
    n = actions[id][1],
    tracks = {};
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = t * 2 * Math.PI,
      a = Math.cos(p),
      b = Math.sin(p);
    const key = (k, v) => (tracks[k] ??= []).push([40 * i, +v.toFixed(4)]);
    function pulse(start, peak, end, hold = peak) {
      const w = Math.min(1, (t - start) / (peak - start), (end - t) / (end - hold));
      return w <= 0 ? 0 : (1 - Math.cos(Math.PI * w)) / 2;
    }
    const act = (name, ...args) => (id === name ? pulse(...args) : 0);
    const run = id === 'run',
      move = run || id === 'walk',
      speed = run ? 1.6 : 1;
    const leap = act('jump', 0.12, 0.46, 0.8),
      land = act('jump', 0, 0.12, 0.24) + act('jump', 0.7, 0.83, 1);
    const dash = act('dash', 0, 0.32, 1, 0.56),
      hurt = act('hurt', 0, 0.17, 0.7),
      kneel = act('recover', 0.06, 0.37, 0.97, 0.66);
    const bow = act('bow', 0, 0.34, 0.95, 0.59),
      guard = act('guard', 0, 0.2, 0.95, 0.7);
    const wind = act('attack', 0, 0.22, 0.39),
      hit = act('attack', 0.2, 0.4, 0.8, 0.47),
      kick = act('kick', 0.12, 0.42, 0.8, 0.5);
    const charge = act('cast', 0, 0.36, 0.63),
      cast = act('cast', 0.35, 0.58, 0.97, 0.71);
    const cheer = act('cheer', 0, 0.28, 1, 0.7);
    const squat = land * 0.52 + kneel + dash * 0.28 + guard * 0.15 + hurt * 0.12 + wind * 0.16;
    const lean =
      (move ? speed * 5 : 0) +
      dash * 30 +
      hit * 14 -
      wind * 9 -
      hurt * 23 +
      bow * 30 +
      leap * 11 +
      land * 14 +
      guard * 6 -
      kick * 14 +
      kneel * 15;
    const bob = move ? (side ? Math.cos(2 * p) * 10 : Math.cos(2 * p) * 7) : 0;
    let dy = 135 * squat - 195 * leap + bob - (run ? 25 : 0);
    let reachY = 0;
    key(
      'hip.x',
      side ? hit * 49 - wind * 32 - hurt * 48 + dash * 65 : move ? Math.sin(p) * 11 : hit * 18 - hurt * 23,
    );
    key('chest.y', -4 * (1 - a) + (side ? 0 : bow * 39 + hurt * 25 + cast * 10));
    key(
      'chest.r',
      side ? lean : (back ? -1 : 1) * (wind * 6 - hit * 6 + hurt * 7 + kick * 10 + (move ? b * 1.3 : 0)),
    );
    key('head.r', side ? -lean * 0.65 + bow * 10 + hurt * -5 : bow * 4 - hurt * 4 + Math.sin(p) * 0.6);
    key('head.y', Math.sin(p - 0.5) * 3 + (side ? 0 : bow * 31 + charge * 10));
    if (dir === 'down') {
      key('nod.visible', +(bow > 0.38));
      key('head.visible', +(bow <= 0.38));
      key('fist.visible', +(hit > 0.4));
      key('nearHand.visible', +(hit <= 0.4));
      key('fist.y', -47 * hit);
      key('fist.x', -32 * hit);
      key('sole.visible', +(kick > 0.42));
      key('sole.y', 107 * (1 - kick));
      key('bent.visible', +(kneel > 0.5));
      key('bent.y', -26 * kneel);
      key('bent.x', -34 * kneel);
      key('far.visible', +(kneel <= 0.5));
    }
    key(
      'scarf.r',
      (back ? 1 : -1) * (8 * Math.sin(p - 0.8) + 12 * leap - 16 * dash + (move ? 10 * speed : 0)),
    );
    key('scarf.scaleX', 1 + 0.04 * Math.sin(p));
    for (const s of [-1, 1]) {
      const near = s === 1,
        l = near ? 'near' : 'far',
        sign = s;
      const swing = move ? s * a * speed * (diagonal ? Math.SQRT1_2 : 1) : 0,
        lift = move ? Math.max(0, -s * b) : 0;
      if (side) {
        const thigh =
          -swing * 22 -
          lift * speed * 16 -
          (near ? 44 : 13) * leap -
          (near ? 39 : 0) * squat -
          (near ? 44 : 0) * kneel +
          (near ? -1 : 1) * dash * 23 -
          (near ? 88 : 0) * kick;
        const knee =
          lift * speed * 37 +
          leap * (near ? 42 : 57) +
          (near ? 65 : 90) * squat +
          (near ? 18 : 21) * kneel +
          (near ? 0 : 11) * dash;
        key(l + '.r', thigh);
        key(l + 'Boot.r', knee);
        const rad = Math.PI / 180,
          shin = (thigh + knee) * rad;
        const length =
          155 * Math.cos(thigh * rad) +
          181 * Math.cos(shin) +
          Math.max(79 * Math.sin(shin), -30 * Math.sin(shin));
        // Feet trade depth along the diagonal; solve the root against the lower sole.
        const depth = diagonal * swing * 23;
        if (diagonal) key(l + '.y', depth);
        reachY = Math.max(reachY, length + depth);
        key(
          l + 'Arm.r',
          swing * 22 +
            (run ? 23 : 3) +
            dash * 53 +
            (near ? -60 : 34) * leap -
            guard * 48 +
            hurt * 24 +
            (near ? wind * 44 - hit * 103 : -wind * 42 + hit * 26) -
            charge * 26 -
            cast * 89 +
            kick * (near ? 32 : -12) -
            bow * 24 -
            kneel * 26 -
            cheer * (near ? 141 : 95),
        );
        key(
          l + 'Hand.r',
          -(run ? 60 : 12) -
            guard * 70 -
            charge * 84 +
            cast * 11 -
            wind * (near ? 90 : 50) +
            hit * (near ? 10 : -52) -
            kick * 29 -
            kneel * 18,
        );
      } else {
        const reach = (back ? -1 : 1) * swing;
        const stride = move ? Math.max(0, -s * b) : 0;
        key(
          l + '.y',
          -135 * squat -
            bob -
            stride * (run ? 99 : 48) -
            leap * (near ? 115 : 61) -
            (near ? 174 * kick : 0) +
            (back ? 10 : 0),
        );
        key(l + '.scaleX', 1 + reach * 0.025);
        if (near && !back) key('near.visible', +(kick <= 0.42));
        key(l + '.r', -sign * (2 * squat + leap * 11 + dash * 4));
        key(
          l + 'Arm.r',
          -sign *
            (4 +
              charge * 41 +
              cast * 82 +
              hurt * 32 +
              leap * 36 +
              dash * 28 +
              kick * 34 +
              wind * 17 +
              cheer * (122 + 7 * Math.sin(p * 3))),
        );
        key(
          l + 'Hand.r',
          sign *
            (guard * 128 +
              charge * 85 +
              cast * 25 +
              hit * (near ? 118 : 35) +
              kneel * 29 +
              (run ? 30 : 0) +
              swing * 12 -
              cheer * 15),
        );
        key(l + 'Hand.scaleX', 1 + guard * 0.05);
        key(l + 'Arm.y', -guard * 62 - hit * (near ? 52 : 10) - swing * 13);
        key(l + 'Hand.y', -swing * 8);
        key(l + 'Hand.z', back ? 0 : guard * 10 + hit * 10);
        if (near) key(l + '.z', back ? 0 : kick * 15);
        if (!back)
          key(
            l + 'Coat.r',
            -s *
              (move
                ? 4 * speed * (1 + Math.sin(p * s))
                : leap * 12 + dash * 10 + kick * 9 + kneel * 13 + 2 * Math.sin(p)),
          );
      }
    }
    if (side) dy = 336 - reachY - 195 * leap - (run ? 44 * a * a : 0);
    if (run && !side) dy += 25 - 36 * a * a;
    key('hip.y', dy + (side ? 6 : 0));
  }
  return { duration: n * 40, tracks };
}
