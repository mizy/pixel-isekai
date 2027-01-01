# NPC 职业装备原子 · 批次 01
用户 20:37 要求优先补当前现有角色库装备，实际 Cast 审计见 docs/project/dot-npc-equipment-audit.md。

- 格伦：4 组独立原子：上装/袖、皮围裙、粗布工裤、耐热工靴。
- 巴洛：3 组：刺绣行商马甲/袖、织纹行旅裤、短皮靴。
- 老皮：3 组：补缀夹棉马甲/袖、羊毛裤、柔底鞋。
- 巴洛、老皮同料腰衣为派生件，不计新原子。全套原图保持五个真实角度，三向镜像；两个共享试穿组合仅验证可复用，非正式角色搭配。
- src 原稿 4 张原创透明高分辨率图集；atoms 保留 95 个独立真实裁片与直接从原稿生成的 1×/4×密度；bound 与 bindings.json 是 138 个独立骨/方向实际映射（98 个去重 PNG）。裤腿近/远真实分割；正/背用上腿和小腿布料派生整腿，斜/侧为独立 thigh/boot 骨骼；鞋和裤分离，鞋靴遮挡由现有 mode/hideBelow 管理。接缝检查后加长膝部真实纹理 overlap、去重复腰带、修剪小腿接头。所有派生有源，不虚构独立新资产。
- 主会话在此批制作过程中已把格伦的旧高清原装合约收敛为共享拼装。新快照实际读取：前后同基线、角色身份不变；不更改面部、发型，虽然当前格伦与老皮头部尚为主会话通用搭配。初版旧 native 格伦曾有头颈间隙，本批不采用该过期合约或证据。
- 使用内建图像生成：格伦皮围裙参考既有正版原创 Geln 站姿，行商与酒客参考现有身份衣着颜色；提示围绕真实五向、逐件分离、独立上臂袖与上下腿袖口、清晰透明、无人体、不重复纯配色、左上统一受光。保留完整原图。
- 交付只在独立分支。正式打包、cast 登记以及游戏剧情和职业动作由主会话负责。验证仅使用主会话当前真实只读 Studio GET 与浏览器隔离候选 atlas/cast，未改公共文件。

## 重建/验证
从本批目录: 先从当前合约真实快照复制 public/assets/actors/{male-base,female-base,town-kit}.{json,webp} 与 cast.json 到临时目录；运行 `uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python pack.py SNAP AUG`；`python export-bindings.py AUG`。独立绑定 PNG 和本地 UV 可直接供主工厂重新打包，manifest 的临时新 atlas UV 仅用于本次验证。
从独立 repo 根目录运行 `node art-source/chapter-one/A-npc-occupational-gear/fit-check.mjs MAIN AUG SNAP`、`mix-check.mjs MAIN AUG SNAP`、`motion-check.mjs MAIN AUG SNAP`，然后由本批目录运行 `python preview.py`。混搭使用同一候选 atlas 与另一临时 cast。三个脚本使用独立端口，不进入主会话写操作。完整临时原生帧不提交，只提交可独立打开 HTML、实际工厂截图、绑定及来源。
