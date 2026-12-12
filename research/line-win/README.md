# 海拓商业版 · LINE 个人号单窗口实验

只在 Windows x64 研究分支运行。海拓控制账号栏、聊天区和右侧工具，LINE 作为可卸载的独立客户端窗口，由官方客户端负责扫码和聊天。实验不依赖 Signal，不改变正常启动入口。海拓没有读取 LINE 对话、二维码或登录凭据，也没有自动翻译和多开功能。

[LINE PC 扫码说明](https://help.line.me/line/android/?contentId=50001182) · [LINE Login](https://developers.line.biz/en/docs/line-login/integrate-line-login/) · [官方账号 Messaging API](https://developers.line.biz/en/docs/messaging-api/overview/)

## 运行

在仓库根目录运行，需已安装 Node、Windows PowerShell 和 .NET Framework 4.x 编译器。

```powershell
npm.cmd ci
npm.cmd ci --prefix research/line-win --ignore-scripts
node node_modules/electron/cli.js research/line-win/study.js
```

默认启动隔离的海拓本地工作区和另一个进程中的 WinForms 测试窗口。自动验证挂载、右栏缩放、隐藏、切回、还原父窗口及样式。可追加 --force-device-scale-factor=1.25 等参数。

只读检查已打开的官方 LINE 主窗口及海拓实验窗口的 DPI 模式。仅支持本地应用数据目录 LINE/bin 下由 LY Corporation 签名的客户端。

```powershell
node node_modules/electron/cli.js research/line-win/study.js --probe-line
```

## 真实窗口试验（尚未完成实测）

使用测试账号，先打开官方 LINE 登录窗口，保持普通大小，关闭其他 LINE 弹窗。以下命令会再次请求确认，默认取消。

```powershell
node node_modules/electron/cli.js research/line-win/study.js --official-line
```

1. 确认后检查登录页是否完全位于海拓中间，未正确嵌入就退出实验。
2. 用手机 LINE 扫官方客户端内的二维码，在手机上完成验证。核对登录后窗口是否替换，输入法、焦点、右栏、切换及多显示器行为是否正常。
3. 关闭实验窗口，检查原窗口位置、样式和可见性。切走和退出实验都不会注销 LINE。

[跨进程 SetParent](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setparent) 有兼容性风险。实验只设置海拓自己的 UI 线程为 Per Monitor V2，模式不匹配会拒绝挂载。定期检查原窗口归属和父窗口，失效后停止，不自动接管新窗口。官方客户端可能另开弹窗或更换主窗口，异常退出可能需要重启 LINE。当前仍需先单独打开 LINE，尚未验证从启动到退出全程单窗口。
