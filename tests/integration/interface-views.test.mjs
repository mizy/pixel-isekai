import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const ui = await load('ui');
const keys = (...held) => ({ pressed: key => held.includes(key) });
const tap = (x, y, ...held) => ({ ...keys(...held), click: Object.freeze({ x, y }) });
const focus = Object.freeze({ tab: 2, index: 0, skills: 9, hasScroll: false });
const pause = Object.freeze({ sel: 0, confirm: null });

function canvas() {
  const text = [];
  const boxes = [];
  const translations = [];
  const ctx = {
    globalAlpha: 1,
    drawImage() {}, strokeText() {}, strokeRect() {}, save() {}, restore() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, rotate() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: value => ({ width: value.length * 10 }),
    fillText: (value, x, y) => text.push([value, x, y]),
    fillRect: (...args) => boxes.push(args),
    translate: (...args) => translations.push(args),
  };
  return { ctx, text, boxes, translations, labels: () => text.map(([value]) => value) };
}

test('对话推进键优先且不额外取点击，Esc 补全，空闲等待', () => {
  for (const key of ['enter', 'e', 'space']) {
    assert.equal(ui.dialogueIntent(keys(key, 'escape').pressed, () => assert.fail()), 'next');
  }
  assert.equal(ui.dialogueIntent(keys('escape').pressed, () => true), 'next');
  assert.equal(ui.dialogueIntent(keys('escape').pressed, () => false), 'complete');
  assert.equal(ui.dialogueIntent(keys().pressed, () => false), 'wait');
});

test('对话缺行不绘制，逐字显示并区分触屏提示和默认键位', () => {
  const desktop = canvas();
  ui.drawDialogue(desktop.ctx, {}, { lines: [], index: 0 }, 0);
  assert.deepEqual(desktop.boxes, []);
  const line = Object.freeze({ speaker: '旅人', portrait: 99, text: '一二三四' });
  const state = Object.freeze({ lines: [line], index: 0, charT: 2 / 36 });
  const assets = { panel: {}, portraits: {}, portraitsHd: {} };
  ui.drawDialogue(desktop.ctx, assets, state, 0);
  assert.ok(desktop.labels().includes('一二'));
  assert.ok(!desktop.labels().includes('▼'));
  assert.equal(desktop.labels().at(-1), 'E / 空格 继续 · Esc 补全本句');
  const phone = canvas();
  ui.drawDialogue(phone.ctx, assets, { ...state, charT: 1 }, 0, true);
  assert.deepEqual(phone.labels().slice(-3), ['一二三四', '▼', '点击屏幕继续']);
});

test('暂停与确认焦点隔离，取消仅退一层，返回标题默认选取消', () => {
  const open = ui.pauseIntent(pause, tap(130, 175));
  assert.deepEqual(open, { sel: 3, confirm: 0, action: null, moves: 1 });
  assert.equal(ui.pauseIntent(open, keys('enter')).confirm, null);
  const yes = ui.pauseIntent(open, keys('arrowright', 'enter'));
  assert.equal(yes.confirm, 1);
  assert.equal(yes.action, null);
  assert.equal(ui.pauseIntent(yes, keys('space')).action, 'title');
  assert.equal(ui.pauseIntent(open, tap(119, 156)).action, 'title');
  assert.deepEqual(ui.pauseIntent(yes, tap(119, 156, 'escape')), {
    sel: 3, confirm: null, action: null, moves: 1,
  });
  assert.equal(ui.pauseIntent(pause, keys('escape')).action, 'resume');
  assert.equal(ui.pauseIntent(pause, keys('w')).sel, 3);
  assert.equal(ui.pauseIntent(pause, keys('s', 'enter')).action, 'help');
  assert.equal(ui.pauseIntent(pause, tap(350, 145)).action, 'audio');
  assert.equal(ui.pauseIntent(pause, tap(350, 170)).action, null);
  assert.equal(ui.pauseChoiceAt(351, 85, false), null);
  assert.equal(ui.pauseChoiceAt(119, 152, true), null);
});

