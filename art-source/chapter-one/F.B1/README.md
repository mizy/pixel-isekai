# F.B1 · 洞穴蝙蝠与洞穴蝎八向退场（独立候选完成）

状态：两类正式缺死亡轨道的独立候选，已自验，待主会话统一审阅与游戏接入。其余33种已有 death 不重做。不声称已上线。原注册 `cave_bat` 缺非循环 death，其他五条原动作未改动。使用现有游戏原生 `departure`、`sampleDeparture`、`paintDeparture`、`sampleCreature` 进行独立实际渲染。

- 八向每向32帧30FPS，1.067秒，真实总256帧。先轻微震颤、失去升力，约400ms收翅触地且保持完整不透明，末段沿已有退场渐隐，结束清除。根锚固定，身体下降7逻辑像素，翼端间距原24→10.97（南北）、26.33→7.08（东西）、22.87→7.65（东南西南）、21.92→7.90（东北西北）。原始同尺寸旧受击末帧和原生无 death 反例一起展示。
- 原图集 `public/assets/monsters/rigs/cave_bat-1770770b0d2e.png` 全量像素保持；扩展图集将两款原创参考头部采样至原分件尺寸，追加新行而非重画原件。东南/东北分别使用新前/后三分之四视角，翼骨偏移与层深独立作图，西南/西北明确镜像骨骼和局部补偿轨道；不是同一四向帧冒充斜向。
- `death.json` 仅包含新 death、新视图、新图集分件位置；`studio.json` 按当前主会话候选格式注册。原游戏AI、伤害、时钟、存档、地图未改。真实击杀接入和八向实景待 Codex 负责。
- `bat-review.html` 离线原速/慢放/逐帧，实际双尺寸截图、每向连续关键帧和结构化核验。复现于项目根目录：`node art-source/chapter-one/F.B1/build.mjs`，再运行 `python3 art-source/chapter-one/F.B1/pack-sheets.py`、`node art-source/chapter-one/F.B1/make-review.mjs`、`DOT_CHROME=/path/to/chromium node art-source/chapter-one/F.B1/browser-check.cjs`，最后再次生成 HTML。

21:15 实际工厂 5231：八方向单选逐帧均有像素变化，双宽无 page/network error，东南向动作试玩中动作开始并回到待机。见 factory-preview-check.json 及四张实际页面截图。不是正式游戏接入。


## 洞穴蝎：地面多足与尾刺

原 cave_scorpion 只有 idle、walk、windup、attack、hurt，真实原生 departure 不存在。保留原正式图集所有像素，追加两真实原创三分之四头部，原紫甲、八足、双钳和分节尾；八独立投影并按原足端实际透明纹理解接触。

- 原生退场36f30fps×8=288帧，旧蝙蝠256帧合计544。原影根零漂移，落地前身体下降2.598逻辑像素，实际尾尖回落最少17.30逻辑像素，屈尾未拉直为长棍；钳尖收至原跨度60.6–62.9%，真实足端误差最大约1.04e-14逻辑像素。八足原地支撑先保持再卸力，最多2.886逻辑 px 近端位移；第14帧 alpha 1、末帧 alpha 0.007395，时间终止不再存在，所有帧外缘为透明、无裁切。
- 真实画面第13帧身落、尾钳回落后才淡出；早期尾过直与画布截断返工，改为关节弯折和足端约束，真实原生旧四向每原动作首/中/末像素差异0，原图集不改。实际新主线工厂两宽 idle/hurt/death 八向、淡出与独立东南向试玩倒地返回待机通过；scorpion/review.html 双宽八向、逐帧/原慢速实际验证。渲染基准旧无退场，旧斜向仅展示原最近方向，不冒充原八向。

## 最新 v1.16.0 复核与统一证据

蝙蝠原候选在当前 044b3a342ed512b6daf0f3629c3009b348b70e58 实际生产 canonical Dir + diagonal 接口验证256帧，无一像素与原候选直接方向采样差异；原锚0漂移、结束清除。两类均真实新版工厂双宽3动作×8向×2=96次方向检查通过，含独立东南试玩倒地返回待机。新根索引 review.html 离线双宽点击两体型均通过，保留原 bat-review.html，scorpion/review.html，候选仍非游戏实装。

重建蝎：项目根目录 python art-source/chapter-one/F.B1/scorpion/pack.py；node build.mjs；DOT_CHROME factory-check.mjs；python pack-review.py；node make-review.mjs；DOT_CHROME browser-check.cjs。蝙蝠最新复核 verify-bat-current.mjs 与 bat-current-factory-check.mjs；最后 node make-index.mjs 与 DOT_CHROME index-check.cjs。无共享代码或真实死亡派发、伤害、AI、全局光照改动。
