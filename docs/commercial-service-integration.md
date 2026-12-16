# 商业版服务联调与迁移

本分支是源码联调版。未创建云项目，未在共用翻译网关执行迁移。商业版测试应使用独立的开发项目。普通版配置和在线数据保持不变。

## 服务边界

- auth.js 管理邮箱密码登录与加密会话恢复。未登录显示登录页。演示身份需要主动选择。本机模式与演示账号不能读商业账单。
- src/commercial-account.js 通过登录身份查询钱包、员工分配额度与本人最近二十笔成功翻译。它仅提供只读账单与本人改密，客户端不写账本。个人改密走 Auth 更新接口，需确保服务端启用当前密码验证。员工管理的旧密码重置 RPC 权限应在生产前另行验收。
- platform-translation.js 调用 platform-translate。原文计费按 Unicode 码点计算，每个码点扣一个字符，包含空白符。手动重译会创建新任务。重复请求复用已成功的结果，失败释放预占，超时任务在后续请求时清理。
- 收费自动翻译需要单独开启。消息标识不完整的页面可用手动翻译。正式端口使用原生内嵌，独立浏览器负载测试使用本机模式。充值支付不在本次实现范围。

## 独立开发环境

1. 在空白项目核对 supabase/migrations 中按文件名排序的全部迁移。确保登录角色有读取本人资料、端口、钱包和用量的权限，验证 RLS、员工额度与角色权限。不要向已有普通版项目直接套用这些迁移。
2. 单独部署 supabase/functions/platform-translate 并按 history-dispatch.md 配置服务端供应商。桌面端只使用 SUPABASE_URL 和 SUPABASE_ANON_KEY，严禁分发服务角色密钥和模型密钥。
3. 仅用测试用户验证注册、邮箱确认、登录、退出、会话恢复、改密、端口授权、扣费、重放和失败退款。上线前核对自动套用的新用户免费额度。测试脚本中的 Auth 及翻译供应商为替身，不能代替此项验证。

## 迁出方案

保留用户、员工、端口和请求的 UUID。切换前暂停新任务，处理在途预占并核对分账户余额与用量。先在目标环境恢复 PostgreSQL 表、索引、触发器、函数和权限，再替换 auth.uid() 与 auth.users 的依赖。核对新身份系统支持的密码哈希格式，不迁移明文密码。不能复用哈希时走重设流程，切换后重新登录。将函数入口、令牌验证、模型配置和定时任务单独迁移，核对重放一致性，保留只读旧库作为回退点。

## 离线验证

- node --test tests/*.test.js
- node runtime-security.tmp.js
- node staff-security.tmp.js
- npx --no-install electron tests/commercial-account-electron.js
- npx --no-install electron platform-preview.tmp.js
- Windows 和 macOS 独立进程压力测试见 .github/workflows/account-compat.yml。采样统计整棵进程树的工作集或驻留内存，可能重复计算共享页。
