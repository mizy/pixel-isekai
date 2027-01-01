# 森径与月华 · 新换装工厂高清帽靴原子

四组独立原子：

- 森径皮帽：软皮帽冠、橄榄绿帽带、叶纹铜饰；不同于既有公会蓝贝雷帽。
- 月华亚麻帽：亚麻衣冠、薰衣紫缎带、月纹扇形帽檐与后系带；独立造型，不是森径改色。
- 森径系带靴：厚软底、针脚、皮革、金属扣和叶绣。
- 月华软革鞋：轻薄织物绑带、独立圆尖鞋头、短跟与银月扣。

每件5个真实原创透明方向（正面、右前、右侧、右后、背面），共20张单独原稿，1×/4×直接采样，实际原始精度、裁片坐标、图集SHA完整保留。左前、左侧、左后由现有工厂镜像派生，并不把镜像或帧数冒计为原创。帽/鞋独立，不绑定指定衣装，也不改战斗/掉落/稀有度。

## 当前主会话新换装合同的隔离证明

主会话此时正在开发独立的女性素体五向/八向换装工作台，已经有 hat 和 shoes 两个槽，尚未推送到 main 的稳定版本。因此不再将新帽鞋硬塞进旧版 coat/trousers 的候选协议。

asset-manifest.json 保留按实际当前草稿的逐视角槽位/骨骼 key、候选高清纹理、box/mode 与参考 box（前/背脚与斜向/侧脚分别绑定，实际帽檐锚点及鞋底线）。素材可独立消费。当前草稿真实 layers.json/webp 的 SHA 和所用 renderer 文件摘要分别在 manifest、preview/fit-report.json 中。**没有将整套未发布素体或共享工厂代码复制进仓库。**

pack.py 只读取一份明确的主会话草稿快照，在临时目录生成独立的追加测试图集与清单；fit-check.mjs 以独立 Chrome 页面在本机只读 GET 的实际主工作台服务中拦截两个候选资产请求。真实角色工厂页面和当前实际渲染器直接绘制四组交叉搭配，不写主会话仓库、未登记正式资产，不影响其正在工作。4搭配×4动作×8方向×3关键相位共384原生样本（各组3不同）；另120连续相位验证，共504真实样本，无可见裁切及页面错误。组合彼此像素不同，且所有实际套装均使用同一上衣、裙、袜和发型。用户可以切换帽鞋、方向、动作、右前连续动画和原图高清。在证据里本人仅着装展示，不包含未着装的基础人物。

review.html 是实际原生画布裁片直接80%采样、高质量WebP预览；源素材仍为原始无损PNG。实际双宽1120/390离线操作校验；真实旧主线正式注册和最终新头身验收等待主会话。

## 重建

从独立资产仓库根：

- 复制明确授予访问的当前主会话 layers.json/webp 到临时快照，再运行 pack.py SNAPSHOT PRIVATE_AUGMENTATION_DIRECTORY。输入文件名及SHA在 manifest 中；若合约已变，重新拟合 box 后重新验收。
- node art-source/chapter-one/A-headwear-footwear-atoms/fit-check.mjs LOCAL_MAIN_DIRECTORY PRIVATE_AUGMENTATION_DIRECTORY（只读实际工作台、请求层注入测试素材）。
- uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-headwear-footwear-atoms/preview.py /tmp/Pixel-Isekai-Hat-Shoes.html
- node art-source/chapter-one/A-headwear-footwear-atoms/verify.mjs /tmp/Pixel-Isekai-Hat-Shoes.html
