# 玩家界面 · ui

[模块索引](README.md) · [目标目录](../../../src/ui/) · [架构契约](../architecture.md)

公开入口为 `src/ui/index.ts`（目标协议）。允许直接依赖：data、animation、assets、economy。

| 契约 | 约束 |
| --- | --- |
| 输入 | 只读视图与交互事件 |
| 输出 | 玩家操作意图 |
| 独占状态 | 焦点、悬停、面板和滚动位置 |
| 副作用与清理 | 展示结果，禁止修改玩法状态 |
| 验收场景 | 暂停不穿透，拒绝购买时显示原因 |

## 内部目录

`components/`、`dialogue/`、`equipment/`、`hud/`、`inventory/`、`map/`、`quests/`、`settings/`、`shop/`。仅供本领域内部组织实现。

## 玩家视图派生

应用层通过 `ui/index.ts` 同步查询展示结果。调用方负责提供当前帧所需的只读字段与查询函数，不传入会话。UI 不保留查询函数，不更新玩法、计时器或存档。

- `playerHud(facts: PlayerHudFacts): HudData` 派生夜潮倒计时、据点摘要、技能栏和连段。应用提供任务领域的单一渡口目标世界位置；UI 用同一点绘制粉色小地图标记和可选支线方位/直线距离，不计算可通行路线，不覆盖金色主线箭头。内部 `map/playerMarkers.ts` 按绘制顺序生成标记。受袭墨锚进入左上包含、右下排除的相机视口时，跳过交互提示和指引查询。视野外仍显示夜潮告警。
- `playerPrompt(facts: PromptFacts)` 根据交互点、触屏状态和任务进度生成提示。应用负责选取交互点，只有可收复且尚未占领的墨锚需要查询守卫数。应用以尚未完成的终章事实授权裂隙提示「开始终章 · 第 0 笔」，其他阶段仍为调查，不由 UI 推断主线进度。通关统计的失败次数为夜潮未守，不等同于后日谈的丢失据点数。
- `playerInventory(facts: InventoryFacts): InventoryView` 派生物品、技能、装备和角色页。应用提供技能等级、解锁状态、冷却、当前与预览武器的真实基础伤害，以及与购买命令共用的只读交易报价。装备页展示余额、拒绝原因或购后余额，不自行算价格或扣款。`inventorySkillRow` 供原有单行查询与整页共用升级条件。

调用示例为 `const view = playerHud({ ...facts, cam, playing, currentPrompt, buildGuide })`。切换场景后由新场景提供查询，无订阅需要释放。公开入口行为测试见 `tests/integration/player-hud.test.mjs`。

## 面板绘制和操作意图

所有调用均经 `src/ui/index.ts`。画布使用现有逻辑坐标，触屏和桌面共用布局。应用选择当前模式，提供该面板的焦点快照和本帧输入。UI 计算下一焦点和操作意图，应用保存返回的焦点并执行命令。查询不保留会话引用或监听器，切换面板后用新快照调用即可。

- `dialogue/` 负责头像回退、逐字正文、继续提示和 `dialogueIntent(pressed, clicked)`。推进键短路点击查询，点击优先于 Esc 补全。应用提供按需取点击的函数并将结果交给对话领域推进，结束回调仍归应用执行。
- `shop/` 按同一商品表绘制和命中行。`shopIntent(input)` 返回商品标识、关闭或空操作。`forgeIntent(sel, count, input)` 返回配方下标、确认、关闭或空操作，下标 0 有效。`forgePreview(facts)` 展示已有报价、库存和属性对比，渡口配方明确选择代价、守夜后奖励及不可改铸提示。应用选取配方、取得报价并提交交易，UI 只显示拒绝原因。
- `inventory/` 的 `inventoryIntents(focus, input)` 返回按序执行的操作列表。点击独占本帧，键盘可同帧切页、移动和确认。`equipment/` 负责装备摘要、属性、行焦点和换目标热区。持有判定、购买、切换、加点与装槽结果由应用调用领域命令取得。
- `quests/` 负责紧凑标题、桌面追踪框和任务箭头。`questGuideView(guide)` 保留空目标，绘制时按横竖屏避开 HUD；边缘箭头与可见距离标记显示同一查询返回的目标名称和格数，不能另按任务阶段猜测身份。目标选择与世界坐标投影由应用查询任务领域。
- `settings/` 负责暂停、帮助与返回标题确认层。`pauseIntent(view, input)` 返回选择行、确认焦点、菜单反馈次数和操作。确认层默认选择取消，取消只退出该层。音效开关、恢复、进入帮助和返回标题由应用执行。

例如 `const item = shopIntent({ click, pressed })`。返回 `'gel'` 时应用调用 `transact({ kind: 'sell', item })`，返回 `null` 时不执行命令。行商和熔炉各自沿用原有边界判定。对应的触屏、键盘、绘制和多视图隔离测试见 `tests/integration/interface-views.test.mjs`。

