# 多体型测量快照

[四套标准素体、五向标定及新增体型](standards/README.md)

默认用 `pnpm benchmark characters <新批次名> quick` 写入独立批次。下方分步命令只用于重建本目录快照。

[完整验收方案](../../../../docs/project/dot-character-benchmark.md) · [四体型剪影](lineup.png) · [八向量测](snapshot.json) · [12 套参考计划](targets.csv) · [探测矩阵](matrix.csv) · [快检摘要](audit.json)

当前工作区批次 `benchmark-cast-2xSYv7`，含未提交变更。revision 仅标明当时的 HEAD。以下命令依赖完整项目和已构建的角色资源，运行后会刷新本目录快照，不写游戏资产、基准审批或正式能力矩阵。请为新批次改名。

~~~sh
D=art-source/characters/references/profiles
node "$D/measure.mjs"
pnpm benchmark atoms cast-recheck quick --bodies=male,female,sturdy,child
node "$D/matrix.mjs" cast-recheck
~~~

快检发现硬错误退出码为 1，保留报告后仍可单独运行汇总。若未产生完整报告或体型缺失，禁止当作通过。测量脚本沿用游戏公开接口与 ATM 的图层提取、比例公式。空槽按 NPC 正面待机尺度抽样，记录其他七个朝向。pivotDistances 是绘制枢轴到同侧运行时关节点的像素距离，需结合绑定语义复核。每个体型仅一个 NPC 用于空载比较，完整角色配方另由快检覆盖。

CSV 主键为 slot、id、body。base 是当前底模。directCast 只列显式使用该件的同体型角色，空值不代表不可用。minReadability 是三向中最差的 V2 小尺寸可读性分，worstSample 表示最差采样之一。approval 固定为 unreviewed，表示尚未建立这组部件与体型的独立适配审批。不得把探测分当作组件总分。原始证据位于本地 `.verify/atoms/<批次名>/`。

复核时重跑正例检查快照一致性。用仅 male、female 的完整 quick 批次执行汇总应拒绝且不能覆盖原有矩阵。米拉和素体正反例分别运行 `node art-source/characters/references/mira/verify.mjs` 与 `node art-source/characters/references/anatomy/check.mjs`。十二套是审片与测试计划，没有新增十二种运行时体型。
