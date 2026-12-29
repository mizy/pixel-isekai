# 238 棘背野猪 · 原版基准、高清分层源稿和原生游戏验收

**以下首先保留初始源候选阶段的基准和约定；最终原生登记与实战验收见文末22:11更新。** Dot 基线 `43d04db48c4c5910f29597acf5ecfed238adb1c0`。原 Codex 美术工厂尚未提交远端主线，所以没有运行新工厂、登记新纹理或真实新骨架战斗。严格保留原 `bristle_boar.png`、出生、AI、伤害、原锁点、碰撞和所有 gameplay 文件。不勾作高清实装。共同基线推送后用实际原工厂继续审片和实装；不要复制未提交工厂或将本目录的素材打包脚本视作工厂。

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

## 原源候选当时的下一关（历史记录）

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

## 22:11 · 原生工厂与真实新游戏验收（候选已变为真实注册）

分支已无冲突 rebase 到 Codex 发布的共同美术工厂基线 `ef53213054237bdb4e9119b26aabe8aa74a8acf0`，不用等待或修改 main。原始源候选、初版图集及证据保留。原生 factory build/verify 两次均通过：`dot-238-native-v1`、最终 `dot-238-native-v2`，7动作、1221真实骨架采样检查，实际自由战斗同一回放 tick64/202 两次均 -11 HP、attack，浏览器0错误。[最终原生工厂receipt与可重放数据](verification/native-v2/factory/)；[真实三/四向静态动作审片](verification/native-v2/poses/)，这是原生viewer UI在双横屏逐关键帧，death 与 crash_stop 仍是仅审片动作，不伪造事件。

第一次注册在真实夜景看到毛皮材质偏暗，保留 `source/parts-v1.png` 并用原画色阶 gamma 0.82 提升中间调（透明度、关节/帧/原告警固定、不加发光），最终v2 [真实夜间色阶前后图](verification/native-v2/game/night-texture-v1-v2.png)。正式登记只由工厂 `stage-creatures dot-238-native-v2` 改入 bristle_boar，其他原 bat/scorpion 保持同一 registry；旧素材未删除。原生 actual new rig image `bristle_boar-a9924a5786fd.png`。

同一工厂基线的实际旧图与新图各两档真实原出生点站吃/真触控躲避/镜向/真实墙撞；每版8场；原11 HP/0、52世界单位开放冲刺不改，实际障碍首阻36时运行34.667即停、冷却加长、无新增伤害，左右真实朝向兼容。844真实玩家输入击败、保存重进后旧spawn与新rig仍在。低画质同样8场通过；故意给新boar贴图invalid模拟破损，原旧图回退、另两真实骨架保持，8场同原伤害位移。原工厂 `tests/e2e/creature-rigs.mjs` 蝙蝠蝎子及蝠局部回退完整通过。[前后、低画质、失败回退、真实游戏数据](verification/native-v2/game/)；旧受控起点不是自然游玩全程。

性能：同Mac实景原出生同机位每宽3场的中位值，**单野猪、主RAF回调CPU（包括模拟/渲染提交）与真实RAF间隔，不是独立GPU成本，也不是密集怪群认证**：

| 横屏 | 旧→新 RAF 中位p50 / p95 | 旧→新 CPU callback p50 / p95 |
|---|---|---|
|844×390|16.6→16.4 / 18.6→18.7 ms|1.5→2.5 / 2.8→3.9 ms|
|568×320|16.6→16.5 / 17.2→18.1 ms|1.4→2.2 / 2.2→3.4 ms|

41纹理区域于一张实际4×图、新真实分层相较旧单图多绘制层，CPU成本约0.8–1ms增加但单怪帧间隔基本稳定（密集怪群仍要专项验证）。[完整性能摘要](verification/native-v2/game/performance-summary.json)。未修改AI、技能、公共渲染库、伤害、地图、角色、存档；原事件仍决定真击中与死亡。最终仓库合入门禁/生产候选另行记录到commit和原项目TODO。
