import type { PanelInput } from '../components/input';
import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

export const PAUSE_UI = Object.freeze({ px: 108, py: 6, pw: 264, ph: 258, rows: 85, bagX: 130, mapX: 244, quickY: 40, quickW: 106, quickH: 38 } as const);
export const HELP_UI = Object.freeze({ px: 36, py: 12, pw: 408, ph: 246 } as const);

export interface PauseView {
  book?:Readonly<{page:number;pages:number;lines:readonly Readonly<{date:string;text:string}>[]}>;
  sel: number;
  mapVisible?: boolean;
  saveFailed: boolean;
  clockLabel: string;
  regionName: string;
  audioOn: boolean;
  /** null = 正常暂停菜单；0 = 取消，1 = 确认返回标题 */
  confirm: number | null;
  /** 触屏模式：底部提示改为摇杆/按键文案 */
  touch?: boolean;
}

// ---------- 暂停菜单 ----------
export function pauseChoiceAt(x: number, y: number, confirm: boolean): number | null {
  const left = confirm ? W / 2 - 121 : PAUSE_UI.px + 22;
  const dy = y - (confirm ? H / 2 - 7 : PAUSE_UI.rows);
  const step = confirm ? 28 : 30;
  if (x < left || x > W - left || dy < 0 || dy % step >= (confirm ? 24 : 25)) return null;
  const row = Math.floor(dy / step);
  return row < (confirm ? 2 : 5) ? row : null;
}

export function drawPauseMenu(ctx: CanvasRenderingContext2D, a: Assets, view: PauseView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.74)';
  ctx.fillRect(0, 0, W, H);
  if(view.book)return drawBook(ctx,a,view.book);
  const { px, py, pw, ph } = PAUSE_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '菜单 · 已暂停', 130, py + 10, 13, COLOR.gold, 'left', 800);
  drawText(ctx, view.regionName + ' · ' + view.clockLabel, 350, py + 13, 10, COLOR.textDim, 'right', 600);
  const { quickY, quickW, quickH } = PAUSE_UI;
  function quick(x: number, text: string, hint: string, accent: string) {
    drawInnerBox(ctx, x, quickY, quickW, quickH, 0.72);
    ctx.lineWidth = 1;
    ctx.strokeStyle = accent;
    ctx.strokeRect(x + .5, quickY + .5, quickW - 1, quickH - 1);
    drawText(ctx, text, x + quickW/2, quickY + 5, 13, accent, 'center', 800);
    drawText(ctx, hint, x + quickW/2, quickY + 22, 10, COLOR.text, 'center', 600);
  }
  quick(PAUSE_UI.bagX, view.touch ? '行囊' : '行囊  B', '装备 · 技能 · 角色', COLOR.gold);
  quick(PAUSE_UI.mapX, view.touch ? '小地图' : '小地图  M', view.mapVisible ? '已开启 · 可关闭' : '已关闭 · 可开启', COLOR.cyan);
  const options = ['继续冒险', '操作说明', `音效：${view.audioOn ? '开' : '关'}`, '返回标题',view.touch?'世界历史书':'世界历史书  H'];
  for (let i = 0; i < options.length; i++) {
    const oy = PAUSE_UI.rows + i * 30;
    const sel = view.sel === i;
    drawInnerBox(ctx, px + 22, oy, pw - 44, 25, sel ? 0.88 : 0.42);
    if (sel) {
      ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 22.5, oy + 0.5, pw - 45, 24);
      drawText(ctx, '▶', px + 30, oy + 7, 10, COLOR.gold, 'left', 700);
    }
    drawText(ctx, options[i]!, W / 2, oy + 6, 12, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
  }
  drawText(
    ctx,
    view.touch ? '点按选项 · 继续冒险返回游戏' : 'W / S 选择 · Enter 确认 · Esc 继续',
    W / 2,
    py + ph - 19,
    10,
    COLOR.textDim,
    'center',
    500,
  );

  // 返回标题二次确认
  if (view.confirm !== null) {
    ctx.fillStyle = 'rgba(5,7,18,0.78)';
    ctx.fillRect(0, 0, W, H);
    const cw = 290;
    const ch = 126;
    const cx0 = W / 2 - cw / 2;
    const cy0 = H / 2 - ch / 2;
    drawPanel(ctx, a.panel, cx0, cy0, cw, ch);
    drawText(ctx, view.saveFailed ? '进度尚未保存' : '返回标题？', W / 2, cy0 + 9, 15, COLOR.gold, 'center', 800);
    drawText(
      ctx,
      view.saveFailed ? '当前进度仍保留。请腾出存储空间后重试。' : '保存成功后返回标题，可从「继续游戏」接着玩。',
      W / 2,
      cy0 + 32,
      10,
      '#eeeaf8',
      'center',
      500,
    );
    const cops = ['取消', view.saveFailed ? '重试保存并返回' : '保存并返回'];
    for (let i = 0; i < 2; i++) {
      const oy = cy0 + 56 + i * 28;
      const sel = view.confirm === i;
      drawInnerBox(ctx, cx0 + 24, oy, cw - 48, 24, sel ? 0.88 : 0.4);
      if (sel) {
        ctx.strokeStyle = COLOR.gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx0 + 24.5, oy + 0.5, cw - 49, 23);
        drawText(ctx, '▶', cx0 + 32, oy + 7, 10, COLOR.gold, 'left', 700);
      }
      drawText(ctx, cops[i]!, W / 2, oy + 5, 11, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
    }
  }
}

