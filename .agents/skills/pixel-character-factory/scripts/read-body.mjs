import { readFileSync } from 'node:fs';
export function readBody(body) {
  const read = (name) => JSON.parse(readFileSync('public/assets/actors/' + name + '.json'));
  const base = read('bodies/'+body + '-base'),
    actions = read('motions/' + body);
  const common = body === 'female' ? read('parts/common') : { catalog: {}, views: {} };
  base.catalog = common.catalog;
  for (const [dir, v] of Object.entries(base.views)) {
    v.items = common.views[dir] ?? {};
    v.frames = actions[dir];
  }
  return base;
}
