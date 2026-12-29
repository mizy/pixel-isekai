# 238 棘背野猪 · 高清分层原画与动作数据候选

**当前只到原画/分件/绑定/动作数据和旧游戏基线。** Dot 基线 `43d04db48c4c5910f29597acf5ecfed238adb1c0`。原 Codex 美术工厂尚未提交远端主线，所以没有运行新工厂、登记新纹理或真实新骨架战斗。严格保留原 `bristle_boar.png`、出生、AI、伤害、原锁点、碰撞和所有 gameplay 文件。不勾作高清实装。共同基线推送后用实际原工厂继续审片和实装；不要复制未提交工厂或将本目录的素材打包脚本视作工厂。

## 真实原游戏基准

原场景唯一棘背野猪 (254,194)，旧四向 72×96 单格图集。开发调试合法初始位置，实际 AI 与真实触控：
- 844×390 白昼、568×320 夜间各站吃、侧移躲避一次。四次 T=0.75 秒原前摇与 0.40 秒出招，前摇与早期攻击不提前扣血；站吃 11 HP，横移 0，沿原锁向移动52世界像素。
- [原横屏/真站吃](verification/baseline/844-stand-windup.png)；[原夜间真躲避](verification/baseline/568-dodge-recovery.png)，[四场原数据](verification/baseline/receipt.json)。原角色与原地图真实出招证据，不是新骨骼实装。
- 复现构建后 `node tests/e2e/dot-creatures-238.mjs art-source/creatures/bristle_boar/verification/baseline`。在工厂正式登记后增加 `--rig` 验证实际加载及同战斗结果；还需补原撞墙、真实击败重进、失败贴图回退、真播放相位、实际帧成本。

## 原画与分件

- 旧原图用于外观参考，不是放大旧图。三个确实独立的原创高清透明母版：`source/down-atlas.png`、`source/right-atlas.png`、`source/up-atlas.png`。正面有两只眼和独立尖鼻、象牙獠牙；背面只露背耳/鬃毛，隐藏吻、牙关节，不翻正脸。左向仅依协议全树镜像一次。
- 36 张高分辨率独立可编辑 PNG 部件在 `source/pieces/`。按真实透明组件框裁切，手工审查头部、鼻、牙、肩、盆、三簇棘背、前/后腿上下段，不截断边缘。留出透明边及重叠关节。远侧侧向腿另烘焙82%分件。根下静态阴影仅取原用户游戏旧帧 alpha 投影；没有几何动画、假重击亮圈或特效。
- `parts.png` 是 4× 512×408 独立部件图集，41个贴图区域（包含4较短远侧腿、根阴影）；三视图各19关节，包括根、躯干、肩、髋、头、吻、左右牙、三背棘、四腿各上下节。镜像由工厂/原运行时完成，不重复为左向绘制不同头。
- [初稿四向绑定手工静态示意](verification/bind-guide-initial.png)；[缩短过长腿、肩盆加重叠和远腿显露后的静态示意](verification/bind-guide.png)。这是放大原画的**静态组合参考**，用于检查轮廓和层级，不是原生工厂截图或实际帧验收。最终实际游戏尺寸要以出生点画面为准。
- 源项目 `creature.json`、`source/part-provenance.json`（框、枢轴、SHA、透明边）均为数据候选；`prepare_parts.py` 只打包角色自身原画和作者设置的节点/关键帧数据，不执行骨骼或另建工厂。可复算 `uv run --offline --with pillow python art-source/creatures/bristle_boar/prepare_parts.py`，所有区域四边透明、pivot 落在区域内、父节点在先、根不写动作；输出 SHA 保留。

## 动作分镜（真正的触发由原游戏）

| 动作 | 源片段 | 设计 |
|---|---|---|
| idle | 16帧 / 20fps循环 | 鼻端呼吸、鬃毛滞后，根固定 |
| walk | 16帧 /32fps循环 | 对角步、肩胯交错，远侧腿83%近似体型，不驱动根 |
| windup | 17帧 / 16/.75 fps | 压头、前后腿屈伸，前蹄刨地 |
| attack | 17帧 /40fps | 第0帧承接蓄力末，第12帧实际原结算/发力，14–16收势；前蹄收、后蹄蹬，原游戏自身冲刺52/半宽9，骨架不二次移动根 |
| hurt | 17帧 /16/.24 fps | 轻偏肩颈再回正 |
| death | 17帧 /24fps | 先前膝折、胸沉、后腿松，仅候选动作，未接死亡事件 |
| crash_stop | 17帧 /32fps | 遇障后短促卸力收势候选，未接撞停事件 |

数据压缩仅去掉全零轨道或三向完全相同的重复键，保留活动轨道首尾。没有修改原时钟、伤害或原判定。

## 下一关：等待正式工厂基线

配方 `scripts/art-factory/recipes/dot-238.json`。工具同步后运行原工厂的新批次：
```sh
pnpm art:factory build dot-238-v1 scripts/art-factory/recipes/dot-238.json
pnpm art:factory verify dot-238-v1
pnpm art:review
# 检查真实四向关节、慢放、逐帧、实际AI回放、合法落空、收势；
# 满足原回放和视觉验收才允许：
pnpm art:factory stage-creatures dot-238-v1
pnpm test
pnpm build
node tests/e2e/creature-rigs.mjs
node tests/e2e/dot-creatures-238.mjs .verify/dot-creatures-238-rig --rig
```
工厂共同提交还未公开。若出现跨种类骨架、连接或时钟问题，保留失败配方和帧证据并交 Codex，不能用另一个种类代过，更不能改AI/伤害/位移以满足观感。后续检查停步根锚、关节露缝、撞墙停、镜像獠牙、实际站吃/侧移、击败/重进、贴图失败回退、与旧同机位性能。
