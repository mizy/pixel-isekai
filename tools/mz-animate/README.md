# MZ Animate

本工具负责透明 PNG 分件的绑定、关键帧编辑、变形、审片与导出。[动画 Skill](../../.agents/skills/mz-animate/SKILL.md) 负责制作步骤，[美术工厂](../../.agents/skills/pixel-art-factory/SKILL.md) 负责角色、装备、命中时机和入库决定。

```mermaid
flowchart LR
  Skill[动画 Skill] --> CLI[pnpm mza]
  CLI --> SDK[sdk/index.mjs]
  Factory[工厂调用方] --> SDK
  SDK --> Project[(工程与历史版本)]
  SDK --> Render[骨骼与网格求值]
  Render --> Web[离线工作台]
  Web -->|下载操作批次| CLI
  Render --> Output[候选运行时包、图集、视频]
  Output --> Review[工厂审片]
```

## 运行

Node.js 22+。在仓库根目录安装工作区依赖。视频导出及完整回归需要 FFmpeg 和 libx264，浏览器验证需要本机 Chrome。

```sh
pnpm install --frozen-lockfile
pnpm mza schema
pnpm --filter mz-animate test
```

独立运行时在本工具目录安装依赖，以 `node cli/mza.mjs schema` 调用。参见[架构](docs/architecture.md)、[样例和复现](docs/acceptance.md)、[评测](docs/benchmark.md)。

## 输入

CLI 路径相对于调用目录。SDK 入口为 [sdk/index.mjs](sdk/index.mjs)，参数见[类型](sdk/index.d.mts)。修改工程必须提供当前基础版本。旧 Studio 的工程继续使用 `pnpm studio:ai`，两种格式暂未互转。

## 输出

CLI 返回 JSON。失败时退出码为 1。调用方检查 ok、code、issues 和 revision，冲突时重新 inspect 后重算批次。工作台下载操作批次，由 CLI 或 SDK 提交。示例见 [factory.mjs](examples/factory.mjs)。

## 副作用

SDK 独占工程写入，保存原图副本和修订历史。导出使用新目录，失败或取消时清理本次临时产物。调用方负责保留源工程与发布审核通过的文件。工具不写游戏状态。

## 允许依赖

制作端依赖 Node、Canvas 及可选 FFmpeg。测试可用 Playwright。运行时播放器依赖调用方提供的 Canvas 和解码图像。游戏运行时不导入制作工具。旧骨骼工具保持独立，待同角色对比后再整合。

## 纸娃娃接口

SDK 与导出包的 player.mjs 都提供 createWardrobe。工厂生成的 wardrobe.json 含 slots 和 sets，后者使用 PNG 数据 URL。调用方先把图片解码为 Image 或 Canvas。以下示例中 rig 来自 runtime.json。

```js
import {createWardrobe, sample, draw} from './player.mjs'
const dress = createWardrobe(rig, decodedSets, slots)
const pose = sample(rig, 'run', 200)
draw(left, rig, dress(), pose)
draw(right, rig, dress({coat:'ember', legs:'silver'}), pose)
```

基础款默认名为 base，可通过第四个参数指定。基础款必须完整。其他款可省略整个槽，一旦提供该槽中任一部件便须提供全套同尺寸纹理。所有款式复用工程轴点。每次调用返回新的纹理映射，未选槽恢复基础款，图片对象由调用方持有并复用。高频播放可预先缓存常用组合。

未知或重叠部件以及未知槽抛出 slot，款式不存在或不支持对应槽抛出 outfit，缺件抛出 needs_assets，尺寸不符抛出 texture_size。错误对象带 code 和 detail。调用方保留上一次成功的映射。接口不写工程、不持有播放时钟，也不管理游戏背包。
