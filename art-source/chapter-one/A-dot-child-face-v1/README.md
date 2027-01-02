# 小晴 · 儿童独立五向脸 V1

当前 town_child 使用 mira 脸 ID。为儿童库新增一个榛金眼、雀斑微笑的五向独立脸，参照最新 C0 裸颅尺寸和已入库 sunny-hair 同槽约束生成。源图仅有五向头脸，没有从整人切出图块。保留原图、分格、清理连通域以及正式透明图集。年龄/性别元数据为女性儿童；无运行时角色正式搭配改变。

首轮沿成人 Mira 挂框得到过长且下巴低约 3px 的样本，返回 C0 独立头层尺寸实测再校准：真实前向旧头宽82.09px、高80.16px，候选宽81.92px、高80.26px；颈点不变。原始脸默认组合走 C0 内置头发，试装切换到共享 sunny-hair 同 ID 独立图层，后者在实图上稍丰满；没有冒充头发逐像素不变，但其身份和穿戴设定保持。

- 真实 native 八方向 × 待机/步行/跑步 × 3 相位，共72对、144帧；72/72新脸和原 hair ID 可见，72/72非头层元数据不变，72/72画面因新头部改变；正式 cast 哈希不变。
- 新增脸的实际独立源 200×200 归一化瞳孔、嘴角和肤色锚点；真实头像七帧，语音相位改变70像素、停顿0、不同表情变化53810像素；双眼闭合检验通过，实图人工检查。并非真实语音音素同步。
- 正式同槽编译入分支可试穿资源（无角色重绑），全维 benchmark 对该独立资产候选 99.98、覆盖100%、0硬失败，正式参考签名状态 PENDING。首次未做表情锚点时覆盖93.75%、候选不合格，新增实际源锚点后复测达到覆盖；没有修改门槛。原子质量分不等于用户的正式美术审批。
- 主线最新 Luna 七槽来源标注过期不是本资产导致；未修改其标注。新增的独立脸来源哈希、年龄标签均已加入。

复现：`node art-source/chapter-one/A-dot-child-face-v1/pack.mjs`、`node .agents/skills/pixel-character-factory/scripts/pack-parts.mjs`、`node .agents/skills/pixel-character-factory/scripts/appearance.mjs`、`node art-source/chapter-one/A-dot-child-face-v1/native-check.mjs`、`node art-source/chapter-one/A-dot-child-face-v1/portrait-check.mjs`。源脸和独立标签/表情标注保留，后续主会话可按需要正式选择。
