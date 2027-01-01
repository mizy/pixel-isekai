# D18 梵恩 · 原迷路旅人身份高清化与八向生活表演

独立原稿候选，未接入正式游戏。当前main v1.16.0 044b3a3，原 `traveler_forest` POI是同一梵恩，原森林(258,168)及归镇角色/路标状态使用原逻辑，禁止新增第二位旅人或重复奖励。原C04首次台词、给药/指路、受助休整、归镇及原罗莎回响保持。候选的折叠纸地图是道具纹理，不是实际导航地图。

- 依据原破草帽、蓝衣和棕包小人，原创同一梵恩五个真正头部角度（含真实东南、东北）＋三角度蓝衣躯干和原始背包，以及手持纸地图。用原居民12肢体分件和骨架重定向；第一遍发现背向原腿颜色偏红、袖色过亮、地图偏小，修正为一致棕灰裤靴、深蓝袖和明确的双手地图。保留原面料细节，不重复创造公共骨架。原透明原稿及全部裁切来源、原组件边界、pivot 在 parts-receipt.json；512×512透明头像同一人物。原草帽和背包朝向一致。
- 八独立真实方向 MZA 项目，各六段原地、两步走、交谈、坐下休息起身、双手打开地图、提前取消，1400原生25FPS样本。站/走支撑0px漂移，腿关节连接最大0.155px。根据两臂可达区域确定原纸图持点，纸图宽28 HD px，320–890ms双手接触窗口内最大握点误差0.309px，原取消全程 map alpha0，无虚假展开/交付。其他状态不显示地图。不包含新存档进度、NPC迁移、药水或奖励。
- 真实新版工厂同一目标 `traveler_forest`，角色＋头像两个记录不是两个人。两宽实际六动作×8向=96组合，切向变帧及原生各方向核对，头像实际预览成功；零页面错误。单独 review.html 内嵌真实原生采样、头像及两宽截图，方向、逐帧、原速慢速实测通过。未声称游戏已经更新角色。
- 正式接入须守 original forestTravelerPresentation：原 unset/helped 才显示林边旅人，directed/rested 保留原路标；原归镇场景绑定原 page_return，不重开角色或状态；参考 identity.json。

重建：游戏根目录 `python art-source/chapter-one/D18/pack.py`、`node art-source/chapter-one/D18/build.mjs`、DOT_CHROME实际运行factory-check.mjs、`python art-source/chapter-one/D18/pack-review.py vann`、make-review.mjs、browser-check.cjs。中间帧不提交，原稿与真实审片保留。
