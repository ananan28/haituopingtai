# 商业版本机中英翻译源码测试

仅在开发环境设置以下变量。HAITUO_CHAT_ENGINE 指向模型目录绝对路径，目录下有 en_zh 和 zh_en，两个目录都需要 sentencepiece.model、model/model.bin、model/config.json 和 model/shared_vocabulary.json。使用 scripts/prepare-chat-models.py 校验并提取两份 Argos 1.9 模型。模型与本地运行时不提交至 Git。

HAITUO_CHAT_PYTHON 指向已装 CTranslate2 4.9.3 和 SentencePiece 0.2.3 的 Python 3.13 可执行文件绝对路径。Windows 也可不设置此变量，直接使用模型目录里的 HaituoTranslate.exe。Mac 的源码运行方式见 .github/workflows/offline-chat-source.yml。

- npx --no-install electron tests/offline-model-electron.js 检查双向翻译、并发请求、换行与链接。
- npx --no-install electron tests/chat-assist-electron.js --fixtures-only --source-offline 在隐藏测试页验证三个插件的选择器、私聊群聊控制、单语和双语切换、同名会话切换和草稿保护。无需平台账号。
- node --test tests/chat-assist.test.js 验证操作失效和离线译文复用。

只复用当前视图同一会话、同一目标语言下的成功离线结果，最多保留 48 条短译文。账户、会话或语言改变后不复用旧结果。清除译文时一并释放。无稳定会话信息时跳过复用。

此流程不登录真实聊天平台，不验证真实送达。离线模型的译文仍需人工核对。
