# Web 角色骨骼与美术绑定

[目标架构图 5–7](../technical/architecture.md#角色动画生产与运行时架构) · [动画接口](../technical/modules/animation.md) · [实机验收](web-animation-review.md)

| 角色 | 素材与方向 | 运行时 |
| --- | --- | --- |
| 主角与 23 位地图居民 | 七槽原子搭配、五个原始方向加镜像 | 游戏和 Studio 共用 sampleActorRig。主角保留精调战斗轨道，具名剧情沿用道具和骨点 |
| 哥布林王 | 独立像素部件和动作关键姿势 | 骨盆带动躯干、头冠与披风，手臂关节带动重锤。WebGPU 复用有限姿势缓存 |

| 史莱姆与哥布林 | 四方向精灵图集 | 共享动作优先级，各自采样步速 |
| 擦除团 | 程序化像素帧 | 按动作、相位和受击状态复用 |
| 动态风景 | 水轮与晾衣绳分别循环 8 秒与 4 秒 | 常规每秒 8 帧，低画质每秒 4 帧。水面、草叶、芦苇与灯火单独采样 |

## 维护主角

1. 在 [hero-parts.ts](../../src/assets/atlases/hero-parts.ts) 校对三视图选区。每组数值依次为左、上、右、下和枢轴横纵坐标，右、下边界不包含。原图为 96 像素格。肩、髋需留重叠像素。侧面远肢复用近肢形状并压暗。新装束可复用同拓扑，轮廓变化较大时另配选区。
2. 在 [humanoid.ts](../../src/animation/skeletal/humanoid.ts) 校对左右支撑期、呼吸、腾空、引剑和收招。双刀使用双手，施法时隐藏手中刀剑。近手与远手之间产生施法特效。所有渲染坐标只影响表现。
3. 执行 `pnpm build && pnpm test:web-art`，查看 `.verify/web-art/motion.png` 与 `.verify/web-art/joints.png`。核对握点、脚底接触和肩腰遮挡。正背面整腿图用中点标出膝部参考位置。

## 重建居民动作

按[批量部件协议](../../.agents/skills/pixel-character-factory/references/wardrobe.md)重建共享部件。剧情工程修改后运行 `node tools/art/chapter-one.mjs --residents-only`，导出动作骨点、时间轴和 story-props.png。身体由当前搭配提供。旧工程坐标只在离线导入时读取，运行时不加载居民整图。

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

[单手剑动作源](../../art-source/animation/combat/sword/body.mjs) 统一铁剑、学徒短剑的身体动作。先移髋再转胸，前脚落地后出剑，围巾滞后。高清角色离线解算，普通人形运行时按自己的骨长和枢轴采样。侧面按握点离地高度限制剑角，正背面保留纵深缩短。双刃和月弧单独取样。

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

1. 在[身份表](../../src/assets/atlases/resident-identities.json)登记地图身份和格号，在 cast.json 维护体型与搭配。已有格号顺序保持不变。
2. 复用部件只需修改搭配。新增原稿才需重建图集。
3. 在 Studio 角色工厂切换已有搭配，核对同一居民在地图中的待机、移动、招手和职业动作。
4. 用 `pnpm test:web-art` 比较三排相同动作。检查面部保护、握点、衣摆穿插、左右镜像和不同武器的最低点。[AI 姿势导出](ai-pipeline.md#实战人形姿势引导) 可以单独预览任意已绑定格号。
