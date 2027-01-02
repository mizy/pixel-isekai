# 成年女性五向分件试装

[光头标尺](ruler.png) · [前视分件](split-proof.png) · [重组素体](assembled-bases.png) · [三步对照](comparison.png) · [五向试装](mira-outfit.png) · [游戏尺度对照](game-size.png)

两套使用独立直绘原稿，面部和手脚细节略有差异。头高按正面颅顶到下巴，身高按颅顶到足底。标尺图统一身高，按各自头高画格。米拉小图以从下巴到足底的高度对齐，最近邻放大三倍观察。

| 版本 | 正面头高与身高 | 素体图集 | 坐标 |
|---|---|---|---|
| 3.5 | 211 / 731 px | [图集](three-half/parts.png) | [清单](three-half/parts.json) |
| 4 | 179 / 715 px | [图集](four/parts.png) | [清单](four/parts.json) |

从仓库根目录按顺序运行。第一步通过游戏公开入口绘制米拉待机帧，提取发、帽、上衣、双袖、裙、靴等图层到本地验证目录。第二步将素体划分为可见分件，保存透明图集并重新读取，核对每向的非透明像素数，再用同一套衣装试配。未修改正式角色或批准参考。

```sh
node art-source/characters/references/female/preview-mira.mjs
node art-source/characters/references/female/preview-parts.mjs
```

每个方向在清单中按 uv 矩形取图，offset 为相对足底中心的原图像素偏移。3.5 头身右前视图已镜像。正面等四向各 10 块，纯侧向只取可见的 6 块。面部与头部为一块，打底衣随对应身体区段切分。只验证静态可见轮廓，未补遮挡面、做动作绑定或验收跑步。衣装按宿主定位，有些袖口、肩部和侧面仍有接缝。装束对比不是正式游戏截图。
