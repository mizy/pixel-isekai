// Offline reference lookup for five-view artwork. Never dispatch a generation request.
import { accessSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  registry, proportionStatus, directory, ground, directions,
} from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';

const examples = {
  F0: ['米拉', '../../../mira/turnaround.png'],
  M0: ['主角', 'hero/kit/guild.png'],
  T0: ['罗莎（左）', 'trio/v2/styled.png'],
  S0: ['格伦（中）', 'trio/v2/styled.png'],
  C0: ['小洛（右）', 'trio/v2/styled.png'],
};

export function referenceBrief(id) {
  const p = registry().find(row => row.reference === id);
  if (!p) throw Error('请提供已登记的标准体型 ID，变体须单独核对尺寸');
  const [role, file] = examples[id] ?? [p.comparison, null];
  const sheet = join(directory, 'candidate', id, 'sheet.png');
  const example = file ? join(directory, file) : null;
  const rig = join(directory, 'candidate', id, 'rig.json');
  for (const path of [sheet, rig, example].filter(Boolean)) accessSync(path);
  const crown = ground - p.height, chin = crown + p.head;
  const heads = p.height / p.head;
  return {
    id, status: proportionStatus(p), role, sheet, example, rig, heads,
    lines: { crown, chin, ...Object.fromEntries(Object.entries(p.levels).map(([k,v])=>[k,chin+v])), sole:ground },
    prompt: [
      '绘制【目标角色身份与服装】的游戏五向站姿原画。图一用作体型和骨点参考。',
      example ? '图二只取' + role + '的体态和体积关系，不沿用其脸、发型、服饰、道具或身份。' : '',
      '裸颅顶至赤足底为 ' + p.height + ' 单位，裸颅顶至下巴为 ' + p.head + ' 单位，' + heads + ' 头身。',
      '排除头发、帽饰、鞋跟和投影，穿戴前后颅顶、下巴、肩、腰、膝和足底不动。',
      directions.join('、') + ' 从左到右，正交视角，同尺度同足底，手臂稍离腰侧，完整不相交。',
      '只输出一排五向，浅灰纯底，无投影、标线或文字。',
    ].filter(Boolean).join(''),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(referenceBrief(process.argv[2]), null, 2));
