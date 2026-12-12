# 海拓单窗口与可选 Signal

基于商业版 0.1.8 的 6dbccfd。此次变更仅针对商业版。

## 操作

在「应用设置 → 渠道管理」切换「启用 Signal」。关闭会撤销新的打开请求，释放已有视图和账号数据库连接，并从本机渠道目录和账号栏隐藏 Signal。开关随本机安装保存，保留账号数据。重新启用无需重启。无组件版将开关置灰。切换开关不会注销 Signal 关联设备，也不会删除服务器账号。

## 代码边界

- 海拓 main.js 独占主窗口，负责生命周期和权限。src/optional-channel.js 只由主进程指定加载器。组件不存在或导入失败时，海拓仍可创建主窗口。
- signal/channel.js 使用主窗口的 contentView 承载 WebContentsView。切换账号时隐藏其他 Signal 视图。主窗口关闭、退出身份或停用渠道时清理资源。子视图退出后可在原位置刷新重开。
- 开关在应用内停止会话。实际移除运行文件用独立构建配置 scripts/core-build.cjs。已加载的 JS 模块可能保留到进程退出。各账号数据库已隔离到独立进程。宿主仍管理窗口、权限和 IPC。运行时完全卸载、渠道独立更新和宿主自身崩溃恢复尚未实现。
- 入口视图加载和数据库连接成功不代表真实消息、翻译、支付或所有平台的可用性。

## 验证

使用项目锁定的 Electron 44.1.0。先执行 npm ci。完整构建需先运行 npm run prepare:signal。无组件构建可跳过该步骤。

~~~sh
node --test "tests/*.test.js"
npm run start:core
npm run dist:core -- --win --dir --x64
npm run test:host:electron -- --test-core
npm run prepare:signal
npx electron-builder --win --dir --x64 --publish never
npm run test:host:electron -- --test-full
~~~

Windows x64 开发测试使用本地 Electron 目录和未签名的目录包。最后两种验收模式分别从实际生成的 app.asar 载入主入口，使用临时用户目录与本机工作区。测试会检查顶层窗口总数、账号栏、切换页面后复用内嵌视图、关闭渠道后拒绝打开、重新启用以及无组件包不存在 signal 目录。无组件和完整目录包不是安装器，不要同时安装到同一目录。

未进行 macOS、安装覆盖升级、扫码登录、真实消息及线上计费验收。

## 第二阶段 · 单窗口内的故障恢复

每个打开的 Signal 账号有一个 [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process)，内部执行原有 SQL worker。子进程通过 [parentPort](https://www.electronjs.org/docs/latest/api/parent-port) 与主进程交换请求和响应，不从命令行传递数据库密钥。进程没有独立窗口。每个活跃账号增加一个进程，尚未量化高并发下的内存开销。

关闭会话时立即撤销视图绑定。来自已撤销视图的迟到读写返回 AbortError，已经在执行的请求也不会将旧数据交给新视图。这不表示已提交的写入可以回滚。未知来源、错误身份和跨账号访问仍走权限检查。

运行 npm run test:host:electron -- --test-full 验证以下场景。请使用测试环境，脚本使用独立的临时用户目录，主动中止测试视图及其数据库进程。

1. 在唯一的海拓窗口内打开第一个本机测试账号，模拟该页渲染器故障。点击原位置的刷新按钮，等待真实页面内容重新出现。
2. 打开第二个测试账号，确认两者存储分区和数据库进程不同。切回第一个账号，仅停止它的数据库子进程，再点击刷新。
3. 验证第二个账号沿用原视图、原数据库进程，顶层窗口累计创建数仍为一。关闭、重开、再关闭 Signal，确认无数据库子进程残留。

验证覆盖本机未配对页面，尚未验证真实账号重连、收发数据完整性或 macOS 签名环境。
