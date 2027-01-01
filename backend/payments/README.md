# 海拓独立支付后端（美元账本）

这不是静态演示页：包含 HTTP 服务、持久化 SQLite WAL 订单与复式账本、真实链节点/支付宝 HTTP 适配器及自动入账逻辑。与 Supabase 无关。当前没有部署到公网，没有收款地址或商户凭证，没有接受真实资金。

## 运行

Node.js 24+。在本目录执行 `npm ci`，将 `.env.example` 复制为 `.env`，先设置长度至少32字符的随机 `PAYMENT_ADMIN_TOKEN`，执行 `npm start`。默认仅监听 `127.0.0.1:8788`。未配置地址的链监听显示 DISABLED；缺配置、节点不健康或监听未准备好时禁止生成可支付订单和收款二维码，而不是返回演示地址。

生产应部署在独立服务器/容器并配 HTTPS 反向代理，数据卷保存 `data/`，限制服务用户权限，定期一致性备份 SQLite（含WAL，使用备份API/停服快照，不只复制主文件）。单实例进程即可轮询与入账，不使用静态 Sites 容器存账本。

配置变更通过服务器受控环境/密钥文件后重启；本版不提供网页直接改真实地址或密钥的接口。真实地址变更需要复核审计，旧地址的历史订单仍需监听，钱包或节点须保留对应旧地址。TRON最多100页/轮，BTC每轮最多20000记录，ETH初始最多回溯一天；超界时停止推进游标，必须受控回填，不能静默跳过。

## 身份与接口

所有写入商户数据的请求都来自认证后的商户令牌或管理员令牌，不能由请求体指定 merchantId 自行决定入账对象。令牌的SHA256摘要存于数据库，明文仅创建时返回一次。当前是服务API凭据，不是已集成的网页登录/桌面SSO；令牌应由现有认证服务在服务端发放和保管，不将管理员令牌嵌入网页。真实角色/代理系统和客户端还需对接这些接口。

- `GET /health`：不需认证，只返回渠道是否配置。
- `POST /admin/merchants`：管理员创建 `{id,name}`，返回该商户API令牌一次。
- `PUT /admin/character-products`：管理员配置 `{id,name,usdCents,characters,validDays}`。产品价格与字符数由服务端确定，客户端不能覆盖。
- `GET /v1/character-products`：商户读取字符商品。
- `GET /v1/rates?payment=ALIPAY|BTC|TRC20|ERC20`：商户查询最新行情，返回来源与源端/抓取时间，不代表可支付状态。
- `POST /v1/orders`：商户认证并提供 `Idempotency-Key`；余额充值 `{kind:"balance",usdCents:1000,payment:"TRC20"}`，字符加油包 `{kind:"characters",productId:"...",payment:"ALIPAY"}`。
- `GET /v1/orders`、`GET /v1/orders/:id`：只读本人订单。
- `GET /v1/orders/:id/qr`：只为本人未支付且未过期的订单生成实际SVG二维码。BTC使用BIP21金额URI，USDT显示正确网络地址且金额在订单单独展示，支付宝使用官方预创建返回的二维码载荷。没有配置就不能取得可支付二维码。
- `GET /v1/wallet`：USD分余额、可用字符、各批次字符有效期。客户端可查询确认后的自动入账结果，不必管理员手工点“确认”。
- `POST /webhooks/alipay`：支付宝签名通知；RSA2、app_id、seller_id、金额、订单检查后，再向官方接口查单并校验响应签名。接收有效通知不等于直接充值。
- `GET /admin/monitor`、`GET /admin/stats`、`GET /admin/ledger`：管理员监控、美元汇总、账本。统计不把人民币、USDT、BTC直接相加。
- `POST /admin/characters/consume`：受信任的翻译服务使用 `{merchantId,count,requestKey}` 幂等扣除额外字符，优先扣即将到期的批次。真实平台翻译扣费链路还需接入它。套餐主额度和到期时间不在本服务中修改。

非health接口使用 `Authorization: Bearer ...`，支付宝通知除外。没有公开的“提交交易即加余额”或人工伪造链上交易接口。HTTP无宽泛CORS，推荐同源反向代理；不直接把当前跨域静态预览当作已连通收银台。

## 自动充值与订单账本

订单锁定商户、USD分、商品权益快照、网络、收款地址、应付最小单位、汇率、确认数和有效期。监听器发现正确代币/地址/交易成功及足够确认后，内部调用观察处理，事务同时写入唯一journal、正负平衡分录、CREDITED订单状态、交易关联与审计。余额订单只加该商户USD分；字符订单只发放购买时快照的字符权益，按配置起算有效期，不改变主套餐到期时间。