export function drawHelpOverlay(ctx: CanvasRenderingContext2D, a: Assets, touch = false): void {
  ctx.fillStyle = 'rgba(5,7,18,0.86)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph } = HELP_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '操作说明', W / 2, py + 8, 16, COLOR.gold, 'center', 800);
  const rows: [string, string][] = touch
    ? [
        ['左下摇杆', '推摇杆跑步，松开停止。自动锁定最近魔物（金色准星）'],
        ['右下主键', '轻点连击，长按松手重击，靠近可交互目标时变为「交互」'],
        ['技能 / 画笔', '右侧圆键施放技能，画笔单独施放像素改写'],
        ['交互 / 药水', '交谈、调查、采集、落墨、推进对话 / 回复药水 +40'],
        ['菜单', '暂停冒险，进入行囊、切换小地图或调整音效'],
        ['自动锁定', '技能与普攻自动对准锁定目标；离远或目标死亡自动取消'],
        ['技能页', '点技能行选择 · 点槽位装备 · 点加点按钮（技能点升级）'],
        ['装备页', '切换武器 · 比较与穿戴衣裤'],
        ['触屏布局', '横竖屏自适应，竖屏操作区位于画面下方'],
        ['点击画布', '菜单、存档槽位、对话、交易、锚点均可点击'],
      ]
    : [
        ['WASD / 方向键', '在晨星镇、野外与地牢内部移动'],
        ['Shift', '按住加速跑，松开跑步。普攻和技能优先对准最近目标（金色准星）'],
        ['J', '三段连击（连段窗口 + 输入缓冲；第 3 段重击击退）'],
        ['K / L / U', '三个技能槽，F 键随时使用画笔（像素改写）'],
        ['E / 空格', '交谈、调查、采集、落墨、进地牢、推进对话'],
        ['H', '饮用回复药水（+40 生命）'],
        ['B / Tab', '行囊：Q/E 切页 · W/S 选行 · Enter 加点/切换 · 1/2/3 装技能槽'],
        ['R', '行囊背包页：阅读旧卷轴（第 0 笔的线索）'],
        ['1 2 3 4', '行商交易：买药水 / 卖凝胶 / 卖耳朵 / 卖月光草'],
        ['Esc / P', '打开菜单并暂停 · M 切换小地图 · B 打开行囊'],
      ];
  rows.forEach(([k, v], i) => {
    const y = py + 33 + i * 16;
    drawText(ctx, k, px + 14, y, 10, COLOR.cyan, 'left', 700);
    drawText(ctx, v, px + 124, y, 10, COLOR.text, 'left', 500);
  });
  drawText(
    ctx,
    touch ? '轻点任意处返回暂停 · 技能键跟随行囊中的槽位' : '按 Esc / Enter / 点击 返回 · 标题、存档与锚点面板均支持鼠标点击',
    W / 2,
    py + ph - 17,
    10,
    COLOR.textDim,
    'center',
    500,
  );
}

export type PauseResult = Readonly<{
  sel: number;
  confirm: 0 | 1 | null;
  action: 'history'|'previous'|'next'|'closeBook'|'bag' | 'map' | 'resume' | 'help' | 'audio' | 'title' | null;
  /** 激活命令之前的菜单音次数，包括方向键移动、开启和取消确认。 */
  moves: number;
}>;

