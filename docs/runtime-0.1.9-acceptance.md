# 商业版 0.1.9：渠道进程统一管理（Mac 优先）

## 已实现

- WhatsApp、Telegram 与 Signal 接到同一 ChannelRuntime 注册表；由主程序管理视图和 Signal SQL worker 的生命周期，没有额外启动完整的聊天客户端。
- 同一主窗口最多激活一个渠道视图；跨渠道切换保留原有 renderer / 会话 / 草稿，不因切换而重新登录或销毁数据库。
- 隐藏账号启用 Chromium background throttling，前台关闭 throttling；托盘隐藏与恢复保持当前账号。限制的是后台绘制与定时器，不主动关闭 WebSocket、不自动休眠账号。
- 并发初始化上限 2，同账号并发打开合并为同一任务；窗口关闭、身份切换和退出会取消未启动任务，防止迟到的任务重新显示旧账号。
- 相同布局不反复调用原生 setBounds；不设置资源轮询定时器。诊断按需获取本程序的 PID、CPU、工作集内存，以及渠道对应的 renderer PID 和 worker thread ID。
- 显式休眠 / 销毁会撤销 sender 授权并关闭视图；Signal 休眠等待对应数据库 worker 退出。renderer 崩溃隔离到相应渠道，提示刷新恢复，不自动重发消息。
- Mac 关闭主窗口后释放其渠道资源；再次打开新主窗口可复用持久登录数据。程序退出先等待视图和 worker 清理，再提交译文缓存；清理超时 10 秒后继续系统退出，避免永久卡住。
- 单实例锁：第二次启动唤回已有主窗口，避免多开完整的商业版宿主。

## 验证方法与范围

1. Node / VM：渠道权限与隔离、跨平台互斥显示、300 次逻辑激活不重建、布局去重、队列限流和取消、崩溃清理、异步 worker 等待、正常与超时退出、诊断权限；宿主安全测试仍须通过。
2. 真实 Electron 本地 fixture：三种渠道标签使用本地测试页（不是官方网站），360 次激活、不发生导航、草稿与滚动保持、后台 WebSocket 收件、隐藏节流、一个宿主窗口。测试 worker 是专用于退出检查的 fixture worker，不冒充 Signal SQL worker。
3. fixture 父进程观察真实 Electron 子进程退出，并检查其退出前自己报告的 app.getAppMetrics PID，验证这些被测 PID 不残留；这不覆盖操作系统不在该指标中报告的进程。
4. Signal 另跑真实 native SQLCipher + 双真实 Signal 渲染器测试；双 profile 在管理器中切换 100 次，再等待对应真实 SQL worker 全部退出。
5. Mac ARM64 构建：包资源、Mach-O ARM64、本地签名与 DMG 完整性验证。Windows 流程保留同样的测试。

真实 WhatsApp / Telegram / Signal 账号登录、长期后台通知与收发、特定 Mac 机器的资源占用，仍需真机验收。本地 fixture 无法证明真实平台在后台永不延迟。没有以固定百分比宣称 CPU / 内存降低，也没有宣称能承载任意数量账号。

## 实测发现的连接阻塞

捆绑 Signal 核心的 buildExpiration 已到期，2027 年回归出现 SocketManager build expired，真实 renderer 会显示连接错误。原生数据库与视图生命周期可独立验证，但配对/联网状态标为 BLOCKED，不能当作真实收发通过。没有修改有效期或绕过检查；恢复连接需要升级并适配官方核心。诊断报告把这项已知过期错误单列为 blocker，其他渲染错误仍失败。

## 仍有的限制

- Electron 的 renderer / GPU / utility 进程与每账号数据库 worker 属于必要隔离，目标是统一管理和回收，并非强行合为一个 OS 进程。工作集统计不能当作去重后的物理内存总量。
- 隐藏但在线的账号仍保留内存；本轮不通过自动销毁在线账号换取表面上的低内存。显式休眠会关闭连接，但不会删除 cookies、会话数据或数据库。
- 其他仅存在于目录中的平台尚未接入此生命周期；必须实现相应适配器后才可按同一标准验收。Telegram / Signal 的统一翻译、附件操作不是本轮已完成项。
- 没有部署或复用任何 Supabase 在线项目。
- 保留 0.1.8 的两项说明：成功译文立即事务提交（只有命中等元数据可延迟合并）；空白新会话首条发送的 chatId 回填仍待实现，可从发送后消息 data-id / 会话头补齐，或先按 account + port + sentKey 暂存后补 chatId。

## 交付说明

本地原生 Linux 检查环境缺少 X server 与 Linux Signal native 依赖，因此这些特定检查不记为通过；真实 Electron / 原生部分以 Mac ARM64 CI 结果为准。报告 artifacts/runtime/process-evidence.json 只包含本地 fixture 元数据、资源统计和检查结果，不包含真实聊天内容或密钥。
