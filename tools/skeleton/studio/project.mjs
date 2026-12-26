// Shared by the browser editor and the offline CLI. No game or filesystem dependencies.
const rig = [
  ['root', '根节点', null],
  ['hips', '骨盆', 'root'],
  ['torso', '躯干', 'hips'],
  ['head', '头部', 'torso'],
  ['coat', '衣摆', 'hips'],
  ['scarf', '围巾', 'torso'],
  ...['near', 'far'].flatMap((side) => {
    const prefix = side === 'near' ? '近侧' : '远侧';
    return [
      [side + '-sleeve', prefix + '衣袖', 'torso'],
      [side + '-glove', prefix + '手套', side + '-sleeve'],
      [side + '-blade', prefix + '刀刃', side + '-glove'],
      [side + '-thigh', prefix + '大腿', 'hips'],
      [side + '-boot', prefix + '靴子', side + '-thigh'],
    ];
  }),
];
const actions = [
  ['strike1', '斜斩'],
  ['strike2', '反撩'],
  ['strike3', '重劈'],
  ['idle', '待机'],
  ['walk', '行走'],
  ['run', '奔跑'],
  ['cast', '施法'],
  ['jump', '跳跃'],
  ['dash', '冲刺'],
  ['guard', '格挡'],
  ['dodge', '躲闪'],
];
const cells = Array.from({length: 16}, (_, i) => i);
const directions = ['left', 'right', 'up', 'down'];
const views = ['down', 'right', 'up'];
const orders = ['auto', 'back', 'front'];
const weapons = ['none', 'apprentice_sword', 'iron_sword', 'gale_dualblade'];
const transform = ['x', 'y', 'angle'];
const pivots = ['pivotX', 'pivotY'];
const character = ['name', 'cell', 'dir', 'weapon'];
const adjustments = [...transform, ...pivots, 'hidden', 'order'];
const boneFields = ['label', 'parent', ...adjustments, 'image'];
const clipFields = ['name', 'base', 'frames', 'fps', 'loop'];
const zero = () => ({ x: 0, y: 0, angle: 0 });
const boneDefaults = () => ({ ...zero(), pivotX: 0, pivotY: 0 });

export function createProject() {
  return {
    version: 1,
    name: '晨星剑士',
    cell: 0,
    dir: 'right',
    weapon: 'apprentice_sword',
    bones: rig.map(([id, label, parent]) => ({ id, label, parent, ...boneDefaults() })),
    clips: actions.map(([base, name]) => ({
      id: base,
      name,
      base,
      frames: 12,
      fps: 12,
      loop: ['idle', 'walk', 'run', 'guard'].includes(base),
      keys: [],
    })),
  };
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function record(value, path) {
  check(
    value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)),
    path + ' 必须是 JSON 对象',
  );
}

function fields(value, allowed, path, required = allowed) {
  record(value, path);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    check(
      allowed.includes(key) && descriptor.enumerable && 'value' in descriptor,
      path + ' 含非法字段 ' + String(key),
    );
  }
  for (const key of required) check(Object.hasOwn(value, key), path + ' 缺少 ' + key);
}

function list(value, path) {
  check(
    Array.isArray(value) &&
      Object.getPrototypeOf(value) === Array.prototype &&
      Reflect.ownKeys(value).length === value.length + 1,
    path + ' 必须是 JSON 数组',
  );
  return value;
}

function text(value, path) {
  check(
    typeof value === 'string' && value.trim() && !/[\\/\x00-\x1f]/u.test(value),
    path + ' 需要非空名称，禁止路径',
  );
}

function uniqueId(id, seen, path) {
  check(
    typeof id === 'string' &&
      /^[\p{L}\p{N}_-]+$/u.test(id) &&
      !Object.hasOwn(Object.prototype, id) &&
      id !== 'prototype',
    path + ' 非法 id',
  );
  check(!seen.has(id), path + ' 重复 id ' + id);
}

function numbers(value, names, path) {
  for (const field of names) check(Number.isFinite(value[field]), path + '.' + field + ' 需要有限数值');
}

