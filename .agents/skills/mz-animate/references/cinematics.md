# 演出动作接入与验收

```mermaid
flowchart LR
  A[参考姿态] --> V[MZ Animate varyMotion] --> B[游戏骨架求解]
  K[独立关键帧] --> B
  B --> R[MZ Animate 绑定与导出]
  R --> S[scene-motion.mjs 采样] --> C[候选轨道]
  C -->|接入后| P[游戏场景绘制]
  P --> G[实机]
  P --> W[演出工厂]
```

## 选一个入口

| 目标 | 参考脚本 | 检查重点 |
|---|---|---|
| 坠落、撑地、坐起、站稳 | [arrival](../../../../tools/art/hero-four/arrival.mjs) | 手先撑住，髋再上移，起身前收脚。看输出目录的 review.png 和实机连续画面 |
| 对话小动作 | [guild](../../../../tools/art/hero-four/guild.mjs) | 局部角度跟随父骨，动作结束接回站姿，100 ms 采样后连续插值 |
| 示范、失衡、纠正、三连 | [lesson](../../../../tools/art/hero-four/lesson.mjs) | 用 varyMotion 调整少量通道，核对首尾与标准横斩完全一致 |

## 生成候选

从游戏根目录运行。首次使用检查本地链接和 SDK 能力，通常只运行所改的一条。侧身图集变化时重建全部。

```sh
node --input-type=module -e "import { varyMotion } from 'mz-animate'; console.log(typeof varyMotion)"
RUN=$(mktemp -d)
node tools/art/hero-four/lesson.mjs "$RUN"
node tools/art/hero-four/guild.mjs "$RUN"
node tools/art/hero-four/arrival.mjs "$RUN"
```

候选目录下文件依次为 sword-lesson.json、guild.json、arrival.json。命令另打印 .verify 下的绑定工程位置。纯重构用 `cmp "$RUN/sword-lesson.json" src/assets/atlases/sword-lesson.json` 等逐一核对。省略目录会直接写游戏资源。工厂加载游戏已接入的版本，生成候选不会切换预览。

[共用采样器](../../../../tools/art/hero-four/scene-motion.mjs)仅适用于现有右侧刚性分件。最后一个姿态保留 40 ms，采样间隔需整除最后关键帧时刻。用数值姿态做变体时先求解骨骼再导出，单位由游戏定义。例：21 个样本，序号 12 的失衡峰值在动作进度 60% 处。片中动作时长为 2.4 秒时，峰值在起手后 1.44 秒。

## 实机与工厂

- 镜头跟随剧情需要选择。连续入场用实机视角并隐藏 HUD。授剑用侧视呈现脚步与剑路，双人镜头对照师徒。复用游戏头像对白，结束交还控制。
- 片目 /cinema#lesson 从 [首次购剑对白](../../../../src/data/dialogues/town.ts) 读取时间与分镜，工厂与实机共用[绘制入口](../../../../src/scenes/overworld/swordLesson.ts)。时间表用秒，25 fps 审片按 0.04 秒对齐。相邻动作不能重叠或跨出分镜。
- 原速检查因果与节奏，0.25 倍速检查脚底、衣摆和剑尖，逐帧检查剪切点和最后一帧。放大检查肩颈分件是否带入原图残边。再看两档手机横屏中的构图和对白。
- 实机验证首次购剑扣款一次、播放结束与点击推进都能回到游戏。反复拖动工厂时间轴不能改金币、存档、任务或战斗状态。