test('商店行右边界包含、下边界排除，面板外和退出键优先关闭', () => {
  for (const [i, item] of ['potion', 'gel', 'ear', 'herb'].entries()) {
    const y = 88 + i * 27;
    assert.equal(ui.shopIntent(keys(String(i + 1))), item);
    assert.equal(ui.shopIntent(tap(84, y)), item);
    assert.equal(ui.shopIntent(tap(396, y + 24)), item);
    assert.equal(ui.shopIntent(tap(396, y + 25)), null);
    assert.equal(ui.shopIntent(tap(397, y)), null);
  }
  assert.equal(ui.shopIntent(tap(70, 38)), null);
  assert.equal(ui.shopIntent(tap(410, 234)), null);
  assert.equal(ui.shopIntent(tap(411, 234, '1')), 'close');
  assert.equal(ui.shopIntent(tap(84, 88, 'e')), 'close');
  assert.equal(ui.shopIntent(keys('5')), null);
});

test('商店显示交易拒绝原因，触屏省略键号，默认桌面提示保持独立', () => {
  const view = Object.freeze({ npcName: '客商', line: '', coin: 0, potion: 1, gel: 2, ear: 3, herb: 4, msg: '' });
  const draw = overrides => {
    const c = canvas();
    ui.drawShopPanel(c.ctx, { icons: {}, panel: {} }, { ...view, ...overrides }, 0);
    return c.labels();
  };
  const phone = draw({ touch: true });
  assert.equal(phone.at(-1), '点商品行交易 · 点击面板外离开');
  assert.ok(!phone.includes('[1]'));
  assert.equal(draw({ msg: '铜币不足' }).at(-1), '铜币不足');
  assert.ok(draw({}).includes('[1]'));
  assert.equal(draw({}).at(-1), '按 1 买药水 · 2/3/4 出售素材 · E / Esc 离开');
});

test('熔炉预览、确认、取消互斥，空配方不确认，触摸右下边缘排除', () => {
  const choose = input => ui.forgeIntent(0, 7, input);
  assert.equal(choose(keys('w')), 6);
  assert.equal(ui.forgeIntent(6, 7, keys('s')), 0);
  assert.equal(choose(tap(34, 72, 'enter')), 1);
  assert.equal(choose(tap(180, 72)), null);
  assert.equal(choose(tap(437, 237)), 'confirm');
  assert.equal(choose(tap(438, 237)), null);
  assert.equal(choose(tap(437, 238)), null);
  assert.equal(choose(tap(382, 12, 'enter')), 'close');
  assert.equal(choose(keys('escape', '1')), 'close');
  assert.equal(ui.forgeIntent(0, 0, keys('enter')), null);
  assert.equal(ui.forgeIntent(0, 9, keys('w')), 8);
  assert.equal(ui.forgeIntent(8, 9, keys('s')), 0);
  assert.equal(ui.forgeIntent(0, 9, keys('9')), 8);
  assert.equal(ui.forgeIntent(0, 9, tap(34, 44 + 8 * 21)), 8);
});

test('熔炉按报价展示库存与缺省说明，不修改材料或代为裁决', () => {
  const facts = Object.freeze({
    labels: ['购买 · 剑'], sel: 0, tip: '', msg: '', error: '铜币不足', touch: false,
    cost: Object.freeze({ coin: 30 }), items: Object.freeze({ coin: 1 }), weapon: null,
  });
  const view = ui.forgePreview({ ...facts, preview: { next: { name: '剑', atkBonus: 1, speed: 2, crit: 0.17 } } });
  assert.deepEqual(view.details, ['无武器', '→ 剑  攻+1  速×2  暴17%']);
  assert.equal(view.rows[0].need, 30);
  assert.equal(view.rows[0].have, 1);
  assert.equal(view.error, '铜币不足');
  assert.match(view.footer, /购买后自动装备.*预览不扣铜币/);
  assert.match(ui.forgePreview({ ...facts, preview: { goal: '', reward: '旅人靴' } }).footer, /接到清剿后，找格伦/);
  assert.equal(ui.forgePreview({ ...facts, preview: { potions: 3 } }).details[1], '药水库存 3 → 4');
});

