# 23 名现有 NPC 装备统一验收

> 本文记录 Dot 原分支 ebb0787b 的生产过程。原混合页和临时核验脚本已由[分类部件源和重建命令](../../actor-parts/README.md)替代。正式搭配见 [cast.json](../../characters/cast.json)。


用户要求优先补齐当前角色库缺装备，且统一结束后再发送验收。六批原子与统一分页已经准备。仅独立分支、候选配置，未修改 main 或正式 cast：20人补装备候选、3人原有完整搭配（米拉、罗兰、贝恩）明确保留。所有角色 ID/体型/脸/发保持当前配置，本轮不声称修完通用头脸或剧情动作。

- 6 个当前原生 importAtoms 分页源 PNG/JSON，55 个实际装备条目（包括既有资源重新绑定、派生与复用，非全部新资产），位于 art-source/actor-parts/dot-*.json/png。原生严格 importer 通过，完整临时候选配方 20 人。
- 本轮 NPC 新资产 42 个真正独立原子，此前4帽，合计46/60。角色差异化装备优先，必要类别超原计划不凑数。帽子可选、袜鞋可合理复用，不要求每名独造整套。
- 统一原生验收：23×4 动作×8方向×3相位＝2208 帧，736组全部3帧不同；另有23人各12帧右前真实步行连续采样276帧，共2484；无 JS/HTTP 失败，真实6个分页均被浏览器加载，原生图集与 cast GET 仅在测试浏览器隔离。结束与当前主会话相关源摘要一致。
- review.html 为统一便携总览，23角色真实中间相位画面、4动作、8方向可切换，并可播放每人的原生12帧实际步行；preview/unified-report.json 保留真正逐组 frame hash 和配置。最新实际角色工厂原生截图另外保存。卸装、公会原脸发、三角色原装保留由候选覆盖/原始配置比较确认，未正式登记。
- 主工程接入：导入上述候选源页；查 candidate-cast-overrides.json 中明确的20名角色槽位增量，保持已存在的其他字段；由主会话确认后应用。三个完整既有角色保持原配置，不动主角。新的 runtime 需要正常构建和实际游戏/剧情验证，不将 Studio 试穿等同正式发布。

## 分批详细证据
1. [格伦、巴洛、老皮](../A-npc-occupational-gear/review.html)
2. [芬、洛奎、赫克、托姆](../A-npc-outdoor-wardrobe/review.html)
3. [诺伊、佑岚、榆川](../A-npc-service-wardrobe/review.html)
4. [芮娜、缇雅、露娜](../A-npc-lakeside-wardrobe/review.html)
5. [罗莎、莉莉、薇拉、妮可](../A-npc-townswomen-wardrobe/review.html)
6. [艾拉、伊芙琳、小洛](../A-npc-adventure-child-wardrobe/review.html)

原生全量验证复现：独立根运行 art-source/actor-parts/dot-validate-pages.mjs MAIN AUG（仅读 MAIN 和写临时 AUG），复制实际 public/assets/actors 下男/女 base、town-kit、cast、parts/common、motions 到 SNAP，再运行 dot-unified-review.mjs MAIN AUG SNAP OUT 及 dot-unified-motion.mjs 同参数，随后本目录 make-unified.py OUT。主会话正在继续演进，若协议或渲染变动，重新核实，不凭过期结果冒称正式上线。
