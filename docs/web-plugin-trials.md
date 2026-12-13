# 网页插件验证记录

在海拓首页进入本机渠道工作区。首次打开时，TikTok、Facebook、Google Voice 和 TextNow 各有一个独立账号位。进入应用设置的渠道管理区，可启用其余网页试接插件。点击账号才访问网站。关闭渠道会释放页面并保留本机登录分区。

## Windows x64 实测

下表记录在新建的空白工作区逐个打开入口时，首个主页面的响应及主机名。测试检查了海拓单窗口、视图可见状态、独立会话、跨渠道账号拒绝、切走隐藏和禁用后销毁。未输入账号或验证码。成功响应也可能显示登录限制、地区提示或验证页，未证明所有脚本已加载、个人号能登录或聊天可用。

| 入口 | 启用方式 | HTTP | 响应主机 |
|---|---|---|---|
| [Facebook](https://www.facebook.com/messages/) | 默认 | 200 | www.facebook.com |
| [Google Voice](https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fvoice.google.com%2F) | 默认 | 200 | accounts.google.com |
| [TikTok](https://www.tiktok.com/messages) | 默认 | 200 | www.tiktok.com |
| [TextNow](https://www.textnow.com/messaging) | 默认 | 200 | www.textnow.com |
| [LINE WORKS](https://talk.worksmobile.com/) | 按需 | 200 | auth.worksmobile.com |
| [LINE Biz](https://manager.line.biz/) | 按需 | 200 | account.line.biz |
| [Messenger](https://www.facebook.com/messages/) | 按需 | 200 | www.facebook.com |
| [Twitter / X](https://x.com/messages) | 按需 | 200 | x.com |
| [Threads](https://www.threads.com/) | 按需 | 200 | www.threads.com |
| [Xchat](https://x.com/i/chat) | 按需 | 200 | x.com |
| [Instagram](https://www.instagram.com/direct/inbox/) | 按需 | 200 | www.instagram.com |
| [Google Voice 商务](https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fvoice.google.com%2F) | 按需 | 200 | accounts.google.com |
| [Discord](https://discord.com/app) | 按需 | 200 | discord.com |
| [Zalo](https://chat.zalo.me/) | 按需 | 200 | chat.zalo.me |
| [PingMe](https://messages.pingme.tel/) | 按需 | 200 | messages.pingme.tel |
| [Textr Team](https://team.textrapp.com/) | 按需 | 200 | team.textrapp.com |
| [LiveChat](https://my.livechatinc.com/) | 按需 | 200 | my.livechatinc.com |
| [SaleSmartly](https://app.salesmartly.com/) | 按需 | 200 | app.salesmartly.com |
| [美洽](https://app.meiqia.com/signin) | 按需 | 200 | app.meiqia.com |
| [TextFree](https://messages.textfree.com/login) | 按需 | 200 | messages.textfree.com |
| [Meta Business](https://business.facebook.com/latest/inbox/all) | 按需 | 200 | business.facebook.com |
| [Zoom](https://app.zoom.us/wc) | 按需 | 200 | app.zoom.us |
| [Snapchat](https://www.snapchat.com/web/) | 按需 | 200 | www.snapchat.com |
| [Band](https://band.us/) | 按需 | 200 | www.band.us |

## 限制

- Messenger 使用 Facebook 消息页面，XChat 使用 X 聊天入口，Google Voice 的个人与商务入口使用 Google 账号登录。各插件分区相互独立，账号权限由网站决定。[Google 登录帮助](https://support.google.com/accounts/answer/7675428?hl=en)说明嵌入式浏览器可能被拒绝。
- 所有试接入口都只在当前 WebContentsView 内导航。新窗口、未列入插件清单的跳转及第三方弹窗登录不受支持。登录由第三方页面处理。翻译功能与限制见[个人号聊天与翻译试用](personal-chat.md)。
- LINE Biz 和 LINE WORKS 是商务服务。个人 LINE 的 Windows 嵌入试验仍单独研发。Teams 的个人及工作网页入口在本机均返回 HTTP 404。Skype 已停服。007Chats、灶边话、Cocezd、TigerGPT 和 GetIndex 缺少能确认归属的聊天登录入口，保留目录状态。
- [PingMe 网页短信入口](https://pingme.tel/sms-texting-web-chat-messages/)、[TextFree Web 登录说明](https://textfree.zendesk.com/hc/en-us/articles/360037764271-Troubleshooting-TextFree-Web-issues)、[Textr Team 官方入口](https://help-team.textrapp.com/en/support/solutions/articles/151000041658)。

## 复测

默认离线运行。增加 --public-pages 参数会实际请求上表中的公开网站，请使用隔离测试环境。增加 --test-full 参数可测试 Windows 完整包。

```powershell
npx.cmd --no-install electron tests/web-plugins-electron.js
npx.cmd --no-install electron tests/web-plugins-electron.js --public-pages
```
