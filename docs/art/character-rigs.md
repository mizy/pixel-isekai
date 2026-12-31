# Web 角色骨骼与美术绑定

[目标架构图 5–7](../technical/architecture.md#角色动画生产与运行时架构) · [动画接口](../technical/modules/animation.md) · [实机验收](web-animation-review.md)

| 角色 | 素材与方向 | 运行时 |
| --- | --- | --- |
| 主角两套装束 | 晨曦原图分区、手工枢轴、衣料遮挡补色。正、背、右侧、右前、右后各一套，向左镜像 | 实时求解骨盆、躯干、头、四肢、手、脚、围巾与衣摆。12 个可见身体部件，武器另计 |
| 全部 14 位居民 | 按服装与体型绑定，正背面保留原像素。右侧由正背部件组合 | 三向各 8 步，左向镜像，按距离相位采样。驻足沿用原立绘，对话时按条件播放实时招手。装备、挥剑、格挡与躲闪姿势可复用主角求解器 |
| 哥布林王 | 独立像素部件和动作关键姿势 | 骨盆带动躯干、头冠与披风，手臂关节带动重锤。WebGPU 复用有限姿势缓存 |
| [工坊角色包](rig-studio.md) | 人形底图、去重分件和父子骨骼，可按方向调整曲线 | 同一动作可选择实时求解或离线图集，具名手势按角色格号隔离 |
| 史莱姆与哥布林 | 四方向精灵图集 | 共享动作优先级，各自采样步速 |
| 擦除团 | 程序化像素帧 | 按动作、相位和受击状态复用 |
| 动态风景 | 水轮与晾衣绳分别循环 8 秒与 4 秒 | 常规每秒 8 帧，低画质每秒 4 帧。水面、草叶、芦苇与灯火单独采样 |

## 维护主角

1. 在 [hero-parts.ts](../../src/assets/atlases/hero-parts.ts) 校对三视图选区。每组数值依次为左、上、右、下和枢轴横纵坐标，右、下边界不包含。原图为 96 像素格。肩、髋需留重叠像素。侧面远肢复用近肢形状并压暗。新装束可复用同拓扑，轮廓变化较大时另配选区。
2. 在 [humanoid.ts](../../src/animation/skeletal/humanoid.ts) 校对左右支撑期、呼吸、腾空、引剑和收招。双刀使用双手，施法时隐藏手中刀剑。近手与远手之间产生施法特效。所有渲染坐标只影响表现。
3. 执行 `pnpm build && pnpm test:web-art`，打开 `.verify/web-art/index.html`。按“隐藏骨骼”或“显示骨骼”切换标线，按“下一帧”检查手柄随手、脚底接触、肩腰遮挡和首尾衔接。标线从 Canvas 的实际绘制矩阵取得。青色为近侧，紫色为远侧，橙点为 15 个检查点。预览为统一慢放。

## 重建居民动作

运行 `node scripts/ai-art/bake-residents.mjs`。原图 SHA-256 和14 位居民的正背面无损像素保存在 `tools/art/residents/`。常规重建与单测无需外部解码器。更换正背面 WebP 后，先核实格号、发饰和裙摆轮廓，再用带有 dwebp 的环境运行同一命令并加 `--import-source`。

[分层选区](../../tools/skeleton/resident-layers.mjs) 与[骨骼曲线](../../tools/skeleton/resident-walk.mjs) 生成 `public/assets/actors/residents/{cell}.png` 及 `src/assets/atlases/resident{cell}.json`。固定脚底 (48,94)，手与施法挂点随帧变化。检查 `.verify/resident-rigs/{cell}/` 中的透明部件、保护遮罩与三倍预览。更换动作时保持帧编号、身份、行序与挂点同步。

当前原料是项目已有合成图。本次未使用画师分层原稿或外部生成的局部补画。被遮住的衣料用程序补色，米拉和罗莎的侧面需优先人工审看。若提供局部修正，沿用[遮罩校验管线](ai-pipeline.md#三视图局部重绘与图集烘焙)，保留受保护的脸、帽子与头发。

## 三段挥击与新角色迁移

```mermaid
flowchart LR
  A[单手剑三段全身轨道] --> B[高清骨架绑定与 MZ 采样]
  A --> C[按腿长归一的姿态]
  B --> D[主角分件]
  C --> E[居民与基础人形求解]
  D --> F[握点与剑尖]
  E --> F
  G[武器阶段与瞄准] --> F
```

[单手剑动作源](../../tools/art/one-hand/body.mjs) 统一铁剑、学徒短剑的身体动作。先移髋再转胸，前脚落地后出剑，围巾滞后。高清角色离线解算，普通人形运行时按自己的骨长和枢轴采样。侧面按握点离地高度限制剑角，正背面保留纵深缩短。双刃和月弧单独取样。

[动作曲线](../../src/animation/skeletal/combat-motion.ts) 按相对命中时间取样。−1 为起势，0 为命中，1 为收招。第一段由高向低斜斩，第二段先下沉再反撩，第三段先把武器提过肩再下压，保留更长的收势。刀光残影使用同一条曲线的前三个偏移样本，取消后立即消失。战斗扇形仍由攻击判定模块决定。

普通 NPC 走路使用预烘焙的图集，只提交一张精灵。需要武器、独立手臂或新动作时，可用相同的 `sampleActorRig` 查询。保持 `feet` 坐标系与调用方一致。

```ts
const pose = {
  dir: 'right', moving: false, phase: 0, stride: 0, time: 0,
  weapon: 'apprentice_sword',
} as const;
const slash = sampleActorRig(actors, 2, { ...pose, stage: 2, strike: 0 }, feet, scale);
const guard = sampleActorRig(actors, 6, {
  ...pose, defense: { kind: 'guard', progress: 1 },
}, feet, scale);
const bladeTip = slash?.live?.tip;
const grip = guard?.attachment('nearHand');
```

格挡进度 0 为放下、1 为保持。躲闪把 kind 改为 dodge，进度 0 到 1 完成一次回避姿势。取消后移除 defense 即可。当前未分配按键、修改碰撞或增加格挡减伤和无敌帧。

1. 在 [居民绑定描述](../../tools/skeleton/resident-layers.mjs) 添加格号、服装轮廓和关节位置。当前拆件模板针对 96 像素人形角色。新轮廓、武器形状或非人形生物需要单独绑定。
2. 运行 `node scripts/ai-art/bake-residents.mjs --import-source`。格号顺序和源图共同决定缓存版本。输出包含行走图集、挂点、透明部件图集和生成的绑定坐标表。只调整选区时可用 `--parts-only`。
3. 在 [动作登记](../../src/assets/atlases/clips.ts) 中增加一项，给出 cell、actorId、image、manifest 和可选 parts。加载器按登记信息绑定，缺少 parts 时保留原有帧动画。当前居民占用 2 至 15，米拉为 2，罗莎为 6。
4. 用 `pnpm test:web-art` 比较三排相同动作。检查面部保护、握点、衣摆穿插、左右镜像和不同武器的最低点。[AI 姿势导出](ai-pipeline.md#实战人形姿势引导) 可以单独预览任意已绑定格号。
