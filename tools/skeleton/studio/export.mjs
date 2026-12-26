import { zipFiles } from './pack.mjs';

const size = 128;
const directions = ['down', 'right', 'up'];

function sheet(columns) {
  const canvas = document.createElement('canvas');
  canvas.width = columns * size;
  canvas.height = directions.length * size;
  return canvas.getContext('2d');
}

function pixels(canvas) {
  if (canvas?.width !== size || canvas.height !== size) throw new RangeError('Expected 128×128 layer');
  return canvas.getContext('2d').getImageData(0, 0, size, size);
}

// Mirror tools/art/pose-guide.mjs without bringing node:fs and node:zlib into Vite.
function drawPose(image, joints) {
  const nodes = new Map();
  function dot(x, y, color) {
    if (x >= 0 && x < size && y >= 0 && y < size) image.data.set(color, (y * size + x) * 4);
  }
  function line({ x, y }, end, color) {
    const dx = Math.abs(end.x - x), dy = -Math.abs(end.y - y);
    const sx = x < end.x ? 1 : -1, sy = y < end.y ? 1 : -1;
    let error = dx + dy;
    while (true) {
      dot(x, y, color);
      if (x === end.x && y === end.y) return;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }
  function chain(color, ...names) {
    let last;
    for (const name of names) {
      const point = joints[name];
      if (!point) throw new RangeError('Missing joint ' + name);
      // Bound line traversal even for extreme editor offsets. Metadata keeps original points.
      const round = v => Math.round(Math.max(-size, Math.min(size * 2, v)));
      const node = { x: round(point.x), y: round(point.y), color };
      if (last) line(last, node, color);
      nodes.set(name, node);
      last = node;
    }
  }
  for (let a = 3; a < image.data.length; a += 4) image.data[a] = 255;
  chain([54, 156, 255, 255], 'chest', 'farShoulder', 'farElbow', 'farHand');
  chain([153, 106, 255, 255], 'hips', 'farHip', 'farKnee', 'farFoot');
  if (joints.tip) chain([255, 226, 74, 255], 'nearHand', 'tip');
  chain([255, 112, 69, 255], 'chest', 'nearShoulder', 'nearElbow', 'nearHand');
  chain([255, 84, 158, 255], 'hips', 'nearHip', 'nearKnee', 'nearFoot');
  chain([67, 240, 189, 255], 'hips', 'chest', 'head');
  for (const [name, node] of nodes) {
    const r = name === 'head' ? 4 : 2;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) dot(node.x + x, node.y + y, node.color);
      }
    }
    dot(node.x, node.y, [255, 255, 255, 255]);
  }
}

function paint(sheets, sample, { x, y, warnings }) {
  const image = pixels(sample.canvas);
  const head = pixels(sample.protectedHead);
  const editable = pixels(sample.editable);
  let touchesEdge = false;
  for (let i = 0; i < image.data.length; i += 4) {
    const visible = image.data[i + 3] > 0;
    const locked = head.data[i + 3] > 0;
    head.data.fill(locked ? 255 : 0, i, i + 4);
    editable.data.fill(visible && !locked && editable.data[i + 3] ? 255 : 0, i, i + 4);
    const col = (i / 4) % size;
    if (visible && (col === 0 || col === size - 1 || i < size * 4 || i >= image.data.length - size * 4))
      touchesEdge = true;
  }
  if (touchesEdge) warnings.push('可见像素触及母版边界，可能被裁剪');
  const pose = sheets.poses.createImageData(size, size);
  drawPose(pose, sample.joints);
  sheets.atlas.putImageData(image, x, y);
  sheets.poses.putImageData(pose, x, y);
  sheets.editable.putImageData(editable, x, y);
  sheets.protected.putImageData(head, x, y);
}

function describe(project, clip, sample, row, index) {
  const dir = directions[row];
  const { joints, bones } = sample;
  const { nearHand, farHand } = joints;
  const warnings = [];
  function check(name, point) {
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) throw new RangeError('Invalid point ' + name);
    if ([point.x, point.y].some(v => v < 0 || v >= size)) warnings.push(name + ' 超出 128px 母版');
  }
  for (const [name, point] of Object.entries(joints)) {
    if (name !== 'tip' || point !== undefined) check(name, point);
  }
  for (const bone of bones) {
    check(bone.id, bone);
    if (!Number.isFinite(bone.angle)) throw new RangeError('Invalid angle ' + bone.id);
  }
  // Same near-hand fallback as tools/skeleton/resident-walk.mjs.
  const cast = joints.cast ?? { x: nearHand.x + (dir === 'right' ? 4 : 0), y: nearHand.y - 3 };
  if (!joints.cast) check('cast', cast);
  return {
    format: 'studio-master-128px', gameCellSize: 96, runtimeReady: false, masterScale: sample.scale ?? 1,
    actorId: project.target?.actorId??project.name, cell: project.target?.cell??project.cell, weapon: project.weapon,
    frameId: [project.target?.actorId??project.name, dir, clip.id, index].join('/'),
    action: clip.id, base: clip.base, dir, view: ['front', 'side', 'back'][row], index,
    durationMs: 1000 / clip.fps, loop: clip.loop,
    x: index * size, y: row * size, width: size, height: size,
    foot: { x: 64, y: 103 }, nearHand, farHand, cast, joints, bones, warnings,
  };
}

function jsonFile(name, json) {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return { name, base64: btoa(binary) };
}

function pngFile(name, context) {
  const url = context.canvas.toDataURL('image/png');
  const prefix = 'data:image/png;base64,';
  if (!url.startsWith(prefix)) throw new Error('PNG export failed for ' + name);
  return { name: name + '.png', base64: url.slice(prefix.length) };
}

// Input is a validated studio project. Snapshot before sampling so edits cannot mix revisions.
export async function exportClip(renderer, project, clipId) {
  const source = JSON.stringify(project);
  const snapshot = JSON.parse(source);
  const clip = snapshot.clips.find(item => item.id === clipId);
  if (!clip) throw new RangeError('Unknown clip ' + clipId);
  const sheets = {
    atlas: sheet(clip.frames), poses: sheet(clip.frames),
    editable: sheet(clip.frames), protected: sheet(clip.frames),
  };
  const frames = [];
  for (const [row, dir] of directions.entries()) {
    for (let index = 0; index < clip.frames; index++) {
      const sample = await renderer.sample(snapshot, clipId, index, dir);
      const frame = describe(snapshot, clip, sample, row, index);
      paint(sheets, sample, frame);
      frames.push(structuredClone(frame));
    }
  }
  return { files: [
    pngFile('atlas', sheets.atlas), jsonFile('attachments.json', JSON.stringify(frames, null, 2)),
    pngFile('poses', sheets.poses), pngFile('editable', sheets.editable),
    pngFile('protected', sheets.protected), jsonFile('project.json', source),
  ] };
}

export async function downloadClip(renderer, project, clipId) {
  const { files } = await exportClip(renderer, project, clipId);
  const link = document.createElement('a');
  const url = URL.createObjectURL(zipFiles(files));
  try {
    link.href = url;
    link.download = clipId + '.zip';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
