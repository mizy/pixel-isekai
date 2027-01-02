# 已有道具质量回归 · 边缘修复 V2

扩展真实场景道具专项检测至 **26 种独立道具 + 2 个修复版本（28 行验证，不是28种新品）**：8个室内道具、6个城镇道具（含悬旗）、8个墙体道具、第五批4个手作道具。根据固定制作合同分开 ground 底部、top 顶部挂点及 center 墙面中心；顶部和中心挂接无地面接触阴影，明确 N/A 而非虚构通过。两个实际顶部/墙面原始素材故意用地面锚验证，全部硬拒；未自动从待测输出推定挂接角色。旧四个新增工坊道具所有原始分数、像素统计和阴影样本均逐项相等。

实际发现两份原有纹理触碰逻辑画布 1px 安全边：
- 拱形书柜：1×15 / 4×167 达阈值边缘像素，75分、硬 FAIL。
- 青篷市场摊：1×8 / 4×72，75分、硬 FAIL。
这是真实边缘安全裕量不足，不声称原图已经截掉书柜或摊位。保留先前原图和旧分件完全不动，单独提供两个 **非新创** 修复版本：从各自已有高清透明源裁片直接重新采样，最大逻辑尺寸58→56、基底锚仍 (32,58)，用原光方向/投影参数重新生成独立遮蔽。与旧源、旧4×PNG的实际 SHA 对照，源和旧文件均未变。新版本两件评分100、边缘像素0；原旧两份仍显示 FAIL，不以新版本替换历史或降低评分门槛。

原生 Scene Kit 批次 `4dde386e8893cafa` 两个新版本的真实解码像素和修后源 PNG 完全一致，分别在木地板和石地面复用4个组合模块。新版源可在当前场景工厂选择，独立工作台将28行版本、原失败与替代候选及 N/A 正确显示。实际 Chrome 1440/390 筛选、旧/新状态、挂接及源路径验证，0页面/HTTP错误、质量页无溢出。109/109 Benchmark/质量页单测通过。

[真实边缘修复画面](preview/edge-before-after.png) · [库实际诊断 JSON](preview/prop-library-quality.json) · [浏览器回执](preview/browser-review.json)。

复现（仓库根）：
```sh
D=art-source/scene-kit-v1/dot-prop-edge-repair-v2
python3 "$D/pack.py"
node tools/scenes/build.mjs "$D/kit.json" > "$D/build-receipt.json"
node "$D/audit-library.mjs"
# 另开工作台 STUDIO_PORT=5291 node tools/workbench/index.mjs serve
node "$D/check-browser.mjs"
```

仅独立候选，未自动取代原资产、未合入 main 或进行正式地图接入。

旧第五批4件工坊道具也重新通过双宽实际浏览器、源路径与开关验证：[回归回执](preview/prior-craft-browser-regression.json)。