export function pauseIntent(
  view: Readonly<Pick<PauseView, 'sel' | 'confirm' | 'book'>>,
  { click, pressed }: PanelInput,
): PauseResult {
  if(view.book){
    const hit=click&&click.y>=bookY&&click.y<bookY+36?
      bookButtons.find(b=>click.x>=b.x&&click.x<b.x+108)?.action:undefined;
    const action=pressed('escape')||pressed('p')||pressed('h')?'closeBook':
      pressed('arrowleft')||pressed('a')?'previous':pressed('arrowright')||pressed('d')?'next':hit??null;
    return {sel:view.sel,confirm:null,action,moves:action?1:0};
  }
  const confirming = view.confirm !== null;
  const choice = click ? pauseChoiceAt(click.x, click.y, confirming) : null;
  const cancel = pressed('escape') || pressed('p');
  const accept = () => choice !== null || pressed('enter') || pressed('space');
  const up = () => pressed('w') || pressed('arrowup');
  const down = () => pressed('s') || pressed('arrowdown');
  let sel = view.sel;
  if (confirming) {
    const confirm = (choice ?? view.confirm) === 1 ? 1 : 0;
    if (cancel) return { sel, confirm: null, action: null, moves: 1 };
    if (up() || down() || pressed('a') || pressed('arrowleft') || pressed('d') || pressed('arrowright'))
      return { sel, confirm: confirm === 0 ? 1 : 0, action: null, moves: 1 };
    if (!accept()) return { sel, confirm, action: null, moves: 0 };
    return confirm === 1
      ? { sel, confirm, action: 'title', moves: 0 }
      : { sel, confirm: null, action: null, moves: 1 };
  }
  if (!cancel) {
    if(choice===4||pressed('h'))return {sel,confirm:null,action:'history',moves:0};
    const hit = (x: number) => click && click.x >= x && click.x < x + PAUSE_UI.quickW &&
      click.y >= PAUSE_UI.quickY && click.y < PAUSE_UI.quickY + PAUSE_UI.quickH;
    if (hit(PAUSE_UI.bagX) || pressed('b')) return { sel, confirm: null, action: 'bag', moves: 0 };
    if (hit(PAUSE_UI.mapX) || pressed('m')) return { sel, confirm: null, action: 'map', moves: 0 };
  }
  sel = choice ?? sel;
  if (cancel) return { sel, confirm: null, action: 'resume', moves: 0 };
  let moves = 0;
  if (up()) {
    sel = (sel + 3) % 4;
    moves++;
  }
  if (down()) {
    sel = (sel + 1) % 4;
    moves++;
  }
  if (!accept()) return { sel, confirm: null, action: null, moves };
  const actions = ['resume', 'help', 'audio'] as const;
  const action = actions[sel];
  return action
    ? { sel, confirm: null, action, moves }
    : { sel, confirm: 0, action: null, moves: moves + 1 };
}

const bookY=208;
const bookButtons=[
  {x:52,label:'◀ 上一页',action:'previous'},
  {x:186,label:'返回菜单',action:'closeBook'},
  {x:320,label:'下一页 ▶',action:'next'},
] as const;

function drawBook(ctx:CanvasRenderingContext2D,a:Assets,book:NonNullable<PauseView['book']>){
  drawPanel(ctx,a.panel,20,10,440,250);
  drawText(ctx,'世界历史书',42,24,15,COLOR.gold,'left',800);
  drawText(ctx,'晨星镇 · 山麓街',240,27,12,COLOR.cyan,'center',700);
  drawText(ctx,(book.page+1)+' / '+book.pages,436,27,12,COLOR.textDim,'right',600);
  drawInnerBox(ctx,36,50,408,149,.65);
  if(!book.lines.length)drawText(ctx,'街上还没有留下见闻',240,116,13,COLOR.textDim,'center',600);
  book.lines.forEach(({date,text},i)=>{
    const y=58+i*24;
    drawText(ctx,date,46,y,10,COLOR.gold,'left',600);
    drawText(ctx,text,142,y,12,'#fff6d8','left',600);
  });
  for(const b of bookButtons){
    const dim=b.action==='previous'?book.page===0:b.action==='next'&&book.page+1===book.pages;
    drawInnerBox(ctx,b.x,bookY,108,36,dim?.3:.85);
    drawText(ctx,b.label,b.x+54,bookY+10,13,dim?COLOR.textDim:COLOR.gold,'center',700);
  }
}
