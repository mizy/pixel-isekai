# 网页设备 · platform

[模块索引](README.md) · [目标目录](../../../src/platform/) · [架构契约](../architecture.md)

公开入口为 `src/platform/index.ts`（目标协议）。允许直接依赖：无。

| 契约 | 约束 |
| --- | --- |
| 输入 | 页面事件、存储和设备请求 |
| 输出 | 平台能力、生命周期信号、读写结果 |
| 独占状态 | 网页监听、设备接入、下载链接与临时画布 |
| 副作用与清理 | 注册与解除页面监听，报告设备丢失，回收下载 URL 和画布 |
| 验收场景 | 反复切后台不重复绑定，存储拒绝可识别 |

## 内部目录

`web/`。仅供本领域内部组织实现。

`bindWebPage(hooks, touch)` 统一登记页面、可视视口、全屏和手势监听。持久化离页会暂停、释放渲染宿主和存档，返回时重设时钟与尺寸。真正关闭时取消监听、清除方向变化定时器，再调用 close 释放本局资源。加载失败时使用返回的清理函数撤销所有登记，重复调用安全。回归见 `tests/integration/page-lifecycle.test.mjs`。

Service Worker 的 shell 和运行时缓存以完整注册作用域和构建版本隔离。同源不同子路径的缓存互不删除。升级验收须等待 controllerchange 和新版本 activated，断网后核对新页面标志与原有存档。测试入口为 `pnpm test:offline`。

`webDevices(host)` 在装配时提供延迟获取的 storage 和 openAudio。每次访问存储时重新检查权限，读取设备被拒绝时返回 null。只有用户手势解锁才尝试创建音频上下文，释放由创建该输出的音频实例负责。测试可以注入独立宿主，两个窗口无需共享可写的设备单例。

`webSaveImport` 返回选择文件的能力。每次选择只持有本次 input、读取器和回调，撤销时先解除监听再中止读取。应用在槽位、模式和会话代次变化时取消旧请求。读取结果依旧经 saves 解析后才允许写入。

Game 通过 `webDevices(host)` 注入以下两项能力。宿主可缺省，纯逻辑会话也可省略这两项能力。

- `downloadJson(filename, text)` 接收应用选定的文件名和序列化文本。平台创建 application/json 下载，点击后移除链接，按请求独立延迟 1000 毫秒释放对象 URL。会话结束不会提前中断下载。点击或定时器登记失败时立即释放并抛出错误，由会话显示失败原因。
- `scratchCanvas(24, 32)` 返回每局独立的临时绘图资源。首次可见重生帧调用 `get()` 才创建并缓存 2D 上下文。设备不可用时返回 null，跳过特效。会话销毁时调用 `dispose()` 清空画布尺寸并释放引用，后续查询返回 null。

回归见 `tests/unit/web-ports.test.mjs`，覆盖文件内容、下载失败清理、无设备运行、按需分配与实例隔离。

## Android 实机 Chrome 冒烟测试（手动启用）

在仓库根目录使用 Node 22.4+、已有的根路径生产产物 `dist/`、已安装的 `playwright-core` 和 Android SDK 的 `adb`。入口依次检查 ANDROID_HOME、ANDROID_SDK_ROOT、macOS 默认 SDK 路径或 PATH。先确认目标实机已授权 USB 调试、解锁并打开稳定版 Chrome，保持前台且测试期间不要操作。将示例中的 `SERIAL` 替换为该设备的 ADB 串号。

```sh
node tests/e2e/android.mjs --serial SERIAL --confirm-device
```

缺少串号或明确确认时直接退出。脚本仅对指定串号调用 ADB，拒绝离线、未授权和报告 `ro.kernel.qemu=1` 的设备。每次使用随机 `*.localhost` 来源和回环随机端口，通过 `reverse --no-rebind` 提供只读生产文件，另用 `forward tcp:0` 接入 Chrome。Playwright 请求本机 CDP 版本端点，Node WebSocket 仅附加到新建的测试标签。不会安装应用、清除站点数据、关闭已有标签或退出 Chrome。测试会切换前台标签，随机来源的历史、存档和离线缓存可能留在设备上。

默认网址和带旧参数的网址分别开新标签，均须使用 WebGPU。两条路径都要求主世界、地牢、返回主世界的模拟推进、可见画布、对应后端绘制和非单色截图，并通过 CDP 发送触摸事件拖动摇杆 验证角色向右移动。WebGPU 还要求取得显示纹理、队列提交和战斗粒子绘制。自动回退、页面异常、控制台错误、请求失败、HTTP 4xx/5xx 或清理失败均令命令失败。每次的 `.verify/android-*/report.json` 包含串号、机型、Chrome 版本、视口、DPR、输入位移、绘制计数及错误，截图按模式与场景保存。报告含设备标识，分享前请脱敏。

退出时只关闭本次标签，断开 CDP，核对并移除本次两条映射，关闭临时服务器。SIGINT 和 SIGTERM 会请求中止并执行清理。强杀、设备掉线或 CDP 失联可能留下标签或映射，按报告中的来源和端口核对后再处理。设备需支持 Chrome 调试端点、随机 localhost 子域和 WebGPU。模拟器属性检查无法证明硬件身份。场景切换使用游戏调试命令，注入的触摸事件不覆盖真实手指触感、温度、续航或长时稳定性。

`node --test tests/unit/android-probe.test.mjs` 使用注入的 ADB、服务和 CDP 替身，不接触设备或浏览器。该结果不能代替实机报告。

游戏和工坊共用站点子路径，游戏根目录与 index.html 的导航才能命中离线游戏外壳。工坊是独立的在线入口，草稿与游戏存档使用独立键名。缓存按作用域与构建批次隔离。换版不清理玩家存档、工坊草稿或同源其他站点的缓存。见[离线升级测试](../../../tests/e2e/offline.mjs)。

webSaveImport 返回的取消函数先移除对选择器或读取器的引用和事件，再执行 remove 或 abort。外部清理错误向应用传播，重复取消不再访问已释放对象。应用负责在取消前撤销对存档的写入权限。依赖不变。
