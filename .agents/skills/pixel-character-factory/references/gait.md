# 行走、跑步与角色气质

[Jason Martinsen 的步行拆解](https://www.animationmentor.com/blog/tutorial-animating-human-walk-cycle/?et_blog=)用接触、下沉、经过、上升和另一侧接触检查换重。[吉邉尚希的跑步作画示范](https://www.clipstudio.net/oekaki/archives/151955)展示了腾空、屈膝回收和不同性格的跑法，轻松的手形、略向两侧的摆臂和收敛的步幅可以组合使用。

## 先判节奏

侧面逐帧标出两次落脚。走路有双脚交接，跑步要看到腾空。支撑时看脚底相对地面的轨迹，滑行先核对实际位移与步频。起落像蹦跳时先查髋部上下幅度和触地时长。保持游戏实际移速和既有动作时长。

## 米拉的轻快跑

| 视角 | 看哪个瞬间 | 如何改 |
|---|---|---|
| 正面 | 左右脚轮流着地 | 前手向身前收、后肘向外开。肩线随换脚交替倾斜，裙摆稍后跟随。双肩跟着胸廓走 |
| 侧面 | 腾空、压低、支撑 | 耳部接近近肩上方，领口可见。探头先查水平偏移，缩颈再查下巴和衣领间隙。前倾从躯干开始 |
| 斜面 | 换脚时远手掠过躯干 | 对照双肩中点，利用胸廓侧移表现转体，检查远手、近膝和衣摆层次 |
| 背面 | 同一脚换重 | 走跑时前摆侧前臂和手由躯干与外套遮挡，后摆侧可见，肩部留在上层。换层时按部件 ID 插值，头发不能盖住整段肩线变化 |

[女性跑姿](../scripts/female-run.mjs)现有一周期 14 帧、25 FPS。比对第 0 和 7 帧，再检查第 13 帧回第 0 帧。前伸腿与对侧手同向。runHeadLift 单位为骨架画布像素，独立于水平位置。米拉的侧倾是角色表演选择，其他人物先依职业、性格和速度定气质。

[肩点检查](../scripts/shoulders.mjs)校验正面肩点在胸廓局部坐标中的滑移。通过后还要看手腕弧线、后脚回收和八向连续转身。

## M0 与 F0 动态候选

在仓库根目录运行。先按[标准样本流程](pipeline.md)核对静态层和骨架，变更了素体尺寸或造型时先重建静态样本。

```sh
node .agents/skills/pixel-character-factory/scripts/standard/build.mjs --base S0
node .agents/skills/pixel-benchmark/scripts/standard-motion.mjs --base S0
node .agents/skills/pixel-benchmark/scripts/standard-motion.mjs
pnpm workbench serve
```

主角现代装、公会装和米拉公会装已经接入正式角色。角色工厂在对应正式身份下审片。默认构建只登记 M0 与 F0 素体。单独试新体型用 `--base` 加已登记编号，生成目录为 .verify。重新审查全部五套时才用 `--all`，不改变正式资源。S0 壮硕男性仅供试装。

正式导出执行 `node tools/art/hero-four/publish.mjs`，再运行 `node .agents/skills/pixel-character-factory/scripts/rebuild.mjs --check`。每套造型的待机、走路、跑步使用相同分件和关节变换，正式包以脚底为原点乘 0.8 适配游戏尺寸。变更后用 `node --test .agents/skills/pixel-benchmark/scripts/standard-production.test.mjs` 核对八向层序与挂点。

```mermaid
flowchart LR
  A[独立件和五向标定] --> B[肩肘腕与髋膝踝分段]
  C[动作时长和足踝轨迹] --> D[求解屈膝与肩胯换重]
  B --> H[共享分件与逐帧变换]
  D --> H
  H --> E[高清候选包]
  H --> I[正式共享图集和动作表]
  I --> J[游戏和工厂正式身份]
  E --> F[角色工厂高清播放器]
  F --> G[八向关键帧与半帧复测]
```

- 修造型与接缝查 [layers.mjs](../scripts/standard/layers.mjs)。袖底与靴筒留足重叠，裙下使用完整腿层。只按关节分段已有独立件。不要从整人图提取像素。
- 修步态查 [stride.mjs](../scripts/standard/stride.mjs)。以正式动作时长的 25 FPS 采样。支撑脚沿地面后移，腾空后屈膝收腿。从侧面解算膝关节再投影。肩胯反转，前臂向身前收，发梢、衣摆、飘带错相。循环末段要插值回首帧，位置、旋转和缩放同步。
- [动态检查](../../pixel-benchmark/scripts/standard-motion.mjs)使用同一高清播放器，按方向和动作记录足底间距与腾空次数。待机、走路保持接地，跑步每周期两次腾空。检查轮廓断开、越界和穿地。另看斜向远臂、双腿交叉和衣摆遮挡。角色工厂原地循环不能证明游戏移动时没有滑脚。

## T0、S0 和 C0 穿戴候选

运行 `node .agents/skills/pixel-character-factory/scripts/standard/build.mjs --trio` 注册三套工厂候选，再用 `pnpm benchmark character-motion` 检查八向待机、走跑。按[对照步骤](../../../../art-source/characters/references/profiles/standards/trio/README.md)查看侧跑膝盖与下摆、靴口旋转、背跑前摆手遮挡。分别记录正面还原和动作结果。

调发型时先卸发核对眼位，按[穿戴动作与遮挡](../../pixel-benchmark/references/atoms.md#穿戴动作与遮挡)复查发丝遮眼和头皮外露。只调出错方向的 hairFit，镜像方向一起验。
