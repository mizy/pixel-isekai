# 生图、审图与标注宿主

按角色工厂的美术基准选择 local-image 时，在启动本批生产前设置 `RESIDENT_IMAGE_COMMAND=local-image`。先核对人设、年龄、画风和参考图，按本机 Skill 串行出图，保留原审图与标注步骤。本机不可用时报告阻塞，不自动切换到其他服务。零散出图按 local-image 的直接调用说明执行。

在 functions.exec 加载 [host.mjs](../scripts/host.mjs) 的驱动函数。通过 tools.exec_command 在仓库根目录启动生产命令，启用 tty，设置 yield_time_ms 为 1000。执行结果传给驱动，生图和等待使用 120000 毫秒。驱动仅在工具宿主运行。每次暂停都在同一 session 写回一行 JSON，再把执行结果交回驱动。不得预填通过。

| 请求 | 宿主操作 |
|---|---|
| image | 先查看本轮 reference，再以透明背景生成原创 PNG，返回 file。风格确认图仅供审片，不能替代本轮角色参考。完整全身图先于五向站姿。后续补绘参考本轮五向图，近景参考全身图 |
| review / originals | 先查看 styleBoard 中 A、B、C 及[美术总纲](art/style.md)，再查看 concept、front、back，核对身份、真侧背面、五向衣装、全身轮廓、头身、手脚与透明间距。不合格写明修正点 |
| annotate | 查看本轮 front、back、under 和尺寸。按[原画标注规则](standing.md)逐向写入请求指定的 pieces 路径，回复 {"file":"本轮 pieces 绝对路径"}。用文件传标注，避免终端单行限制 |
| review / binding | 查看 proof 上下两排，逐向核对头颈、肩肘、腰线、腿长、鞋底与遮挡。退回时在 notes 指明方向、分件和问题 |
| review / animation | 核对 proof、comparison、portrait 中实际存在的文件。分清动作、补绘和对白缺陷，随后还需 Studio 八向检查 |

审查回复 {"pass":true,"notes":"实际检查结论"} 或 {"pass":false,"target":"binding","notes":"具体修正点"}。仅对白错误用 portrait。每类最多三次尝试。无宿主、工具链错误或配额不足时停下，报告批次路径及未完成阶段。退出码、journal.json、实际证据三者一致才算完成。

显式指定的本地生成器接收标准输入提示、目标 PNG 路径及可选参考路径。已有 CAH 模式使用 RESIDENT_IMAGE_COMMAND=cah 和可选 CAH_REPO_ROOT，依赖已登录环境，绿幕可能影响绿衣。两种方式都只替换出图步骤，人形仍需能处理审图与标注的宿主。不得自行切换供应商。
