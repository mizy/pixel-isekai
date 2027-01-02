# 场景组件 Benchmark · P0 与 P1

制作场景组件、改装配配方、挂点、投影、阴影、动画或纹理组织后执行。测试代码在 [pixel-benchmark](../../pixel-benchmark/scripts/scenes.mjs)，从仓库根目录运行。无需启动工作台。只向新建的 `.verify/scene-benchmark/<批名>/` 写证据，保留失败批次。候选不写入地图、游戏存档或全量能力矩阵。

```mermaid
flowchart TD
  A[独立标准图和挂点标注] --> C[校验 SHA 和身份]
  B[原子 PNG 与 Scene Kit 配方] --> D[重新生成模块和预制体]
  C --> E[原画还原与差异热图]
  D --> E
  D --> F[双密度 重组 换件 错层负例]
  D --> G[受控世界 碰撞 路径 遮挡 动效 WebGPU]
  E --> H{证据齐备且通过}
  F --> H
  G --> H
  H -->|缺证据| I[PENDING 补标注和实测]
  H -->|违规| J[FAIL 定位组件修复后新批复跑]
  H -->|分数达标| K[PASS 送人工审片]
```

## 运行

```sh
# 主线可直接复跑，默认城镇庭园四件，含工厂替换正反例
pnpm benchmark scenes garden-01
pnpm benchmark scenes garden-02 --p1

# 以下示例在已有 DOT 工作树上读数据，主线的工厂代码负责构建
DOT=../pixel-isekai-dot-assets-20270101
pnpm benchmark scenes five-01 --root="$DOT" --p1 --lpips \
  --batch=dot-mining-workshop-v2 --batch=dot-travel-structures-v2 --batch=dot-dungeon-fixtures-v2 \
  --standard=.agents/skills/pixel-benchmark/references/scene-five.json \
  --assembly=dot-assembly-pilot-v1
```

全量物件压力测试用下列命令。每次换新批名。参数展开按实际存在的批次，比较结果时核对输入列表、工具摘要和测试机器。

```sh
DOT=../pixel-isekai-dot-assets-20270101
pnpm benchmark scenes all-props-01 --p1 --root="$DOT" --lpips \
  --assembly=dot-assembly-pilot-v1 --standard=.agents/skills/pixel-benchmark/references/scene-five.json \
  $(for file in "$DOT"/art-source/scene-kit-v1/dot-*-v2/asset-manifest.json; do
      echo --batch="$(basename "$(dirname "$file")")"
    done)
```

- 默认 P0。参数 `--p1` 追加世界、MZ 和 WebGPU 检查。Chrome 需可用 WebGPU 和 GPU 时间查询。缺计时或未捕获上传时性能待测。运行失败查看 `errors`。不要同时跑其他性能任务。
- `--lpips` 启用 CPU SqueezeNet LPIPS v0.1，使用 uv 隔离 Python 3.11、torch 2.8、torchvision 0.23、lpips 0.1.4。首次需要下载依赖和经 SHA 校验的模型，图像留在本地。比较时透明区域铺中灰。缺少比较对时拒绝空跑。
- `--gate` 让 PENDING 也返回非零。FAIL 无论是否指定门禁都会非零退出。通过测试后仍需独立美术审片。预览或工具测试单独通过不能晋升为认可原画。

## P0-A · 原画与部件登记

L0 材质，L1 独立部件，L2 可复用物件，L3 预制体，L4 地图实景。当前自动评分对象是 V2 物件，其他层提供专项诊断。单件装饰按实际可替换结构登记，禁止为凑数量切碎原图。

1. 读取 `art-source/scene-kit-v1/<批次>/asset-manifest.json`、`kit.json`、独立阴影和历史 `preview/*.png`。保留原稿哈希、1×/4× PNG、逻辑画布、实际支撑点、排序点。锚点从左上起算，按纹理密度折算到逻辑像素。工厂画布锚点单列，不可替代地面支撑或墙挂点。
2. [五件候选](../../pixel-benchmark/references/scene-five.json)已记录矿车、铁门、凉亭、水车和宝箱的文件摘要、逻辑尺寸和锚点。用户确认后才能在独立标准文件把对应的 `approved` 置为 true。禁止用本轮输出回填标准。未确认图只作诊断。
3. `--standard` 的路径相对启动目录，数组各项的 `reference` 和 `recipe` 相对被测工作树。添加候选 `recipe`（含 kit 字段的 JSON）、`module`（Scene Kit 模块 ID）、`layers`（按画序的 ref 与最终像素 box 数组，至少两个独立来源），独立标注的 `edges` 和实测 `observedEdges`（各为同向线段 [x1,y1,x2,y2] 数组）。保证模块输出与参考图同画幅。重复用整张参考图、直接使用原物件 ID、缺部件均不允许。像素校验不能发现所有重新切片伪装，审片时仍需核查来源。
4. `valid` 与 `invalid` 是 Scene Kit 的 replace 对象数组。例如合法 `[{"stone-front/6":"oak"},{"stone-front/6":"gate"}]`，非法 `[{"stone-front/6":"plank"}]`。每种预期不同的合法状态应有独立像素结果。用 `space` 提供正式 SpacePlan 和验证点，字段与 [门洞样例](../../pixel-benchmark/scripts/scene-probes.mjs) 相同，asset 必须与被测 ID 一致。solid 与 route 使用格坐标，route 包含交互站位、入口和出口，sortY 使用格单位。