## 地图与地牢通知

应用在 HUD 坐标下每帧调用一次 `drawHudNotices(ctx, assets, facts)`，传入当前可见的横幅、心声、toast、固定栏文字、角色脚点和屏幕信息。地牢提供 Boss 名称与阶段，血条和去重共用标题与招式文案。原有 `drawBanner`、`drawToasts` 仍可独立使用，同一帧不要叠加调用。心声随通知绘制，地图不再额外画世界坐标气泡。

`hudNotices(facts, measure)` 是只读查询，按字号与字重测宽，返回含矩形、分行、颜色和透明度的视图。例子为 `hudNotices({ scene: 'map', touch: false, banner, toasts, time }, measure)`。不保留队列或测宽函数，无需退订，切换场景直接换快照。

- 横屏为战斗保留中心 x ∈ [166, 338)、y ∈ [94, 180)，另避开实际角色脚点。通知优先排在顶部支线、夜潮或 Boss 栏下方，再用左侧状态栏下方。桌面无交互提示时可用技能右侧、按键条上方。触屏不借用底部，竖屏顶部通知止于屏高 40%，扣除 HUD 偏移。
- 按去空白后的全文去重，固定栏、横幅和心声优先于同文 toast。相同 toast 取最新有效项。现有 toast 缺少类别，按夜潮、Boss 和剧情文案识别优先级，同级新消息优先。有限空间优先完整折行，单条过长时按场景时间每 1.2 秒换页，放不下的低优先消息只在仍有效且有空位时显示。展示不延长原消息寿命。
- 行为与画布绘制测试见 `tests/integration/hud-notices.test.mjs`。浏览器复核首次踏足、重生心声、夜潮、Boss 转阶段及竖屏地图和地牢。

## 菜单焦点

每局调用一次 `createMenuFocus()`。标题、槽位、暂停、锻造、技能、结局与行囊分页共用此实例，`select('forge', 2)` 选择配方，`read('forge')` 只读当前光标。新局统一 reset。位置不合法时保留旧值。具体列表由各菜单检查动态范围，选择配方不会扣款或授权购买。确认和取消仍由当前场景消费。

画布标题的绘制与命中共用 `TITLE_UI.rowY(index, count)`，两行和三行菜单各自居中。槽位页先调用 `drawTitleBackdrop(ctx, assets, time)`，再按 `SLOTS_UI` 绘制卡片、操作区与确认框。HUD 与行囊均从技能定义取格号，`drawSkillBar` 末参为当前 MP，省略时不显示法力不足。仅绘制状态，快捷键和判定仍由原调用方负责。

大世界 HUD 接受 navigation 与 combatAlpha 只读值。停滞十二秒或按住 V 查看导航，触屏由原动作键反馈冷却。

paintCat(ctx,x,y,t) 复用于小满头像和场景，绘制后恢复上下文。浏览器通过只读 HUD 输出可读的状态摘要，退出时移除。

## 基础系统 v1.15.0

inventoryIntents 读取分类焦点和可见物品的 action，返回 potion、read、outfit、inspect、attribute、upgrade、cancel 或 toggleWeapon 等意图。playerInventory 只读取经验、属性、装备及 pending 预览快照。点击独占本帧，无资源写入。

键鼠主世界和地牢血蓝经验条共用药水余量展示，应用提供库存只读数量，0 瓶变灰；触屏保留药水按钮实时数量，不重复绘制。

渡口成品进入落墨/守夜阶段后，支线目标解析为正式池岸墨锚，而非寻找名钉的岸边对象。如主支线目标同坐标，地图合并为粉边金芯，支线提示与主线同一墨锚；不同坐标仍独立显示。

后日谈可选巡守在右侧跟踪栏显示真实占点进度与目标方向，在小地图以绿色被动标记显示最近未占锚或米拉，不占用主线金色箭头；已领取后恢复一般自由活动信息。

垂钓 `drawFishing` 读取具名钓点、是否首次、计时进度和相位，绘制像素鱼漂、非仅依赖颜色的咬钩文字与固定时间窗；`fishingIntent` 与绘制共用收竿/离开大触点，支持 E、Enter、Space、Esc，取消优先。不改变任何奖励或场景。触控保留同一逻辑坐标适配，竖屏大按钮高度 54 逻辑像素。

`drawTravelerChoice` 只读药水数量和提示，`travelerChoiceIntent` 共用固定的大触点：1/2/Esc 或触摸给药/指路/暂不决定，E 不默认替玩家做决定。场景通过同一个旅人 POI 投影受助旅人或路标；HUD 依据结果显示交谈/查看而非通用交互。退出面板后恢复正常触屏控制。