`asset+address+exact amount`识别订单；TRON/ETH按txid+logIndex，BTC按txid+vout，支付宝按trade_no防重。订单和journal也有唯一约束，同一交易重复轮询/回调/进程重启不重复入账。小数增量只辅助匹配且明确随订单返回（BTC限制为1–99聪，USDT为1–9999微单位）；同一资产地址的金额槽位永不复用，避免过期交易误记后来的订单，空间不足拒绝出单。本版增量不额外增加USD余额/字符数，商业收费策略需确认。

少付、多付、未知交易不猜测归属，保留UNMATCHED；过期支付标LATE_REVIEW；不同交易再次支付已完成订单标DUPLICATE_PAYMENT_REVIEW。深重组被检测到时标REORG_REVIEW并冻结商户进一步操作，保留原账本供人工核对，不静默重复加钱或自动撤销已消费资产。BTC和ETH具有重叠回扫及重组检查，ETH额外检查近24小时最多200条已入账交易；这不是无限期重组保护，较深/较旧重组需运维补查。TRON只处理solidity确认的成功USDT Transfer事件。

## 实时汇率与人民币支付

账本统一USD分。BTC/USD和USDT/USD每次新订单从Coinbase Exchange ticker拉取，使用带源端时间的最后成交价，不假定USDT恒等于1美元。不把行情拉取时间当成市场更新时间。USD/CNY可直接接 Twelve Data 实时 exchange_rate（需有该币对权限的密钥），或符合明确schema的受控HTTPS实时行情源；没有日更参考价或静态示例回退。源端报价超过60秒、未来时间、非正数、缺字段或接口错误，拒绝新订单。行情不存在“全市场唯一精确价”，订单公开采用的来源/时间并锁定本单，过期重新下单。

支付宝人民币分 = 向上取整（USD分 × USD/CNY定点汇率），例如USD10.00、汇率7.12345678 → CNY71.24。收到并验证CNY71.24后，只给原商户加USD10.00（字符单则加原商品字符），不在到账时按变化的新汇率再算一次。货币/币数量计算使用BigInt定点数，USD和CNY均以分存储；API金额字段使用整数或明确的十进制字符串，不接受科学计数法。

## 适配与当前验证边界

TRON：TronGrid历史分页发现转账，solidity交易详情校验官方USDT合约、事件下标、接收地址、数量、执行成功和确认高度。BTC：配置好接收地址的Bitcoin Core watch-only钱包，验证mainnet、同步状态和地址归属，以listsinceblock持久游标回扫并gettransaction复核。ETH：chainId=1、官方USDT合约、Transfer日志、执行收据和规范区块校验。服务不签名、不转账、不保管链上私钥/助记词。

支付宝使用官方alipay-sdk 4.14.0，预创建与查单仍走官方保留的v2 `exec` 接口并开启响应验签；不是绕过签名。后续应按商户实际开通产品评估迁移v3。通知丢失时后台查单补偿；超时/未完成订单最长补查一天，超过此窗口需人工补查。

`npm test` 包括真实SQLite事务、持久重启、故障回滚、防重复、归属隔离、字符权益快照/有效期、HTTP认证/二维码、真实RSA2测试签名、三个链适配器的协议fixture以及实时汇率过期拒绝。协议fixture不等同于真实主网收款。当前没有生产服务器、接收地址、RPC/行情/支付宝凭证；真实小额收款、支付回调公网连通、停机长时间追块、备份恢复和上线压力验收均UNTESTED。静态管理预览仍未连接本服务，不能从预览按钮宣称真实已入账。

## 官方协议来源
- https://developers.tron.network/reference/get-trc20-transaction-info-by-account-address
- https://developers.tron.network/docs/exchangewallet-integrate-with-the-tron-network
- https://tether.to/en/supported-protocols/
- https://bitcoincore.org/en/doc/30.0.0/rpc/wallet/listsinceblock/
- https://bitcoincore.org/en/doc/30.0.0/rpc/wallet/gettransaction/
- https://github.com/alipay/alipay-sdk-nodejs-all
- https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-ticker
- https://twelvedata.com/docs/currencies/exchange-rate

## 本轮实测结果

本地17项测试全通过，独立服务实际启动返回health 200且全部未配置渠道为false，SIGTERM正常退出。BTC/USD与USDT/USD行情实测取得源端分别约1.5秒、4.4秒前成交数据；该次读取不是未来行情可用性的保证。USD/CNY无API凭证，真实支付宝和主网收款验收仍UNTESTED。
