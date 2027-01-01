# 晨钢巡卫 × 暮叶斥候 · 男性装备原子

2套不同设计，6个真正独立装备槽组：晨钢/暮叶各上身、腰部和腿靴。银蓝金属层甲、暗青布和叶纹，对比棕色皮革缝线、菱格衬衣、皮革腰封和软旅行靴。上身包含身片、单上袖、单前臂护具/手套；腰部是完整独立纹理；下装为单腿靴，非成对腿。五原始方向×每套5件，共50个独立原创源。暮叶的右后源实际鞋头朝左，保留原图并在裁片上统一水平反射正确朝右，在 manifest 记录，不把派生反射重复计数。镜像另外三向由现有工厂完成。

- 两张1254²真实透明原创图集；每个原子按真实alpha连通域裁出，原尺寸、原SHA、原图坐标、方向归一、透明raw、1×/4×直接源采样完整。4×以实际原始分辨率限制逻辑尺寸，不计上采样。
- 每个上身挂到 native body/nearArm/nearHand/farArm/farHand；腰部按实际六段裙摆 UV 原图连续带分配；单腿根据现有 native 正背整体以及斜侧分开的腿和脚部骨骼拆分，共用关节及原生 pivot/目标盒。前后两侧用必要对称镜像，原子数不重复算。
- `asset-manifest.json` 提供独立源路径、引用目标骨骼、对应原图局部裁区、镜像、尺寸、锚点等；`pack.py` 仅生成私人临时候选 atlas/index，不复制主会话的原始角色整套资产进本分支、不改其尚未提交的工作台。
- `fit-check.mjs` 只读真实当前工作台 `/wardrobe-index`，校验罗兰男性目标骨骼引用与快照一致，将两个候选槽组数据通过独立 Chrome 浏览器请求拦截临时追加，实际 native assemble 走原生 action；头部沿用罗兰原生头部，未经新美术登记。8独立混搭×3动作×8向×3相位=576实际原生画布帧，每组三个不同；两匹配套装×3动作×20连续=120额外实际帧全部不同。共696真实非裁切样本。0页面错误；真实两套八向图与实拍工作台截图。
- `review.html` 交付预览全部8套混搭、8方向、3动作、两匹配套装连续播放与50个原始透明素材放大；显示原生实测画布裁片60%重采样、高质量WebP完整alpha，非伪造动作，也不宣称正式登记。便携版由 preview.py 生成，原始色彩PNG等效无损WebP嵌入。1120/390两宽离线验收。

重现：在当前工作台GET授权 `/wardrobe-index` 快照保存到临时文件；`python pack.py <index-json> <temporary-directory>`（Pillow、NumPy、SciPy）；仓库根 `node art-source/chapter-one/A-male-patrol-scout-equipment/fit-check.mjs <main-checkout> <temporary-directory> <index-json>`；批次目录 `python preview.py <portable-path>`；仓库根运行对应 `verify.mjs <portable-path>`。
