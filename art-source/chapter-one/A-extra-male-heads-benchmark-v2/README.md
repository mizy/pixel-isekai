# Benchmark V2 实际批产 · 5 名 NPC 的 10 个头部原子

负责人 Dot；真实新原子候选，只增加原子库，未改正式 cast，不建立原画参考库。5张独立生成的五向脸/发双层源图、50个真实裁块、2个原生分类页（不镜像冒充新原子）。5个真实NPC为赫克、洛奎、芬恩、汤姆、班恩；洛奎正式体型 sturdy，其余 male。实际游戏头部86%在runtime统一应用一次，源图不二次缩头。

- 可复算源：source 原文件、atoms裁片、fit.json，pack.py 使用真正 alpha 连通区域，landmarks.py 记录正面200标准坐标和明确定义眼/口可见度；原始文件哈希载于 source-provenance.json。
- 入库目标文件 art-source/actor-parts/{faces,hair}/dot-extra-male-npc-heads.{png,json}，使用现有 pack-parts.mjs 原生 importer，表情锚点使用已存在的 appearance.mjs。无正式角色配方写入。
- 第一批实际 V2 batch 定向10件（含全相邻风险八方向/六动作），十件覆盖100%、候选分96.63–100，正式PENDING 因独立标准待批准，不宣称AI自动批准。五组真实缩小/下移头发反例全检出；正常眼遮挡最大3.3%。复算脚本与数值见 preview/production-receipt-initial.json。
- native-check.mjs 使用真实游戏原生 sampler，五名实际角色、八向与5动作各3相位，原装/试穿1200实帧，600次比较。每件新脸发全120次角色姿态都在真实绘制层，非头部图层变换全部相同，原cast未改变；汤姆帽保留120帧，洛奎实际sturdy而非仅默认male。画面见 preview/native-role-comparison.png。
- 本批源图已在此前生成，制作计时从原始源准备开始，不把创作前置时间或缓存复用产能计为新生成效率。后续补旧V1与新V2严格同输入对照。

## 最终批次与独立控制试验

- [最终实测记录](preview/production-receipt-final.json)、[标准3体型运行图](preview/quality-reference.png)、[标准指纹/范围](preview/quality-reference.json)。独立标准尚待批准，不擅自入库。实际目标体型 male/female/sturdy，非儿童。
- 三体型6动作八向6480实帧+5640组合帧/4.31s；完整33600原生动作帧+5640组合帧/6.00s。10/10覆盖100%、候选96.71–100分、0硬失败；--gate 本次因参考仍PENDING正确返回非零。
- 五新NPC画像35实际帧，5/5口型与眨眼通过，肉眼审查发现胡须口周过宽，缩小两份独立嘴部参数后再验。见 [画像实证](preview/portraits.png)。
- 同输入真实旧V1正常/故意5坏发型均被旧单件检测视为PASS；新V2 5/5硬拒绝，其中仍有候选总分>90的坏件也被硬门禁拦截。另真实面部、躯干完全脱离的2负例被新几何硬门禁拒绝。所有注入只在独立worktree临时执行并已还原。
- 源准备到初次完成263.04s，不含此前5份真实源图生成时间；不是商业化产能倍数。100现有资产定向自动验收18.73s，验证工具吞吐，不是新生产100个素材。

**最终校正:** 故意验证近远肢体共享UV发现错误骨归属会使正确鞋靴被误报。现在UV与语义骨ID同时匹配，真实同姿态残差8.53px→0，未放宽阈值；全库174件有完整候选分，162件过候选门槛，12件待优化。100件自动batch重测18.27s，87候选达标。新标准指纹99e6d512ad96，仍未获批准，最终数据见 [全库成绩单](preview/library-quality-summary.json)。
