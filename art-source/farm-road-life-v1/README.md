# 农田与北山道 · 原创生活景观第一组（121–128）

用户希望地图有更多真实原创资源、自然动画和互动细节。两处原有封闭农舍不再复用城镇民居；新麦秸茅屋和风化青瓦农舍原物理6×5 footprint及原脚锚保持。四处原来的简单地板工作痕迹用新织晒垫、簸箕、草绿晒布和卷边谷垫取代；晒布右端小幅随风。北山道只在原分叉、真实断碑底座和原有两盏灯下放低反差碎石/接地石圈，不新造路、灯、石碑、障碍或POI。农田土垄边缘泥色只画在原存在且通行的14个干土格；原始农田没有真实灌溉渠，不造新水渠/伪道路。所有原生地形分类、实体/碰撞及首战原怪物刷新点无改。

内置 image_gen 原创图集 original-atlas.png（1287×1222）完整保留，九件实际源PNG和source/runtime SHA在baked/manifest.json。运行时九素材共161284B，房屋为q94近无损WebP、透明通道逐像素等同源，深绿底合成PSNR39.17/40.27dB，其余地板均无损。原全部公共素材保留。生成brief：two original rural farm cottages thatch/sage slate, woven grain drying mat, low winnowing basket, sage cloth, rolled grain mat, pebbles, flat stele foot stones, flat lamp contact stones; warm straw, sage, weathered slate; consistent top-down anime isekai noninteractable scenery. 可用 python scripts/ai-art/farm-road-life-bake.py art-source/farm-road-life-v1 public/assets/ai/env/farm-road-life 重建。

## 状态（云端候选）

云与 Mac 短暂断连时从精确已发表的分支 9bf1f92 独立读本实现，未覆盖同时在 Mac 上的工坊/塔任务，无远端写入。typecheck、2256文件26域架构0违规、farm-road-life/farmstead/north-road 10/10；实际源码原生地形及scenery Canvas2D painter通过两种视口20配对截图，9新素材已加载、晒布两帧不同，旧真实断碑仍在原位。verification/* 是真实源渲染器视觉检查，**不是完整可玩WebGPU游戏截图**：云浏览器无WebGPU adapter，需移回Mac按真实生产四门验证及 tests/e2e/farm-road-life-visit.mjs（原新档路线、三原史莱姆、两农舍真实路径、原断碑真交互和回环）确认后才能勾121–128及精确门禁推送。122原无真实水渠应标部分，不画虚假渠道；其余现场实证前不勾选。

## Mac 实际生产验收（2026-12-29）

已将独立云补丁校验 SHA 后并入独立工作树，十项专项和生产 build 通过。568×320、844×390 两个真实 WebGPU 游戏新档均通过触控路线，三只原始史莱姆保持可见（无生成/传送怪物）；农屋前沿两扇封闭门、簸箕和谷垫、既有农田入口与泥边可读；真断碑交互获得原有 +2 墨滴，沿原北山道回环返回，主线仍为 0，金币不变，未添加新碰撞或第三出口。测试受控设定新档、昼间时钟、角色血量及农田/北山道两次定位，之后实际触控移动，未把此测试描述为完整新手战斗通关。actual-touch-receipt.json 和 actual-* 为完整游戏实拍；先前 native 图仍保留。122 未造水渠，124 的谷垫和回农田入口已完成，尚未从农田入口完整走回镇，暂记部分。

新增双尺寸四室实际进出、市场站点及原点回归通过。
