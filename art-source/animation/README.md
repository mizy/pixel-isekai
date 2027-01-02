# 动作源

| 目录 | 所有权与扩展方式 |
|---|---|
| rigs | 男、女五向骨架和剑术绑定。换主角分件后经 tools/art/hero-four/preview-rigs.mjs 刷新握点骨架 |
| locomotion、life、combat | 每类按 female、male、hero 拆分，新增同骨架动作放入单独的动作 ID.json |
| combat/sword | 单手剑模板、身体曲线和步法。新增同类模板由 templates.mjs 自动发现 |
| combat/two-handed | 双手武器姿态、关节求解、跳跃衔接，外观在 ../weapons/swords |
| expressions | 说话、眨眼、思考和惊讶时间参数。不同脸型只标注不同锚点 |
| story | arrival、guild、sword-lesson 等具名片段，保留事件、道具和遮挡顺序 |

五套体型的待机、步行、奔跑由 [gaits.mjs](locomotion/gaits.mjs) 分别控制。步幅、摆臂、屈肘和起伏的数值对依次为步行、奔跑。人体比例只影响骨长与挂点。步态按体型 ID 选择，衣服和角色 ID 不参与。标准女性轻收手臂，前臂延后跟随，高挑女性步幅更长且躯干起伏更小。新增体型需指定步态，可显式复用已有配置。修改后运行 `node tools/art/hero-four/publish.mjs` 和 `node --test .agents/skills/pixel-benchmark/scripts/locomotion.test.mjs`。

普通动作参照 [idle](locomotion/female/idle.json)。提供 down、se、right、ne、up，每向包含正整数 duration 与非空 tracks。关键帧用毫秒，数值有限且时间有序。同一目标骨架的 ID 跨目录唯一。普通动作自动进入烘焙输入，触发条件归调用方。

单手剑新增 JSON 文件以文件名为 ID，提供 name 和非空 steps。参考 [starfall](combat/sword/starfall.mjs) 的数值。每段提供 name、dur、hitAt、distance、trait.hold、keys。keys 每行 15 列，依次为相位、髋水平位移、下压、躯干倾角、上臂角、前臂角、副臂角、拖尾、步幅、抬腿、侧倾、正面上臂、正面前臂、剑角和瞄准权重。相位必须含 -1、0、1。专属逻辑需要单独实现和验收。

[重建与验收](../actor-parts/README.md)统一生成 public/assets/actors/motions 中的动作矩阵及 src/assets/atlases 下的主角、剧情、表情和武器表。只读取烘焙结果的游戏不加载原始工程。Studio 使用同一采样和武器片段，预览节奏可不同于正式战斗规则。新增动作不自动注册玩法。
