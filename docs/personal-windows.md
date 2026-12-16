# 三平台个人号测试版

Windows x64 用户解压整个压缩包后运行 Haituo 目录里的海拓个人号测试版。若已打开旧测试版，请先正常退出旧版，避免同时占用同一账号目录。保留原来的账号数据目录，不要把新版打开过的数据库交给旧版使用。

首次运行默认左侧竖排，顶部可筛选平台。拖动账号可重新排列，图标滑块支持 24 至 56 像素，右上角布局按钮切换横排和竖排。两种布局共用顺序和尺寸。右侧翻译工具按需展开。更多说明见[个人号聊天与翻译试用](personal-chat.md)。

## 构建与验证

个人号版本包含 WhatsApp、Telegram 和 Signal。构建脚本从本机官方 Windows x64 安装目录读取 [Signal Desktop 8.38.0](https://github.com/signalapp/Signal-Desktop/releases/tag/v8.38.0) 资源和原生组件，验证固定摘要并复制到临时插件目录。可用 SIGNAL_ASAR 指向同版官方 app.asar，其旁应有对应的 app.asar.unpacked。不会启动官方主程序，也不读取其账号目录。插件代码位于 plugins/signal，官方源代码与许可见[上游版本](https://github.com/signalapp/Signal-Desktop/tree/v8.38.0)。

本构建只替换三平台测试包的插件资源。仓库原有全量版和其他系统的打包路径仍使用旧资源。未匹配的版本会中止构建。升级时需要重新测试数据库接口、语言资源、配对和原生模块。

```powershell
npm.cmd run build:personal
node node_modules/electron/cli.js tests/personal-electron.js --public-pages --native-only
```

第二条命令在临时账号目录内检查打包版竖排布局、拖动排序、共享尺寸和 Signal 真实配对码是否出现。只检查图形元素，不记录码内容。去掉 --native-only 会同时联网打开网页渠道登录页。测试不代表已经扫码、收发消息或验证已有账号升级。

## 带离线翻译的个人号构建

使用 Python 3.13、CTranslate2 4.9.3、SentencePiece 0.2.3、NumPy、PyInstaller。模型来自 Argos Translate 1.9 的 OPUS-MT 中英双向包。下载文件名分别为 translate-zh_en-1_9.argosmodel 和 translate-en_zh-1_9.argosmodel。将它们放入单独的模型目录，命名为 zh_en.model 及 en_zh.model。准备脚本会检查两个文件的 SHA-256，复制各自的模型、分词器与归属说明。模型包与二进制运行时不纳入 Git。

```powershell
python -m PyInstaller --onedir --console --collect-binaries ctranslate2 --collect-binaries sentencepiece --name HaituoTranslate scripts/local-chat.py
python scripts/prepare-chat-models.py $env:MODEL_DIR dist/HaituoTranslate
$env:HAITUO_CHAT_ENGINE = (Resolve-Path dist/HaituoTranslate).Path
npm.cmd run build:personal
node node_modules/electron/cli.js tests/chat-assist-electron.js --personal
```

分发前随运行时附上 Python、CTranslate2、SentencePiece 的许可文件。成品在 dist/isolated-chat（含模型）或 dist/personal-v2（无模型）。独立进程启动参数为 `--isolated-accounts`，参阅[隔离测试说明](isolated-preview.md)。实用说明见[三平台个人号中英互译](three-channel-chat.md)。
