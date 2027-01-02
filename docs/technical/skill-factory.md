# 技能工厂协议

[技能学习与战斗](../design/skills.md) · [决策](../decisions/024.md) · [实施与验收](../project/skill-phase-one.md)

```mermaid
flowchart TD
  E[AI · skill-draft] --> J[候选 JSON]
  J --> V{skill-check 校验与试演}
  V -->|失败| E
  V -->|通过后 skill-register| T[templates.ts]
  T --> D[data 只读目录]
  D --> G[游戏会话]
  D --> F[createFighter]
  V -->|隔离试演| F
  F --> C[战斗输入与动作阶段]
  G --> C
  C --> P[碰撞与伤害]
  P --> O[effects · 表现采样]
  O --> R["/skill 只读验收"]
  O --> L[实战画面]
  P --> B[仿真记录]
```

## 生产一招

技能由 AI 使用命令行和版本库文件制作。先从现行模板生成 JSON，编辑名称、短名、描述、导师、等级与动作参数，再校验。只有显式注册会写入正式目录。以下命令演示一个新 ID，生产时替换为实际 ID。

```sh
pnpm workbench skill-draft stone stone_new > ./stone_new.json
pnpm workbench skill-check ./stone_new.json
pnpm workbench skill-register ./stone_new.json
pnpm workbench skill-proof stone_new
```

检查只试演，注册再次校验并原子替换[模板表](../../src/data/skills/templates.ts)。重新启动工作台读取新目录。省略 skill-proof 的 ID 可用固定种子逐招检查是否出手。空挥、防御、画笔等允许没有伤害事件。完整模板示例直接见模板表。

|字段|约束|
|---|---|
|id、name、short、desc|唯一小写 ID，短名最多两个字。ID 用于教学、存档、槽位、强化与冷却，发布后保持稳定|
|teacher、level|geln 或 luna，正整数等级。艾拉沿用画笔剧情|
|mp、windup、recover、cooldown|整数魔力，时间单位为秒。飞石冷却至少 1.4 秒|
|action|飞石为 `{"kind":"launch","body":"stone"}`。冰环为 `{"kind":"pulse","radius":48}`，单位 px，范围 16–96|
|icon、color、presentation|图集索引、十六进制颜色，冰环另有 ice。表现不决定命中|

## 执行与边界

- 调用方通过 data 的 ACTIVE_SKILL_BY_ID 查询，只读目录派生 ID 和默认键。progression 持有教学记录。会话用 `progression.study('luna', ['stone'], save)` 提交，失败撤销。战斗命令 `tryActiveSkill('stone', 0)` 校验实际绑定。
- `runSkillTrial('frost', {distance:47, rank:1})` 返回逐帧状态、消耗、出手及接触记录。每次试演拥有独立角色与物理世界，结束即销毁。候选只覆盖该实例。仿真使用相同角色端口，游戏和工具共用战斗阶段及物理规则。工具不得由运行时反向引用。
- 这两种模板复用石块物理或冰环结算。更换颜色和粒子无需改伤害。新增动作类型需另行定义执行与中断规则。其他技能可用 skill-proof 检查，页面沿用各自现有表现预览。

## 只读验收

```mermaid
flowchart LR
  A[技能工厂] --> B[技能]
  A --> C[特效]
  B --> D[十招完整演出]
  C --> E[单独播放和逐帧检查]
  D --> F[游戏特效采样]
  E --> F
```

技能页的火球术可定位蓄力、出手和爆炸。主角双手收拢，转肩前推，近手引导出手。星杖沿用杖尖。预览用固定飞行时长，游戏用扫掠命中坐标，挥空消散不触发爆炸。特效页可以单看火球、飞石、冰环的出手与接触效果，以及已有工程。合入 main 即通过审核，工程来源与是否由游戏引用分别记录。

运行 `pnpm workbench serve`，打开 /skill 的飞石术或冰环。页面只选验收样本和播放位置，不提供参数编辑、保存、注册或导出。基础、强化 +3、边界距离和范围外均由试演角色重放。支持普通敌人、墙后、首领、未学习、挥空、中断、八方向、草地、夜间石地与低细节。上一帧和下一帧每次移动一个模拟步。出手帧及接触帧跳到真实事件，命中缺失时接触帧选地形事件或末帧。

- 飞石术对照第 27、28 帧及随后碎屑。位置来自接触点减高度，撞墙只给地形反馈。落地沿用可交互实体。
- 冰环先看出手，再前进十帧。普通目标脚下有冰壳，首领只有破片。墙后不受击。冻结结束破裂。地面冰晶应在角色后方。
- 工厂播放单目标固定场景，复用正式伤害、物理、特效绘制和镜头衰减。正式地图的光照遮挡、怪物 AI 和音频仍需在游戏验证。
