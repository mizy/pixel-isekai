# 星雨、山脊、沙行与工匠 · 男女共用头部原子

本批四个新的独立头部装备：星雨法帽（布料、宽檐与晶饰），山脊卫兵轻盔（独立额片、侧卫、金属），沙行旅巾（多层亚麻），工匠护目镜（皮带、黄铜、玻璃）。每件五真实源向，20个独立透明原稿，其他3向由现有镜像机制派生。两原图来自内置原创生图，共享帽槽不是全头贴图；男女同一个原子而非专用重复计数。

- source/ 两张高清透明原图；atoms/ 按真实alpha连通域分离，保存20原料、同源1×/4×直接采样；asset-manifest.json 包含原始SHA、切框、源像素尺寸、本次新共享装配kit映射及底层男性实际1.16比例换算，源图可独立重新绑定。先确认主会话最新 town-kit.json 与男女素体共享合同；不写共享代码、角色登记或主会话文件。
- 初版目视宽檐法帽在男体的舞台顶距偏小、护目镜略高；调整法帽高度与护目镜体积后重新实际验证。实际 hat 共用slot，源 town-kit names/views 候选只临时追加到独立 Chrome 的两GET响应，不修改当前工作台或游戏资源。现在真实 Studio 的新三栏工作台经实际候选卡点击和选择，男女均试穿罗兰/米拉既有原装，另外两种共享发型。即使工作台把注入候选显示为已入库，其实仅验证隔离数据，尚未正式登记。
- fit-check.mjs 真正共用渲染入口（wardrobe-sources → loadAssembly → sampleActorRig/drawSkin）。男女×4帽×2发型×4动作×8向×3相位=1536帧，512组每组3唯一；两体型×4帽深蓝发×待机/跑步20连续帧=320全唯一；共1856实际原生样本，无裁切、0页面错误。真实8候选交叉体型截图。主会话跑完后另修改正式罗兰头盔位，实际72帧新版本代表复测与全量原样本byte相同；共享数据快照未变。准确SHA在 preview/fit-report.json。
- review.html 双体型、双发型、四件、八向、四动作，匹配条件下20真实连续帧、两体型的八向实际原生接触图及20原稿放大，1120/390双宽离线操作验收。直接从实际1080×680画布固定裁片53%采样，使用高质量 WebP 色和 exact alpha；原图保真无损。
- 第一阶段72项已合入main。本批4计入用户20:22批准的60角色装备独立原子计划帽类首批，后续优先面部与发型；本分支候选不是正式登记。

重现：本目录 python pack.py <private-snapshot-dir> <temporary-dir>（Pillow、NumPy、SciPy；snapshot含实际 male-base/female-base/town-kit/cast JSON 和实际图集）；仓库根 node art-source/chapter-one/A-male-headwear-v2/fit-check.mjs <main-checkout> <temporary-dir> <snapshot-dir>；本目录 python preview.py <portable-html>；仓库根执行 node art-source/chapter-one/A-male-headwear-v2/verify.mjs <portable-html>。
