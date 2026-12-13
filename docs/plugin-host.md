# 海拓商业版插件架构

海拓从 main.js 创建窗口，负责身份、账号权限、布局和生命周期。启动时只发现应用包内 plugins 目录的直接子目录。没有该目录时，账号栏为空，首页和应用设置可用。用户数据目录、网页和渲染进程均不能指定加载路径。插件有应用级权限，只能打包经过审查的代码。版本检查不承担签名验证。

## 渠道类型

- native 插件包含自己的兼容性检查 inspect.js、主进程 channel.js 和渲染层 view.js。Signal 客户端、数据库进程、图标和依赖均在 plugins/signal 中，旧客户端应用入口不参与打包。
- web 插件提供每个渠道别名对应的 HTTPS 入口。海拓复用 WebContentsView 容器和隔离会话。Telegram 仅使用声明式配置，WhatsApp 另有 web.js 提供消息翻译和缓存。新增渠道不会自动获得任何已有渠道的翻译权限。
- catalog 只展示图标、名称及状态，不授予联网、创建端口或访问账号的能力。8 个目录包中包含已停服的 Skype。LINE 的窗口研究保留在独立研究分支。
- 新增的 24 个网页试接插件中，4 个默认启用，其余在应用设置中启用。详见[网页插件验证记录](web-plugin-trials.md)。
- 全部 35 个包提供 37 个预置入口。两个额外入口来自 WhatsApp 双版本和 Telegram K/A。自定义服务仍为本地草稿。

插件元数据由 plugin.json 声明。api 为 1，id 与目录名相同，kind 指定类型，catalog 保存按 order 排序的渠道列表。local 和 demo 分别限定本地账号与演示账号。主进程按已安装插件过滤服务器返回的端口，再按当前身份及启用状态检查操作。服务端新渠道仍需后端授权。

## 构建及验收

在 Windows x64 仓库根目录执行 npm.cmd ci。以下命令只构建本地目录，不发布。

```powershell
# 纯核心
npx.cmd --no-install electron-builder --config scripts/core-build.cjs --win --x64 --dir --publish never
npm.cmd run test:core

# 指定插件，多个 ID 用逗号分隔
npm.cmd run prepare:plugins
$env:HAITUO_PLUGINS = 'telegram'
npx.cmd --no-install electron-builder --config scripts/selected-build.cjs --win --x64 --dir --publish never
# 此项测试仅用于单个已接入插件
npx.cmd --no-install electron tests/single-plugin-electron.js

# 全部插件
npx.cmd --no-install electron-builder --win --x64 --dir --publish never
node scripts/verify-package.js
npx.cmd --no-install electron tests/host-electron.js --test-full
```

启动纯核心开发模式用 npm.cmd run start:core。应用设置可以启用或关闭随包安装的渠道，关闭时释放会话并保留本机数据。彻底移除插件需重建安装包并重启，当前没有在线安装、热卸载或自动清除账号数据的功能。

verify-core.js 检查安装包目录、原生模块路径和海拓自有文件，不把第三方库的通用 AbortSignal API 计为渠道代码。host-electron.js 使用临时工作区，验证无插件启动和完整包的资源释放。独立包测试验证注册、账号归属和视图适配，不验证真实账号登录、在线收发、服务器计费或 macOS 兼容性。
