# 单手剑普攻模板审片

```mermaid
flowchart LR
  W[装备或候选的基础武器] --> B[持握分支]
  B --> T[共享攻击招式列表]
  W --> S[外观和攻速]
  S --> K
  T --> K[逐段姿态与时序]
  K --> H[MZ Animate 高清角色]
  K --> R[居民骨骼重定向]
  H --> G[实时握点与剑尖]
  R --> G
  G --> V[剑光和逐帧审片]
```

武器工厂的单手剑分支默认播放「星落追击 · 四连」，可切换「基础 · 三连」和「星落 · 四连」。同一页面内切换学徒短剑和铁剑保留招式。放大追击的左向或右向查看哥布林对练，单段播放只计算该段位移。单手剑可单独选格挡预览。试用角色、木盾、方向、速度及剑光均可独立切换。角色工厂选择铁剑动作后可试按 J 连击。

[追击](../../../art-source/animation/combat/sword/pursuit.mjs) 与 [四连姿态](../../../art-source/animation/combat/sword/starfall.mjs) 由[工厂模板](../../workbench/live/sword-templates.js)登记。[分支](../../workbench/live/weapon-branches.js) 通过持盾能力区分单手剑和双刃。扩充同类武器时复用所在分支的 forms。工厂使用 `templateClips(weaponForm(def, branch.key, id), def.speed)` 取得整套片段，段数取自 steps。每段单独配置动作、接触时间、收势、特效配色、剑光起止、停顿、拖影与聚光。相邻关键姿态必须衔接，末段回到第一段起点。特效通过采样当前角色在同一方向的历史剑尖生成，拖动时间轴时不累计残影。

仅在主角分件绑定变更后运行 `node tools/art/hero-four/preview-rigs.mjs` 更新五套无纹理骨架。通过镜像覆盖八向。用 `node --test tests/integration/sword-templates.test.mjs` 检查交接帧、停顿、重新采样和握点。正式武器伤害、连段与命中逻辑保持不变，候选的停顿只模拟视觉节奏。

本机已有打击感对照样片时，可在本地 Vite 服务预览。先看完整四连，再选重劈切换命中和挥空。A 沿用工厂节奏，B 单独试调关键姿态和停顿。关掉剑光检查重心和受力方向。两侧目标都由审片页模拟，不能据此判断正式战斗的命中、输入或平衡。