test('渡口两种配方预览明确延迟奖励，失败提示不会遮掉不可逆警告', () => {
  const labels = ['引路灯', '刻名碑'];
  const items = Object.freeze({ gel: 6, herb: 0, ear: 2 });
  const fact = Object.freeze({
    labels, sel: 0, tip: '照亮渡口', msg: '材料不足', error: '缺 月光草1',
    touch: false, cost: Object.freeze({ gel: 2, herb: 1 }), items, weapon: null,
    preview: Object.freeze({ goal: '镇东北熔炉 · 灯或碑', reward: '旅人靴 · 移速 +10% / 药水 ×3' }),
  });
  const light = ui.forgePreview(fact);
  assert.deepEqual(light.rows.map(({ have, need }) => [have, need]), [[6, 2], [0, 1]]);
  assert.equal(light.footer, '镇东北熔炉 · 灯或碑 · 预览不消耗材料');
  const draw = view => {
    const c = canvas();
    ui.drawForge(c.ctx, { panel: {} }, view);
    return c.labels();
  };
  const warning = '在池岸安放后领取 · 名钉唯一，不可改铸';
  const missingText = draw(light);
  assert.ok(missingText.includes(fact.preview.reward));
  assert.ok(missingText.includes(warning));
  assert.ok(missingText.includes('暂不可用'));
  assert.ok(missingText.includes(fact.error));
  assert.ok(!missingText.some(text=>text.startsWith('确认 ·')));
  assert.ok(missingText.includes(fact.msg));
  assert.ok(!missingText.includes('确认 · 引路灯'));

  const stone = ui.forgePreview({
    ...fact, sel: 1, tip: '保留名字', cost: { gel: 1, ear: 2 }, error: '', touch: true,
    preview: { goal: fact.preview.goal, reward: '星辉护符 · 回魔 +0.4/秒 / 墨 ×8' },
  });
  const enoughText = draw(stone);
  assert.deepEqual(stone.rows.map(({ have, need }) => [have, need]), [[6, 1], [2, 2]]);
  assert.ok(enoughText.includes('星辉护符 · 回魔 +0.4/秒 / 墨 ×8'));
  assert.ok(enoughText.includes(warning));
  assert.ok(enoughText.includes('确认 · 刻名碑'));
  assert.ok(!enoughText.includes(fact.preview.reward));
  assert.deepEqual(items, { gel: 6, herb: 0, ear: 2 });

  const brew = ui.forgePreview({ ...fact, labels: ['炼制'], msg: '', preview: { potions: 0 } });
  const normalText = draw(brew);
  assert.ok(normalText.includes('药水库存 0 → 1'));
  assert.ok(normalText.includes('确认后才消耗材料'));
  assert.ok(!normalText.some(text => /锻造|自动装备/.test(text)));
  assert.ok(!normalText.includes(warning));
});

test('装备行与换目标分界、空隙、焦点循环和同帧切换', () => {
  const panel = { choices: [{owned:true},{owned:false}], equips: [] };
  const actions = input => ui.inventoryIntents({...focus,panel}, input);
  const [x,y,w,h]=ui.INV_UI.option(0),[next]=ui.INV_UI.option(1);
  assert.deepEqual(actions(tap(x+w-1,y,'enter')), [{kind:'choose',option:0}]);
  assert.deepEqual(actions(tap(x+w,y,'enter')), []);
  assert.deepEqual(actions(tap(next,y)), [{kind:'choose',option:1}]);
  assert.deepEqual(actions(tap(next,y+h)), []);
  assert.deepEqual(actions(tap(next,y-1)), []);
  assert.deepEqual(actions(tap(58,50)), [{kind:'focus',index:1,sound:true}]);
  assert.deepEqual(actions(tap(255,214)), [{kind:'weapon'}]);
  assert.deepEqual(actions(tap(462,214)), []);
  assert.deepEqual(actions(keys('w', 'space')), [
    { kind: 'focus', index: 4, sound: false }, { kind: 'outfit' },
  ]);
  assert.deepEqual(actions(keys('d', 'enter')), [{ kind: 'alternate' }, { kind: 'weapon' }]);
  assert.deepEqual(actions(keys()), []);
  assert.deepEqual(actions(keys('escape', 'enter')), [{ kind: 'close' }]);
});

