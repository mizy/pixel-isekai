# 角色与骨骼

本页维护存量角色工程和 NPC 自定义动作。新高清角色制作见[角色工厂](../../pixel-character-factory/SKILL.md)。

## 高清居民

先读[人设生产与复现](../../../../.agents/skills/pixel-character-factory/references/pipeline.md)。已有定稿保留身份与服装。地图分件保留像素轮廓、俯视比例和小尺寸可读性。对话近景参考《Re:从零开始的异世界生活》《路人女主的养成方法》和经典日系动画的细线、通透眼睛和分层赛璐璐光影。使用本作原创角色、城镇职业和已建立的服装材质，避免照搬别作角色与标志。主光从左上，亮部偏暖，暗部偏冷。用已有衣领、围巾、徽饰或织边表现职业和世界观。

人形从完整全身原画开始，审过五向站姿后拆件补绘、标注骨点和重组对照，通过后才套动作并绘制正脸闭口近景，四足走独立模板。使用稳定 ID，禁止因同名或共用头像格覆盖其他身份。审查闭口、眨眼、说话、思考和惊讶，检查对话结束、跳过文字和再次进入。候选在角色工厂同一项中审查，脚本通过后仍需审美验收。

## 角色装配

`pnpm studio:ai schema` 查询实时命令。`pnpm studio:ai new .verify/base.json` 创建现有主角基础工程。需要重新切分部件时运行 `pnpm studio:ai kit .verify/base.json .verify/cut-kit`，按输出模板制作 256×576 三视图透明部件表，执行 `pnpm studio:ai bind .verify/base.json parts.png .verify/skin.json`。图片相对工程目录。单独附件可以直接在配方 ops 用 bindImage 导入项目根目录下的 PNG 或 WebP。不要改变已经确认的主角身份。

```json
{
  "version":1,
  "items":[{
    "id":"watch","type":"rig","name":"巡灯","focus":"salute","grip":"lamp",
    "ops":[
      {"op":"target","actorId":"torch-guard","cell":21},
      {"op":"character","weapon":"none"},
      {"op":"addBone","id":"lamp","parent":"near-glove","label":"灯"},
      {"op":"bindImage","id":"lamp","image":"tools/art/courier/lamp.png","pivotX":8,"pivotY":1},
      {"op":"setView","id":"lamp","view":"up","order":"back"},
      {"op":"addClip","id":"salute","name":"示意","base":"idle","fps":12,"frames":16,"loop":false},
      {"op":"setKey","clip":"salute","bone":"near-sleeve","frame":0,"angle":0},
      {"op":"setKey","clip":"salute","bone":"near-sleeve","frame":6,"angle":-52},
      {"op":"setKey","clip":"salute","bone":"near-sleeve","frame":10,"angle":-45},
      {"op":"setKey","clip":"salute","bone":"near-sleeve","frame":15,"angle":0}
    ]
  }]
}
```

省略 project 时使用工作室基础剑士。使用已有工程时指定 project，例如 `tools/skeleton/studio/courier.json`。项目 cell 选择基础皮肤，target.cell 是候选槽。演示槽位不能直接视为生产可用。新独立住民用空闲的 16 以上槽、独立 actorId 和 idle 动作。wearable 随掌心挂载时用 near-glove，避免与原武器重叠。固定照明挂件与挥击刀刃的手腕旋转不同。

动作时钟与锁脚见[动作导演](animation.md)。示例见[角色配方](../templates/character.json)。

## 交付契约

交付 project.json、actor-rig.json、可选 actor-N-parts.png。无新增部件时复用基础皮肤。审片调用 assets 公开 loadActorRigs 和 animation 公开 sampleActorRig、drawActor。可回放的 resident 使用现成仿真数据和 tools/replay/paint.mjs，只在呈现副本中换外观。不能据此推断 NPC 已入地图、AI 已接入或打法改变。

正式集成时将审核过的部件放到 public/assets 下，把 descriptor.image 设为相对该目录的路径。沿用 createAssetLibrary().acquire(sources)，结束时 release。加载前合并原有来源并核验槽位冲突。同名烘焙动作优先于骨骼，会遮蔽实时动作。需要重绘参考时才用 studio:ai export。不要默认同时安装同名烘焙包。
