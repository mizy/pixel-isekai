# Benchmark V2 第十二批 · 两种成人可复用帽槽
苔绿羽饰巡林帽与月纹亚麻药师帽：两种真实全新独立设计，不是换色。1983×793透明原创图，五向×2=10个不同原始高清裁片，其他3向使用原有镜像合同（非新增原始方向）。真实原生源每逻辑像素最低4，1×与4×同源轮廓IoU 99.8494–100%。初版按四舍五入产生一项高密度长宽超过实际裁片，源级预检查截停，改取向下整数后全部保持真实4×；不把低清放大充高清。保持原图、每方向 raw/1×/4×、独立源页、编译目录和挂接元数据，原有角色cast不修改。羽毛和月纹帽饰按当前生产镜像规则，不能宣称全部八向均独立手绘或固定侧别。

## 真实装配
四角色（莉莉、妮可、班恩、格伦）三体型，2帽×4宿主×8方向×5动作×3相位=960真实候选帧及960实际无帽控制帧。各动作方向组三相位像素hash均不同，帽绑定存在、其余层绑定与控制完全一致，帽相交头发/头部像素最低33.92%面积（接触阈值5%且至少10像素）。960个单独已声明眼/口语义区域采样，帽遮挡实际全0；只观察莉莉/妮可已具名五向可见侧及班恩/格伦已具名正面区域，不推断缺少的侧向面部地标。两帽各实际下移22屏幕像素负例导致遮眼、上移75像素导致脱离，4项均检出。原生图目视无漂浮或眼遮挡。

新显式帽语义合同联合门禁：按真实角色、视向、动作及相位需求确切核对，缺/重实际样本、重复真实相位、接触不一致、隐藏或缺少语义区域和不生效负例拒绝。实际新一键先运行960原生帽独立回归，再评分 batch/full，两件均100%覆盖且候选合格，药师帽99.11、巡林帽96.13。旧独立标准指纹/MZ SHA保持。真实固定源首次完整定向22秒、再加真实独立960候选装配至65秒（从源复制起点、秒级计时，含源级尺寸返工与操作；不含生成）。一键已经准备好的源定向10.759秒（4.273秒独立语义、2.789/3.627秒两档；与全库验证有并发，不拿它做受控吞吐结论）。新隔离复验原生PNG与实际JSON字节和SHA完全相同，未覆盖历史证据。
[原生八向](preview/native-hat-review.png) · [独立实测](preview/native-hat-quality.json) · [原图密度](preview/source-density.json) · [新一键](preview/fresh-production-a.json) · [审片](../../../tools/workbench/README.md#原子质量检测benchmark-v2)

## 全库及再次原生复验
实际三档封存76文件，fingerprint `5fac72d8c52045c68f04b03c437d5568c018bb413258481f4e95085dec03aeb3`。完整quick/batch/full 17.666 / 55.579 / 135.244秒，188/188候选合格，167S/21A（full），完整最低92.24，正式审批0。旧186项逐档所有评分精确一致、0回归；原角色4个完全独立的既有背手层失败仍保留。实际源复制到全库及双宽浏览器约289秒（含源级修正、独立真实采样、完整三档及操作，非受控机器性能提升）。144项单测/既有场景与工作台集成测试通过。真实Chrome 1440/390质量188行与二件新资产证据端点、HTML均通过无错误。第二次已备源实际9.754秒（独立3.927、评分2.529/3.233秒），与第一次输入相同且原生报表及图像字节相同，但第一次并行全量测试，不能用两时间声称优化收益。
累计 V2 真实新候选52（角色24、装备12、场景16），两帽独立产出、无需正式注册，未合主线。
[三档成绩](preview/expanded-188-quality-summary.json) · [三档联合](preview/expanded-188-profile-gate.json) · [旧186回归](preview/expanded-188-regression.json) · [再次一键](preview/fresh-production-b.json) · [实际浏览器](preview/browser-review.json) · [计时](preview/production-receipt.json)

复现（独立工作树，历史记录不覆盖）：
```sh
D=art-source/chapter-one/A-guild-hats-throughput-v2
python3 "$D/pack.py"
python3 "$D/check-source.py"
node .agents/skills/pixel-character-factory/scripts/pack-parts.mjs
node "$D/produce.mjs" fresh-safe-label
node .agents/skills/pixel-benchmark/scripts/atom-profile-suite.mjs fresh-full-label --candidate-gate
```
