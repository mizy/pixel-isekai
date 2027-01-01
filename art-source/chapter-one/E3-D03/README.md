# E3/D03 格伦 · 铁匠锻打

**独立八向候选，自检完成，待全量统一审核；尚未接入正式游戏。** 沿用原格伦住民4、原头像和铁匠铺锻台、炉火；不更改实际房间位置、授剑规则、灯光或玩家物品。

- 原创 SE/NE 头部原稿（SW/NW 对应镜像且各自独立骨骼），工匠锤及金属火星纹理保留于 source/，各方向保持正式原来人物部件和枢轴。32位透明像素裁切由 pack.py 复现。原 anvil/hearth 完整像素转换 PNG 保留，炉火脉冲只取原炉口高亮炭火，使用局部纹理透明度，不创建全局光源。
- 八个 MZ Animate 可编辑候选工程，真实肘腕骨骼、脚底锁定。每向预设固定锻面位置，求解锤击手腕姿态，560ms 锤头打击面与原锻台可见顶面接触后才有星火、炉内短脉冲，随后回弹、消退和收势。取消不会触发，脚底和握点无漂移，接触最大误差 3.717e-09px，接触外最小距离 3.31px（40ms真实采样）。共 400 真 SDK帧，自审16独立clip，另保留原稿和切分凭证。不是正式场景8个锻台位置，而是八向独立工位审样；实际地图仍保持原位置。
- 844×390、568×320 独立HTML真实Chromium核验9canvas、8方向换位、原速/慢速/逐帧、取消切换、无页面请求错误。最新主线47da8f0c实际美术工厂双宽八向两动作均呈现不同帧（32项），工厂截取含八向及东向单放大、真实播放进度约0.56s；工厂候选并不代表游戏实装。
- 审样限制：D03的检查武器/授剑原有演出直接引用，不增加新奖励、剧情判定或重复旧授剑，真实剧情与工位遮挡留给全量统一接入验收。当前游戏共享运行代码未动。

复现：游戏根目录依次运行 python3 art-source/chapter-one/E3-D03/pack.py、node art-source/chapter-one/E3-D03/build.mjs（空工程目录）、python3 art-source/chapter-one/E3-D03/pack-review.py、node art-source/chapter-one/E3-D03/make-review.mjs、DOT_CHROME=<Chromium路径> node art-source/chapter-one/E3-D03/browser-check.cjs，最后重新生成HTML以收录截图。中间.frames/.review-data不重复入库。