test('行囊点击独占本帧，技能数字键装槽，卷轴受库存和当前页限制', () => {
  const bag = Object.freeze({ ...focus, tab: 0, hasScroll: true, panel:{grid:[{action:"read"}]} });
  const skills = Object.freeze({ ...focus, tab: 1, panel:{skills:[{kind:"active"}]} });
  assert.deepEqual(ui.inventoryIntents(bag, tap(432, 242)), [{ kind: 'read' }]);
  assert.deepEqual(ui.inventoryIntents({ ...bag, hasScroll: false,panel:{grid:[]} }, tap(432, 242)), []);
  assert.deepEqual(ui.inventoryIntents(bag, tap(462, 242, 'r')), []);
  assert.deepEqual(ui.inventoryIntents(bag, keys('r')), [{ kind: 'read' }]);
  assert.deepEqual(ui.inventoryIntents(skills, keys('r')), []);
  assert.deepEqual(ui.inventoryIntents(bag, tap(405, 7)), [{ kind: 'close' }]);
  assert.deepEqual(ui.inventoryIntents(bag, tap(5, 4)), [{ kind: 'close' }]);
  assert.deepEqual(ui.inventoryIntents(bag, tap(145, 28)), [{ kind: 'tab', tab: 2, index: 0 }]);
  assert.deepEqual(ui.inventoryIntents(skills, keys('3', 'w', 'enter')), [
    { kind: 'slot', slot: 2 }, { kind: 'focus', index: 8, sound: true }, { kind: 'upgrade' },
  ]);
  assert.deepEqual(ui.inventoryIntents(skills, tap(395, 164)), [{ kind: 'slot', slot: 2 }]);
  assert.deepEqual(ui.inventoryIntents(skills, tap(432, 218)), [{ kind: 'upgrade' }]);
  assert.deepEqual(ui.inventoryIntents(skills, tap(432, 256)), []);
});

test('任务缺目标、近中心隐藏、横竖屏安全区和距离文本', () => {
  assert.equal(ui.questGuideView(null), null);
  const target = Object.freeze({ sx: 500, sy: -100, angle: 0, distTiles: 8, label: '铁匠·格伦', onScreen: false });
  const guide = ui.questGuideView(target);
  assert.equal(guide.color, '#ffd45a');
  const desktop = canvas();
  const phone = canvas();
  ui.drawQuestGuide(desktop.ctx, guide, 0);
  ui.drawQuestGuide(phone.ctx, guide, 0, 270, 480);
  assert.deepEqual(desktop.translations, [[326, 114]]);
  assert.deepEqual(phone.translations, [[252, 106]]);
  assert.deepEqual(desktop.labels(), ['铁匠·格伦 · 8 格']);
  assert.deepEqual(phone.labels(), ['铁匠·格伦 · 8 格']);
  const [dx, dy, dw] = desktop.boxes[0];
  const [px, py, pw] = phone.boxes[0];
  assert.ok(dx >= 6 && dx + dw <= 338 && dy >= 127);
  assert.ok(px >= 6 && px + pw <= 264 && py >= 119);
  const southern = canvas();
  ui.drawQuestGuide(southern.ctx, { ...guide, sx: 800, sy: 900, angle: Math.PI / 2 }, 0);
  const [sx, sy, sw, sh] = southern.boxes[0];
  assert.ok(sx >= 6 && sx + sw <= 338 && sy + sh <= 174);
  const next = canvas();
  ui.drawQuestGuide(next.ctx, { ...guide, label: '杂货商·莉莉', sx: -120, angle: Math.PI }, 0);
  assert.deepEqual(next.labels(), ['杂货商·莉莉 · 8 格']);
  assert.deepEqual(next.translations, [[18, 124]]);
  assert.ok(!next.labels().some(label => label.includes('格伦')));
  const screen = canvas();
  ui.drawQuestGuide(screen.ctx, { ...guide, label: '学徒·露娜', sx: 338, sy: 150, onScreen: true }, 0);
  assert.deepEqual(screen.labels(), ['学徒·露娜 · 8 格']);
  assert.ok(screen.text[0][1] + screen.text[0][0].length * 5 <= 338);
  const center = canvas();
  ui.drawQuestGuide(center.ctx, { ...guide, sx: 265, sy: 135, onScreen: true }, 0);
  assert.deepEqual(center.boxes, []);
  ui.drawQuestGuide(center.ctx, { ...guide, sx: 266, sy: 135, onScreen: true }, 0);
  assert.deepEqual(center.boxes[0], [260, 85, 12, 6]);
});

