# 商业版历史翻译分流

部署顺序为数据库迁移 20261216010000_history_slots.sql、platform-translate 函数、客户端。新版客户端会校验请求编号和消息绑定摘要，旧服务缺少这些字段时译文不会显示。

只在服务端配置 HAITUO_TRANSLATION_PROVIDERS。支持旧式数组（全部视为主接口）和下列分组结构。示例值需替换，密钥不得打包。

```json
{
  "primary": [{"id":"main","url":"https://example.invalid/v1/chat/completions","key":"replace","model":"model-a","enabled":true}],
  "backup": [{"id":"other","url":"https://example.invalid/v1/chat/completions","key":"replace","model":"model-b"}]
}
```

使用兼容聊天补全的 HTTPS 接口。按顺序跳过禁用、无效、缺项或地址、型号与密钥相同的重复配置。首个有效主接口的型号为优先型号，同型号每接口两路，其余包括备用每接口一路。无有效主接口时每接口一路。历史池最多十二路，数据库租约跨进程协调，异常退出后租约过期回收。实时请求独立于历史配额，仍受供应商实际限流影响。

此配置适用于商业版接入服务端的历史请求。目前 WhatsApp 使用这条历史路径。三平台本机离线翻译不读取此配置。私聊与群聊只启用一项时，无法判定会话类型的消息不自动处理。

运行 node --test tests/history-dispatch.test.js tests/platform-service-db.test.js 检查调度与数据库迁移。使用模拟供应商和本地数据库，不会验证线上配额、真实译文质量或送达情况。
