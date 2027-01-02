# 五向标定与独立绑定

在仓库根目录使用[标准体型](../../../../art-source/characters/references/profiles/standards/README.md)。按任务选择对应标准，区分已确认、待审和正式游戏实测。原画只在设计评审和对照时读取。

## 先统一尺子

- 参考画布 600 × 1024，中轴 x=303，足底边 y=980。按 down、se、right、ne、up 读取每向 rig。头高取完整裸头顶到下巴，身高取颅顶到赤足底，排除发帽和鞋跟。五向同尺度，不能每格单独放满。
- F0 用米拉已确认的正面。M0 的现代装和公会装共用同一套头、发、素体及骨点。对比两张主角原画时按下巴至足底 600 px 等比对齐，含发头宽、高和瞳距分别取两稿均值，约 402、354、103 px。只用于该主角的造型复核。新角色另取自己的目标。
- 新体型在 standards/types 增加独立规格，按[注册说明](../../../../art-source/characters/references/profiles/standards/README.md)定义身高、头高、宽度、厚度和骨点高度。体型尺寸和正式游戏比例分开维护。儿童以自己的骨架、脸型和年龄合适的造型为准。

## 绑定和缩放

1. 查看 [M0 示例](../../../../art-source/characters/references/profiles/standards/hero/README.md)。每向 rig.json 的 bones 负责空间，layers 记录独立件和图集矩形。assembly.json 的 items 指定 slot、pivot、localPivot、angle，recipes 决定绘制顺序，covered 记录被穿戴遮住的层。按骨点平移，再旋转、缩放，减去局部枢轴。远近臂按骨点身份跟踪，不能只按屏幕左右命名。
2. 造型校准只应用一次。standards/fitting.json 按身份、槽、视向校准脸和发。导出后由 adapt.mjs 的 bindPart 按目标宿主与源宿主的尺寸比适配。脸发帽取投影头宽和头高，胸衣取肩胸投影与颈腰长，袖取臂围和肩腕向量，手套随腕，裤裙看胯宽和腰踝长，鞋看腿围与踝底距。避免整人等比缩放。
3. 只有特定体型的单款仍偏移时，在目标体型的 fittings 记录例外。例如 `{"modern-nearSleeve":{"scaleX":1.01,"views":{"se":{"offsetX":2}}}}`。逐向复测其他部位未移动。每套衣服换装前后比较头层和骨点。

## AI 像素诊断

按[五向与跨体型诊断](../../pixel-benchmark/references/atoms.md#五向与跨体型诊断)查失败方向与部件。两张同尺寸、已对齐的图可另跑 `pnpm art:resident:diff --images 参考.png 结果.png`。检查热区、关节窗口和透明孔洞。差异图定位局部偏移，不能把颜色差或轮廓重心变化直接换算成骨点移动。逐像素一致只适用于同一套独立件重拼与导出文件。
