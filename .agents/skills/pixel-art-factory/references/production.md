# 骨骼与动作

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

## 动作导演

- 角色参考空间宽 86，脚底原点 (64,103)，向右为正 X，向下为正 Y。下、右、上三视图，左向镜像右向。setKey 的 x、y、angle 是局部修正，角度用度。父级位移只继承一次。用 setView 纠正背面绘制顺序与左右手穿插。
- 先设计支撑脚、骨盆转移和胸肩反向，再做肘、腕、握柄和末端。披风、头发、衣摆稍滞后。英雄三段斩分别试重心前移、反向回拉与下砸。挥空保持轨迹，受击火花只服从真实结算。战斗规则掌管速度、判定、无敌和伤害。
- 绑定现有 strike1/2/3 时沿用游戏的 strike 相位。相位 0 对应关键帧 max(1, round((frames−1)×0.45))。回放按实际战斗时钟，独立审片按素材 fps。自定义手势用 customClip 传 id 和 seconds。
- grip 指始终显示且绑定近手的附件层。误差上限 0.1 世界单位。指定 locks 数组检查接地，例如 `{"clip":"beacon","dir":"right","joint":"nearFoot","start":0,"end":19,"px":0.25}`。阈值使用 sampleActorRig 比例 1 的坐标。跳跃和真实换步期间不要锁脚。未指定的接触不能称为已验证。
- 全动作检查四方向的整数帧和半帧、纹理边界、层变换及真实 motion 选择。检查命中前一帧、当帧和恢复段。多人遮挡时在单人模式先判定动作，再看回放的真实可读性。

## 交付契约

交付 project.json、actor-rig.json、可选 actor-N-parts.png。无新增部件时复用基础皮肤。审片调用 assets 公开 loadActorRigs 和 animation 公开 sampleActorRig、drawActor。可回放的 resident 使用现成仿真数据和 tools/replay/paint.mjs，只在呈现副本中换外观。不能据此推断 NPC 已入地图、AI 已接入或打法改变。

正式集成时将审核过的部件放到 public/assets 下，把 descriptor.image 设为相对该目录的路径。沿用 createAssetLibrary().acquire(sources)，结束时 release。加载前合并原有来源并核验槽位冲突。同名烘焙动作优先于骨骼，会遮蔽实时动作。需要重绘参考时才用 studio:ai export。不要默认同时安装同名烘焙包。