function integer(value, min, max, path) {
  check(
    Number.isInteger(value) && value >= min && value <= max,
    path + ' 需要 ' + min + '..' + max + ' 的整数',
  );
}

const maxBytes = 1024 * 1024;
function validateImage(image, path) {
  const error = path + ' 只接受不超过 1 MiB 的 PNG/WebP base64 data URL';
  check(typeof image === 'string' && image.length <= 24 + 4 * Math.ceil(maxBytes / 3), error);
  const header = /^data:image\/(png|webp);base64,/.exec(image);
  check(header, error);
  const data = image.slice(header[0].length);
  check(data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data), error);
  const bytes = atob(data);
  check(bytes.length <= maxBytes && btoa(bytes) === data, error);
  if (header[1] === 'png') {
    check(
      bytes.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR') &&
        bytes.includes('IDAT') &&
        bytes.endsWith('IEND\xaeB\x60\x82'),
      error,
    );
  } else {
    const size =
      bytes.charCodeAt(4) +
      bytes.charCodeAt(5) * 256 +
      bytes.charCodeAt(6) * 65536 +
      bytes.charCodeAt(7) * 16777216;
    check(
      size + 8 === bytes.length &&
        bytes.startsWith('RIFF') &&
        bytes.slice(8, 12) === 'WEBP' &&
        ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.slice(12, 16)) &&
        bytes.length > 20,
      error,
    );
  }
}

function checkVisual(pose, path) {
  if (Object.hasOwn(pose, 'hidden')) check(typeof pose.hidden === 'boolean', path + ' hidden 需要布尔值');
  if (Object.hasOwn(pose, 'order')) check(orders.includes(pose.order), path + ' 层级无效');
}

function validateBones(bones) {
  const parents = new Map(rig.map(([id, , parent]) => [id, parent]));
  const seen = new Set();
  for (const [index, bone] of list(bones, 'bones').entries()) {
    const path = 'bones[' + index + ']';
    fields(bone, ['id', ...boneFields, 'views'], path, ['id', 'label', 'parent', ...transform, ...pivots]);
    uniqueId(bone.id, seen, path);
    text(bone.label, path + '.label');
    if (parents.has(bone.id)) check(bone.parent === parents.get(bone.id), path + ' 内置父级固定');
    if (bone.id !== 'root') check(seen.has(bone.parent), path + ' 父骨必须在前');
    numbers(bone, [...transform, ...pivots], path);
    checkVisual(bone, path);
    if (Object.hasOwn(bone, 'views')) {
      fields(bone.views, views, path + '.views', []);
      for (const [view, pose] of Object.entries(bone.views)) {
        const local = path + '.views.' + view;
        fields(pose, adjustments, local, []);
        numbers(
          pose,
          [...transform, ...pivots].filter((k) => Object.hasOwn(pose, k)),
          local,
        );
        checkVisual(pose, local);
      }
    }
    if (Object.hasOwn(bone, 'image')) validateImage(bone.image, path + '.image');
    seen.add(bone.id);
  }
  for (const id of parents.keys()) check(seen.has(id), '缺少内置骨骼 ' + id);
  return seen;
}

function validateKeys(clip, bones, path) {
  const seen = new Set();
  for (const [index, key] of list(clip.keys, path + '.keys').entries()) {
    const at = path + '.keys[' + index + ']';
    fields(key, ['bone', 'frame', ...transform, 'view'], at, ['bone', 'frame', ...transform]);
    if (Object.hasOwn(key, 'view')) check(views.includes(key.view), at + ' 视角无效');
    check(bones.has(key.bone), at + ' 骨骼不存在');
    integer(key.frame, 0, clip.frames - 1, at + '.frame');
    numbers(key, transform, at);
    const id = [key.bone, key.frame, key.view].join(':');
    check(!seen.has(id), at + ' 重复关键帧 ' + id);
    seen.add(id);
  }
}

