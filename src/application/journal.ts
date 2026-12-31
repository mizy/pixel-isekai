import type { Game } from './sessions/game';

export function updateJournal(current: Game, zone: HTMLElement, journal: HTMLElement, actions: HTMLElement): void {
  // 城镇与地牢由画布绘制对白，只有竖屏序章交给手机界面。
  if(current.mode==='prologue'&&current.prologue?.arrival){
    zone.textContent='晨星镇';
    journal.hidden=true;
    if(actions.childElementCount)actions.replaceChildren();
    return;
  }
  const speech = current.mode === 'prologue' ? current.prologue?.dialogueReadout : null;
  let heading = '';
  let detail = '';
  let location = '像素尽头';
  if (current.mode === 'play' || current.mode === 'dialogue') {
    location = current.inDungeon ? '腐朽地牢' : current.regionName();
  } else if (current.mode === 'prologue') {
    location = '第一幕 · 没画完的稿';
    if (current.prologue?.phase === 'recap') heading = '点击继续，前往晨星镇';
    else if (current.prologue?.phase === 'explore' && current.prologue.introT <= 0)
      heading = current.prologue.selectedLabel;
  } else if (current.mode === 'slots') {
    heading = current.slotMode === 'new' ? '选择新游戏的存档位置' : '选择要管理的存档';
    detail = current.slotMsg || '选择槽位后点确认，已有存档会再次询问。';
  }
  if (speech) {
    heading = speech.speaker;
    detail = speech.visibleText;
  }
  if (current.mode === 'prologue' && current.prologue) {
    const advance = actions.lastElementChild;
    const label = speech ? (speech.complete ? '继续' : '补全本句') : current.prologue.phase === 'recap' ? '继续' : '互动';
    if (advance && advance.textContent !== label) advance.textContent = label;
  }
  if (zone.textContent !== location) zone.textContent = location;
  journal.hidden = !heading;
  journal.classList.toggle(
    'focus-label',
    current.mode === 'prologue' && !speech && !!current.prologue && current.prologue.sel < 2,
  );
  if (journal.firstElementChild!.textContent !== heading) journal.firstElementChild!.textContent = heading;
  if (journal.lastElementChild!.textContent !== detail) journal.lastElementChild!.textContent = detail;
}
