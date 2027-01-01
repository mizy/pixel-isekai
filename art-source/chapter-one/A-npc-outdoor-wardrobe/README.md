# NPC 户外及日常装备 · 批次 02
对现有角色库真实缺口补装备，不新建角色、不改公共运行时。

| NPC | 供给 | 新计数 |
|---|---|---:|
| 芬 ranger | 复用第一期暮叶上衣、腰衣与腿料，适配现行共享骨、拆分独立裤和鞋 | 0 |
| 洛奎 forest_hunter | 苔纹皮布猎装（独立袖/护手）、猎具腰包、棕布猎裤、绑带山地靴 | 4 |
| 赫克 farmer | 补缀朴素工作衫/独立袖、种子袋腰绳、补丁工裤、泥地工靴 | 4 |
| 托姆 tom | 保留原松绿短衫、帽与发，直接引用 A-npc-occupational-gear 的 Pip 腰片、袜裤、鞋绑定；不复制文件 | 0 |

新透明五向源图 source/hunter.png 与 source/farmer.png。Finn 的一期已合格 source/duskleaf.png 通过相对路径引用，重新拆成现行共享上下腿与鞋，不能计为新资产。真五向、实际左右镜像，不画死完整人物；共 115 个独立原稿裁片（含复用），158 个当前候选骨骼绑定（Tom 三件直接引用上一批 bindings.json，不重复生成）。从真实 alpha 边缘取裁片，保持原尺寸，1×4×各自独立从原始裁片生成。赫克斜向裤真实单腿形状，在走路检查后减少过窄截断和补丁接缝。

实际 Studio 只读入口采用 MAIN 提供的 current assembly、render、clip 和原角色 cast；隔离临时 atlas 与 cast 请求，四名角色 before/after 截图和连续动作均原生采样，不是正式登记。保留用户身份与当前头部，正式接入及实际剧情动作属主会话。

## 重建
本目录运行 pack.py /tmp/SNAP /tmp/AUG，export-bindings.py /tmp/AUG；依赖 pillow、numpy、scipy。真实 SNAP 为最新主工作目录 public/assets/actors 下 male-base/female-base/town-kit 的 json/webp 及 cast.json。然后独立 repo 根目录运行 node art-source/chapter-one/A-npc-outdoor-wardrobe/fit-check.mjs MAIN AUG SNAP、motion-check.mjs 同参数。两者只进行实际 Studio GET 和浏览器隔离注入。回到本目录运行 preview.py，独立 repo 根运行 verify.mjs。绑定资产以 bound/、bindings.json 和源图/manifest 为准，不必从临时合并图集重建纹理。review.html 自包含、全方向每个角色可互动。完整临时真实帧留在本机临时目录，正式库与原图不改。
