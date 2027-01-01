# D08/D13 · 薇拉与妮可采药

**独立候选，自检完成，待全量统一审核；未接入正式游戏。**

- 薇拉 resident10、妮可 resident14、原头像及C02三处实际herb原点位。两人的原日程、采药成功、24秒再生、库存、招手与角色身份不动。
- source/nico-and-moonlight-grass.png 原始整稿中的妮可真正SE/NE头部可用，薇拉初稿角度不合格，返工 source/vera-diagonal-v2.png；先版月光草与薇拉发色混在一起，返工更清楚的青蓝叶脉与乳白叶尖 source/moonlight-grass-contrast-v2.png。pack.py仅选合格源，保留旧原稿追溯。新叶纹理为可选候选，不修改正式拾取标记、灯光或地图。
- 同一套可重定向动作，按两人原膝、腕、可见掌纹理的实际位置独立取样，东南/东北真不同侧脸、西南/西北对应镜像+独立动作。原完整靴子在候选按原像素裁分为胫段和固定脚，屈膝和重心明显降低，裙摆随真实下蹲收拢，脚底固定；560ms手掌真实接触固定苗床叶丛才移交同一草叶纹理，保留苗床根茎（对应C02别拔根）。随后手握叶片起身，薇拉1000–1120ms另一手整理，妮可原招手继续引用。空苗床或提前取消无采摘、无叶片移交或假奖励。
- 16个真正八向可编辑方向工程（两人各8），48段正反例；实际MZA 1344帧。5ms连续采摘触点最大误差 4.019e-14px，薇拉整理触点 2.842e-14px、40ms原生样本膝胫与踝关节闭合 4.019e-14px，固定脚底与苗床零漂移。两宽独立HTML实测两人×八方向×三结果、原速慢放逐帧与跨人切换；最新47da8f0c实际角色工厂两宽×两人×八方向×三结果96项均出现动态不同像素，最新补强青蓝草色及保根后重新验收。截图明确标注独立工厂与非正式游戏状态。
- 复用原居民任务、C02真实三点、园丁照料和现有招手；真实采药判定及库存事务正式游戏负责人持有，候选只表现视觉动作，无游戏奖励。

复现：运行 python3 art-source/chapter-one/D08-D13/pack.py、node art-source/chapter-one/D08-D13/build.mjs（空工程路径）、python3 art-source/chapter-one/D08-D13/pack-review.py vera 以及 nico、node art-source/chapter-one/D08-D13/make-review.mjs、DOT_CHROME=<Chromium> node art-source/chapter-one/D08-D13/browser-check.cjs、同样DOT_CHROME运行 factory-check.mjs，最后重建HTML收录真实截图。临时.frames、.review-data不入库。
