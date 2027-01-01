import { sideRoute, advanceQuest } from '../../../src/quests/index.ts';
import { label } from './controls.js';

export function routePlayer(d, ui) {
  const config = d.preview.config;
  const route = sideRoute(config);
  const stages = ui.select(
    '跳到',
    Object.fromEntries(config.steps.map((s) => [s.id, s.text.slice(0, 14)])),
    'quest-step',
  );
  const condition = ui.select('前置', ['已满足', '未满足']);
  const event = ui.select('输入', {}, 'event');
  let message = '';
  function update(id) {
    stages.value = id;
    const step = route.step(id);
    event.replaceChildren(...Object.keys(step.next).map((k) => new Option(config.labels?.[k] ?? k, k)));
    event.disabled = !!step.complete;
    message = '';
  }
  update(route.start);
  stages.onchange = () => update(stages.value);
  ui.button('执行', () => {
    const out = route.advance(stages.value, event.value, +condition.value ? -1 : route.minStage);
    update(out.id);
    message = out.completed
      ? '完成 · 仅模拟，不写入存档'
      : out.accepted
        ? '已推进'
        : '未推进 · 检查前置或重复交付';
  });
  ui.button('复位', () => update(route.start));
  return {
    source: d.registered?'游戏支线 · 独立模拟':'支线候选 · 独立状态',
    paint(ctx) {
      const s = route.step(stages.value);
      label(ctx, d.name, 270, 54, 22, '#92f1cf');
      label(ctx, [s.id, s.actor, s.motion].filter(Boolean).join(' · '), 270, 90, 15, '#ffc984');
      (s.text.match(/.{1,24}/gu) ?? []).slice(0, 6).forEach((l, i) => label(ctx, l, 270, 132 + 24 * i, 16));
      label(ctx, message || (s.complete ? '已完成' : '选择事件后执行'), 270, 300, 15);
    },
  };
}
const pond = {
  idle: ['与格伦交谈', 'accept'],
  shore: ['调查池塘南岸', 'search'],
  hunt: ['击败史莱姆', 'slime'],
  forge: ['决定名钉用途', 'light', 'stone'],
  light: ['在池边安放灯', 'placePond'],
  stone: ['在池边刻碑', 'placePond'],
  lit: ['灯已点亮'],
  engraved: ['石碑已刻好'],
};
export function pondPlayer(ui) {
  const phase = ui.select(
    '跳到',
    Object.fromEntries(Object.entries(pond).map(([k, v]) => [k, v[0]])),
    'quest-step',
  );
  const branch = ui.select('选择', { light: '铸灯', stone: '刻碑' });
  const level = ui.range('主线阶段', 0, 9, 6);
  let hint = '';
  ui.button('推进', () => {
    const id = phase.value;
    const next = advanceQuest(id, id === 'forge' ? branch.value : pond[id][1], +level.value);
    hint = next === id ? '未推进 · 前置未达或已经完成' : '';
    phase.value = next;
  });
  phase.onchange = () => (hint = '');
  return {
    source: '正式支线 · 游戏规则',
    paint(ctx) {
      label(ctx, '月影池塘的名钉', 270, 60, 24, '#92f1cf');
      label(ctx, pond[phase.value][0], 270, 146, 21);
      label(ctx, '主线阶段 ' + level.value + ' · ' + phase.value, 270, 196, 16, '#ffc984');
      label(ctx, hint, 270, 274, 15);
    },
  };
}
