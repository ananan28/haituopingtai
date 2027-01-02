# 商业版 0.1.10 Mac ARM64 预览验收

本轮只修改商业版 ananan28/haituopingtai；普通版不在范围内。面向 Apple Silicon（包括 M4），仍是预览版本。

## 已实现

- WhatsApp、Telegram K/A 和 Signal 接入宿主管理的视图/Worker 生命周期；切换保持会话，后台渲染节流，启动并发上限 2，关闭/休眠撤销身份后回收，退出等待清理并提交缓存。
- Mac 引入官方 Signal 8.39.3 完整核心，固定 ARM64 官方 ZIP 和 SHA512，检查 Signal Developer ID 签名及 ARM64 原生二进制；使用匹配的 Electron 45.8.2。官方过期时间保持 2027-02-16T22:53:52Z，没有修改日期或关闭检查。
- Signal 使用宿主窗口、每账号独立 SQLCipher Worker、日志和临时目录；不加载官方独立桌面 main/window manager。
- Signal/TG 复用宿主绑定身份的平台翻译与本机 translation_cache。Signal 从账号 SQL 取原文和会话 ID；Telegram K/A 从消息节点提取稳定 peer/message ID，缺少会话 ID 时不发请求。译文独立插入，复制保留原文，节点复用时丢弃迟到结果。
- WhatsApp 保留 0.1.7 平台翻译请求；专用 document-start preload 与导航前 CDP 双路径保留。
- 公共 Signal 资源按官方声明 SHA512 验证，缓存到本机共享目录；不重复按账号下载，不改变官方 TLS 验证。

## 已验证与验收边界

- 本地 58 项测试通过：统一生命周期、渠道/账号隔离、译文事务、平台调用、前端节点复用、TG K/A 提取和资源完整性。
- Mac Electron 45.8.2 + 官方核心：两个原生数据库隔离、加密、关闭重开保留数据、全部 Worker 退出；真实官方配对说明界面启动，两个隔离视图 100 次切换，无独立 Signal 窗口、无 preload/未处理错误。运行 53069683859。
- 安装包构建流水线必须再次通过以上原生/界面测试，以及宿主安全、WhatsApp 首帧 fixture 和进程退出 fixture，然后才上传 DMG。
- 进程 fixture 使用本地网页与 WebSocket，实际测量 360 次切换、后台消息和退出后的自有 PID；不等同真实平台账号收发验收，也不代表所有平台共享一个操作系统进程。
- WhatsApp、Telegram、Signal 真实账号登录、发送、接收、附件、通话与长期内存稳定性：UNTESTED。Signal 手机扫码本身未验收。Telegram 的线上 DOM 变化仍需装机验证。
- Signal/TG 本轮完成接收消息翻译基础链路；输入框自动翻译发送及全部平台功能尚未完成。不能称为商业成品全量验收。
- DMG 使用 ad-hoc 签名，不是 Apple Developer ID 公证发行包。
- 商业版专用 Supabase 项目 ref 和部署授权尚未提供；没有复用旧项目，没有线上部署。译文缓存仅在本机。

## 两项限制

1. 成功译文按“写内存 → SQLite 原子事务提交 → 成功响应”立即提交，不等待 2 秒防抖，避免收到成功后退出而丢失；每次新翻译成功会产生一次本机提交。命中缓存不调用平台翻译，非关键 hits 元数据仍可合并写入。
2. 空白新会话首条发送可能没有 chatId。现有正式 sent_input_source 要求有效 chatId，不伪造 ID 或借用上一聊天。回填方案：发送后从新发出消息 data-id 或稳定会话头获取 chatId；若发送前仍无 ID，按宿主校验的 account + platform + port + sentKey 暂存 pending，同时记录 sentText、时间和尝试标识。只接受同端口匹配的发出消息，确认 chatId 后，在同一事务写正式记录并删除 pending，设置幂等及过期清理。该回填自动发送链路尚未宣称完成。
