import type { SkinLayer } from './humanoid';
import type { Point } from './pose';
import type { AssemblyLibrary } from '../../assets';
import { locomotion, type Body } from './standard';

type View = AssemblyLibrary['bases']['male']['views'][string];

// A skinned view stores its bind pose in base coordinates. Apply the shared
// joint deltas there, keeping painted offsets and mesh coordinates intact.
export function projectCycle(body: Body, dir: string, view: View, frames: number[][][], i: number) {
  const { bones, motions } = locomotion[body];
  const rest = view.frames.idle[0];
  const index = (rows: number[][]) => new Map(rows.map((row) => [bones[row[0]], row]));
  const bind = index(motions[dir + '-idle'][0]);
  const base = new Map(rest.map((row) => [view.layers[row[0]].id, row]));
  const hip = bind.has('nearThigh') ? 'Thigh' : bind.has('nearTrouser') ? 'Trouser' : '';
  const knee = ['Calf', 'Boot', 'Shin', 'Cuff'].find((k) => bind.has('near' + k))!;
  const elbow = ['Forearm', 'Sleeve-cuff', 'Hand'].find((k) => bind.has('near' + k))!;
  // Some front/back drawings label the screen-left limb as near.
  function reversed(a: string, b: string) {
    const dx = (map: Map<string, number[]>, suffix: string) =>
      map.get('near' + suffix)![1] - map.get('far' + suffix)![1];
    return (dir === 'down' || dir === 'up') && dx(base, a) * dx(bind, b) < 0;
  }
  const arms = reversed('Arm', 'Arm'),
    legs = reversed('', hip);
  function region(id: string) {
    const swap = /Arm|Hand/.test(id) ? arms : legs;
    return swap ? id.replace(/^(near|far)/, (s) => (s === 'near' ? 'far' : 'near')) : id;
  }
  const joints: Record<string, string> = {
    skirt: bind.has('skirt0') ? 'skirt0' : bind.has('skirt') ? 'skirt' : 'body',
    head: 'head',
    body: 'body',
  };
  for (const side of ['near', 'far']) {
    joints[side] = side + hip;
    joints[side + 'Boot'] = side + knee;
    joints[side + 'Arm'] = side + 'Arm';
    joints[side + 'Hand'] = side + elbow;
  }
  function project(rows: number[][]) {
    const current = index(rows);
    const depth = new Map(rows.map((row, j) => [bones[row[0]], j]));
    const driver = (row: number[]) => joints[region(view.layers[row[0]].id)];
    return rest
      .slice()
      .sort((a, b) => depth.get(driver(a))! - depth.get(driver(b))!)
      .map((row) => {
        const name = driver(row);
        const ref = bind.get(name)!,
          live = current.get(name)!;
        const out = row.slice();
        for (let k = 1; k <= 3; k++) out[k] += live[k] - ref[k];
        for (let k = 4; k <= 5; k++) out[k] *= live[k] / ref[k];
        const id = view.layers[row[0]].id;
        if (id === 'skirt') {
          const angle = ((live[3] - ref[3]) * Math.PI) / 180;
          const radius = base.get('body')![1] - row[1];
          out[1] += (1 - Math.cos(angle)) * radius;
          out[2] -= Math.sin(angle) * radius;
        }
        if (/Arm|Hand/.test(id)) {
          // Register both segments to the receiving shoulder socket.
          const upper = base.get(id.replace('Hand', 'Arm'))!;
          const shoulder = driver(upper);
          const chest = base.get('body')!,
            waist = base.get('skirt')![2];
          const delta = current.get('body')!,
            zero = bind.get('body')!;
          const a = ((delta[3] - zero[3]) * Math.PI) / 180;
          const x = upper[1] - chest[1],
            y = upper[2] - waist;
          out[1] +=
            delta[1] -
            zero[1] +
            x * (Math.cos(a) - 1) -
            y * Math.sin(a) -
            (current.get(shoulder)![1] - bind.get(shoulder)![1]);
          out[2] +=
            delta[2] -
            zero[2] +
            y * (Math.cos(a) - 1) +
            x * Math.sin(a) -
            (current.get(shoulder)![2] - bind.get(shoulder)![2]);
        }
        if (id === 'body') {
          // Rotate around the waist even when the replacement pivots at its collar.
          const angle = ((live[3] - ref[3]) * Math.PI) / 180;
          const waist = base.get('skirt')![2] - row[2];
          out[1] += Math.sin(angle) * waist;
          out[2] += (1 - Math.cos(angle)) * waist;
        }
        if ((id === 'near' || id === 'far') && !base.has(id + 'Boot')) {
          // A one-piece leg spans both joints. Follow the ankle instead of
          // transferring knee compression to the entire leg.
          const foot = region(id) + 'Shoe';
          const length = (a: number[], b: number[]) => Math.hypot(a[1] - b[1], a[2] - b[2]);
          out[5] = (row[5] * length(live, current.get(foot)!)) / length(ref, bind.get(foot)!);
        }
        return out;
      });
  }
  return { frame: project(frames[i]), next: project(frames[(i + 1) % frames.length]), region };
}

// Register collar-based replacement art to the same sockets as segmented standards.
// One-piece legs retain their sole, while the shoulder and elbow move independently.
export function registerSockets(
  parts: SkinLayer[],
  track: readonly SkinLayer[],
  region: (name: string) => string,
  origin: Point,
  bare: boolean,
  donorArms: boolean,
) {
  const original = new Map(parts.map((l) => [region(l.name), l]));
  const joints = new Map(track.map((l) => [l.name, l]));
  const head = joints.get('head')!;
  const waist = joints.get('body')!;
  const collar = original.get('body');
  const baseHead = original.get('head');
  if (!collar || !baseHead) return;
  const rise = head.y - baseHead.y;
  const span = waist.y - collar.y;
  const torsoScale = span ? 1 - rise / span : 1;
  for (const [i, layer] of parts.entries()) {
    const key = region(layer.name);
    if (['head', 'hair', 'hat', 'hairBack'].includes(key)) {
      const target = head.part.height * head.scaleY;
      const fit = key === 'head' ? target / (layer.part.height * layer.scaleY) : 1;
      parts[i] = {
        ...layer, x: head.x, y: head.y,
        scaleX: layer.scaleX * fit, scaleY: layer.scaleY * fit,
        part: key === 'head' ? { ...layer.part, pivotY: layer.part.height } : layer.part,
      };
    } else if (key === 'body') {
      parts[i] = { ...layer, y: layer.y + rise, scaleY: layer.scaleY * torsoScale };
    } else if (/^(near|far)(Arm|Hand)?$/.test(key)) {
      const leg = key === 'near' || key === 'far';
      const joint = joints.get(leg ? key + 'Thigh' : key.replace('Hand', 'Forearm'))!;
      if (bare && key.endsWith('Arm')) {
        parts[i] = donorArms
          ? { ...layer, x: joint.x, y: joint.y, rotation: joint.rotation }
          : { ...joint, name: layer.name, bone: layer.bone };
        continue;
      }
      if (!leg && !bare && key.endsWith('Hand')) {
        const arm = region(layer.name.replace('Hand', 'Arm'));
        const shoulder = joints.get(arm)!;
        const upper = original.get(arm)!;
        parts[i] = { ...layer, x: layer.x + shoulder.x - upper.x, y: layer.y + shoulder.y - upper.y };
        continue;
      }
      const ratio = leg && layer.y !== origin.y ? (origin.y - joint.y) / (origin.y - layer.y) : 1;
      parts[i] = { ...layer, x: joint.x, y: joint.y, scaleY: layer.scaleY * ratio };
    }
  }
}