## P0-B 至 D · 评分、换件和诊断

| 权重 | 指标与初始门槛 |
| --- | --- |
| 20 原画 | 预乘亮度 8×8 分块 SSIM ≥0.97、轮廓 IoU ≥0.98，开启 LPIPS 时 ≤0.05 |
| 12 造型 | 相对尺寸误差 ≤2%，1× 与 4× 轮廓 IoU ≥95%，边缘透明、分辨率足够 |
| 10 风格代理 | 4× 按面积预乘降采样，对照 1× 色彩相似度 ≥0.95。画风仍需审片 |
| 8 投影 | 同向标注边最大角差 ≤3° |
| 10 挂点 | 支撑点与标注每轴偏差 ≤1 逻辑像素 |
| 12 装配 | 组件顺序、框误差 ≤1 像素，缺失面积 ≤0.2%，外溢 ≤0.5% |
| 8 光影 | 两密度接触覆盖 ≥90%，投射方向背光，墙挂缺独立验证时保留待测 |
| 8 替换 | 有效换件 ≥98%，非法替换拦截 100% |
| 7 空间 | 碰撞、实际路径行走、排序分界前后和交互站位全部通过 |
| 5 资源 | 共享压力场景，GPU 通道时间 P95 ≤8ms、绘制 P95 ≤32，独立道具 RGBA8 ≤64MiB，无重复上传 |

查看 `report.json` 的 `batches[].rows[]`。每项 evidence 包含实测值、门槛、得分和失败建议。assetScore 单列不含整批 GPU 的物件表现，score 计入整批性能。coverage 是已测权重，measured 是已测项归一化分数，total 只在 100% 覆盖后给出。L2 总分 ≥95 且无硬失败才能通过。缺证据显示 PENDING，已知失败优先。阈值是项目首版建议，应通过独立认可的正反样本校准，禁止为消除当前失败调低门槛。

- `*-density.png` 检查双密度差异，`*-diff.png` 检查重拼或历史回放，红色为缺失，蓝色为新增，橙色为共同区域颜色差异。查看 errorBounds 定位像素范围。历史回放一致只能证明可复现。
- `probes.swap` 使用主线门厅执行合法换门、换墙及非法替换。不会为其他物件填分。
- `--assembly=dot-assembly-pilot-v1` 专测 V1 矿车。根据挂点和插口独立重算目标框，检查载荷与承载面、前后层、共享轮盘、空车、双密度回放和庭院预制体。故意把货物画在最前方，要求能检出前景污染。`probes.assembly.originalComparison` 单列新旧设计差异，独立于历史回放。

## P1 · 真实模块受控测试

- P1-A 通过公开 createWorldSpace 执行碰撞、waypoint、move、paintOrder。矿车额外把局部碰撞框按每 2 逻辑像素一探测格离散，验证占地包容与交互点可达。受控格不等同于正式地图和完整人物遮挡验证。
- P1-B 通过 MZ 采样主线石泉 48 帧，核查遮罩外变化、alpha、锚点、循环接缝和停止后复原。接缝变化不得超过相邻帧变化中位数的两倍。Chrome 真实场景构造器在 844×390 下切换白天、雨天、夜晚、白天，检查雨层、灯光、截图差异和复原。
- P1-C 复用游戏 WebGPU 渲染器，固定一个角色，测试至少 12 个物件和 1,000 个物件两档。每档预热 10 帧、白天采样 40 帧。报告含设备、帧时间、绘制、时间戳与上传记录。RGBA8 是源纹理理论值，未包含驱动、缓存和帧缓冲。整批超预算时先排查图集与绘制合批，不能据此断言每个物件都慢。
