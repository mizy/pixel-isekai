# 铁剑角色生产与审片

从本机 Vite 的美术工厂进入「3D 工坊」。工作台读取已生成的图集，装配台在浏览器中实时计算三角网格、正交投影和深度遮挡。原画取色在本机执行。关键词仅选择模板，AI 可以直接交付 JSON 配方。没有配置云端模型调用。

```mermaid
flowchart LR
  A[原画取色或配方] --> B[三维关节和网格]
  B --> C[浏览器转台]
  B --> D[离线八向烘焙]
  B --> E[Blender 逐帧形态键]
  D --> F{帧和挂点检查}
  F -->|通过| G[图集和版本清单]
  F -->|失败| H[保留原清单]
  G --> I[工作台和同步审片]
  G --> J[游戏开发预览]
```

## 输入

单套配方示例

```json
{"name":"银发马尾红巾剑士","hair":"c1c1da","coat":"334eb6","scarf":"df394d","metal":"c2e6ff","cut":"tail","style":"soft"}
```

外观使用六位 RGB。cut 支持 short、tail，style 支持 normal、soft、crisp。颜色来自手工设置、原画色板或导入的配方。装配台一次提交 1 到 8 套。开发服仅接受回环地址同源 JSON，请求中不传原画。

## 输出

每套五张 2304×1536 RGBA 图集。每行十二格，每格 192×192。方向从南开始依次为西南、西、西北、北、东北、东、东南。脚点 (96,137)。hands、off、tips 按行保存握剑手、副手和剑尖。出手取第七格。实机四向取偶数行。

- 预览比较使用 `compare.html?actor=0`，两边复用招式回放的武器时间轴，按游戏时间同步。
- 开发版游戏使用 `/?ironPreview=0`，数字是清单中的角色序号。主角装备铁剑后生效，仅替代基础移动和三连击。取消参数即可回到原版。不改伤害、背包和存档。
- 生成脚本为 `node tools/art/factory/bake.mjs --append '[{"name":"剑士","hair":"363159","coat":"334eb6","scarf":"ffb728","metal":"c2e6ff"}]'`。
- Blender 通过 `blender -b --factory-startup --python-exit-code 1 -P tools/art/factory/blender.py -- .verify/hero.blend heavy 铁剑主角` 导出模型和第七帧。依赖 PATH 中的 Node。形态键用于审片，游戏图集走同源的 JS 光栅器。模型为自制参数几何。
- 测试运行 `node --test tools/art/factory/forge.test.mjs`，开发服启动后运行 `node tools/art/factory/verify.mjs http://127.0.0.1:5197/`。百套配色压力测试使用 `node tools/art/factory/bake.mjs --benchmark`，只写 .verify/iron-benchmark。

## 副作用

烘焙按内容摘要写入 generated 下的图片，最后原子替换 index.json。失败保留旧清单。相同配方可重复提交。并发批次返回 409，手工 CLI 与页面不要同时写同一库。原画文件不上传。新批次在本地开发库可见，未发布到生产站点。

## 允许依赖

工作台依赖模型、配方、项目 PNG 编码器、开发服和现有招式预览。游戏只通过 assets 获取图集和挂点，经 animation 采样，不导入工厂代码。Blender 仅用于离线源稿检查。
