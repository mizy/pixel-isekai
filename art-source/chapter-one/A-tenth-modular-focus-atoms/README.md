# 第十批 · 霜莲珠冠与翠曜星仪独立幻想法器部件

4件全新独立 2D 游戏视觉原子：霜莲珠冠、翠曜星仪、紫漆缠藤杆、白蜡盘根杆。纯美术、非真实用途；各原始纹理、透明裁片、源SHA与实际视觉锚点保留。晶瓣冰莲与繁星星仪的轮廓不同，杆也确有不同材质/几何视觉细节，绝不是调色；四个原子任意混搭，排列不计新品。 [原始1254×1254图](source/sheet.png) · [实际部件清单](asset-manifest.json) · [交互审片](../../../tools/workbench/README.md#原子质量检测benchmark-v2)。

## 真实首次质量与生产

使用此前验证过的真实16×源直接归一化再向下采样：原图每逻辑像素真实采样20.78–35.67，非低清放大。原冠具有低alpha背景/半透明片，按真实高alpha连通内容清理（原图不改）；星仪内装饰环之间低alpha区域保留透空。4/4首次pack成功，1×四真实组合视觉连接像素分别6/6/8/8（未返工），4密度均实际拼装通过。新增4件结构候选全部100，完整库32件、104真实PNG、384个共享密度混搭，0断接。首次与重复的一键全范围实际运行16.166/16.129秒、28旧件测量、272旧组、23,040旧真实帧组及真实源/工具hash逐项相同；此前真实断缝故障及握点擦空、偏移负例依旧拒绝。新加112组合、5,376真实游戏MZ原生八向帧，总28,416真实帧，实际握点像素缺失0，MZ检查0，坐标握点0误差，最大可见像素贴合距0.718逻辑像素。 [实际质量](preview/equipment-visual-quality.json) · [真实完整帧记录](preview/equipment-native-visual-motion.json) · [一键历史回归](preview/production-gate.json) · [同范围复跑](preview/production-repeat.json)。

MZ Animate 4个真实独立双纹理静态拼装候选，原生组合实际 alpha 与独立合成完全一致，最大真实RGB差2。4个不同工厂版本在实际Chrome1440/390切换，1/4/8/16原图切换、186角色+32装备质量行、0页面/网络错误、无溢出。静态拼装工厂1方向是装配检查；实际八向动画通过原有手持层替换验证，不是正式动作接入。 [原生工厂证据](preview/factory-native-projects.json) · [实际浏览器](preview/browser-review.json)。

## 高清孔隙独立审阅

翠曜星仪的4个真实装饰环之间的视觉孔隙，实际4×/8×/16×最小透明覆盖87.5%/96.875%/98.047%；在真实独立纹理上故意填实这四个矩形，三个高清密度均0透明，全部检出。1×的显示精度不足以解析所有环细缝，单独记低密度诊断，不把无细小孔隙直接误判成损坏；无通行、物理或正式得分结论。工作台明确独立摘要，不用它抬高结构分；缺失或无效证据PENDING。 [实测孔隙](preview/decorative-openings.json) · [真实反例图](preview/decorative-openings.png)。

真实源图复制至实际完整工厂及双宽浏览器138.05秒（不含出图、含实现独立孔隙和操作、首次全合格零重打包）；上一批类似4个法器源输出至候选278秒且初次4/4 1×断缝。起点、源图与覆盖范围不同，不能将此说成严格2倍加速，但真实首遍通过率改善有实证。 [生产计时](preview/production-receipt.json)。138测试（128单测+10场景集成）通过。累计46件原创候选（22角色、12装备、12场景），未正式批准、未合并main。

## 复现
```sh
D=art-source/chapter-one/A-tenth-modular-focus-atoms
python3 "$D/pack.py"
node .agents/skills/pixel-benchmark/scripts/atom-equipment-production.mjs fresh-run --batch=A-fourth-modular-sword-atoms:sword --batch=A-sixth-modular-focus-atoms:staff --batch=A-tenth-modular-focus-atoms:staff --baseline=A-sixth-modular-focus-atoms
node "$D/factory-build.mjs"
node "$D/check-decorative-openings.mjs"
# 实际工作台另开 STUDIO_PORT=5297 node tools/workbench/index.mjs serve
DOT_WORKBENCH_ORIGIN=http://127.0.0.1:5297 node "$D/check-browser.mjs"
```