// A skin selects authored parts. Export identity belongs to the destination actor.
export function gameTarget(project) {
  if (!Object.hasOwn(project, 'target')) return { actorId: 'studio-guest', cell: 16 };
  const target = project.target;
  fields(target, ['actorId', 'cell'], 'target');
  uniqueId(target.actorId, new Set(), 'target');
  integer(target.cell, 0, Number.MAX_SAFE_INTEGER, 'target.cell');
  return { ...target };
}

export function validateProject(project) {
  const required = ['version', ...character, 'bones', 'clips'];
  fields(project, [...required, 'target'], 'project', required);
  gameTarget(project);
  check(project.version === 1, 'version 必须为 1');
  text(project.name, 'name');
  check(cells.includes(project.cell), '无效 cell');
  check(directions.includes(project.dir), '无效 dir');
  check(weapons.includes(project.weapon), '无效 weapon');
  const bones = validateBones(project.bones);
  const seen = new Set();
  for (const [index, clip] of list(project.clips, 'clips').entries()) {
    const path = 'clips[' + index + ']';
    fields(clip, ['id', ...clipFields, 'keys'], path);
    uniqueId(clip.id, seen, path);
    seen.add(clip.id);
    text(clip.name, path + '.name');
    check(
      actions.some(([base]) => base === clip.base),
      path + ' 无效 base',
    );
    integer(clip.frames, 2, 64, path + '.frames');
    integer(clip.fps, 1, 60, path + '.fps');
    check(typeof clip.loop === 'boolean', path + '.loop 需要布尔值');
    validateKeys(clip, bones, path);
  }
  check(seen.size, '至少保留一个动作');
  return project;
}

const keyAddress = ['clip', 'bone', 'frame'];
const commands = {
  character: [character, []],
  target: [
    ['actorId', 'cell'],
    ['actorId', 'cell'],
  ],
  addBone: [
    ['id', ...boneFields],
    ['id', 'label', 'parent'],
  ],
  updateBone: [['id', ...boneFields], ['id']],
  bindImage: [
    ['id', 'image', ...pivots],
    ['id', 'image'],
  ],
  removeBone: [['id'], ['id']],
  addClip: [
    ['id', ...clipFields],
    ['id', 'name', 'base'],
  ],
  updateClip: [['id', ...clipFields], ['id']],
  removeClip: [['id'], ['id']],
  setView: [
    ['id', 'view', ...adjustments],
    ['id', 'view'],
  ],
  clearView: [
    ['id', 'view'],
    ['id', 'view'],
  ],
  setKey: [[...keyAddress, ...transform, 'view'], keyAddress],
  removeKey: [[...keyAddress, 'view'], keyAddress],
};

function find(items, id) {
  const item = items.find((entry) => entry.id === id);
  check(item, '找不到目标 ' + id);
  return item;
}

function execute(project, command) {
  record(command, 'command');
  const op = Object.getOwnPropertyDescriptor(command, 'op')?.value;
  check(typeof op === 'string' && Object.hasOwn(commands, op), '未知命令');
  const [allowed, required] = commands[op];
  fields(command, ['op', ...allowed], op, required);
  const { op: _, ...args } = command;
  const { id, ...patch } = args;
  const { bones, clips } = project;
  switch (op) {
    case 'target':
      project.target = args;
      break;
    case 'character':
      Object.assign(project, args);
      break;
    case 'addBone':
      bones.push({ ...boneDefaults(), ...args });
      break;
    case 'updateBone':
      Object.assign(find(bones, id), patch);
      break;
    case 'setView':
    case 'clearView': {
      const bone = find(bones, id);
      const { view, ...data } = patch;
      check(views.includes(view), '视角无效，左向使用 right 镜像');
      if (op === 'setView') {
        check(Object.keys(data).length, '缺少视角修正');
        bone.views ??= {};
        bone.views[view] = { ...bone.views[view], ...data };
      } else if (bone.views) {
        delete bone.views[view];
        if (!Object.keys(bone.views).length) delete bone.views;
      }
      break;
    }
    case 'bindImage': {
      const bone = find(bones, id);
      Object.assign(bone, patch);
      if (patch.image === null) delete bone.image;
      break;
    }
    case 'removeBone':
      check(!rig.some(([fixed]) => fixed === id), '不能删除内置骨骼');
      check(!bones.some((bone) => bone.parent === id), '请先移除或改挂子骨骼');
      bones.splice(bones.indexOf(find(bones, id)), 1);
      for (const clip of clips) clip.keys = clip.keys.filter((key) => key.bone !== id);
      break;
    case 'addClip':
      clips.push({ frames: 12, fps: 12, loop: false, keys: [], ...args });
      break;
    case 'updateClip':
      Object.assign(find(clips, id), patch);
      break;
    case 'removeClip':
      clips.splice(clips.indexOf(find(clips, id)), 1);
      break;
    case 'setKey':
    case 'removeKey': {
      const { clip, ...key } = args;
      const { keys } = find(clips, clip);
      const index = keys.findIndex(
        (k) => k.bone === key.bone && k.frame === key.frame && k.view === key.view,
      );
      if (op === 'removeKey') {
        check(index >= 0, '找不到关键帧');
        keys.splice(index, 1);
      } else {
        keys[index < 0 ? keys.length : index] = { ...zero(), ...key };
      }
      break;
    }
  }
}

