// 同一根名钉只能使用一次。终态本身就是领取凭据。
export type Branch = 'light' | 'stone';
const STATES = ['idle', 'shore', 'hunt', 'forge', 'light', 'stone', 'lit', 'engraved'] as const;
export type QuestState = (typeof STATES)[number];
export type QuestEvent = 'accept' | 'search' | 'slime' | Branch | 'defendPond';

export function normalizeQuest(value: unknown, stage: number): QuestState {
  const state = STATES.find((s) => s === value);
  if (!state || stage < 3 || (stage < 6 && (state === 'lit' || state === 'engraved'))) return 'idle';
  return state;
}

export function advanceQuest(state: QuestState, event: QuestEvent, stage: number): QuestState {
  if (stage < 3) return state;
  if (state === 'idle' && event === 'accept') return 'shore';
  if (state === 'shore' && event === 'search') return 'hunt';
  if (state === 'hunt' && event === 'slime') return 'forge';
  if (state === 'forge' && (event === 'light' || event === 'stone')) return event;
  if (stage >= 6 && event === 'defendPond') {
    if (state === 'light') return 'lit';
    if (state === 'stone') return 'engraved';
  }
  return state;
}

export function getQuestView(state: QuestState, stage: number, captured: boolean): string {
  if (stage < 3) return '';
  switch (state) {
    case 'idle':
      return '找格伦听渡口旧事';
    case 'shore':
      return '调查镇北月影池塘南岸';
    case 'hunt':
      return '消灭池南的史莱姆';
    case 'forge':
      return '镇东北熔炉 · 灯或碑';
    case 'light':
    case 'stone':
      if (stage < 6) return '先随主线唤醒墨锚';
      return captured ? '守住池岸下一波夜潮' : '落墨月影池塘岸';
    case 'lit':
      return '渡灯长明 · 旅人靴';
    case 'engraved':
      return '小芦留名 · 星辉护符';
  }
}
