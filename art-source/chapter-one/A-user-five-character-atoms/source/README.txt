《像素尽头》5 款角色原子组件候选包
====================================

来源：本机 Qwen-Image（local-image / FORMA_ATLAS=town-kit 2.8 头身正式部件底稿）
方向顺序：down（正面）、se（右前45°）、right（正右）、ne（右后45°）、up（背面）
每个槽位包含：
  sheet.png              五向单排总图
  directions/*.png       已按方向切好的 5 张透明 PNG

目录结构：
  <角色ID>/<槽位>/...
  profiles.json          五款人设（英文 identity 提示词）
  atoms.json             逐槽设计提示
  manifest.json          产出清单与来源记录

角色：
  tavern_singer  酒馆歌女·蕾娜（female，露肩束身胸衣 + 高开衩长裙）
  tower_scribe   星辉塔抄录员·瑟琳（female，挂脖露背上衣 + 铅笔裙）
  market_perfumer 集市调香师·薇尔（female，方领露肩短上衣 + 宽腰封 + 贴臀短裙）
  forest_scout   森林营地斥候·卡蜜（female，修身鹿皮背心 + 高腰短裤）
  portal_keeper  传送门守望人·诺兰（male，开领长外衣 + 缎面马甲）

说明与未验证项：
  - 全部为明确成年角色、平滑赛璐璐风格、完整衣装；仅作候选资产，未写入 cast.json、
    resident-identities.json 或正式图集。
  - 单侧标记按人物自身左右生成，仍需逐向目视复核（尤其耳坠、开衩、发针、疤痕方向）。
  - 尚未做骨骼绑定、八向动作遮挡、跨角色试穿与静态重组阈值验收。
  - 发型原子留空面部区域，脸部原子无发，可独立组合；部分上衣原子（如 portal_keeper）
    含连袖，正式拆件时需按项目 coat 袖口挂点裁切，不要直接当作无袖衣身。
