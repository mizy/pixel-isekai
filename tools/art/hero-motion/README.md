# 主角侧视动作与纸娃娃试装

## 独立工具接入

[MZ Animate](https://github.com/mizy/mz-animate) 为同级私有仓库，本次验证版本为 d295d9e。新角色动作从[骨骼动作库](../hero-four/README.md)进入，本页用于现有侧身换装。先在 `../mz-animate` 执行 `pnpm install --frozen-lockfile`，再在游戏根目录执行以下命令。只开发游戏时无需运行制作工具。

```sh
pnpm install --frozen-lockfile
pnpm mza schema
```

游戏通过开发依赖 `link:../mz-animate` 使用公开包入口 `import { command } from 'mz-animate'` 和 CLI。通用测试、制作文档、样例及版本计划由独立仓库维护。主角素材读取、动作定义与换装验收归游戏。正式运行时只消费审核通过的资产。

## 生成并检查主角动作

在游戏仓库根目录执行 `pnpm mza:hero .verify/hero-take-01`，目标必须是新目录。读取游戏的 dawn-hero.webp，经公开 bindHero 装配侧面分件。原图和游戏运行时保持不变。

```mermaid
flowchart LR
  A[主角分件] --> B[工厂制作服饰贴图]
  A --> C[traveler 动作工程]
  C --> D[导出播放器与动作]
  B --> E[试衣页]
  D --> E
  E --> F[同帧三套外观]
```

生成的 project 由 MZ Animate 管理，web/index.html 编辑基础动作，runtime 保存播放器与原始纹理。根目录 index.html 为独立试衣页。上衣替换躯干、袖子、围巾与衣摆，下装替换双腿和靴子。工厂通过 garments.mjs 独立绘制霜银板甲、赤焰长衣、围巾、袖子和护靴，按相同轴点替换纹理。试衣页一次采样、绘制三次，换装不重置时钟。暂停后可独立切换中间人物的上下装。

录制接口 `preview.fitting(ms)` 在 14.4 秒内依次替换上衣与下装，前半段待机，后半段奔跑。仅验证侧视外观和动作，不改背包或战斗。正式资源仍需审片、校准脚底接触与动作事件，其他方向需单独绑定。

回归检查使用 `pnpm mza:check .verify/hero-take-01`。在本机 Chrome 暂停待机，分别切换上衣和下装，检查头部、躯干、靴底和两侧参照人物的像素变化范围，再检查每个动作中间帧的九种组合是否可区分，最后逐帧遍历演示时间线。

## WebGPU 图集验收

生成主角工程后，运行 `pnpm mza:renderer .verify/hero-take-01`。脚本导出 run 单动作图集，从产物加载独立适配器，通过 graphics 公开的 WebGpuRendererHost 提交两个使用同一张纹理的 WorldSprite，检查两帧画面、资源请求、控制台与销毁。需要本机 Chrome 支持 WebGPU。结果保存在该目录下新建的 renderer-* 文件夹。

```mermaid
flowchart LR
  P[制作工程] -->|离线烘焙| Atlas[atlas.png + frames.json]
  Atlas --> A[导出的 pixel-isekai.mjs]
  A -->|只读 WorldSprite| G[graphics / WebGpuRendererHost]
  S[调用方时钟与位置] --> A
  G -->|上传和回收| GPU[Pixi WebGPU]
```

适配器接收毫秒，SceneInput.time 使用秒。游戏决定动作、起播时间、位置、镜像、脚点与排序。图集包含定稿外观，换装需另一套对应图集或使用分件方案。渲染器拥有纹理缓存、设备与画布。验收脚本仅在工具侧运行，正式场景与游戏资产没有自动替换。
