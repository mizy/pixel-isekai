# Cethiel × 原创 · 开源武器原子补充批

用户明确认可 Cethiel 武器库作为补充，但原创原子为主线，保留现有原创资产。4 幅不同 Cethiel CC0 奇幻贴图，保留各自未经改写的原始 PNG，做 8 个纹理视觉部件（2 剑刃/连饰护手、2 握柄/尾饰、2 杖冠、2 杖身）。独立上/下件可与本项目此前的原创原子混搭；32 个输出外观中 8 个纯开源搭配、16 个开源与原创混搭、8 个此前原创组合仅对照，不计额外原子；4x 源像素有效密度≥4，不用低清放大冒称高清。

只处理虚构游戏美术图层；无实际器具设计或技能特效，未改数值、掉落、正式装备、角色工厂、共享骨骼或游戏运行代码。预览的实际骨骼基于已发布 main，**主会话正在重建的 2.8 头身新角色不能提前声称已验收**；素材共用现有视觉接口，后续新骨架接入时再验证视觉比例。

来源：Cethiel，[Weapons Collection](https://opengameart.org/content/weapons-collection)，[Swords Set 2](https://opengameart.org/content/swords-set-2)，[Swords Set 3](https://opengameart.org/content/swords-set-3)，[Magic Staffs Set 1](https://opengameart.org/content/magic-staffs-set-1)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。下载档案完整 CRC 已核验，原始 PNG 与作者发布页、许可链接、档案链接、原包及文件 SHA256 记录在 source/*.json。脚本复用原始存档可离线重建。图稿改编内容为原图透明裁片、视觉接缝对齐和等比密度采样，不引入新绘画。原始开源素材仍遵循 CC0，不对本项目自己的素材主张相同许可。

预览：review.html；asset-manifest.json 记录部件坐标、裁片、源密度、组合哈希/覆盖；native-report.json 验证实际主线挂接；verify-report.json 为 Workbench 和离线预览验收。

验收入口：`uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-cc0-cethiel-weapon-atoms/pack.py`。原图保留在 source，原档案仅用于首次建立收据。下件去除与握持区域不连通的护手碎片，完整轮廓仍见原图和上件；不生成补绘。 `node art-source/chapter-one/A-cc0-cethiel-weapon-atoms/native.mjs` 验证现有游戏八向采样。MZ Animate 原始杖件候选为四个静态可编辑工程（factory-build.mjs，指定 MZ_SDK），剑为四组已存在武器工厂组合候选。魔杖工厂的运行时整图替换接口未开放，本批没有绕过主代码接入；动态挂点由实际 native starStaff sampler 的视觉层替换检查。已保留第一轮整图候选超时结果为此限制，最终以静态原子入口和原生八向采样验收。
