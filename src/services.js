const installed = window.haituo.plugins;
window.HAITUO_ACCOUNTS = installed.flatMap(p=>p.demo||[]).sort((a,b)=>a.order-b.order);
window.HAITUO_LOCAL_ACCOUNTS = installed.flatMap(p=>p.local||[]);

window.HAITUO_PAGE_TABS = [
  { id: 'home', name: '首页' },
  { id: 'accounts', name: '账号' },
  { id: 'recharge', name: '充值' },
  { id: 'usage', name: '用量' },
  { id: 'appearance', name: '外观' }
];

// 右侧功能栏：顺序即展示顺序，hidden 只控制默认显隐。
// status: 'deferred' 的功能只保留插件位，不渲染空壳面板。
window.HAITUO_FEATURES = [
  { id: 'quick-reply', name: '快捷回复', kicker: '消息效率', desc: '原文 / 译文快捷发送，支持分类管理', status: 'deferred', slot: 'quick-reply' },
  { id: 'basic-translate', name: '基础翻译设置', kicker: '翻译', desc: '目标语言、自动翻译与历史补翻' },
  { id: 'advanced-translate', name: '高级翻译设置', kicker: '翻译', desc: '对话记忆与译文样式' },
  { id: 'customer', name: '客户画像', kicker: '客户', desc: '资料、标签与跟进记录', status: 'deferred', slot: 'crm' },
  { id: 'broadcast', name: '群发消息', kicker: '触达', desc: '分组群发、间隔与任务状态', status: 'deferred', slot: 'broadcast' },
  { id: 'proxy', name: '代理设置', kicker: '网络', desc: '协议、账密与出口 IP 检测' },
  { id: 'fingerprint', name: '指纹设置', kicker: '环境', desc: '浏览器级指纹与设备伪装' },
  { id: 'translate', name: '翻译', kicker: '翻译', desc: '多服务商可切换的独立翻译台' },
  { id: 'writing', name: '创意写作', kicker: 'AI', desc: '撰写与回复，多格式多语气' },
  { id: 'fans', name: '粉丝统计', kicker: '数据', desc: '粉丝增长、活跃与渠道分布', status: 'deferred', slot: 'analytics' },
  { id: 'other', name: '其他设置', kicker: '系统', desc: '兼容模式、自动已读与截屏偏好' },
  { id: 'reminder', name: '提醒事项', kicker: '效率', desc: '定时提醒与跟进待办' },
  { id: 'trade', name: '环球交易', kicker: '行情', desc: '金融快讯与汇率速览' },
  { id: 'screenshot', name: '截屏翻译', kicker: '工具', desc: '选区 OCR 后直接翻译，Alt+Shift+S' }
];

// 翻译服务商 v1：固定列表，由后台托管与配置，客户侧不可见 API / Key。
// pricePerK = 每 1000 翻译字符扣除的额度；DeepL 成本高压底且单价最高。
window.HAITUO_TRANSLATE_PROVIDERS = [
  { id: 'doubao', name: '豆包', vendor: '字节跳动', enabled: true, pricePerK: 6, packages: ['free', 'pro', 'team'], note: '后台默认第 1 位' },
  { id: 'qwen', name: '通义千问', vendor: '阿里云', enabled: true, pricePerK: 8, packages: ['free', 'pro', 'team'], note: '默认第 2 位' },
  { id: 'google', name: 'Google', vendor: 'Google Cloud', enabled: true, pricePerK: 12, packages: ['pro', 'team'], note: '默认第 3 位' },
  { id: 'gpt', name: 'GPT', vendor: 'OpenAI', enabled: true, pricePerK: 20, packages: ['pro', 'team'], note: '默认第 4 位' },
  { id: 'deepl', name: 'DeepL', vendor: 'DeepL SE', enabled: true, pricePerK: 36, packages: ['team'], note: '成本最高，默认压底' }
];

window.HAITUO_PROVIDER_POLICY = {
  defaultChain: ['doubao', 'qwen', 'google', 'gpt', 'deepl'],
  customerPlan: 'team',
  billingUnit: '翻译字符',
  rules: ['客户单次手动选择', '客户默认偏好', '后台默认顺序（逐级降级）']
};

// 平台术语库：机翻结果注入修正，v1 演示三条。
window.HAITUO_GLOSSARY = [
  { from: 'Passkey', to: '通行密钥', note: '不得译为“密码”' },
  { from: 'Proforma Invoice', to: '形式发票', note: '外贸单据固定译法' },
  { from: 'FOB', to: '离岸价', note: '贸易术语' }
];

// 截屏翻译 v1：4 模式 + 12 工具 + 12 快捷色（马赛克为纯灰）。
window.HAITUO_SCREENSHOT = {
  hotkey: 'Alt+Shift+S',
  defaultMode: 'translate',
  modes: [
    { id: 'copy', name: '复制图片', hint: '纯截图，不 OCR 不翻译' },
    { id: 'extract', name: '提取文字', hint: '只输出原文，可复制' },
    { id: 'translate', name: '翻译', hint: 'OCR + 翻译 + 术语库' },
    { id: 'edit', name: '编辑', hint: '先标注再翻译' }
  ],
  tools: [
    { id: 'pen', name: '画笔' },
    { id: 'highlighter', name: '荧光笔' },
    { id: 'arrow', name: '箭头' },
    { id: 'rect', name: '方框' },
    { id: 'rounded', name: '圆角框' },
    { id: 'ellipse', name: '椭圆' },
    { id: 'mosaic', name: '马赛克' },
    { id: 'text', name: '文字' },
    { id: 'number', name: '序号标记' },
    { id: 'eraser', name: '橡皮擦' },
    { id: 'history', name: '撤销重做' },
    { id: 'pointer', name: '指针标记' }
  ],
  palette: [
    '#ff5a67', '#ff8a3d', '#f6b73c', '#ffe066', '#b18cff', '#7c5cf0',
    '#4d9bff', '#45d0e6', '#ff6fb5', '#ffffff', '#aab2c0', '#111318'
  ],
  defaults: { highlighter: '#ffe066', pen: '#ff5a67', text: '#ffffff' },
  mosaicGrain: [
    { value: 6, name: '细' },
    { value: 12, name: '中' },
    { value: 24, name: '粗' }
  ]
};

window.HAITUO_TITLE_TOOLS = [
  { id: 'edit', name: '编辑' },
  { id: 'add', name: '添加' },
  { id: 'search', name: '搜索' },
  { id: 'home', name: '主页' },
  { id: 'settings', name: '设置' },
  { id: 'tasks', name: '任务' },
  { id: 'stats', name: '统计' },
  { id: 'bell', name: '通知' },
  { id: 'support', name: '客服' },
  { id: 'moon', name: '夜间' },
  { id: 'language', name: '语言' },
  { id: 'lock', name: '锁定' }
];

window.HAITUO_CHANNEL_CATALOG = installed.flatMap(p=>p.catalog).sort((a,b)=>a.order-b.order);
window.HAITUO_CHANNEL_CATALOG.push({"id":"custom","name":"自定义服务","icon":"+","tag":"URL 内嵌","coming":true,"custom":true,"url":true});
