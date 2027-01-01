# C08 卫兵的巡逻 · 罗兰描述补充

原四锚巡守委托已具备真实后日谈、当前指引、米拉回公会领取与存档。此处只给罗兰一条按原状态的附加引导，不创建第二个任务、奖励、进度、货币或真实事件。保留原 D02 罗兰八向职业动作，不新增角色表演或改变老剧情。

- 原 anchorPatrolStatus 在 ST.EPILOGUE 且 flags.epilogue 才可选，实际四处同时占领，未满由原 anchorPatrol 继续给最近未占锚提示，已满仅指向原米拉，原 rewarded 永久禁止重复。原奖励2技能点，请只由米拉原 claimAnchorPatrol 结算，回来时失守前置拒绝；原存档、满技能点与失败事务回滚保持。
- 原强占点 forest camp(272,200)、pond(188,70)、ruins(82,76)、gate(324.6,159.6)，罗兰(161,155.5)、米拉(154,155.2)均来自实际原 worldQuery 与 STRONGHOLDS。真实原逻辑96组合结果 audit.json，原5个巡守针对性测试通过（0失败），包含最近实际原锚指引、解锁门槛、失守与一次结算、满点/失败回滚、HUD原标记。
- review.html 实际双宽浏览器可逐一查看原四锚状态、当前原指引、原罗兰和米拉对白、只读附加引导，不执行实际奖励与任务，不是新游戏录屏。原任务已有实现，不新建工厂 quest 候选；主会话只读附加一行后再在实际触控实景验证。

重建：项目根目录 node art-source/chapter-one/C08/audit.mjs；node --test --test-name-pattern=patrol tests/integration/{town-dialogue,quest-guide,player-hud}.test.mjs；node art-source/chapter-one/C08/make-review.mjs；DOT_CHROME 实际运行 browser-check.cjs。
