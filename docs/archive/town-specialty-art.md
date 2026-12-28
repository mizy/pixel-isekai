# 晨星镇 · 醉月鹿酒馆与铁匠铺内景美术

> 历史资料，仅反映记录当时的版本。当前设计与执行入口见[文档目录](../README.md)。

醉月鹿酒馆为暖木生活空间，延续原室外月牙鹿角招牌、暖窗与罗莎的蘑菇浓汤；铁匠铺为灰石作业间，延续原石墙、铁砧和格伦炉前的设定。**独立美术与可切换组合样板，非实际游戏地图**，不改变原室外NPC、门、交易、任务、场景切换、碰撞、存档、光源及运行时。

目录 `public/assets/environments/town-specialties/`，独立清单 `town-specialty-art.json`，16个新PNG、逻辑像素与3×原生采样，清单相对引用 `../town-interiors/town-interior-art.json` 的18个 `town_common` 资源。公会/通用原24张不复制、不修改。

| 场景 | 专属组件 | 逻辑尺寸 |
| -- | -- | -- |
| 酒馆 | moon_deer_sign / tavern_bar / cask / bottle_rack | 44×36 / 112×44 / 30×38 / 64×56 |
| 酒馆 | soup_pot / soup_bowl / tavern_hearth / hanging_utensils | 39×34 / 24×21 / 74×70 / 46×34 |
| 铁匠铺 | stone_forge / anvil / bellows / quench_tub | 88×74 / 54×42 / 56×35 / 54×34 |
| 铁匠铺 | ore_ingots / tool_rack / forge_workbench / weapon_display | 44×33 / 64×49 / 88×42 / 68×56 |

- 酒馆：月鹿徽牌、左侧石壁炉、右侧吧台和酒架。汤锅/碗置于台面，两处餐桌分开布置，入口和中央留空。静态炉火，不增加实际灯。
- 铁匠铺：右侧石炉、风箱、铁砧、淬水槽，左侧木作台和工具架；灰石作业区与木作储存区对比明显。武器架为普通装饰轮廓，不是学徒短剑或可拾取物。
- 独立资源锚点/ox/oy/绘制类型明确，所有collision均not-defined，样板位置只是美术参考，真实交互由游戏owner决定。

## 可复现校验

    node scripts/town-specialty-art.mjs
    node scripts/town-specialty-preview.mjs public/assets/environments/town-specialties /tmp/town-specialty-preview.html
    node --test tests/unit/town-specialty-art.test.mjs
    node tests/e2e/town-specialty-art.mjs /tmp/town-specialty-review

真实 Chrome 568×320、844×390、960×540横屏点击两按钮切换，两个480×270原生样板都首屏完整；34 PNG解码，各房8专属实际绘制，跨房间复用基础墙/地板/窗/门。各场景跨三屏字节一致，1×/2×/3×真实浏览器RGBA逐通道3,117,192资产+13,478,400场景零差，三类错误0。非真实游戏实装或真人市场测试，现有游戏生产门禁另验。
