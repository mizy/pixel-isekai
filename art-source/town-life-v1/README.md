# 晨星镇生活美术 · 原创资源第一组

2026-12-29 用户要求城镇美术不要只沿用旧素材，增加动画和可交互性。这里从一张新生成的 3×3 原始透明图集开始，保留原始图、裁切源 PNG、精确 3×运行时 WebP 和落脚锚规范。旧场景、旧资源及原 atlas fallback 全保留。

## 新原创资源（9 个，24 万字节运行资源）

| 素材 | 游戏落地位置 |
| --- | --- |
| 紫白花店、薄荷炼金摊、砖红面包车、面包木桶台 | 原四座市场摊位，沿用原脚锚和原碰撞；没有虚假售卖/顾客 |
| 层架花盆、公会星徽招牌、蓝垫阅读木凳、苹果布箱、草药浇水花槽 | 五处原有装饰位置，替换旧外观，不叠遮挡层 |

动画：花店一片缓慢飘落花瓣、炼金瓶两点微光、原晨星喷泉的水花/波纹、南街原彩旗下摆随风摆动、花槽水龙头缓慢滴水。每种独立而稳定，沿用已存在的可见区时间帧缓存；8 fps环境动画/低档4 fps，不引入独立循环、状态或模拟。花槽使用现有世界物件交互协议，触控后产生浇水提示及水滴粒子，HP、金币、墨、任务不变；MP只随既有自然恢复变化。原晨星喷泉仍能按原规则恢复HP和MP。此前考虑让旧水井可调查，实游发现井被民居遮住，故取消不是新增假交互，改用画面中清晰可见的花槽。

生成方式：内置 image_gen，原始图 `original-atlas.png`。裁切源3x可重建 `python3 scripts/ai-art/town-life-bake.py`（Pillow、cwebp）。源透明区仅清理由生成器遗留的低alpha (<16) 噪声，原件保持未修改；逻辑宽度按原物件尺度，原足锚与地形不变。全部九个运行资源都在 `public/assets/ai/env/town-life`，由原 env 清单直接加载。原图 SHA 与运行文件 SHA 见 `baked/manifest.json`。

生成 brief：original isolated transparent 3x3 RPG sprite sheet; bakery cart, mint alchemist stall, lavender florist, tiered terracotta planters, navy-gold guild sign, honeywood reading bench, apple crate, bakery barrel, stone herb trough; anime isekai warm wood, cream, teal, stepped fine pixel clusters, 3/4 front/top camera, same lighting, no text/UI/background. Nine original art pieces, no borrowed sprites.

## 真实游戏验收

`tests/e2e/town-life-visit.mjs` 分别在 568×320 和 844×390 实际生产构建，用受控相同起始/时间、同一合法坐标对照前后各六个镜头（24 张），并核对 WebGPU使用的 5 个真实时间帧源像素不同、9个真实资源加载。两档实际点击新花槽和原喷泉，现有原交互无状态污染，喷泉真正恢复满血蓝。实际截图证据 `verification`，并非概念图或 HTML。原路线验收使用触控新档四门往返独立测试，不把受控跳点说成实际徒步。自动录屏在某些帧有浏览器灰边，拒绝将它当成最终视觉验收；实际截图及帧源验证均通过。

## 12月29 日追加 · 局部动效与实际互动

用户提出动作更多、避免静态；在原有9件源图与场景锚点上增加面包车布顶、悬挂公会牌、花箱花枝、面包桶桌布、苹果箱布角 5 种独立局部动效。固定附着边、低振幅、不让建筑或道具整体摇摆，使用原有4秒循环、8/4fps绘制缓存。两档实际 WebGPU 自然时钟每处8帧均得到6–8种像素相位，固定位置、任务、金币和墨不变；真实花槽互动不发放奖励及不改变HP，喷泉原恢复不变。三项局部及八项相关测试、架构0违规、tsc/build通过。

[20秒真实游戏录像与右侧真实放大细节](verification/extra-motion/real-town-motion-five-details.mp4) 每处32张、实际游戏 WebGPU 全视口8fps自然时钟连续录制，未自动生成中间帧；右侧同一帧真实局部放大，非额外模拟。原 Playwright 录像捕获出现灰区，未作为交付，改用实际截图等时间帧序列，已查看每段及两相位。详见两份实际验收 JSON。
