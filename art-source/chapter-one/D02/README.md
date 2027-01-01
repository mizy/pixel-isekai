# D02 · 罗兰警戒→盘问（八向源动作候选）

**状态：独立可编辑候选，待主会话接入、待用户审片。** 不宣称游戏已经上线或已在实景触发。

- 任务基线：`82101e135e82c06bd2a552ec613a44717f85c5ca`，角色原始 `public/assets/actors/residents/3-parts.png`、原行走画面 `3.png`（南/东/北/镜像西）、绑定来自 `src/assets/atlases/hero-parts.ts`。保留原角色盔甲衣服围巾和原有短剑；候选无新武器系统。
- 统一原脚点 (48,94)，南/北/东×三视图源，西为原侧面镜像；东南、东北使用新绘制的三分之四头部，肩、胯、四肢分别采用独立绑定，西南、西北为独立镜像工程。每项目13个分件，包含1px透明护边，未平滑或重绘；独立姿势动作时长1840ms，25 FPS，非循环。
- 动作：持剑警戒 → 空手抬臂示意止步 → 盘问与头部小幅转动 → 回落。持剑手位置跟踪，剑尖在脚点上方；靴锚不漂移。维持现有剧情文案，不新增剧情状态、战斗攻击或移动。
- MZ Animate 原生 SDK 真实取样画像，八方向各46帧、42个不同实际渲染帧（共368帧），0 SDK issues。另验每帧持握点和靴锚误差、剑尖离地间隙（具体见 report.json）。无事件/碰撞算法验证，不把 SDK 空事件统计当游戏验证。
- `review.html` 可离线播放、慢速和逐帧浏览；双尺寸实际浏览器截图另存，页中内嵌。对照帧是旧行走首帧（不是旧警戒动画）。
- 八向候选均有独立可编辑工程。真实剧情触发、八向实装切换、场景遮挡、接入后实景对照仍待 Codex 负责。用户审片后再扩同类，不重做主会话共享系统。

## 重建

在游戏项目根目录，准备同级独立 MZ Animate 0.2.2 SDK 和游戏原依赖。在副本创建空的方向项目目录（不要覆盖正式候选），依序运行：

```sh
node art-source/chapter-one/D02/build.mjs
python3 art-source/chapter-one/D02/pack-sheets.py
node art-source/chapter-one/D02/make-review.mjs
DOT_CHROME=/path/to/chromium node art-source/chapter-one/D02/browser-check.cjs
node art-source/chapter-one/D02/make-review.mjs
```

项目JSON和引用纹理均随交付保存，临时 `.frames.json` / `.sheets.json` 不进入仓库。

## 对齐主会话最新工厂

`studio.json` 按主会话当前候选登记格式注册角色 `roland`，八个独立 MZ Animate 项目及原脚点 (48,94)。已用主会话当前只读候选解析器验证，1 条候选、112 个文件引用、0 错误；仍须 Codex 实际工厂/游戏预览、角色动作接入及用户审样。原开场站位 `src/world/generation/spawns.ts`，tx=161，tz=155.5；原高清头像 `public/assets/ai/portraits-hd/roland.png` 仅作身份参考，不重画。

21:01 用户明确要求八向输出，旧四向候选不再作为交付。新增头部原稿在 diagonal/diagonal-head-source.png，按原96px角色尺寸采样为 se-head.png 和 ne-head.png；四个新斜向是实际新增视角，不复用同一四向帧。源原稿保留。

21:15 实际工厂 5231：八方向单选逐帧均有像素变化，双宽无 page/network error，东南向动作试玩中动作开始并回到待机。见 factory-preview-check.json 及四张实际页面截图。不是正式游戏接入。
