# 245 遗迹石侍 · 正式原生异形骨架 v2
三向独立原创砂灰古石、青绿内嵌刻纹、独立左右簇和碎岩，背面无眼脸。27 原图分件 + 原图固定投影形成 28 张 4×纹理，11节点/方向，7作者动作（死亡与双簇归位是审片候选）。源透明外边低-opacity清除保留软边，材料中间调 .90，原源原图留存。
原生0.65秒蓄力，作者帧12/17于0.30s对准结算：垂直朝向分别向两侧±19，水平朝向前后分开，世界射弹脚上线10px，与代码一致；斜向只有现有离散四向模板，不冒称任意角度精确追踪。不新增射弹、几何效果或碰撞。实际双簇、中央安全和墙阻断尚待真实旧图基线、官方工厂审片与原生游戏验证。

## 官方候选审片（未登记）
无kind临时官方审片通过。原生kind正式回放固定在中心安全位置，因合法无伤而被官方“No hit in duel ruin_acolyte”拒收；保留拒收原始duel，不绕过。实际原地图双弹速度72、间隔38、中心脚上10：36/84距离站中心安全，真实触控移向侧弹8伤，844昼、568昼夜共12真实旧版场景。见 [候选审片](verification/art-only-v1/factory/receipt.json)、[真实旧图](verification/art-only-v1/game/before/receipt.json)、[原固定中心拒收回放](verification/art-only-v1/factory/rejected-central-safe-duel.json)。原生公开工厂合法命中fixture修复由Codex负责，尚未正式stage、尚未完成实装回归。

## 正式新基线 d5bab70 已接入
原候选所遇中心安全拒收被 Codex 主线公共配对回放解决。新官方工厂保留同一锁、同一双弹轨迹且中心静止完整无伤，真实横移侧弹 t62 命中8。 [正式收据](verification/native-v2/factory/receipt.json) · [真实中心对照](verification/native-v2/factory/duel-center.json) · [真实侧弹回放](verification/native-v2/factory/duel.json)。
实际同一新base两档昼夜原地图 36/84距离共12旧/12新/12单种坏贴图回退（另纸鹤与木偶坏图时石侍仍原生）；站中心0、真实移入侧弹8，双弹速度72、间隔38、中心脚上10，原锁/伤害不变。[旧](verification/native-v2/game/before/receipt.json) / [新](verification/native-v2/game/after/receipt.json) / [故障](verification/native-v2/game/fallback/receipt.json)。同自然5怪昼夜各180间隔，RAF p95 16.7–16.8ms，主callback p95 4.5→4.8/4.4→4.5ms，非独立GPU/群怪/手机证据。旧拒收候选保留，5基础态原生，death/额外仍审片。
