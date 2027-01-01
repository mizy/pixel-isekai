# NPC 湖畔及法师衣装 · 批次 04
当前真实角色工厂三名既有女性居民装备差异化：
- 补网人芮娜：新潮织高领上衣及独立袖、职业围裙与防水绳结靴。
- 晒网人缇雅：新雾蓝披肩短衣、湖畔布裙，与芮娜复用防水靴。
- 学徒法师露娜：复用第一期已验收月华上衣、月华裙与软革鞋，并用此前独立星雨法帽。仅重新挂点与现行共用图集，不重复记数。

合计 5 个新原子、35 个真实五向原稿裁片、85 个挂点（含四项旧资源）。靴子来源的前斜/侧/后斜朝左，因此镜像校正方向；真实五向轮廓各自独立，不把侧面重复冒充斜向。其余三方向为原生镜像。

母版共用配件数据已从旧 female-base 分离成 parts/common，body 和 motions 单独，当前分页图片路径为 actors/parts/<page>.webp。此批通过原生 importAtoms 实际导入校验，结合公共 parts/common.guild 真实锚点、独立 page PNG/JSON，临时生成 current town-kit 与 cast，仅由隔离浏览器 GET 渲染，未修改 main 或 public。上一批独立绑定也转换为原生可接入 page，见 art-source/actor-parts。用户合入后主会话可在当前原生工具导入，正式挑选搭配及 cast 仍由主会话维护。

重建：本目录 pack.py REF DEST（REF 含真实当前 common.json；生成 dot-lakeside.png/json）。import-check.mjs MAIN DEST RUNTIME 使用 MAIN 的实际 importAtoms，不写 MAIN。独立根运行 fit-check.mjs MAIN RUNTIME SNAP、motion-check.mjs，再从本目录 preview.py；根运行 verify.mjs。SNAP 复制当前 public/assets/actors 下男/女 base、城镇 kit、cast、parts/common、motions，保留精确文件摘要。源图与独立透明部件、绑定均保留。art-source/actor-parts 中 source page 是同图的可加载打包，不另外计新资源。
