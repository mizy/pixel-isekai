# 生产入口与验收

核对 art-source/characters 下的 [profile.json](../../../../art-source/characters/geln/profile.json)。id、name、identity、body 对应已有稳定身份、显示名、职业与服饰特征、体型。cell 使用已有槽位。体型为 male、female、sturdy、child 或 quadruped。

| 目的 | 从仓库根目录运行 |
|---|---|
| 只读预览[生图模板](art/prompts.md) | `pnpm art:resident ayashi --prompts` |
| 新制人形，使用 Codex 宿主 | `RESIDENT_IMAGE_COMMAND=codex pnpm art:resident ayashi --fresh` |
| 从已有站姿检查绑定，停在套动作前 | `pnpm art:resident geln --stance-only` |
| 复建并输出证据，保留候选 | `pnpm art:resident geln --verify-only` |
| 复建格伦并在隔离 Studio 验收后登记候选 | `pnpm art:resident geln` |
| 复建四足 | `pnpm art:resident xiaoman_cat --create` |

新制可用人设 JSON 路径替换 ID。提供生图宿主时，--create 在缺少站姿且未登记站姿摘要的人形上也走完整生产流程。按[宿主协议](native.md)驱动整轮，默认不触碰正式角色。只有用户要求本地接入已有身份时才给 --fresh 追加 --publish。安装时一起保存 profile、站姿原图、骨点与对白，验证失败恢复原文件。格伦已有人审五向图，可从站姿复建。绫汐、罗兰和米拉已有分件不能当作原画审查通过。不得用旧分件补出虚构的原画验收记录。

候选保存在 .verify 下。保留本轮 source 和 journal.json，不要清理后假定仍能复原。刷新 Studio 角色工厂，按角色 ID 查看原画与动作。核实双宽、八向、角色身份、镜像饰品和实际游戏中支撑脚的滑移。

## 验收边界

- 无缓存任务使用独立 .verify/角色-fresh-* 目录。journal.json 记录尝试、审查与验收路径，install.json 指向正式入口截图。对应角色-hd-* 中有可编辑工程、proof.png、report.json、quality.json。只用本轮原图和角色人设，允许复用项目动作库。
- 新图验收依赖本机 Chrome、Swift 和 Apple Vision。Vision 对比同角色跨视角各分件的最近特征，逐帧检查不透明轮廓、数值、越界、正面肩点相对胸廓的滑移、对侧摆臂、支撑高度和侧向步行支撑脚速度偏差。仅能筛异常，完整遮挡、服装穿插和实景滑步仍需审片。安装、工具链和网络错误直接报错，不反复生图。
- 手持道具触点、专属剧情动画仍使用已有独立工程。不能把通用模板验收写成专属演出验收。未注册身份不能写入正式角色槽位。

`pnpm art:resident:verify` 不调用外部生图服务。从五向站姿重建格伦并逐字节比较正式包，另行重建小满四足，检查米拉正式包，验证支撑脚高度、动作、对话身份、口型和眨眼。用隔离 Studio 截取桌面与触屏模拟证据，结果写在 `.verify/resident-regression-*/report.json`。其中女性、儿童及壮硕体型用同一套罗兰原件检查绑定差异，不能作为对应新人物的美术交付。人工审片检查角色辨识度、接缝、转向、非对称饰品与水平滑步。
