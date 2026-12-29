# 异形怪生产

新怪先选体型，再选战斗身份。默认走分层骨架。旧版 27 套图集用 legacy 复验，不推断分件。发现关节反折、裁切、动作时钟、审片定位等问题，先加失败样例，再修公共生产或采样逻辑，用原配方重建验证。

## 生产

```sh
pnpm art:factory build brood-v1 scripts/art-factory/recipes/creatures.json
pnpm art:factory verify brood-v1
pnpm art:review
```

审片路径为 /tools/art/factory/?batch=brood-v1&asset=scorpion&fight 。去掉 fight 检查四向关节。小屏与标准横屏各看一次。回放由仿真器在开放地图用主角和原生敌人生成，主角默认静止。检查首次掉血截图、前摇、实际命中与回收，不能用静止对手证明可躲避。未进入游戏的皮肤标为审片候选。

## 遗迹石侍双弹

`kind: "ruin_acolyte"` 自动跑两场，不需要改配方。默认主角 (218,150)，石侍 (236,150)。可用 `duelOffset` 指定主角相对石侍的初始位移，例如 [-36,0]。工厂在相同初始条件下生成两份回放，均计入文件摘要。

- `duel-center.json` 保留静止中缝，5 秒内全程不得掉血。
- `duel.json` 在原生锁向后第 10 tick 输入垂直摇杆，第 34 tick 松开。首次两枚石片发射位置和速度须与对照一致，下一次锁定前必须有真实命中及等额扣血。此文件沿用原命中审片流程。

可用战斗回放播放器打开两份 JSON 比较。缺弹、中心受伤或侧移未命中均拒绝，禁止以静止对照替代命中样本。

## 修改配方

内置 form 有 bat 与 scorpion。首次构建输出每只怪的 creature.json、分件 parts.png 和可编辑 parts.svg。新体型可以复制 JSON 和 PNG 到项目素材目录，按以下方式替换。也可只给 form 配套 image 换同布局皮肤。省略 kind 可为尚无玩法的新怪单独审片。指定 kind 须使用已登记的战斗身份，需要在 5 秒内触发一次真实扣血。不要套用错误的战斗身份。

```json
{"version":1,"items":[{"id":"variant","type":"creature","kind":"cave_scorpion","project":"art-source/my-creature/creature.json","image":"art-source/my-creature/parts.png","focus":"attack"}]}
```

- density 为每世界单位的纹理像素数。parts 使用原图矩形与相对矩形左上角的 pivotX / pivotY，PNG 或 WebP，每个分件四边至少 1 透明像素。
- views 分 down、up、right，left 统一镜像。每视图先声明 root 原点，再按父先子后声明关节。x/y 为相对父节点的世界单位，angle 为顺时针角度，z 从小到大绘制，flip 只翻转局部贴图。无 part 的空节点可作挂点。新怪直接编辑关节树和局部绑定。
- clips 中 idle 和 walk 循环，windup、attack、hurt 单次。keys 给 bone、frame、x、y、angle，带 view 的键叠加在共享键上。新动作可直接在审片器选择。回放中出招由生产战斗时钟驱动，最后 0.1 秒为回收。
- 可选 reach 给 base、mid、tip 和两节等长 span。两节沿局部 +X，针尖在 tip，禁止平移中节和末节。preview 是单独审片的示例锁点距离，实战用怪物原锁点。超过可达距离时保留原骨长，命中抽检误差超过 0.1 世界像素则拒收。
- CLI 验 JSON 和部件，Chrome 检查半帧、根锚、透明边、首个实际扣血 tick。收录前人工判断动作质感、穿插和风格。场景注册与玩法验证独立处理。

## 正式游戏接入

用户要求接入且审片通过后执行 `pnpm art:factory stage-creatures <批次名>`。仅在本地登记已验收且有回放命中的野怪，更新现有同种皮肤。先查看该批次全部 kind，确保每项都在本轮范围。保留旧图集及其他种类。资源由 assets 的租约持有，使用现有 creatureSkin、creaturePose、creatureLayers 和 paintMonsterAction，无需手改角色专用渲染分支。

执行 `pnpm test` 和 `pnpm build`，用 `node tests/e2e/creature-rigs.mjs` 验证首批蝙蝠、蝎子和回退。新体型应增加对应出生点的实战样本。检查两档横屏的实景尺寸、层级、锁定、命中、主动躲避和旧资源回退。记录实际覆盖的敌人，不能把样例通过计作整批实装。
