# 自然注册与登录验证 · 商业测试库

官网首页、下载页和 0.1.15 桌面端均使用 /console.html#register。员工账号由商户创建。网页邮箱验证复用 registration-intent、ht_bonus.signup 与首次注册账本，活动配置独立管理。仅服务器提供的 Google 来源可以在首次创建时登记自然注册意向，邮箱验证通过后才创建商户。授权登录后可在账号安全中设置业务密码。已绑定的身份不覆盖角色。

- 商业测试库迁移为 google-signup.sql，需已安装 ht_bonus。事务回滚验证为 google-signup-verify.sql。回退前先关闭 Google 提供商，再执行 google-signup-down.sql，已发放权益与已有账号保留。
- public.ht_my_logins() 只对已启用的本人返回仍保留的最近 20 个会话的时间和验证方式，退出或撤销后的会话可能不再显示。没有长期登录审计。
- 预览站当前仅站点所有者可访问。公开投放前需审核域名及访问范围、邮件服务、邮件验证跳转和发送限额。更换域名后要同步更新 ipc.js 的固定注册网址并重新构建。
- Google 开通前，在 Google OAuth Web 应用登记 https://sdrjvmnuoyztwmoxeesq.supabase.co/auth/v1/callback 。在商业测试项目的 Google Provider 设置中填 Client ID 和 Secret，密钥仅保存在提供商设置中。Supabase Auth 重定向允许列表加入 https://haituo-commercial-web-preview.generouscheetah256.chatgpt.site/console.html 和 http://127.0.0.1:43172/callback/* 。桌面端在本机 IPv4 回环接口等待一次随机路径的 PKCE 回调，超时两分钟。两个端都读取提供商实际开关。
- 待实测：外部用户收取验证邮件、Google 首登和再次登录、桌面端真实授权回跳以及外部访客实际访问。禁止在日志记录密码、验证码、授权码及令牌。
