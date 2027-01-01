# 接待员米拉的高清分件

```mermaid
flowchart LR
  A[已验收正面 V5 分件] --> D[按配方绑定五套骨架]
  B[参考正面定稿补画四排透明分件] --> C[提取轮廓并检查裁边]
  C --> D
  H[主角动作库] --> E[重定向与米拉专属招手]
  D --> E
  E --> F[靴底修正和裙摆形变]
  F --> G[MZ Animate 可编辑工程与逐帧检查]
  G --> I[本地图集与动作数据]
  I --> J[游戏与 Studio 八向实时渲染]
```

## 复现

从仓库根目录运行。需要项目依赖和当前 MZ Animate。无需再次生图。

```sh
pnpm art:resident mira --verify-only
# 审查输出目录中的 proof.png、report.json 和五个 edit/project.json
node --test tests/integration/resident-hd.test.mjs
# 指向已运行的 Studio，使用本机 Chrome
STUDIO_PORT=5248 node .agents/skills/pixel-character-factory/scripts/check.mjs mira
```

默认每次构建都写入独立的 `.verify/mira-hd-*`。本页记录旧分件复现，仅作回归。新生产按[角色工厂](../../../.agents/skills/pixel-character-factory/SKILL.md)的五向站姿流程。审片脚本将桌面八向截图、触屏截图和检查结果放到 `.verify/mira-studio-*`。Studio 在角色工厂内实时渲染，未使用视频。

## 原画与配方

沿用 [原画](../front-01/front.png) 中右侧角色和 [V5](../front-walk-v5/README.md) 的正面分件。新图 [turnaround.png](turnaround.png) 以定稿为参考绘制。补图时保持蓝色金边贝雷帽、羽饰、红发、白袖蓝裙与棕靴，正交视角、等比例、直立放松，四行分别朝右下、右、右上、上。每行四列依次放独立头部、带裙躯干、一条带手的完整袖子、一条带靴的腿。透明背景，部件之间留空，避开遮挡、投影、字样和裁边。

`recipe.json` 的行列边界按源图像素标定。每个方向的 head 为缩放宽高和局部枢轴，body 为宽高和水平偏移，shoulder 为近远肩横向偏移，hips 为髋偏移，toe 为腿的水平枢轴，belt 为腰线高度占比。基准画布 1152 × 1408，脚底 y=1320。左右镜像会同时翻转羽饰。有固定单侧配饰的后续角色需要独立处理。

## 验收范围

- 五套工程各自保留骨骼、分件、轨道和裙摆网格。运行时将裙摆采样为六条相邻带。正面行走和其他动作共用 2.5 头身的分件和骨架。
- 支撑高度检查覆盖新工程的待机、行走、招手、鞠躬和格挡，按双脚最低轮廓计算。跑跳允许腾空。该检查不衡量水平滑步、表情和动作观感。
- 审片脚本检查 1280 × 850 的全部动作和 844 × 390 的跑步预览，在两种尺寸操作右下跑和跳跃，检查网络及控制台。最终仍需人工检查脸型、羽饰、握点、裙边、转向与步幅。
- 此配方适用于米拉。换角色先按实际分件、衣服结构和体型重新标定，再注册身份和资源路径。公会登记册动作仍走已有 D01 工程。
