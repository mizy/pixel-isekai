import { residentLook, CAST_CELL } from '../../assets';
import type { DialogueLine, DialogueState } from '../../data';
import type { Expression } from './portrait';

const speakers: Readonly<Record<string, string>> = Object.freeze({
  '守驿人·诺伊': 'south_keeper',
  '补网人·芮娜': 'river_netmender',
  '修桥人·榆川': 'creek_bridgekeeper',
  '装帧师·佑岚': 'portal_bookbinder',
  '农夫·赫克': 'farmer',
  '镇中儿童·小洛': 'town_child',
  '猎人·洛奎': 'forest_hunter',
  '遗迹调查员·伊芙琳': 'ruins_scholar',
  摆渡人: 'ferryman',
  '晒网人·缇雅': 'lake_watcher',
  '旅人·梵恩': 'traveler_forest',
  梵恩: 'traveler_forest',
  迷路旅人: 'traveler_forest',
  受助旅人: 'traveler_forest',
  '接待员·米拉': 'mira',
  '卫兵·罗兰': 'roland',
  '铁匠·格伦': 'geln',
  '学徒法师·露娜': 'luna',
  '觉醒者·艾拉': 'aila',
  米拉: 'mira',
  罗兰: 'roland',
  格伦: 'geln',
  露娜: 'luna',
  艾拉: 'aila',
});
export function dialogueFace(line: DialogueLine) {
  const identity =
    (line.actorId === 'player'
      ? line.portrait === 16
        ? 'hero-civil'
        : 'hero'
      : line.actorId && residentLook(line.actorId)?.actorId) ??
    speakers[line.speaker] ??
    (!['我', '主角', '你'].includes(line.speaker)
      ? undefined
      : line.portrait === 0
        ? 'hero'
        : line.portrait === 16
          ? 'hero-civil'
          : undefined);
  const expression: Expression = /[！!]/.test(line.text)
    ? 'surprise'
    : /[？?…]/.test(line.text)
      ? 'think'
      : 'speak';
  const cell = CAST_CELL[line.portrait];
  const actor =
    line.speaker === '窗台上的小满' || (line.actorId && !identity)
      ? undefined
      : identity
        ? identity === 'hero' || identity === 'hero-civil'
          ? cell === 1
            ? 1
            : 0
          : residentLook(identity)?.cell
        : cell !== undefined && cell >= 2
          ? cell
          : undefined;

  return { identity, actor, cell, expression };
}

export function speakerPose(dialogue: Readonly<DialogueState> | null | undefined, clock: number) {
  const line = dialogue?.lines[dialogue.index];
  if (!line || !dialogue) return;
  const { actor, expression: mood } = dialogueFace(line);
  if (actor === undefined) return;
  return { cell: actor, expression: { text: line.text, mood, elapsed: dialogue.charT, clock } } as const;
}