test('装备触控按钮与换目标命中区共用位置，消息只覆盖所属面板', () => {
  const view = Object.freeze({
    tab: 2, choices:[{name:'铁剑',icon:4,owned:false,price:24,desc:'重刃',damage:7,crit:0.1,speed:1}], skillPoints: 0, skillSel: 0, stats: [], skillMsg: null,
    equips: [{ slot: '武器', equipped: true, name: '学徒短剑', icon: 4, desc: '' }],
  });
  const phone = canvas();
  ui.drawInventoryPanel(phone.ctx, { panel: {}, icons: {} }, { ...view, touch: true, skillMsg: '铜币不足' }, 0);
  assert.equal(phone.labels().at(-1), '铜币不足');
  assert.ok(phone.labels().includes('×'));
  assert.ok(!phone.labels().some(label => label.includes('关闭') || /^攻击 [0-9]/.test(label)));
  assert.ok(phone.labels().includes('攻击') && phone.labels().some(label => label.startsWith('防御 ')));
  const [x,y,w,h]=ui.INV_UI.option(0);
  // Both intersecting bars of the chamfered outline must match the interactive bounds.
  for(const edge of [[x+2,y,w-4,h],[x,y+2,w,h-4]]){
    assert.ok(phone.boxes.some(box=>edge.every((v,i)=>box[i]===v)));
    assert.equal(ui.inventoryIntents({...focus,panel:view},tap(edge[0],edge[1])).at(-1).kind,'choose');
  }
  const desktop = canvas();
  ui.drawInventoryPanel(desktop.ctx, { panel: {}, icons: {} }, view, 0);
  assert.ok(!desktop.labels().includes('× 关闭'));
  assert.ok(desktop.labels().includes('D 换目标 · W/S 选栏 · Enter 确认'));
});

test('切换武器只显示对应格数，独立首领格不占普通格也不把基础款算入', () => {
  const base={name:'短剑',icon:4,owned:true,desc:'连段',damage:7,crit:0.1,speed:1};
  const item=serial=>({...base,serial});
  const current={...item(14),name:'破空拳套',id:'boxing_gloves',hunt:{attack:1,haste:3,critical:5,finisher:0},
    honor:{rank:0,source:'首领',hint:'+2 后 · 第三击击败精英或首领'}};
  const choices=[item(1),item(7),item(8),item(20),base];
  const render=(index,list=choices)=>{
    const screen=canvas();
    const view={tab:2,skillSel:index<0?5:0,choices:list,choice:index,current,touch:true,skillPoints:0,
      equips:[{slot:'武器',equipped:true,name:'破空拳套',icon:4,desc:''}]};
    ui.drawInventoryPanel(screen.ctx,{panel:{},icons:{}},view,0);
    return screen.labels();
  };
  assert.ok(render(-1).includes('猎装 1/6 · 首领位 1/1'));
  assert.ok(render(-1).some(s=>s.startsWith('首领掉落 · 强化+0')));
  assert.ok(render(0).includes('长枪 1/6'));
  assert.ok(render(1).includes('长枪 1/6 · 狼牙专位'));
  assert.ok(render(2).includes('再铸 1/6'));
  assert.ok(render(3).includes('猎装 1/6 · 首领位 1/1'));
  assert.ok(!render(3).some(s=>s.startsWith('长枪 ')));
  assert.ok(!render(4).some(s=>s.includes('/6')));
  assert.ok(render(-1,[15,16,17,18,19].map(item)).includes('猎装 6/6 · 首领位 0/1'));
});

