# 独立美术基准 R1 正式批准 · 2027-01-02 09:49:39 +08:00
用户批准了此前明确询问的三种成年体型脸/发参考标准，指纹 `99e6d512ad9692ca989d15c9ef7d4a2fbd284b01cdc637146273bfcde63d3eed`。批准对象是[原先送审的三体型八方向标准图](https://github.com/mizy/pixel-isekai/blob/20f48985/art-source/chapter-one/A-extra-male-heads-benchmark-v2/preview/quality-reference.png)，同一 MZ c4a0f099、三成人体型、face/hair 两槽、batch/full。**不扩大到 quick 两体型、儿童、帽子、服装、其它工厂和实际游戏接入，也不追认新版本 R2。**

旧正式评分：保留旧实际测量明细gzip与原始运行报告和明细 SHA256；使用同一评分代码对旧数据逐项重新聚合，而不是直接将候选状态改为PASS。15个有实际完整三成人体型 batch 证据的脸/发原子均正式通过 95.01–100；同15个完整三成人体型 full 实际证据也均正式通过 95.01–100；5个故意异常仍 FAIL。没有重新运行原生画面，且这些结果只属于历史对应素材及旧标准，不是当前严格全库三档联合验收。旧100件广覆盖报告只用两成人体型，未冒认。完整 [历史重评回执](historical-regrade.json) 和 [重放脚本](replay.mjs) 保留。

当前工作树标准实际指纹已变为 `8d3589dd586caed199b711ade2025a1aca9d174138fd75ba89a9456ac3f61232`，角色库188，其中 face/hair 56候选分别通过 quick、batch、full；现行分数仍为候选待独立批准。R2 [真实原生标准和负例](../A-atom-v2-reference-review-r2/README.md)：因正常头盔遮发的原生设计偏移修正，评分合同指纹变化，旧批准不可继承。两指纹独立保存，不放宽门槛也不覆盖历史。主线未改。

复现：仓库根目录执行 `node art-source/chapter-one/A-atom-v2-reference-approval-r1/replay.mjs`，读取本目录冻结的实测明细，当前参考指纹核验仅针对当前资产快照。
