# 240 沼泽蟹 · 高清分层候选

**只完成原画/分件/绑定、7片段动作数据与旧游戏真基线。** 共同美术工厂尚未推送远端主线，等待正式审片、回放、登记和实战；没有写正式新图集或标记实装。Dot 源候选基线 3c39afdb00790562c60a716d6f358825cf33c899。

- 参考原 `public/assets/monsters/marsh_crab.png` 红褐大螯、扁甲、琥珀眼和菱形背纹，原创三向青灰扁甲、铜红甲壳大螯、独立眼柄与眼球高分透明母版。36个可编辑源件在source/pieces，4× atlas 576×452 含45独立贴图区（含8较短远侧件和静态投影根）；各视角35节点、八走足两节、两螯分别肩—腕—钳掌—活动钳指、两个独立眼柄，背部原色菱形不是发光。保留旧影源与原玩法，左向镜像由正式工厂完成。
- [首稿静态组合](verification/bind-guide-initial.png) · [降低身体、缩小前后螯朝向角，改善接地和钳指连接后的组合](verification/bind-guide.png)。放大原画静态构成检查，不是工厂或实际新骨架战斗。
- [844旧出招](verification/baseline/844-marsh_crab-stand-windup.webp) · [568旧夜间真躲避](verification/baseline/568-marsh_crab-dodge-rest.webp) · [旧数据](verification/baseline/receipt.json)。原始Chrome截图以无损WebP保存、像素逐点一致。原出生(208,84)受控合法起点，两尺寸原生站吃8/真触控避开0、原地攻击、原锁点与提前无伤均验证，844实际输入击败，保留原120度前扇半径30与原时钟。后侧安全位还需新接入后真实专项核验。

## 动作
idle眼柄和两螯错拍、walk横移八节足交替；windup 0.50秒两钳一高一低开合，attack 17帧/40fps，第0帧承接蓄力末，帧12真实原结算双钳合拢，16收回；hurt缩眼/螯，death侧倒松钳和side_return横移折返仅候选片段未触发。根固定、无新增碰撞体、伤害区或重复运动。独立真实钳指纹理而非旋转整个成品图。

用源打包复算：`uv run --offline --with pillow python art-source/creatures/marsh_crab/prepare_parts.py`。
工厂同步后配方 `scripts/art-factory/recipes/dot-240.json` 通过原工厂 build/verify/review/fight 后才 stage，并用 `tests/e2e/dot-creatures-239-240.mjs .verify/dot-239-240-registered --rig` 验证真正读入图层、两档实际游戏输入、三种朝向、贴图损坏、前后原伤害与性能；不能用旧图或其他物种通过。正式公共问题按原分工交Codex，不复制/另造工厂。
