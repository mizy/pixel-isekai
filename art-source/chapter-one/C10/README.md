# C10 · 格伦的旧剑 / 原始接入依赖审查

**尚未制作正式可交付支线；需要明确第一章现有武器挑战事件。**

任务限定第一章，要求调查旧剑来历 → 现有武器挑战 → 回访，并复用授剑动作，区别于初次教学与 C01 名钉。

当前基线 044b3a34 检索结果：
- src/dialogue/town.ts 的 geln 分支负责初次购剑、名钉接取/锻造、后续锻造服务，没有独立旧剑挑战事件。不能重新触发 buySword、acceptAndForge 或首次授剑教学，不能另发奖励。
- src/application/sessions/trial.ts 是浏览器测试隔离场地，不是正式新手挑战。
- tools/workbench/live/sparring.js 是美术工厂审片陪练，不是游戏第一章正式挑战回执。
- src/application/sessions/valleyStory.ts 的 challengeKnight 是第二章河谷断剑挑战，明确不在本次 A–E 第一章范围内。
- 原 weapon deeds 属武器养成回执，不一定等于指定旧剑挑战，不能擅自绑定。

后续统一归口需主会话确认第一章可复用的实际挑战 ID / 完成回执；如原设计并不存在，先确定是否采用既有训练/原怪物战斗的真实条件。不新建虚假目标，不保证完成或先写不正确的状态。可并行继续其它独立支线及美术。
