# 海拓商业版如何独立承载 Signal

研究基线为 [0.1.8 的开发分支快照](https://github.com/ananan28/haituopingtai/tree/6dbccfdb18b8cddbc02c07b8386819d8debc6c10)。本分支只增加研究材料。保留海拓 Electron 外壳，先让安装包可以完全不带 Signal，再做运行时故障隔离。验收标准是卸掉 Signal 后，海拓仍能登录、切换其他渠道、翻译和退出。

## 现有代码已经做到哪里

| 位置 | 观察 | 下一步 |
| --- | --- | --- |
| [main.js](../main.js) | 海拓建立 BrowserWindow，加载自己的首页、权限、消息和 Web 渠道。文件顶部直接引入 Signal，启动回调直接初始化它。 | 宿主先完成生命周期注册。可选渠道独立启动，不能阻断主窗口。 |
| [signal/channel.js](../signal/channel.js) | 每个账号的 WebContentsView 加入海拓主窗口。现有代码检查发送者、权限和账号，异步打开后复核身份版本。 | 保留检查。关闭窗口、撤销权限或销毁视图时，释放对应资源。 |
| [signal/index.js](../signal/index.js) 与 [service.js](../signal/service.js) | 首次打开时挂载服务。部分逻辑仍在海拓主进程，预加载脚本设为 sandbox false。 | 视图嵌入不保证主进程隔离。先审计预加载接口，再拆分易阻塞或依赖原生模块的工作。 |
| [src/renderer.js](../src/renderer.js) 与 [package.json](../package.json) | 界面直接调用 HaituoSignal，打包配置列入 signal 目录。 | 界面按宿主报告的能力显示。构建增加无 Signal 变体，检查产物和运行时依赖。 |

## 路线选择

保留一个海拓窗口，Signal 只交付聊天视图和渠道服务。宿主管理登录、权限、账号映射、菜单、翻译请求、计费和升级。渠道只管理本渠道协议、会话、消息收发和视图。渠道不能直接修改余额、退出海拓或控制别的渠道。

比较过三个既有实验。[外部窗口嵌入](https://github.com/ananan28/caisheng-signal-window-embedding-poc) 依赖 Windows 原生窗口操作，不能直接覆盖 Mac。[独立启动](https://github.com/ananan28/caisheng-signal-runtime-poc) 验证的是进程启动，仍缺窗口整合。[源码内嵌](https://github.com/ananan28/caisheng-signal-source-integration-poc) 与现有视图方案最接近。保留视图这一层，把服务隔离单独验证。上述比较依据项目说明，未重新构建这些实验。

## 可复现的启动实验

在仓库根目录执行 `node --test research/host-channel.test.cjs`。使用 Node 26.15.0 运行，8 项通过。前两项确认旧入口的失败方式，后六项验证原型。测试读取真实 main.js，在内存中替换两处 Signal 调用，模拟 Electron、平台服务和渠道。没有执行真实登录、页面渲染、收发或扣费。

| 注入条件 | 结果 |
| --- | --- |
| 原入口缺模块 | 创建窗口前抛错 |
| 原入口初始化抛错 | 已请求加载首页，已初始化 Web 渠道，后续 activate 注册中断 |
| 原型禁用 | 不请求 Signal 模块 |
| 原型缺模块、同步异常、异步拒绝 | 分别报告不可用，宿主继续注册 activate |
| 原型初始化 Promise 一直未完成 | 宿主仍完成注册。渠道仍在等待，需要超时回收 |
| 原型正常 | 主窗口先创建，渠道初始化一次并报告就绪 |

这里的就绪仅代表适配器初始化完成。同步阻塞、原生崩溃、部分注册后失败和真实多账号隔离均不在模拟覆盖范围内。

## 建议拆成三个可独立回退的改动

1. **可选加载。** 在海拓维护静态渠道清单，按构建开关和授权决定能否加载。先注册宿主事件，再通过固定路径加载适配器。状态分为禁用、启动中、可用、故障。界面在可用前禁止打开，故障时只显示渠道错误。初始化按步骤登记清理函数，出错逆序撤销监听、IPC 和视图，避免重试时重复注册。首轮只迁移 Signal，保留现有 Web 渠道。
2. **会话生命周期。** 宿主提供 open、resize、show、sleep、dispose，返回绑定身份版本、渠道和账号的会话句柄。每次调用复核发送窗口、主帧、当前身份、渠道归属与授权。注销时先作废句柄，再关闭视图和账号资源。异步回调带会话代次，迟到的结果只回收自己的资源。按 [Electron 窗口资源说明](https://www.electronjs.org/docs/latest/api/base-window#resource-management) 显式关闭子视图的 webContents。监听 render-process-gone，仅重建受影响的视图。
3. **服务故障隔离。** 先列出服务对 Electron 主进程 API 的依赖，窗口、授权和系统密钥操作留在宿主。将可迁移的耗时任务放入受管服务进程，参考 [Electron 进程模型](https://www.electronjs.org/docs/latest/tutorial/process-model)。超时使本次会话失效，限制重启次数。翻译计费使用宿主生成的请求 ID，重试不能重复结算。先验证一个账号，再比较多账号资源开销。升级前校验宿主接口版本和数据迁移可回退性。

## Windows 与 Apple Silicon 真机验收（尚未执行）

- 分别构建含 Signal 和不含 Signal 的包。无渠道包冷启动、登录、打开 WhatsApp 或 Telegram、调用翻译、注销、重开，确认没有隐式引用或空白页。
- 双账号 A/B 使用独立测试数据。打开 A 期间退出并切换 B，确认旧回调无法写入 B，关闭 A 不影响 B。
- 关闭并重建海拓主窗口，检查视图、IPC、数据库工作线程和监听器数量。连续重试后不应持续增长。
- 模拟 Signal 渲染器退出、服务无响应和升级不兼容。海拓设置与其他渠道仍可操作，故障只标记在 Signal。验证同一翻译请求最多结算一次。
- 每步记录包版本、系统、结果和复现步骤，不记录聊天正文或密钥。未通过时关闭该渠道并回退对应改动，保留用户数据。
