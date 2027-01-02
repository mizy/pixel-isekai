# 木轴水车 · 五样板 4/5，正交转动候选

原有 travel-structures 水车是斜向设计，原图及历史证据全部保留。为避免旋转一张已压扁的侧透视 PNG，新增真实四分区画稿：平面圆轮、A形支撑、木叶片材质、固定铁轴端。四张是真实纹理，不是几何手搓特效；旋转组件作为一个L1功能单元、前后固定支撑依据真实遮挡分层并复用同支撑纹理，不逐片拆资产。源轮盘直径 590×596，圆度宽高比0.9899。地图正向零偏航，垂直轮平面先旋转再按正交投影；仅本候选采用45°投影参数，未推断整个游戏统一俯角。

- [原生场景](preview/native-yard.png) · [实际相位0](preview/phase-0.png)、[相位6](preview/phase-6.png)、[相位14](preview/phase-14.png)、[相位22](preview/phase-22.png) · [实时可操作审片](review.html)
- [原画及四纹理来源](source-manifest.json) · [MZ Animate工程](project/project.json) · [正交映射与几何配方](motion.json) · [实际质量证据](preview/wheel-quality.json) · [真实独立影验证](preview/shadow-quality.json)
- 使用**正式 MZ Animate SDK inspect 成功**的4秒24fps循环工程：连续角度轨道 wheel.r，真实采样96帧×(1×、工厂3×、4×)，所有角度和轴心不漂；固定支架对应像素0变化，移动范围外0变化，0/360°首尾像素精确，静态态不转。最初3600ms不能整除24fps帧长，原生inspect拒绝duration，修正4000ms后正式MZ inspect通过。仅测试相位，不提供缓存96帧。
- 两真实轮面 + 12径向叶片实时仿射投影共享四张实际纹理；4×理论RGBA **211584B（0.202 MiB）**，与48张256²整帧的12MiB比较小约59倍，不需要常驻整帧。不是正式GPU性能数据。投影支持线均按实际可见水平/竖直边人工标注，主线≤3°门禁通过且故意偏斜被拒。轮面中心与椭圆尺寸稳定，3×静态真实Scene Kit批次 ee043f106310d323，显式逻辑 anchor[32,58]→native[96,174]；原生L2三层和L3重新逐层重组与导出0像素差，直接连画与独立层再叠仅4×92像素、最大通道2，轮廓IoU1。
- 真实河岸地表、轮盘可选动态/静态、固定接触影：1×、4×前后两支撑共144个支撑采样对应覆盖100%，独立投影源自真实静态轮廓；动态审片以实际每帧合成alpha做实时近似投影，可回退静态cast，不声称正式世界光照。候选局部占地阻止角色穿水轮，故意穿越113点75碰撞；并非正式物理/导航。
- 双宽真实Studio 1440/390：三不可盲换层隐藏恢复、L3、实际实时共享四纹理、静态停止精确、动态影控制及速度切换全部无页面错误；Canvas CPU提交耗时P95约0.4/0.2ms（各78帧），**非实际GPU完成时间或千实例性能承诺**。

复现从仓库根：本目录依次运行 pack.py、build.mjs、shadows.py、build-plan.mjs，执行 node tools/scenes/build.mjs <目录>/kit.json > <目录>/build-receipt.json，本目录再运行 check-native.mjs、check-shadows.py。工作台5317和本目录静态HTTP 5318开启后运行 check-browser.mjs。正式benchmark参考与主游戏运行时接入仍由用户/主会话验收，不挪用旧图当新标准。
