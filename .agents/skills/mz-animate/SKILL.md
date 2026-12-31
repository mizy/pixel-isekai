---
name: mz-animate
description: 从透明 PNG 分件制作、编辑和验收 2D 骨骼动画、纸娃娃换装、无武器主角动作、网格形变与表情，为美术工厂导出运行时包、图集和 MP4。
---

# MZ Animate v0.2

先读[设计与范围](../../../tools/mz-animate/docs/architecture.md)和[实测记录](../../../tools/mz-animate/docs/acceptance.md)。确认素材授权、朝向、画布、动作时长、接触帧、可支配时间和交付目录。默认本地执行。保留原图。缺图、遮挡区或授权不明时列出需补绘的位置和依据，停止交付。单张立绘、PSD、未切片图集和参考视频需先独立分件。

## 主角动作和纸娃娃换装

处理角色换装、无武器动作或分件替换时，先读[换装制作与审片](references/wardrobe.md)。在游戏根目录运行以下命令，生成可重开工程、播放器、试衣页和服饰清单，接着用 Chrome 验证 99 种动作与服饰组合。

```sh
RUN=$(mktemp -d)
pnpm mza:hero "$RUN/hero"
pnpm mza:check "$RUN/hero"
```

## 入口与依赖

在游戏仓库根目录执行，先按[工具说明](../../../tools/mz-animate/README.md)安装依赖。以下命令在独立临时目录创建样例和候选产物。正式制作时保留工程与原始素材，交给工厂审片后再入库。

```sh
RUN=$(mktemp -d)
pnpm mza schema
node tools/mz-animate/examples/factory.mjs "$RUN/take-01"
```

## 输入

按 schema 的 templates 选择固定模板。traveler 128×128（无武器人形，[主角换装示例](../../../tools/art/hero-motion/README.md)）、knight 320×320、mira 1024×1024、drop 256×256。参考生成的 "$RUN/take-01/knight.json"。清单含 template、parts、clips。每层含语义 id、相对于清单且在目录内的透明 PNG path、绑定点在图片坐标中的 pivot 数组、非空 license 来源。枢轴可在图外。武器用 slot=weapon 和 sockets.grip、sockets.tip。模板按 ID 决定父骨、静止位置、层序和 12×12 网格权重。所有输入须匹配该体型和右向视图。

动作含 duration、tracks、可选 events 和 locks。1000 tick/s、25 fps、时长为 40 的倍数。播放区间 [0,duration)，终点可放闭环键。轨道名为骨名加 .x/.y/.r 或网格名加 .ffd。值为递增的 [tick,value] 数组，平滑插值。平移相对静止位，右下为正，顺时针度数。events 用 name、tick、expected，locks 用 [脚骨,起点,终点,世界X,世界Y]。由工厂明确命中预期和锁定窗口。

```sh
pnpm mza new "$RUN/edit" --input "$RUN/take-01/knight.json"
pnpm mza bind "$RUN/edit" --base 1
pnpm mza inspect "$RUN/edit"
pnpm mza render "$RUN/edit" --revision 2 --format web --out "$RUN/desk"
pnpm mza apply "$RUN/edit" --base 2 --ops "$RUN/take-01/knight-patch.json"
pnpm mza validate "$RUN/edit" --revision 3
pnpm mza render "$RUN/edit" --revision 3 --clip heavy --mode C --out "$RUN/frames"
pnpm mza export "$RUN/edit" --revision 3 --format runtime --out "$RUN/game"
pnpm mza export "$RUN/edit" --revision 3 --format atlas --out "$RUN/sheet"
pnpm mza export "$RUN/edit" --revision 3 --format mp4 --out "$RUN/film"
```

在 `$RUN/desk/index.html` 选动作、逐帧、切换装备、改当前值并写入。下载 ops-r2.json 可替换示例批次，按其基础版本 apply 一次。对照 A 刚性、B 蒙皮、C 局部 FFD、D 加闭眼补图。默认 D。检查原尺寸与慢放，技术校验通过后仍要审片。每轮只改问题轨道，最多两轮，无改善或预算耗尽就保留候选和问题。`pnpm mza undo "$RUN/edit" --base 3` 以新修订恢复前一快照。

## 审片与返修

- 剑士先关特效，对齐工厂给出的接触帧，再检查武器握点、重心和支撑脚。锁脚仅覆盖标注窗口，另看完整步态。事件偏差先改时序，握点问题先查插槽和枢轴。
- Mira 逐帧对比眨眼、微笑、转头的轮廓和遮挡。若形变露出缺失区域，标出补绘范围。用 C 与 D 对比补图的作用。
- 史莱姆对照起跳、受击压缩、恢复和循环首尾，检查触地高度与体积感。遇到翻面先缩小局部形变，再核对控制点和权重。

## 输出

公开 SDK 为 tools/mz-animate/sdk/index.mjs，协议见 [类型](../../../tools/mz-animate/sdk/index.d.mts)。例如 `await command('apply',{project:'./edit',base:2,ops:[{op:'equip',part:'sabre'}]})`。CLI 返回 JSON，失败退出 1。检查 ok、code、revision、issues 和 artifacts。needs_assets 补图，conflict 重新 inspect 并重算操作，busy 等待同工程提交，quality 查看 clip、tick、part 并用 render 审片。禁止强写或用过期结果替换。工厂独立读取 runtime.json 和 player.mjs 的范例见 [factory](../../../tools/mz-animate/examples/factory.mjs)。

## 副作用

new 复制输入并记录 SHA-256。bind/apply/undo 保存历史和原子替换 project.json。只对受信任的本地工程运行。导出目录必须全新且父目录存在。render 允许带问题的审片，export 拒绝量化不合格版本，视觉批准由工厂负责。Ctrl+C 或 SDK AbortSignal 在帧间及发布前取消，编码阶段等待当前同步调用结束，超时 60 秒。失败清理本作业临时目录。强制退出可能遗留 .commit 或 .job-*，确认无写入者前勿清理。

## 允许依赖

仅 Node 内置模块、Canvas、可选 FFmpeg。样例 Chrome 测试另需 playwright-core 和本地 Chrome。无需游戏、CAH 进程、外部模型或网络服务。运行时为只读 ES 模块，调用方提供解码图像和 Canvas 2D。
