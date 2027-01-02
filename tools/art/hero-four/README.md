# 主角八向骨骼动作库

`pnpm -s workbench motions` 输出可编辑 JSON。motions 按动作和方向选择 rigs 中的 MZ Animate 输入，含关节层级、枢轴、部件引用、网格及时间轨道。单位为像素、毫秒和角度。左向在中心线镜像，正面行走独立使用冻结骨架并应用 offset。review 仅列出已定稿方向。此数据不含纹理，渲染需要匹配的角色分件。其他体型需重定向和验收。

## 预览与验收

在游戏根目录使用 `pnpm workbench run actor hero-four`。按回执 run 定位 .verify/workbench 下的新目录。工作台支持按动作循环和拖动。用 `node tools/art/hero-four/review.mjs .verify/workbench/<run>` 从本次产物制作四向同步审片和逐动作抽帧，需 ffmpeg。视频重复动作以便观察，片中不施加地图位移。

## 输入与依赖

正面使用 art-source/characters/front-walk-v5/hero。行走直接读定稿图集，其余动作重新绑定原分件。hero-four/kit.png 是参照定稿生成的侧面、背面分件表。definition.mjs 统一声明裁切、挂点和层级，rig.mjs 只负责制作绑定和渲染，motion.mjs 读取 art-source/animation/{locomotion,life,combat}/hero 下的独立动作轨迹。通过 mz-animate 包公开入口构建、校验、采样、绘制。左向共用右向镜像，出现非对称装备时需要独立挂点和遮挡验收。

## 输出与副作用

仅写运行目录。down、right、up、se、ne 各自含分件、input.json、编辑工程和运行包。down 的 walk 由冻结图集单独供应。完整集以 motion.json 为索引，按动作和帧号读取透明 WebP。左向绕中心翻转。anchor 为脚下的地面原点。基础动作中的攻击为徒手演示。铁剑三连击使用 `pnpm workbench run actor hero-sword` 按正式武器节奏采样。

## 验收

运行 `node --test tests/unit/workbench.test.mjs` 验证轨迹时钟与首尾。生成时检查 MZ 采样错误、边界与帧变化。审片检查脚底、头颈、肩袖、衣摆、转向一致性和动作意图。正背面通过透视缩短表现纵深，侧面使用大腿和小腿关节。尤其注意出拳、踢击和屈膝，方向可读性需人工确认。定稿前保留 V5。

## 标准动作候选与回归

12 组基础动作加欢呼。poses.png 包含正面低头、拳面、靴底和屈膝。生成时 quality.mjs 检查时间轴完整、闭环、刚性缩放偏差不超过本角色设定的 6% 和分件互斥。V5 正面步行直接复用，不套用新骨架阈值。

- `node tools/art/hero-four/contact.mjs <run目录>` 写 contact.json。按动作、正右背、帧保存头顶 Y、地面减轮廓底部的距离、断开的水平空带。半尺寸采样换算回源像素，正值表示离地，负值表示越过地线。最低轮廓可能来自衣角，需注视支撑脚和跪姿膝盖。
- `node tools/art/hero-four/compare.mjs <旧目录> <新目录>` 以本轮相同帧号制作 compare.png，需保持两次动作时钟相同。
- [调试步骤与动作准入](../../../.agents/skills/pixel-art-factory/references/standard-motion.md)

## 支撑脚回归

运行 `pnpm workbench run actor stride`，随后用该回执执行 `node tools/art/hero-four/foot-test.mjs .verify/workbench/<run>`。右向每 20 帧一周期，前后各 10 帧分别锁近靴、远靴。检查两周期的支撑点和 WebGPU 截图。数值只覆盖支撑段内锚点，转向、换脚瞬间的竖直跳变、碰撞推移仍需地图内审片。

## 主角八向

正式导出增加 se（右下）与 ne（右上），左侧三向镜像。素材 `art-source/characters/hero-four/diagonal.png` 由 ImageGen 参照原 kit 和主角正面头像生成。两行分别是斜前与斜后，每行依次为头、躯干、手臂、腿。复用侧面关节链，单独设定肩距、髋距、步幅、脚底深度和出剑角。工作台保留 hero-four 命令兼容旧配方，新候选显示八向。实操验收见[角色工厂](../../workbench/README.md#角色实操)。

## 正式资源

运行 `node tools/art/hero-four/publish.mjs`，再运行 `node --test tests/integration/production-actors.test.mjs .agents/skills/pixel-benchmark/scripts/standard-production.test.mjs`。正式输入见[标准素体步态](../../../.agents/skills/pixel-character-factory/references/gait.md#m0-与-f0-动态候选)。主角格 0 对应现代装，格 1 对应公会装，米拉按女性体型和穿戴槽匹配。五向独立部件共用 production.webp，左侧三向镜像。专用战斗和剧情保留既有动作的关节编号与武器握距。

```mermaid
flowchart LR
  A[M0 与 F0 独立部件] --> B[共享图集]
  C[关节标定和步态] --> D[八向待机走跑]
  E[MZ 战斗与剧情轨道] --> F[关节映射到新部件]
  B --> G[正式拼装]
  D --> G
  F --> G
```

### 单手剑

[共享动作](../../../art-source/animation/combat/sword/body.mjs) 按腿长和弧度记录髋、胸、肩肘、反向摆臂、跨步和围巾。sword.mjs 适配高清主角的关节、靴底和层级，生成 cut0、cut1、cut2，经 publish.mjs 和 MZ Animate 导出。每段 21 个姿态，索引 10 对齐 strike=0。实际时长取 weaponStage 和武器速度。同一次导出将 swordBody 写入 production.json，居民按自身骨架解析，左向镜像右向。每段保持分件顺序，运行时插值位移和角度，剑光按各自历史时刻采握点。调试时先对照同一时刻的握点、剑尖和头部遮挡，再核对肩肘、支撑脚与衣摆。单独检查持续格挡，满进度应保持抬手。