test('装备页按当前报价显示余额、缺口、购后结余，持有及切页不残留购买状态', () => {
  const render = (patch) => {
    const screen = canvas();
    const view = { tab: 2, choices:[{name:'铁剑',icon:4,owned:false,price:24,desc:'重刃',damage:7,crit:0.1,speed:1}], skillPoints: 0, skillSel: 0, stats: [], skillMsg: null, items: [], readHint: null,
      equips: [{ slot: '武器', equipped: true, name: '学徒短剑', icon: 4, desc: '' }], ...patch };
    ui.drawInventoryPanel(screen.ctx, { panel: {}, icons: {} }, view, 0);
    return screen.labels();
  };
  const short = render({ weaponBudget: { coin: 20, purchase: { error: '缺 铜币4', remainingCoins: null } } });
  assert.ok(short.includes('20') && short.includes('缺 铜币4'));
  assert.ok(!short.some(label => label.includes('可购')));
  const enough = render({ touch: true, weaponBudget: { coin: 24, purchase: { error: '', remainingCoins: 0 } } });
  assert.ok(enough.includes('24') && enough.includes('可购 · 余0金') && enough.includes('×'));
  assert.ok(!enough.includes('缺 铜币4'));
  const held = render({ choices:[], weaponBudget: { coin: 0, purchase: null } });
  assert.ok(held.includes('0') && !held.includes('缺 铜币4') && !held.includes('可购 · 余0金'));
  const tab0 = render({ tab: 0, weaponBudget: { coin: 24, purchase: { error: '', remainingCoins: 0 } } });
  assert.ok(tab0.includes('共 0 项') && tab0.includes('24') && !tab0.includes('可购 · 余0金'));
});

test('暂停保存失败显示重试，再画另一视图时无确认层或触屏提示残留', () => {
  const view = Object.freeze({ ...pause, clockLabel: '12:00', regionName: '城镇', audioOn: false, saveFailed: false });
  const phone = canvas();
  ui.drawPauseMenu(phone.ctx, { panel: {} }, { ...view, confirm: 0, saveFailed: true, touch: true }, 0);
  assert.ok(phone.labels().includes('重试保存并返回'));
  assert.ok(phone.labels().includes('点按选项 · 继续冒险返回游戏'));
  const desktop = canvas();
  ui.drawPauseMenu(desktop.ctx, { panel: {} }, view, 0);
  assert.ok(!desktop.labels().includes('取消'));
  assert.ok(desktop.labels().includes('音效：关'));
  assert.equal(desktop.labels().at(-1), 'W / S 选择 · Enter 确认 · Esc 继续');
});

test('历史书快捷键和触控共用入口，阅读时不穿透暂停菜单',()=>{
 const open=ui.pauseIntent(pause,tap(240,217));
 assert.equal(open.action,'history');
 assert.deepEqual(open,ui.pauseIntent(pause,keys('h')));
 assert.equal(open.sel,0);
 const reading={...pause,book:{page:0,pages:2,lines:[]}};
 assert.equal(ui.pauseIntent(reading,tap(240,96)).action,null);
 assert.equal(ui.pauseIntent(reading,tap(240,226)).action,'closeBook');
 assert.equal(ui.pauseIntent(reading,tap(360,226)).action,'next');
 assert.equal(ui.pauseIntent(reading,keys('arrowleft')).action,'previous');
 assert.equal(ui.pauseIntent(reading,tap(360,226,'escape')).action,'closeBook');
});