export function applyCommands(project, ops) {
  const next = structuredClone(validateProject(project));
  for (const [index, command] of list(ops, 'ops').entries()) {
    try {
      execute(next, command);
      validateProject(next);
    } catch (error) {
      throw new Error('ops[' + index + '] ' + error.message, { cause: error });
    }
  }
  return next;
}

export function describeCommands() {
  return {
    version: 1,
    input: 'JSON 数组，按顺序执行，任一步失败则整批取消。更新只传变更字段，id 固定。',
    fields: Object.fromEntries(
      Object.entries(commands).map(([op, [allowed, required]]) => [
        op,
        { required: [...required], optional: allowed.filter((key) => !required.includes(key)) },
      ]),
    ),
    cell: [...cells],
    dir: [...directions],
    view: [...views],
    order: [...orders],
    weapon: [...weapons],
    base: actions.map(([base]) => base),
    builtins: rig.map(([id]) => id),
    rules: [
      'character.cell 选择基础皮肤。target 使用稳定的 actorId 与非负整数 cell 指定游戏角色，同一批次不同角色使用不同格号。未指定时预览使用 studio-guest 和 16。',
      'id 可用字母、数字、下划线和短横线。先添加父骨。仅可删除自定义叶骨，同时清除相关键。',
      'bindImage 接受 PNG/WebP base64 data URL，最多 1048576 字节，null 解绑。',
      'frames 2..64，fps 1..60，默认 12 帧、12 fps、非循环。至少保留一个动作。',
      'setView 为正 down、侧 right 或背 up 增加局部偏移，左向镜像侧面。hidden 和 order 覆盖共用值。clearView 仅清除指定骨的视角绑定修正。',
      'order 可取 auto 按父骨和视角排序、back 最后层、front 最前层。setKey 和 removeKey 不传 view 操作共用轨道，传 view 操作独立叠加轨道。',
      'setKey 覆盖同轨同骨同帧，frame 从 0 开始，偏移单位像素，角度单位度，省略分量为 0。',
    ],
    examples: [
      { op: 'character', name: '星', cell: 1, dir: 'left', weapon: 'none' },
      { op: 'addBone', id: 'tail', label: '尾巴', parent: 'hips', x: 2 },
      { op: 'updateBone', id: 'tail', angle: 12, hidden: false },
      {
        op: 'bindImage',
        id: 'tail',
        image:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
        pivotX: 0,
        pivotY: 0,
      },
      { op: 'addClip', id: 'wave', name: '挥手', base: 'idle', frames: 12, fps: 12, loop: true },
      { op: 'updateClip', id: 'wave', fps: 16 },
      { op: 'setKey', clip: 'wave', bone: 'tail', frame: 0, x: 1, y: 2, angle: 15 },
      { op: 'removeKey', clip: 'wave', bone: 'tail', frame: 0 },
      { op: 'removeClip', id: 'wave' },
      { op: 'removeBone', id: 'tail' },
    ],
  };
}
