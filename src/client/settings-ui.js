// 客户端模块：settingsUi。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { ROUTE_RE } from './auto-fetch.js'
import { LOCALE_NS, RANKING_HOURS_KEY, SETTINGS_DEFAULTS } from './constants.js'
import { callWriter, readRulesJson } from './gates.js'
import { EMPTY_SNIPPETS } from './quick-input.js'
import { Fragment, GearIcon, Switch, h, useEffect, useState, useStore } from './runtime.js'
import { AUTO_FETCH_PROTOCOLS, REASONING_LEVELS, RETRY_CHOICE_CODES, RETRY_DEFAULT_CODES, RETRY_MODES, VENDOR_PERSIST_FIELD_MAP } from './vendor.js'


    const LOCALE = {
      zh: {
        'settings.section.title': '模型标识',
        'settings.card.features': '功能开关',
        'settings.card.alias': '名称缩写',
        'settings.card.snippets': '快捷输入',
        'settings.card.runningModel': '进行中模型标识',
        'settings.badgeAlias.label': '会话行尾简写开关',
        'settings.badgeAlias.description': '关闭后行尾显示完整的厂商·模型名',
        'settings.statusBarAlias.label': '对话框状态栏简写开关',
        'settings.statusBarAlias.description': '关闭后状态栏显示完整的厂商·模型名·思考强度',
        'settings.rules.title': '简写规则',
        'settings.rules.description': '大小写不敏感，供应商与模型名均生效，会话行尾与对话框状态栏共用',
        'settings.rules.from': '原名子串',
        'settings.rules.to': '简称',
        'settings.rules.add': '新增规则',
        'settings.rules.remove': '删除',
        'settings.rules.empty': '暂无规则',
        'settings.readonly': '配置服务未就绪，设置暂时只读',
        'settings.failed': '写入失败，请重试',
        'toggle.badge.label': '会话模型标识',
        'toggle.badge.description': '在每个会话旁显示厂商与模型名。',
        'toggle.history.label': '输入历史',
        'toggle.history.description': '输入框为空时用上下方向键回溯已发送的内容。',
        'toggle.statusBar.label': '输入状态栏',
        'toggle.statusBar.description': '在输入框上方显示模型、连接与输入状态。',
        'toggle.quickInput.label': '快捷语句',
        'toggle.quickInput.description': '通过 `/` 或 `/k` 触发插入已保存的提示词。',
        'toggle.runningModel.label': '进行中模型标识',
        'toggle.runningModel.description': '在模型菜单中就地标记各会话占用状态，避开正在使用的模型。',
        'toggle.search.label': '会话内搜索',
        'toggle.search.description': '在输入框上方显示查找栏，逐条定位并高亮当前会话消息中的关键词。',
        'settings.recentHours.label': '最近 n 小时',
        'settings.recentHours.description': '仅统计最近 n 小时内未归档会话的最后使用模型，为全空闲模型排序；范围 1–720，默认 24。',
        'settings.snippets.title': '快捷语句管理',
        'settings.snippets.description': '文本即显示与搜索的关键字，也是选中后回填输入框的内容；增删改即时生效。',
        'settings.snippets.text': '语句文本',
        'settings.snippets.add': '新增语句',
        'settings.snippets.remove': '删除',
        'settings.snippets.empty': '暂无语句，点“新增语句”开始。',
        'settings.card.autofetch': '自动获取模型',
        'settings.autofetch.description': '仿 DSH 模型页的预览/编辑区：探测端点并把完整字段放入候选，开关打开时 1:1 推入 DSH。',
        'settings.autofetch.vendor': '供应商',
        'settings.autofetch.vendorName': '名称',
        'settings.autofetch.vendorRoute': '供应商 route',
        'settings.autofetch.edit': '编辑',
        'settings.autofetch.addVendor': '添加供应商',
        'settings.autofetch.apiAddress': 'API 地址 (baseURL)',
        'settings.autofetch.apiKey': 'API 密钥',
        'settings.autofetch.apiKeyHint': '留空复用环境变量',
        'settings.autofetch.protocol': '协议',
        'settings.autofetch.retry': '重试策略',
        'settings.autofetch.custom': '自定义设置',
        'settings.autofetch.retryMode': '模式',
        'settings.autofetch.retryModeHint': '默认：继承 DSH 当前策略；所有错误：失败请求持续重试直到成功或本轮停止。',
        'settings.autofetch.maxRetries': '最大重试次数',
        'settings.autofetch.initialDelayMs': '初始延迟 (ms)',
        'settings.autofetch.maxDelayMs': '最大延迟 (ms)',
        'settings.autofetch.jitterRatio': '抖动比例',
        'settings.autofetch.backoff': '退避',
        'settings.autofetch.retryModes.default': '默认（仅临时错误）',
        'settings.autofetch.retryModes.normal': '仅临时错误',
        'settings.autofetch.retryModes.always': '所有错误',
        'settings.autofetch.retryCodes': '错误码',
        'settings.autofetch.retryCodes.EMPTY_RESPONSE': '空响应',
        'settings.autofetch.retryCodes.MALFORMED_RESPONSE': '响应格式错误',
        'settings.autofetch.retryCodes.QUOTA': '配额已用尽',
        'settings.autofetch.retryCodes.RATE_LIMIT': '请求限流',
        'settings.autofetch.retryCodes.SERVER': '服务器错误',
        'settings.autofetch.retryCodes.STREAM_CLOSED': '流提前结束',
        'settings.autofetch.retryCodes.TIMEOUT': '超时',
        'settings.autofetch.retryCodes.TRANSPORT': '网络错误',
        'settings.autofetch.fetch': '获取可用模型',
        'settings.autofetch.fetching': '获取中…',
        'settings.autofetch.add': '写入 DSH',
        'settings.autofetch.write': '写入 DSH',
        'settings.autofetch.vendorDelete': '删除供应商',
        'settings.autofetch.vendorDeleteConfirm': '删除供应商会同步删除 DSH 中的 provider 和 credential，确定继续？',
        'settings.autofetch.vendorRemoved': '已删除供应商。',
        'settings.autofetch.addModel': '添加模型',
        'settings.autofetch.manualTitle': '手动新增模型',
        'settings.autofetch.manualAdd': '新增候选',
        'settings.autofetch.added': '已新增候选。',
        'settings.autofetch.fields.id': '模型 ID',
        'settings.autofetch.fields.name': '名称',
        'settings.autofetch.fields.contextWindow': '上下文长度',
        'settings.autofetch.fields.maxTokens': '最大输出',
        'settings.autofetch.fields.input': '输入类型',
        'settings.autofetch.fields.reasoning': '推理等级',
        'settings.autofetch.inputText': '文本',
        'settings.autofetch.inputImage': '图片',
        'settings.autofetch.addLevel': '添加档位',
        'settings.autofetch.level': '档位',
        'settings.autofetch.apiParam': 'API 参数值',
        'settings.autofetch.writeToDsh.label': '写入 DSH',
        'settings.autofetch.writeToDsh.description': '开启后按当前供应商配置 1:1 写入 DSH 模型菜单；关闭时不探测、不写入。',
        'settings.autofetch.save': '完成',
        'settings.autofetch.cancel': '取消',
        'settings.autofetch.candidates': '候选模型',
        'settings.autofetch.candidateAutoRefresh.label': '自动拉取',
        'settings.autofetch.empty': '模型选择器中将不显示任何模型；目录外 ID 仍可直接发送。',
        'settings.autofetch.ok': '已按当前供应商配置 1:1 写入 DSH，打开模型菜单即可看到。',
        'settings.autofetch.failed': '操作失败：',
        'settings.autofetch.withdrawFailed': '关闭写入失败，DSH 侧供应商未能删除：',
        'settings.autofetch.invalidRoute': 'route 格式非法，须形如 proxy-workbuddy-cn。',
        'search.placeholder': '查找当前会话…',
        'search.noResult': '无结果',
        'search.scope.all': '全部',
        'search.scope.visible': '部分',
        'search.scope.title': '查找范围：全部 / 仅可见内容（点击切换）',
        'search.caseSensitive': '区分大小写 (Aa)',
        'search.wholeWord': '全词匹配 (ab)',
        'search.regex': '正则表达式 (.*)',
        'search.invalidRegex': '正则无效，已按字面查找',
        'search.open': '查找消息',
        'search.close': '关闭查找',
        'search.prev': '上一项',
        'search.next': '下一项',
      },
      en: {
        'settings.section.title': 'Model Badge',
        'settings.card.features': 'Features',
        'settings.card.alias': 'Name aliases',
        'settings.card.snippets': 'Quick input',
        'settings.card.runningModel': 'Running model badge',
        'settings.badgeAlias.label': 'Row trailing alias switch',
        'settings.badgeAlias.description': 'Off shows the full provider and model in the row trailing badge',
        'settings.statusBarAlias.label': 'Composer status bar alias switch',
        'settings.statusBarAlias.description': 'Off shows the full provider, model and effort in the status bar',
        'settings.rules.title': 'Alias rules',
        'settings.rules.description': 'Case-insensitive; applies to provider and model names; shared by row trailing and composer status bar',
        'settings.rules.from': 'Original substring',
        'settings.rules.to': 'Alias',
        'settings.rules.add': 'Add rule',
        'settings.rules.remove': 'Remove',
        'settings.rules.empty': 'No rules yet',
        'settings.readonly': 'Config service unavailable, settings are read-only',
        'settings.failed': 'Write failed, please retry',
        'toggle.badge.label': 'Session model badge',
        'toggle.badge.description': 'Show the provider and model name beside each conversation.',
        'toggle.history.label': 'Input history',
        'toggle.history.description': 'Recall previously sent prompts with arrow keys on an empty input.',
        'toggle.statusBar.label': 'Input status bar',
        'toggle.statusBar.description': 'Show the model, connection and input state above the composer.',
        'toggle.quickInput.label': 'Quick snippets',
        'toggle.quickInput.description': 'Insert saved prompts with the `/` or `/k` trigger.',
        'toggle.runningModel.label': 'Running model badge',
        'toggle.runningModel.description': 'Mark each model in-place with its session occupancy so you can avoid models in use.',
        'toggle.search.label': 'In-session search',
        'toggle.search.description': 'Show a find bar above the composer to locate and highlight keywords in the current conversation.',
        'settings.recentHours.label': 'Recent n hours',
        'settings.recentHours.description': 'Rank idle models only by the last-used model of unarchived sessions within the recent n hours; range 1–720, default 24.',
        'settings.snippets.title': 'Quick snippets',
        'settings.snippets.description': 'The text is both the search/display label and what gets inserted on pick; edits take effect immediately.',
        'settings.snippets.text': 'Snippet text',
        'settings.snippets.add': 'Add snippet',
        'settings.snippets.remove': 'Remove',
        'settings.snippets.empty': 'No snippets yet — click "Add snippet" to start.',
        'settings.card.autofetch': 'Auto-fetch models',
        'settings.autofetch.description': 'A DSH-style preview/editor: probe an endpoint, keep full candidate fields, and push 1:1 into DSH when the switch is on.',
        'settings.autofetch.vendor': 'Provider',
        'settings.autofetch.vendorName': 'Name',
        'settings.autofetch.vendorRoute': 'Provider route',
        'settings.autofetch.edit': 'Edit',
        'settings.autofetch.addVendor': 'Add provider',
        'settings.autofetch.apiAddress': 'API address (baseURL)',
        'settings.autofetch.apiKey': 'API key',
        'settings.autofetch.apiKeyHint': 'Leave empty to reuse the environment variable',
        'settings.autofetch.protocol': 'Protocol',
        'settings.autofetch.retry': 'Retry policy',
        'settings.autofetch.custom': 'Custom settings',
        'settings.autofetch.retryMode': 'Mode',
        'settings.autofetch.retryModeHint': 'Default: inherit the current DSH policy; All errors: failed requests keep retrying until success or the turn is stopped.',
        'settings.autofetch.maxRetries': 'Max retries',
        'settings.autofetch.initialDelayMs': 'Initial delay (ms)',
        'settings.autofetch.maxDelayMs': 'Max delay (ms)',
        'settings.autofetch.jitterRatio': 'Jitter ratio',
        'settings.autofetch.backoff': 'Backoff',
        'settings.autofetch.retryModes.default': 'Default (transient errors)',
        'settings.autofetch.retryModes.normal': 'Transient errors',
        'settings.autofetch.retryModes.always': 'All errors',
        'settings.autofetch.retryCodes': 'Error codes',
        'settings.autofetch.retryCodes.EMPTY_RESPONSE': 'Empty response',
        'settings.autofetch.retryCodes.MALFORMED_RESPONSE': 'Malformed response',
        'settings.autofetch.retryCodes.QUOTA': 'Quota exceeded',
        'settings.autofetch.retryCodes.RATE_LIMIT': 'Rate limited',
        'settings.autofetch.retryCodes.SERVER': 'Server error',
        'settings.autofetch.retryCodes.STREAM_CLOSED': 'Stream closed early',
        'settings.autofetch.retryCodes.TIMEOUT': 'Timeout',
        'settings.autofetch.retryCodes.TRANSPORT': 'Network error',
        'settings.autofetch.fetch': 'Fetch available models',
        'settings.autofetch.fetching': 'Fetching…',
        'settings.autofetch.add': 'Write to DSH',
        'settings.autofetch.write': 'Write to DSH',
        'settings.autofetch.vendorDelete': 'Delete provider',
        'settings.autofetch.vendorDeleteConfirm': 'Deleting this provider also removes its DSH provider and credential. Continue?',
        'settings.autofetch.vendorRemoved': 'Provider removed.',
        'settings.autofetch.addModel': 'Add model',
        'settings.autofetch.manualTitle': 'Add a model manually',
        'settings.autofetch.manualAdd': 'Add candidate',
        'settings.autofetch.added': 'Candidate added.',
        'settings.autofetch.fields.id': 'Model ID',
        'settings.autofetch.fields.name': 'Name',
        'settings.autofetch.fields.contextWindow': 'Context window',
        'settings.autofetch.fields.maxTokens': 'Max tokens',
        'settings.autofetch.fields.input': 'Input types',
        'settings.autofetch.fields.reasoning': 'Reasoning level',
        'settings.autofetch.inputText': 'Text',
        'settings.autofetch.inputImage': 'Image',
        'settings.autofetch.addLevel': 'Add level',
        'settings.autofetch.level': 'Level',
        'settings.autofetch.apiParam': 'API param value',
        'settings.autofetch.writeToDsh.label': 'Write to DSH',
        'settings.autofetch.writeToDsh.description': 'When on, push the current provider configuration 1:1 into the DSH model menu; off disables probing and writes.',
        'settings.autofetch.save': 'Done',
        'settings.autofetch.cancel': 'Cancel',
        'settings.autofetch.candidates': 'Candidate models',
        'settings.autofetch.candidateAutoRefresh.label': 'Auto pull',
        'settings.autofetch.empty': 'No models will appear in the selector; IDs outside the catalog can still be sent.',
        'settings.autofetch.ok': 'Pushed 1:1 into DSH — open the model menu to see it.',
        'settings.autofetch.failed': 'Failed: ',
        'settings.autofetch.withdrawFailed': 'Could not turn off writing — the provider could not be removed from DSH: ',
        'settings.autofetch.invalidRoute': 'Invalid route format, e.g. proxy-workbuddy-cn.',
        'search.placeholder': 'Find in this conversation…',
        'search.noResult': 'No results',
        'search.scope.all': 'All',
        'search.scope.visible': 'Visible',
        'search.scope.title': 'Search scope: All / Visible only (click to toggle)',
        'search.caseSensitive': 'Match case (Aa)',
        'search.wholeWord': 'Whole word (ab)',
        'search.regex': 'Regular expression (.*)',
        'search.invalidRegex': 'Invalid regex, searched literally',
        'search.open': 'Find in conversation',
        'search.close': 'Close find',
        'search.prev': 'Previous match',
        'search.next': 'Next match',
      },
    }

    /**
     * 设置分区的局部样式表。作为 <style> 节点一次性注入分区根节点内；
     * `[data-mb-settings]` 将所有规则限定在局部，避免泄漏到宿主 UI。
     * 配色读取 DSH 主题 token，并带字面量回退，使面板在浅色与深色宿主中都保持可读。
     */
    const SETTINGS_CSS = [
      '[data-mb-settings]{',
      '--mb-bg-card:var(--dsw-alias-bg-layer-1,#14161b);',
      '--mb-bg-recessed:var(--dsw-alias-bg-layer-2,#1b1e25);',
      '--mb-bg-control:var(--dsw-specific-tip,#1d2028);',
      '--mb-border:var(--dsw-alias-border-l1,rgba(255,255,255,.11));',
      '--mb-border-subtle:var(--dsw-alias-border-l2,rgba(255,255,255,.06));',
      '--mb-text:var(--dsw-alias-label-primary,#f3f2ee);',
      '--mb-text-dim:var(--dsw-alias-label-secondary,#b2b6c2);',
      '--mb-text-muted:var(--dsw-alias-label-tertiary,#808796);',
      '--mb-accent:#6ea8fe;--mb-danger:#e06c75;',
      'display:flex;flex-direction:column;gap:14px;color:var(--mb-text);',
      'font-family:inherit;}',
      '[data-mb-settings] .mb-card{border:1px solid var(--mb-border);border-radius:14px;background:var(--mb-bg-card);overflow:hidden;}',
      '[data-mb-settings] .mb-card-head{padding:11px 16px;border-bottom:1px solid var(--mb-border-subtle);background:var(--mb-bg-recessed);font-size:13px;font-weight:700;letter-spacing:-.01em;display:flex;align-items:center;justify-content:space-between;gap:12px;}',
      '[data-mb-settings] .mb-card-head-trailing{display:inline-flex;align-items:center;gap:6px;font-weight:400;}',
      '[data-mb-settings] .mb-card-body{padding:12px 16px;display:flex;flex-direction:column;gap:10px;}',
      '[data-mb-settings] .mb-row{display:flex;align-items:center;justify-content:space-between;gap:12px;}',
      '[data-mb-settings] .mb-row-label{display:flex;flex-direction:column;gap:2px;min-width:0;}',
      '[data-mb-settings] .mb-title{font-size:13px;font-weight:600;}',
      '[data-mb-settings] .mb-row-desc{opacity:.7;font-size:12px;line-height:1.4;color:var(--mb-text-dim);}',
      '[data-mb-settings] .mb-divider{height:1px;background:var(--mb-border-subtle);margin:2px 0;}',
      '[data-mb-settings] .mb-list-row{display:flex;gap:6px;align-items:center;}',
      '[data-mb-settings] .mb-input{flex:1 1 auto;min-width:0;background:var(--mb-bg-control);border:1px solid var(--mb-border);border-radius:8px;color:var(--mb-text);padding:5px 9px;font:inherit;outline:none;}',
      '[data-mb-settings] .mb-input:focus{border-color:var(--mb-accent);}',
      '[data-mb-settings] .mb-btn{border:1px solid var(--mb-border);border-radius:8px;background:var(--mb-bg-control);color:var(--mb-text);padding:5px 11px;font:inherit;cursor:pointer;transition:border-color 120ms,background 120ms;}',
      '[data-mb-settings] .mb-btn:hover:not(:disabled){border-color:var(--mb-accent);}',
      '[data-mb-settings] .mb-btn:disabled{opacity:.45;cursor:not-allowed;}',
      '[data-mb-settings] .mb-btn-sm{padding:4px 9px;font-size:12px;}',
      '[data-mb-settings] .mb-btn-add{align-self:flex-start;color:var(--mb-accent);border-color:var(--mb-accent);}',
      '[data-mb-settings] .mb-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;flex:0 0 auto;border:1px solid var(--mb-border);border-radius:8px;background:var(--mb-bg-control);color:var(--mb-text);cursor:pointer;transition:border-color 120ms,color 120ms,background 120ms;}',
      '[data-mb-settings] .mb-icon-btn:hover:not(:disabled){border-color:var(--mb-accent);color:var(--mb-accent);}',
      '[data-mb-settings] .mb-icon-btn-add{color:var(--mb-accent);border-color:var(--mb-accent);}',
      '[data-mb-settings] .mb-icon-btn-active{color:var(--mb-accent);border-color:var(--mb-accent);box-shadow:inset 0 0 0 1px var(--mb-accent);}',
      '[data-mb-settings] .mb-icon-btn-danger:hover:not(:disabled){border-color:var(--mb-danger);color:var(--mb-danger);}',
      '[data-mb-settings] .mb-icon-btn:disabled{opacity:.45;cursor:not-allowed;}',
      '[data-mb-settings] .mb-empty{color:var(--mb-text-muted);font-size:12px;font-style:italic;}',
      '[data-mb-settings] .mb-status,[data-mb-settings] .mb-alert{color:var(--mb-danger);font-size:12px;}',
      '[data-mb-settings] .mb-af-field{display:flex;flex-direction:column;gap:4px;}',
      '[data-mb-settings] .mb-af-field>span{font-size:12px;color:var(--mb-text-dim);}',
      '[data-mb-settings] .mb-af-select{background:var(--mb-bg-control);border:1px solid var(--mb-border);border-radius:8px;color:var(--mb-text);padding:5px 9px;font:inherit;outline:none;}',
      '[data-mb-settings] .mb-af-ok{color:#7ec980;font-size:12px;}',
      '[data-mb-settings] .mb-af-cand{display:flex;flex-direction:column;gap:6px;}',
      '[data-mb-settings] .mb-af-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--mb-border);border-radius:999px;padding:3px 9px;font-size:12px;color:var(--mb-text-dim);}',
      '[data-mb-settings] .mb-af-chip input{accent-color:var(--mb-accent);}',
      // DSH 风格的 provider 卡片 + 编辑抽屉：紧凑行、标签页与字段 chip。
      '[data-mb-settings] .mb-vendor-card{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--mb-border);border-radius:10px;background:var(--mb-bg-recessed);padding:10px 12px;}',
      '[data-mb-settings] .mb-vendor-name{font-size:13px;font-weight:600;}',
      '[data-mb-settings] .mb-vendor-route{font-size:11px;color:var(--mb-text-muted);font-family:ui-monospace,monospace;}',
      '[data-mb-settings] .mb-tabs{display:flex;border-bottom:1px solid var(--mb-border-subtle);}',
      '[data-mb-settings] .mb-drawer{border:1px solid var(--mb-border);border-radius:10px;overflow:hidden;background:var(--mb-bg-recessed);}',
      '[data-mb-settings] .mb-drawer-body{padding:10px 12px;display:flex;flex-direction:column;gap:8px;}',
      '[data-mb-settings] .mb-drawer-foot{display:flex;justify-content:flex-end;gap:6px;padding:8px 12px;border-top:1px solid var(--mb-border-subtle);}',
      '[data-mb-settings] .mb-model-card{border:1px solid var(--mb-border-subtle);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:6px;}',
      '[data-mb-settings] .mb-model-card-expanded{background:var(--mb-surface-subtle);}',
      '[data-mb-settings] .mb-model-head{display:flex;gap:6px;align-items:center;}',
      '[data-mb-settings] .mb-model-head .mb-input{flex:1;min-width:0;}',
      '[data-mb-settings] .mb-model-head .mb-model-id{max-width:50%;}',
      '[data-mb-settings] .mb-model-toggle{padding:2px 8px;}',
      '[data-mb-settings] .mb-model-fields{display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid var(--mb-border-subtle);}',
      '[data-mb-settings] .mb-model-field{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--mb-text-dim);}',
      '[data-mb-settings] .mb-model-field .mb-input{max-width:280px;}',
      '[data-mb-settings] .mb-model-inputs{flex-direction:row;align-items:center;gap:12px;}',
      '[data-mb-settings] .mb-model-check{display:inline-flex;align-items:center;gap:4px;}',
      '[data-mb-settings] .mb-manual-grid .mb-model-field{border:0;padding:0;}',
      '[data-mb-settings] .mb-manual-field{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--mb-text-dim);}',
      '[data-mb-settings] .mb-manual-field .mb-input{max-width:280px;}',
      '[data-mb-settings] .mb-manual-reasoning-toggle{flex-direction:row;align-items:center;justify-content:space-between;}',
      '[data-mb-settings] .mb-reasoning-rows{grid-column:1/-1;display:flex;flex-direction:column;gap:6px;}',
      '[data-mb-settings] .mb-reasoning-head{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 26px;gap:6px;font-size:11px;color:var(--mb-text-muted);}',
      '[data-mb-settings] .mb-reasoning-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 26px;gap:6px;align-items:center;}',
      '[data-mb-settings] .mb-manual-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;}',
      '[data-mb-settings] .mb-inline-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}',
      '[data-mb-settings] .mb-code-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;font-size:11px;}',
      '[data-mb-settings] .mb-switch{position:relative;width:34px;height:19px;flex:0 0 auto;border-radius:999px;background:var(--mb-border);border:1px solid var(--mb-border);cursor:pointer;padding:0;transition:background 120ms;}',
      '[data-mb-settings] .mb-switch::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:var(--mb-text);transition:transform 120ms;}',
      '[data-mb-settings] .mb-switch-on{background:var(--mb-accent);border-color:var(--mb-accent);}',
      '[data-mb-settings] .mb-switch-on::after{transform:translateX(15px);}',
    ].join('\n')

    /**
     * DSH 风格的 provider 卡片 + 编辑抽屉。插件侧是单个自动发现 provider 的
     * 预览/编辑器：持久化值存于设置 store，apiKey 在“保存”时写入 settings.json，
     * 抽屉里的其他字段在“保存”前只保留在本地。所有 hook 都做了保护，
     * 因此在没有 React 时该入口保持惰性。
     */
    // 操作图标统一走内联 SVG：stroke=currentColor 以继承按钮文字色，
    // 不依赖官方 primitives（仅暴露 GearIcon/StateDot），零依赖且主题自适应。
    function ActionIcon({ name }) {
      const paths = {
        edit: [h('path', { key: 'p', d: 'M4 20h4L20 8l-4-4L4 16v4z' }), h('path', { key: 'l', d: 'M14 6l4 4' })],
        // 写入 DSH = 把候选模型落盘到本地模型菜单：向下入盘（与 fetch 拉取形成动作对）。
        write: [h('path', { key: 'a', d: 'M12 4v12M7 11l5 5 5-5' }), h('path', { key: 'b', d: 'M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3' })],
        trash: [h('path', { key: 'l', d: 'M4 7h16' }), h('path', { key: 'b', d: 'M9 7V4h6v3' }), h('path', { key: 'c', d: 'M6 7l1 13h10l1-13' }), h('path', { key: 'd', d: 'M10 11v5M14 11v5' })],
        plus: [h('path', { key: 'h', d: 'M12 5v14' }), h('path', { key: 'v', d: 'M5 12h14' })],
        // 刷新图标（环形-arrow）：获取可用模型按钮复用 fetch 键名，仅替换视觉。
        fetch: [h('path', { key: 'head', d: 'M21 4v6h-6' }), h('path', { key: 'arc', d: 'M18.49 15a9 9 0 1 1-2.12-9.36L21 10' })],
      }
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false',
      }, ...(paths[name] || []))
    }

    // 普通函数（非组件）直接产出 button vnode：让 data-action 仍挂在宿主节点上，
    // 与改动前的结构一致，vnode 遍历类的测试锚点不受影响。
    function iconButton({ action, icon, label, onClick, disabled, extraClass, danger, active }) {
      return h('button', {
        type: 'button',
        className: 'mb-icon-btn' + (danger ? ' mb-icon-btn-danger' : '') + (extraClass ? ' ' + extraClass : '') + (active ? ' mb-icon-btn-active' : ''),
        'data-action': action, title: label, 'aria-label': label,
        'aria-pressed': !!active,
        disabled, onClick,
      }, h(ActionIcon, { name: icon }))
    }

    function AutoFetchCard(props) {
      const vendor = props && props.vendor ? props.vendor : null
      const vendorId = vendor ? vendor.id : null
      const snap = vendor ? {
        autoFetchRoute: vendor.route, autoFetchName: vendor.name, autoFetchBaseURL: vendor.baseURL,
        autoFetchProtocol: vendor.protocol, autoFetchApiKey: vendor.apiKey || '',
        autoFetchWriteToDsh: vendor.writeToDsh, autoFetchRetryMode: vendor.retryMode,
        autoFetchRetryMaxRetries: vendor.retryMaxRetries, autoFetchRetryCodes: vendor.retryCodes,
        autoFetchRetryInitialDelayMs: vendor.retryInitialDelayMs, autoFetchRetryMaxDelayMs: vendor.retryMaxDelayMs,
        autoFetchRetryJitterRatio: vendor.retryJitterRatio, autoFetchCandidates: vendor.candidates,
        autoFetchChecked: vendor.checked, autoFetchCandidateAutoRefresh: vendor.candidateAutoRefresh,
      } : (ctrl && typeof ctrl.snapshot === 'function' ? ctrl.snapshot() : null) || SETTINGS_DEFAULTS
      const p = props || {}
      const t = typeof p.t === 'function' ? p.t : (key) => key
      const ctrl = p.autoFetch
      const store = p.mbSettingsStore
      const [editing, setEditing] = useState ? useState(false) : [false, () => {}]
      const [draft, setDraft] = useState ? useState({
        autoFetchRoute: snap.autoFetchRoute || 'modelbadge',
        autoFetchName: snap.autoFetchName || 'Auto Fetch',
        autoFetchBaseURL: snap.autoFetchBaseURL || '',
        autoFetchProtocol: snap.autoFetchProtocol || 'openai-completions',
        autoFetchWriteToDsh: !!snap.autoFetchWriteToDsh,
        autoFetchRetryMode: snap.autoFetchRetryMode || 'default',
        autoFetchRetryMaxRetries: 5,
        autoFetchRetryCodes: [...RETRY_DEFAULT_CODES],
        autoFetchRetryInitialDelayMs: 500,
        autoFetchRetryMaxDelayMs: 10000,
        autoFetchRetryJitterRatio: 0.1,
      }) : [{
        autoFetchRoute: snap.autoFetchRoute || 'modelbadge',
        autoFetchName: snap.autoFetchName || 'Auto Fetch',
        autoFetchBaseURL: snap.autoFetchBaseURL || '',
        autoFetchProtocol: snap.autoFetchProtocol || 'openai-completions',
        autoFetchWriteToDsh: !!snap.autoFetchWriteToDsh,
        autoFetchRetryMode: 'default', autoFetchRetryMaxRetries: 5,
        autoFetchRetryCodes: [...RETRY_DEFAULT_CODES], autoFetchRetryInitialDelayMs: 500,
        autoFetchRetryMaxDelayMs: 10000, autoFetchRetryJitterRatio: 0.1,
      }, () => {}]
      const [apiKey, setApiKey] = useState ? useState(snap.autoFetchApiKey || '') : [snap.autoFetchApiKey || '', () => {}]
      const [manualOpen, setManualOpen] = useState ? useState(false) : [false, () => {}]
      const defaultReasoningRows = () => REASONING_LEVELS.map(level => ({ level, value: level === 'off' ? '关闭思考' : level }))
      const emptyManual = () => ({ id: '', name: '', contextWindow: '', maxTokens: '', text: true, image: false, reasoning: false, reasoningRows: [] })
      const [manual, setManual] = useState ? useState(emptyManual()) : [emptyManual(), () => {}]
      const [expandedModels, setExpandedModels] = useState ? useState([]) : [[], () => {}]
      const [busy, setBusy] = useState ? useState('') : ['', () => {}]
      const [message, setMessage] = useState ? useState('') : ['', () => {}]
      // 候选项与勾选状态来自 settings.json（唯一事实来源）。
      const candidates = Array.isArray(snap.autoFetchCandidates) ? snap.autoFetchCandidates : []
      const checked = Array.isArray(snap.autoFetchChecked) ? snap.autoFetchChecked : []
      // 复用原有 save() 的归一化逻辑，使即时保存落库的值与显式点击保存一样经过钳制。
      const normalizeDraftWith = (src, key) => ({
        autoFetchRoute: src.autoFetchRoute,
        autoFetchName: src.autoFetchName || 'Auto Fetch',
        autoFetchBaseURL: src.autoFetchBaseURL,
        autoFetchApiKey: String(key == null ? '' : key),
        autoFetchProtocol: src.autoFetchProtocol,
        autoFetchWriteToDsh: !!src.autoFetchWriteToDsh,
        autoFetchRetryMode: RETRY_MODES.includes(src.autoFetchRetryMode) ? src.autoFetchRetryMode : 'default',
        autoFetchRetryMaxRetries: Number.isFinite(src.autoFetchRetryMaxRetries) ? Math.max(0, Math.floor(src.autoFetchRetryMaxRetries)) : 5,
        autoFetchRetryCodes: Array.isArray(src.autoFetchRetryCodes) ? src.autoFetchRetryCodes.filter(c => RETRY_CHOICE_CODES.includes(c)) : [...RETRY_DEFAULT_CODES],
        autoFetchRetryInitialDelayMs: Number.isFinite(src.autoFetchRetryInitialDelayMs) ? Math.max(1, Math.min(2147483647, src.autoFetchRetryInitialDelayMs)) : 500,
        autoFetchRetryMaxDelayMs: Number.isFinite(src.autoFetchRetryMaxDelayMs) ? Math.max(1, Math.min(2147483647, src.autoFetchRetryMaxDelayMs)) : 10000,
        autoFetchRetryJitterRatio: Number.isFinite(src.autoFetchRetryJitterRatio) ? Math.max(0, Math.min(1, src.autoFetchRetryJitterRatio)) : 0.1,
      })
      const persistDraft = (src, key) => {
        if (!ctrl || typeof ctrl.updateVendor !== 'function') return
        const normalized = normalizeDraftWith(src, key)
        // 通过单一契约（common/types.js 中的 VENDOR_PERSIST_FIELDS + VENDOR_TO_FLAT）
        // 将草稿中旧形状的 key 映射到 vendor 卡片字段。
        // 现在新增持久化字段只需改那一处文件。
        const fieldMap = VENDOR_PERSIST_FIELD_MAP
        const patch = {}
        for (const [legacyKey, vendorField] of Object.entries(fieldMap)) {
          if (Object.hasOwn(normalized, legacyKey)) patch[vendorField] = normalized[legacyKey]
        }
        const id = vendorId || (ctrl.listVendors()[0] && ctrl.listVendors()[0].id)
        if (id) ctrl.updateVendor(id, patch)
      }
      const patchDraft = (patch) => {
        const next = Object.assign({}, draft, patch)
        setDraft(next)
        if (!editing) return
        if (!ROUTE_RE.test(next.autoFetchRoute || '')) return
        try { persistDraft(next, apiKey) } catch (_) {}
      }
      const persistApiKey = (value) => {
        if (!editing) return
        if (!ROUTE_RE.test(draft.autoFetchRoute || '')) return
        try { persistDraft(draft, value) } catch (_) {}
      }
      const patchManual = (patch) => setManual(Object.assign({}, manual, patch))
      // 单一写入 DSH 的门控：标题行开关与抽屉开关共享同一个持久化字段，
      // 因此任意一侧切换都会立即在另一侧可见。
      const writeToDshOn = !!snap.autoFetchWriteToDsh
      const onWriteToDshChange = (next) => {
        const on = typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked)
        const id = vendorId || (ctrl && ctrl.listVendors()[0] && ctrl.listVendors()[0].id)
        const applyLocal = () => {
          if (id && ctrl && typeof ctrl.updateVendor === 'function') ctrl.updateVendor(id, { writeToDsh: on })
          patchDraft({ autoFetchWriteToDsh: on })
        }
        // 关闭门控时也必须从 DSH 撤回该 provider。只有在远端删除成功后
        // 才翻转本地开关；否则 UI 会显示一个我们未能达到的状态，后续写入也会一直是关。
        if (on || !ctrl || typeof ctrl.deleteFromDsh !== 'function' || !id) {
          applyLocal()
          // 关→开：立即把当前配置写入 DSH，不再等到下次打开模型菜单。
          // 刷新开关开启时先刷新，用刷新返回的候选写入（闭包中的旧候选不可信）。
          // busy 非空说明已有拉取/写入/撤销在途，跳过本次触发避免竞态。
          if (on && !writeToDshOn && !busy) {
            if (candidateAutoRefreshOn) {
              void fetchCandidates(false).then((models) => {
                if (Array.isArray(models) && models.length) void performWrite(models, models.map((_, i) => i))
              })
            } else {
              void performWrite(candidates, checked)
            }
          }
          return
        }
        setBusy('withdrawing')
        setMessage('')
        void Promise.resolve(ctrl.deleteFromDsh(id)).then((outcome) => {
          if (!outcome || !outcome.ok) {
            setMessage(t('settings.autofetch.withdrawFailed') + (outcome && outcome.message ? outcome.message : ''))
            return
          }
          applyLocal()
        }).catch(() => setMessage(t('settings.autofetch.withdrawFailed'))).finally(() => setBusy(''))
      }
      const openEditor = () => {
        setDraft({
          autoFetchRoute: snap.autoFetchRoute || 'modelbadge',
          autoFetchName: snap.autoFetchName || 'Auto Fetch',
          autoFetchBaseURL: snap.autoFetchBaseURL || '',
          autoFetchProtocol: snap.autoFetchProtocol || 'openai-completions',
          autoFetchWriteToDsh: !!snap.autoFetchWriteToDsh,
          autoFetchRetryMode: snap.autoFetchRetryMode || 'default',
          autoFetchRetryMaxRetries: Number.isFinite(snap.autoFetchRetryMaxRetries) ? snap.autoFetchRetryMaxRetries : 5,
          autoFetchRetryCodes: Array.isArray(snap.autoFetchRetryCodes) ? [...snap.autoFetchRetryCodes] : [...RETRY_DEFAULT_CODES],
          autoFetchRetryInitialDelayMs: Number.isFinite(snap.autoFetchRetryInitialDelayMs) ? snap.autoFetchRetryInitialDelayMs : 500,
          autoFetchRetryMaxDelayMs: Number.isFinite(snap.autoFetchRetryMaxDelayMs) ? snap.autoFetchRetryMaxDelayMs : 10000,
          autoFetchRetryJitterRatio: Number.isFinite(snap.autoFetchRetryJitterRatio) ? snap.autoFetchRetryJitterRatio : 0.1,
        })
        setApiKey(snap.autoFetchApiKey || '')
        setEditing(true)
      }
      // 铅笔按钮即开关：展开后再次点击收起抽屉。
      const toggleEditor = () => {
        if (editing) setEditing(false)
        else openEditor()
      }
      const fetchCandidates = (force) => {
        if (!ctrl) return Promise.resolve(null)
        const cardId = vendorId || (ctrl.listVendors()[0] && ctrl.listVendors()[0].id)
        if (draft.autoFetchBaseURL && cardId && typeof ctrl.updateVendor === 'function') ctrl.updateVendor(cardId, { baseURL: draft.autoFetchBaseURL })
        if (force) {
          setBusy('fetching')
          setMessage('')
        }
        return Promise.resolve(ctrl.discover(vendorId)).then((outcome) => {
          if (!outcome || outcome.kind !== 'found' || !Array.isArray(outcome.models)) {
            if (force) setMessage(t('settings.autofetch.failed') + (outcome && outcome.message ? outcome.message : ''))
            return null
          }
          ctrl.setCandidates(outcome.models, vendorId)
          ctrl.setChecked(outcome.models.map((_, i) => i), vendorId)
          return outcome.models
        }).catch(() => {
          if (force) setMessage(t('settings.autofetch.failed'))
          return null
        }).finally(() => {
          if (force) setBusy('')
        })
      }
      const onFetch = () => { void fetchCandidates(true) }
      const candidateAutoRefreshOn = !!snap.autoFetchCandidateAutoRefresh
      const onCandidateAutoRefreshChange = (next) => {
        const on = typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked)
        const id = vendorId || (ctrl && ctrl.listVendors()[0] && ctrl.listVendors()[0].id)
        if (id && ctrl && typeof ctrl.updateVendor === 'function') ctrl.updateVendor(id, { candidateAutoRefresh: on })
        // 关→开：立即拉取一次候选（不写入 DSH）。fetchCandidates 内部已吞掉异常，
        // 不会留下未处理的 Promise rejection。busy 非空时跳过，避免并发重入。
        if (on && !candidateAutoRefreshOn && !busy) void fetchCandidates(false)
      }
      if (useEffect) {
        useEffect(() => {
          // 只在设置抽屉打开且 candidateAutoRefresh 开启时拉取一次上游；
          // 无定时轮询、无 TTL（writeToDsh 只管写入，不参与拉取门控）。
          if (!candidateAutoRefreshOn || !editing || !ctrl) return undefined
          let alive = true
          if (alive) void fetchCandidates(false)
          return () => { alive = false }
        }, [candidateAutoRefreshOn, editing, ctrl])
      }
      const onAddManual = () => {
        if (!ctrl || !manual.id) return
        const num = (v) => {
          if (v === '' || v == null) return undefined
          const n = Number(v)
          return Number.isFinite(n) ? n : undefined
        }
        const input = ['text', 'image'].filter(kind => !!manual[kind])
        const reasoningEfforts = manual.reasoning
          ? manual.reasoningRows.reduce((acc, row) => {
            if (row && row.level) acc[row.level] = row.value
            return acc
          }, {})
          : undefined
        ctrl.addCandidate({
          id: manual.id.trim(), name: manual.name,
          contextWindow: num(manual.contextWindow), maxTokens: num(manual.maxTokens),
          input, reasoningEfforts,
        }, vendorId)
        setManual(emptyManual())
        setManualOpen(false)
        setMessage(t('settings.autofetch.added'))
      }
      const toggleCheck = (index) => {
        if (!ctrl) return
        const next = checked.slice()
        const at = next.indexOf(index)
        if (at === -1) next.push(index); else next.splice(at, 1)
        ctrl.setChecked(next, vendorId)
      }
      const updateCandidate = (index, patch) => {
        if (!ctrl || !Number.isInteger(index)) return
        ctrl.setCandidates(candidates.map((m, i) => i === index ? Object.assign({}, m, patch) : m), vendorId)
      }
      const onRemove = () => {
        if (!ctrl || !vendorId || typeof window !== 'undefined' && window.confirm && !window.confirm(t('settings.autofetch.vendorDeleteConfirm'))) return
        setBusy('removing')
        setMessage('')
        void Promise.resolve(ctrl.removeVendorFromDsh(vendorId)).then((outcome) => {
          setMessage(outcome && outcome.ok ? t('settings.autofetch.vendorRemoved') : t('settings.autofetch.failed') + (outcome && outcome.message ? outcome.message : ''))
        }).catch(() => setMessage(t('settings.autofetch.failed'))).finally(() => setBusy(''))
      }
      // 手动「写入 DSH」按钮与开关关→开共用同一写入口径：
      // 按 indices 过滤出勾选模型，force=true 显式写入，不受写入门控影响。
      // 空选静默跳过（与手动按钮既有行为一致），返回 Promise 便于开关回调串联时序。
      const performWrite = (models, indices) => {
        if (!ctrl) return Promise.resolve(null)
        const chosen = (Array.isArray(models) ? models : []).filter((_, i) => indices.indexOf(i) !== -1)
        if (!chosen.length) return Promise.resolve(null)
        setBusy('writing')
        setMessage('')
        return Promise.resolve(ctrl.applyToMenu(chosen, snap.autoFetchRoute, snap.autoFetchName, true, vendorId)).then((outcome) => {
          setMessage(outcome && outcome.ok ? t('settings.autofetch.ok') : t('settings.autofetch.failed') + (outcome && outcome.message ? outcome.message : ''))
        }).catch(() => setMessage(t('settings.autofetch.failed'))).finally(() => setBusy(''))
      }
      const onWrite = () => { void performWrite(candidates, checked) }

      return h('div', { 'data-block': 'autoFetch', 'data-vendor-id': vendorId || '' },
        h('div', { className: 'mb-vendor-card' },
          h('div', null,
            h('div', { className: 'mb-vendor-name' }, snap.autoFetchName || 'Auto Fetch'),
            h('div', { className: 'mb-vendor-route' }, snap.autoFetchRoute || 'modelbadge'),
          ),
          h('div', { className: 'mb-row' },
            iconButton({
              action: 'autoFetchEdit', icon: 'edit', label: t('settings.autofetch.edit'), onClick: toggleEditor, active: editing,
            }),
            iconButton({
              action: 'autoFetchWrite', icon: 'write',
              label: busy === 'writing' ? t('settings.autofetch.fetching') : t('settings.autofetch.write'),
              disabled: !ctrl || !!busy || !candidates.length, onClick: onWrite,
            }),
            vendorId ? iconButton({
              action: 'autoFetchVendorRemove', icon: 'trash', label: t('settings.autofetch.vendorDelete'),
              danger: true, disabled: !ctrl || !!busy, onClick: onRemove,
            }) : null,
            Switch
              ? h(Switch, {
                'data-field': 'autoFetchVendorWriteToDsh',
                checked: writeToDshOn,
                label: t('settings.autofetch.writeToDsh.label'),
                onChange: onWriteToDshChange,
              })
              : h('input', {
                type: 'checkbox', 'data-field': 'autoFetchVendorWriteToDsh', checked: writeToDshOn, onChange: onWriteToDshChange,
              }),
          ),
        ),
        editing ? h('div', { className: 'mb-drawer', 'data-block': 'autoFetchDrawer' },
          h('div', { className: 'mb-drawer-body' },
            h(Fragment, null,
              h('div', { className: 'mb-af-field' },
                h('span', null, t('settings.autofetch.vendorRoute')),
                h('input', {
                  type: 'text', className: 'mb-input', 'data-field': 'autoFetchRoute', value: draft.autoFetchRoute,
                  onChange: (e) => patchDraft({ autoFetchRoute: (e && e.target && e.target.value) || '' }),
                }),
              ),
              h('div', { className: 'mb-af-field' },
                h('span', null, t('settings.autofetch.vendorName')),
                h('input', {
                  type: 'text', className: 'mb-input', 'data-field': 'autoFetchName', value: draft.autoFetchName,
                  onChange: (e) => patchDraft({ autoFetchName: (e && e.target && e.target.value) || '' }),
                }),
              ),
              h('div', { className: 'mb-af-field' },
                h('span', null, t('settings.autofetch.apiAddress')),
                h('input', {
                  type: 'text', className: 'mb-input', 'data-field': 'autoFetchBaseURL', value: draft.autoFetchBaseURL,
                  placeholder: 'https://api.example.com/v1', onChange: (e) => patchDraft({ autoFetchBaseURL: (e && e.target && e.target.value) || '' }),
                }),
              ),
              h('div', { className: 'mb-af-field' },
                h('span', null, t('settings.autofetch.apiKey') + ' — ' + t('settings.autofetch.apiKeyHint')),
                h('input', {
                  type: 'password', className: 'mb-input', 'data-field': 'autoFetchApiKey', value: apiKey,
                  placeholder: t('settings.autofetch.apiKey'), onChange: (e) => {
                    const value = (e && e.target && e.target.value) || ''
                    setApiKey(value)
                    persistApiKey(value)
                  },
                }),
              ),
              h('div', { className: 'mb-af-field' },
                h('span', null, t('settings.autofetch.protocol')),
                h('select', {
                  className: 'mb-af-select', 'data-field': 'autoFetchProtocol', value: draft.autoFetchProtocol,
                  onChange: (e) => patchDraft({ autoFetchProtocol: (e && e.target && e.target.value) || 'openai-completions' }),
                }, ...AUTO_FETCH_PROTOCOLS.map((proto) => h('option', { key: proto, value: proto }, proto))),
              ),
              h('div', { className: 'mb-af-field' },
                h('div', { className: 'mb-row-desc' }, t('settings.autofetch.custom')),
                h('div', { className: 'mb-manual-field' },
                  h('span', null, t('settings.autofetch.retry') + ' — ' + t('settings.autofetch.retryMode')),
                  h('select', {
                    className: 'mb-af-select', 'data-field': 'autoFetchRetryMode',
                    value: draft.autoFetchRetryMode || 'default',
                    onChange: (e) => patchDraft({ autoFetchRetryMode: (e && e.target && e.target.value) || 'default' }),
                  }, ...RETRY_MODES.map((mode) => h('option', {
                    key: mode, value: mode,
                  }, t('settings.autofetch.retryModes.' + mode)))),
                  draft.autoFetchRetryMode !== 'default' ? h('div', { className: 'mb-row-desc' }, t('settings.autofetch.retryModeHint')) : null,
                ),
                draft.autoFetchRetryMode === 'normal'
                  ? h(Fragment, null,
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.maxRetries')),
                      h('input', {
                        type: 'number', className: 'mb-input', min: 0, step: 1, 'data-field': 'autoFetchRetryMaxRetries',
                        value: draft.autoFetchRetryMaxRetries,
                        onChange: (e) => patchDraft({ autoFetchRetryMaxRetries: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.retryCodes')),
                      h('div', { className: 'mb-code-grid' },
                        ...RETRY_CHOICE_CODES.map(code => h('label', { key: code, className: 'mb-model-check' },
                          h('input', {
                            type: 'checkbox', checked: draft.autoFetchRetryCodes.indexOf(code) !== -1,
                            'data-field': 'autoFetchRetryCodes', 'data-code': code,
                            onChange: () => patchDraft({
                              autoFetchRetryCodes: draft.autoFetchRetryCodes.indexOf(code) === -1
                                ? [...draft.autoFetchRetryCodes, code]
                                : draft.autoFetchRetryCodes.filter(c => c !== code),
                            }),
                          }),
                          t('settings.autofetch.retryCodes.' + code),
                        )),
                      ),
                    ),
                  )
                  : null,
                draft.autoFetchRetryMode !== 'default'
                  ? h('div', { className: 'mb-inline-fields' },
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.initialDelayMs')),
                      h('input', {
                        type: 'number', className: 'mb-input', min: 1, step: 1, 'data-field': 'autoFetchRetryInitialDelayMs',
                        value: draft.autoFetchRetryInitialDelayMs,
                        onChange: (e) => patchDraft({ autoFetchRetryInitialDelayMs: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.maxDelayMs')),
                      h('input', {
                        type: 'number', className: 'mb-input', min: 1, step: 1, 'data-field': 'autoFetchRetryMaxDelayMs',
                        value: draft.autoFetchRetryMaxDelayMs,
                        onChange: (e) => patchDraft({ autoFetchRetryMaxDelayMs: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.jitterRatio')),
                      h('input', {
                        type: 'number', className: 'mb-input', min: 0, max: 1, step: 0.1, 'data-field': 'autoFetchRetryJitterRatio',
                        value: draft.autoFetchRetryJitterRatio,
                        onChange: (e) => patchDraft({ autoFetchRetryJitterRatio: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                  )
                  : null,
              ),
              h('div', { className: 'mb-divider' }),
              h('div', { className: 'mb-list-row' },
                h('div', { className: 'mb-title' }, t('settings.autofetch.candidates')),
                Switch
                  ? h(Switch, {
                    'data-field': 'autoFetchCandidateAutoRefresh', checked: candidateAutoRefreshOn,
                    label: t('settings.autofetch.candidateAutoRefresh.label'), onChange: onCandidateAutoRefreshChange,
                  })
                  : h('input', {
                    type: 'checkbox', 'data-field': 'autoFetchCandidateAutoRefresh', checked: candidateAutoRefreshOn,
                    onChange: onCandidateAutoRefreshChange,
                  }),
                iconButton({
                  action: 'autoFetchManualToggle', icon: 'plus', label: t('settings.autofetch.addModel'),
                  onClick: () => setManualOpen(!manualOpen),
                }),
                iconButton({
                  action: 'autoFetchDiscover', icon: 'fetch', extraClass: 'mb-icon-btn-add',
                  label: busy === 'fetching' ? t('settings.autofetch.fetching') : t('settings.autofetch.fetch'),
                  disabled: !ctrl || !!busy, onClick: onFetch,
                }),
              ),
              manualOpen ? h('div', { className: 'mb-drawer', 'data-block': 'autoFetchManual' },
                h('div', { className: 'mb-drawer-body' },
                  h('div', { className: 'mb-title' }, t('settings.autofetch.manualTitle')),
                  h('div', { className: 'mb-manual-grid' },
                    h('input', {
                      type: 'text', className: 'mb-input', 'data-field': 'autoFetchManual_id', value: manual.id,
                      placeholder: t('settings.autofetch.fields.id'), onChange: (e) => patchManual({ id: (e && e.target && e.target.value) || '' }),
                    }),
                    h('input', {
                      type: 'text', className: 'mb-input', 'data-field': 'autoFetchManual_name', value: manual.name,
                      placeholder: t('settings.autofetch.fields.name'), onChange: (e) => patchManual({ name: (e && e.target && e.target.value) || '' }),
                    }),
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.fields.contextWindow')),
                      h('input', {
                        type: 'text', className: 'mb-input', 'data-field': 'autoFetchManual_contextWindow', value: manual.contextWindow,
                        placeholder: '1M', onChange: (e) => patchManual({ contextWindow: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                    h('div', { className: 'mb-manual-field' },
                      h('span', null, t('settings.autofetch.fields.maxTokens')),
                      h('input', {
                        type: 'text', className: 'mb-input', 'data-field': 'autoFetchManual_maxTokens', value: manual.maxTokens,
                        placeholder: '128K', onChange: (e) => patchManual({ maxTokens: (e && e.target && e.target.value) || '' }),
                      }),
                    ),
                    h('div', { className: 'mb-model-field mb-model-inputs' },
                      h('span', null, t('settings.autofetch.fields.input')),
                      h('label', { className: 'mb-model-check' },
                        h('input', {
                          type: 'checkbox', checked: true, disabled: true, 'data-field': 'autoFetchManual_text',
                          readOnly: true,
                        }),
                        t('settings.autofetch.inputText'),
                      ),
                      h('label', { className: 'mb-model-check' },
                        h('input', {
                          type: 'checkbox', checked: !!manual.image, 'data-field': 'autoFetchManual_image',
                          onChange: () => patchManual({ image: !manual.image }),
                        }),
                        t('settings.autofetch.inputImage'),
                      ),
                    ),
                    h('div', { className: 'mb-manual-field mb-manual-reasoning-toggle' },
                      h('span', null, t('settings.autofetch.fields.reasoning')),
                      Switch
                        ? h(Switch, {
                          'data-field': 'autoFetchManual_reasoning', checked: !!manual.reasoning,
                          onChange: (next) => patchManual({
                            reasoning: typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked),
                            reasoningRows: defaultReasoningRows(),
                          }),
                        })
                        : h('input', {
                          type: 'checkbox', 'data-field': 'autoFetchManual_reasoning', checked: !!manual.reasoning,
                          onChange: (e) => patchManual({
                            reasoning: !!(e && e.target && e.target.checked), reasoningRows: defaultReasoningRows(),
                          }),
                        }),
                    ),
                    manual.reasoning && manual.reasoningRows.length ? h('div', { className: 'mb-reasoning-rows' },
                      h('div', { className: 'mb-reasoning-head' },
                        h('span', null, t('settings.autofetch.level')),
                        h('span', null, t('settings.autofetch.apiParam')),
                        h('span', null),
                      ),
                      ...manual.reasoningRows.map((row, i) => h('div', { key: i, className: 'mb-reasoning-row' },
                        h('select', {
                          className: 'mb-af-select', 'data-field': 'autoFetchManual_reasoningLevel', 'data-index': i,
                          value: row.level,
                          onChange: (e) => patchManual({
                            reasoningRows: manual.reasoningRows.map((r, j) => j === i ? Object.assign({}, r, { level: (e && e.target && e.target.value) || '' }) : r),
                          }),
                        }, ...REASONING_LEVELS.map(level => h('option', { key: level, value: level }, level))),
                        h('input', {
                          type: 'text', className: 'mb-input', 'data-field': 'autoFetchManual_reasoningValue', 'data-index': i,
                          value: row.value, placeholder: t('settings.autofetch.fields.reasoning'),
                          onChange: (e) => patchManual({
                            reasoningRows: manual.reasoningRows.map((r, j) => j === i ? Object.assign({}, r, { value: (e && e.target && e.target.value) || '' }) : r),
                          }),
                        }),
                        h('button', {
                          type: 'button', className: 'mb-btn mb-btn-sm', 'data-action': 'autoFetchManualReasoningRemove', 'data-index': i,
                          onClick: () => patchManual({ reasoningRows: manual.reasoningRows.filter((_, j) => j !== i) }),
                        }, '×'),
                      )),
                      h('button', {
                        type: 'button', className: 'mb-btn mb-btn-sm', 'data-action': 'autoFetchManualReasoningAdd',
                        onClick: () => patchManual({ reasoningRows: [...manual.reasoningRows, { level: 'low', value: 'low' }] }),
                      }, t('settings.autofetch.addLevel')),
                    ) : null,
                  ),
                ),
                h('div', { className: 'mb-drawer-foot' },
                  h('button', {
                    type: 'button', className: 'mb-btn mb-btn-sm mb-btn-add', 'data-action': 'autoFetchManualAdd', onClick: onAddManual,
                  }, t('settings.autofetch.manualAdd')),
                ),
              ) : null,
              candidates.length
                ? h('div', { className: 'mb-af-cand' }, ...candidates.map((m, i) => {
                  const expanded = expandedModels.indexOf(i) !== -1
                  const inputs = Array.isArray(m.input) ? m.input : []
                  const reasoning = m.reasoningEfforts && typeof m.reasoningEfforts === 'object' ? Object.keys(m.reasoningEfforts) : []
                  return h('div', {
                    key: m.id + ':' + i, className: 'mb-model-card' + (expanded ? ' mb-model-card-expanded' : ''),
                    'data-action': 'autoFetchModelCard', 'data-index': i,
                  },
                    h('div', { className: 'mb-model-head' },
                      h('input', {
                        type: 'checkbox', checked: checked.indexOf(i) !== -1,
                        'data-action': 'autoFetchCandidate', 'data-index': i, onChange: () => toggleCheck(i),
                      }),
                      h('input', {
                        type: 'text', className: 'mb-input mb-model-id', 'data-field': 'modelId', 'data-index': i,
                        value: m.id, onClick: (e) => e && e.stopPropagation && e.stopPropagation(),
                        onChange: (e) => updateCandidate(i, { id: (e && e.target && e.target.value) || '' }),
                      }),
                      h('input', {
                        type: 'text', className: 'mb-input mb-model-name', 'data-field': 'modelName', 'data-index': i,
                        value: m.name || '', placeholder: t('settings.autofetch.fields.name'),
                        onClick: (e) => e && e.stopPropagation && e.stopPropagation(),
                        onChange: (e) => updateCandidate(i, { name: (e && e.target && e.target.value) || '' }),
                      }),
                      h('button', {
                        type: 'button', className: 'mb-btn mb-btn-sm mb-model-toggle',
                        'data-action': 'autoFetchModelToggle', 'data-index': i,
                        onClick: () => setExpandedModels(expanded ? expandedModels.filter(x => x !== i) : [...expandedModels, i]),
                      }, expanded ? '▴' : '▾'),
                    ),
                    expanded ? h('div', { className: 'mb-model-fields' },
                      h('label', { className: 'mb-model-field' },
                        h('span', null, t('settings.autofetch.fields.contextWindow')),
                        h('input', {
                          type: 'text', className: 'mb-input', 'data-field': 'modelContextWindow', 'data-index': i,
                          value: m.contextWindow == null ? '' : String(m.contextWindow),
                          onChange: (e) => {
                            const raw = (e && e.target && e.target.value) || ''
                            const n = Number(raw)
                            updateCandidate(i, { contextWindow: raw === '' ? undefined : (Number.isFinite(n) ? n : m.contextWindow) })
                          },
                        }),
                      ),
                      h('label', { className: 'mb-model-field' },
                        h('span', null, t('settings.autofetch.fields.maxTokens')),
                        h('input', {
                          type: 'text', className: 'mb-input', 'data-field': 'modelMaxTokens', 'data-index': i,
                          value: m.maxTokens == null ? '' : String(m.maxTokens),
                          onChange: (e) => {
                            const raw = (e && e.target && e.target.value) || ''
                            const n = Number(raw)
                            updateCandidate(i, { maxTokens: raw === '' ? undefined : (Number.isFinite(n) ? n : m.maxTokens) })
                          },
                        }),
                      ),
                      h('div', { className: 'mb-model-field mb-model-inputs' },
                        h('span', null, t('settings.autofetch.fields.input')),
                        ['text', 'image'].map(kind => h('label', { key: kind, className: 'mb-model-check' },
                          h('input', {
                            type: 'checkbox', checked: inputs.indexOf(kind) !== -1,
                            'data-field': 'modelInput_' + kind, 'data-index': i,
                            onChange: () => updateCandidate(i, {
                              input: inputs.indexOf(kind) === -1 ? [...inputs, kind] : inputs.filter(x => x !== kind),
                            }),
                          }),
                          kind,
                        )),
                      ),
                      reasoning.length
                        ? h('div', { className: 'mb-model-field', 'data-field': 'modelReasoningEfforts' },
                          t('settings.autofetch.fields.reasoning') + ': ' + reasoning.join('/'),
                        )
                        : null,
                    ) : null,
                  )
                }))
                : h('div', { className: 'mb-empty' }, t('settings.autofetch.empty')),
            ),
          ),
          h('div', { className: 'mb-drawer-foot' },
            h('button', {
              type: 'button', className: 'mb-btn mb-btn-sm mb-btn-add', 'data-action': 'autoFetchDone', onClick: () => setEditing(false),
            }, t('settings.autofetch.save')),
          ),
          h('div', { className: 'mb-row-desc' }, t('settings.autofetch.writeToDsh.description')),
        ) : null,
        message ? h('div', {
          role: 'status', className: message.indexOf(t('settings.autofetch.failed')) === 0 ? 'mb-alert' : 'mb-af-ok',
          'data-action': 'autoFetchStatus',
        }, message) : null,
      )
    }

    /**
     * 设置分区：两个别名开关加上共享的规则编辑器。
     * 所有状态都经由 configForms 快照（hooks.badgeSettings）
     * 以及 registerSettingsSection 注入的写入器流转——不读取 DOM。
     */
    function SectionComponent(props) {
      const p = props || {}
      const t = typeof p.t === 'function' ? p.t : (key) => key
      const useBadgeSettings = p.useBadgeSettings
      const settingsStore = p.mbSettingsStore || (p.hooks && p.hooks.badgeSettings) || null
      let snap = null
      try {
        if (useStore && settingsStore && typeof settingsStore.getSnapshot === 'function') {
          // 自管订阅（redline 风格）：直接作为 prop 读取 store，
          // 使面板永不依赖平台把 hook 绑定到某个 useXxx 函数。
          // 该 hook 仍作为旧渲染器的回退。
          snap = useStore((fn) => settingsStore.subscribe(fn), () => settingsStore.getSnapshot())
        } else if (typeof useBadgeSettings === 'function') {
          snap = useBadgeSettings(s => s)
        } else if (settingsStore && typeof settingsStore.getSnapshot === 'function') {
          snap = settingsStore.getSnapshot()
        }
      } catch (_) { /* 渲染器 hook 不可用 → 只读 */ }
      // 渲染器把 hooks.badgeSettings（我们的统一设置 store）绑定到 useBadgeSettings，
      // 其快照是扁平（FLAT）的状态对象。旧版 configForms 把值包在 `.value` 下。
      // 两者都做归一化，使面板无论 hook 背后是哪种 store 都能读到真实值。
      const value = (snap && snap.value && typeof snap.value === 'object')
        ? snap.value
        : (snap && typeof snap === 'object' ? snap : {})
      // 设置 store 已绑定（hook 可用）且共享写入器已注入后即可写。
      // 不再有 configForms 的 `status/writable` 门控：统一 store 一旦通道接通就可写。
      const ready = !!snap && typeof p.setFeatureToggle === 'function'
      const disabled = !ready

      const badgeOn = value.badgeAliasEnabled !== false
      const statusOn = value.statusBarAliasEnabled !== false
      const rules = readRulesJson(value.aliasRules)
      const featureToggleKeys = p.featureToggleKeys || {}
      const snippetStore = p.snippets

      // 让管理页面订阅 snippet 变更，使添加/编辑/删除立即重渲染，
      // 而不必等待分区重新挂载。store 是可观察的；缺失时回退到稳定的空快照。
      const snippetSnapshot = snippetStore && typeof snippetStore.subscribe === 'function' && typeof snippetStore.getSnapshot === 'function'
        ? (useStore
          ? useStore((fn) => snippetStore.subscribe(fn), () => snippetStore.getSnapshot())
          : snippetStore.getSnapshot())
        : EMPTY_SNIPPETS

      const failed = !!p.failed
      // Switch 调用 onChange(next: boolean)；checkbox 回退则传入事件。
      // 调用写入器前将两者都归一化为布尔值。
      const onBadgeChange = (next) => {
        try {
          if (typeof p.setBadgeAliasEnabled === 'function') {
            const on = typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked)
            void callWriter(p.setBadgeAliasEnabled, on)
          }
        } catch (_) { /* 绝不让 React 处理器抛错 */ }
      }
      const onStatusChange = (next) => {
        try {
          if (typeof p.setStatusBarAliasEnabled === 'function') {
            const on = typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked)
            void callWriter(p.setStatusBarAliasEnabled, on)
          }
        } catch (_) { /* 绝不让 React 处理器抛错 */ }
      }
      // 通用特性开关写入器：key 在 apply 时从 config 派生。
      const onFeatureToggle = (keyword) => (next) => {
        try {
          const key = featureToggleKeys[keyword]
          if (key && typeof p.setFeatureToggle === 'function') {
            const on = typeof next === 'boolean' ? next : !!(next && next.target && next.target.checked)
            void callWriter(p.setFeatureToggle, key, on)
          }
        } catch (_) { /* 绝不让 React 处理器抛错 */ }
      }
      const writeRules = (next) => {
        try {
          if (typeof p.setAliasRules === 'function') {
            void callWriter(p.setAliasRules, JSON.stringify(next))
          }
        } catch (_) { /* 绝不让 React 处理器抛错 */ }
      }
      const onRuleEdit = (index, field, e) => {
        const next = rules.map(r => ({ from: r.from, to: r.to }))
        if (!next[index]) next[index] = { from: '', to: '' }
        next[index][field] = (e && e.target && e.target.value) || ''
        writeRules(next)
      }
      const onAddRule = () => writeRules([...rules, { from: '', to: '' }])
      const onRemoveRule = (index) => writeRules(rules.filter((_, i) => i !== index))

      // 排序窗口：数字输入，双侧 clamp（UI 与 Host 各一次）；非法值不写入。
      const hoursValue = value[RANKING_HOURS_KEY]
      const hoursClamped = Number.isInteger(hoursValue) && hoursValue >= 1 && hoursValue <= 720
        ? hoursValue
        : SETTINGS_DEFAULTS.recentSessionHours
      const hoursRow = h('div', { 'data-block': 'rankingHours', className: 'mb-row' },
        h('div', { className: 'mb-row-label' },
          h('span', { className: 'mb-title' }, t('settings.recentHours.label')),
          h('span', { className: 'mb-row-desc' }, t('settings.recentHours.description')),
        ),
        h('input', {
          type: 'number', className: 'mb-input', 'data-field': RANKING_HOURS_KEY,
          value: hoursClamped, min: 1, max: 720, step: 1, disabled,
          onChange: (e) => {
            try {
              if (typeof p.setRecentSessionHours !== 'function') return
              const raw = Number((e && e.target && e.target.value) || '')
              const next = Number.isInteger(raw) && raw >= 1 && raw <= 720 ? raw : SETTINGS_DEFAULTS.recentSessionHours
              void callWriter(p.setRecentSessionHours, next)
            } catch (_) { /* 绝不让 React 处理器抛错 */ }
          },
        }),
      )

      const switchRow = (name, field, labelKey, descKey, checked, onChange) => h('div', {
        'data-block': name,
        className: 'mb-row',
      },
        h('div', { className: 'mb-row-label' },
          h('span', { className: 'mb-title' }, t(labelKey)),
          h('span', { className: 'mb-row-desc' }, t(descKey)),
        ),
        Switch
          ? h(Switch, {
            'data-field': field,
            checked,
            disabled,
            label: t(labelKey),
            onChange,
          })
          : h('input', {
            type: 'checkbox',
            'data-field': field,
            checked,
            disabled,
            onChange,
          }),
      )

      const card = (titleKey, body, trailing) => h('section', { className: 'mb-card' },
        h('div', { className: 'mb-card-head' }, t(titleKey),
          trailing ? h('span', { className: 'mb-card-head-trailing' }, trailing) : null),
        h('div', { className: 'mb-card-body' }, ...(Array.isArray(body) ? body : [body])),
      )

      const ruleRows = rules.map((rule, index) => h('div', {
        key: index,
        className: 'mb-list-row',
      },
        h('input', {
          type: 'text', className: 'mb-input', 'data-field': 'from', value: rule.from || '', disabled,
          placeholder: t('settings.rules.from'),
          onChange: (e) => onRuleEdit(index, 'from', e),
        }),
        h('input', {
          type: 'text', className: 'mb-input', 'data-field': 'to', value: rule.to || '', disabled,
          placeholder: t('settings.rules.to'),
          onChange: (e) => onRuleEdit(index, 'to', e),
        }),
        iconButton({
          action: 'removeRule', icon: 'trash', label: t('settings.rules.remove'),
          danger: true, disabled, onClick: () => onRemoveRule(index),
        }),
      ))

      // 特性开关：值从同一快照读取，通过共享 form 写入。
      // 缺失的 key/值默认为开（与 createGate 一致）。
      const featureRows = [
        { keyword: 'badge', labelKey: 'toggle.badge.label', descKey: 'toggle.badge.description' },
        { keyword: 'history', labelKey: 'toggle.history.label', descKey: 'toggle.history.description' },
        { keyword: 'statusBar', labelKey: 'toggle.statusBar.label', descKey: 'toggle.statusBar.description' },
        { keyword: 'search', labelKey: 'toggle.search.label', descKey: 'toggle.search.description' },
      ].map((row) => {
        const key = featureToggleKeys[row.keyword]
        const checked = key ? value[key] !== false : true
        return switchRow(row.keyword, key || row.keyword, row.labelKey, row.descKey, checked, onFeatureToggle(row.keyword))
      })

      // 进行中模型标识开关作为末尾卡片标题行右侧的紧凑开关；卡片标题已带同名文案，body 不再重复一行。
      const runningModelKey = featureToggleKeys.runningModelBadge || 'runningModelBadge'
      const runningModelChecked = runningModelKey ? value[runningModelKey] !== false : true
      const runningModelSwitch = Switch
        ? h(Switch, { 'data-block': 'runningModelBadge', 'data-field': runningModelKey, checked: runningModelChecked, disabled, label: t('toggle.runningModel.label'), onChange: onFeatureToggle('runningModelBadge') })
        : h('input', { type: 'checkbox', 'data-block': 'runningModelBadge', 'data-field': runningModelKey, checked: runningModelChecked, disabled, onChange: onFeatureToggle('runningModelBadge') })

      // 快捷语句开关：作为「快捷输入」卡片标题行右侧的紧凑开关，锚点保持不变。
      const quickInputKey = featureToggleKeys.quickInput || 'quickInput'
      const quickInputChecked = quickInputKey ? value[quickInputKey] !== false : true
      const quickInputSwitch = Switch
        ? h(Switch, { 'data-block': 'quickInput', 'data-field': quickInputKey, checked: quickInputChecked, disabled, label: t('toggle.quickInput.label'), onChange: onFeatureToggle('quickInput') })
        : h('input', { type: 'checkbox', 'data-block': 'quickInput', 'data-field': quickInputKey, checked: quickInputChecked, disabled, onChange: onFeatureToggle('quickInput') })

      // 快捷片段管理页面。入口始终可见（不受 quickInputEnabled 门控）：
      // 关闭触发器不应阻塞编辑。
      const snippets = snippetSnapshot || EMPTY_SNIPPETS
      const snippetRows = snippets.map((s, index) => h('div', {
        key: s.id,
        className: 'mb-list-row',
      },
        h('input', {
          type: 'text', className: 'mb-input', 'data-field': 'snippetText', 'data-index': index, value: s.text || '',
          disabled: !snippetStore, placeholder: t('settings.snippets.text'),
          onChange: (e) => {
            try { snippetStore && snippetStore.update(s.id, { text: (e && e.target && e.target.value) || '' }) } catch (_) {}
          },
        }),
        iconButton({
          action: 'removeSnippet', icon: 'trash', label: t('settings.snippets.remove'),
          danger: true, disabled: !snippetStore,
          onClick: () => { try { snippetStore && snippetStore.remove(s.id) } catch (_) {} },
        }),
      ))
      const snippetPage = h('div', { 'data-block': 'quickSnippets' },
        h('div', { className: 'mb-row-desc' }, t('settings.snippets.description')),
        snippets.length ? snippetRows : h('div', { className: 'mb-empty' }, t('settings.snippets.empty')),
        h('button', {
          type: 'button', className: 'mb-btn mb-btn-sm mb-btn-add', 'data-action': 'addSnippet', disabled: !snippetStore,
          onClick: () => { try { snippetStore && snippetStore.add('') } catch (_) {} },
        }, t('settings.snippets.add')),
      )

      const aliasRulesPage = h('div', { 'data-block': 'aliasRules' },
        h('div', { className: 'mb-row-desc' }, t('settings.rules.description')),
        rules.length ? ruleRows : h('div', { className: 'mb-empty' }, t('settings.rules.empty')),
        h('button', {
          type: 'button', className: 'mb-btn mb-btn-sm mb-btn-add', 'data-action': 'addRule', disabled,
          onClick: onAddRule,
        }, t('settings.rules.add')),
      )

      const cards = [
        card('settings.card.features', featureRows),
        card('settings.card.alias', [
          switchRow('badgeAlias', 'badgeAliasEnabled', 'settings.badgeAlias.label', 'settings.badgeAlias.description', badgeOn, onBadgeChange),
          switchRow('statusBarAlias', 'statusBarAliasEnabled', 'settings.statusBarAlias.label', 'settings.statusBarAlias.description', statusOn, onStatusChange),
          h('div', { className: 'mb-divider' }),
          h('div', { className: 'mb-title' }, t('settings.rules.title')),
          aliasRulesPage,
        ]),
        card('settings.card.snippets', snippetPage, quickInputSwitch),
        card('settings.card.autofetch', h('div', { 'data-block': 'autoFetchList' },
          h('div', { className: 'mb-row-desc' }, t('settings.autofetch.description')),
          ...((Array.isArray(value.autoFetchVendors) ? value.autoFetchVendors : []).map(v =>
            h(AutoFetchCard, { key: v.id, t, autoFetch: p.autoFetch, mbSettingsStore: settingsStore, vendor: v }))),
          h('button', {
            type: 'button', className: 'mb-btn mb-btn-sm mb-btn-add', 'data-action': 'autoFetchVendorAdd',
            onClick: () => {
              let n = (Array.isArray(value.autoFetchVendors) ? value.autoFetchVendors.length : 0) + 1
              while ((value.autoFetchVendors || []).some(v => v && v.route === 'supplier-' + n)) n++
              p.autoFetch && p.autoFetch.addVendor({ route: 'supplier-' + n })
            },
          }, t('settings.autofetch.addVendor')),
        )),
        card('settings.card.runningModel', hoursRow, runningModelSwitch),
      ]
      const notes = []
      if (disabled) notes.push(h('div', { role: 'status', className: 'mb-status' }, t('settings.readonly')))
      if (failed) notes.push(h('div', { role: 'alert', className: 'mb-alert' }, t('settings.failed')))
      return h('div', { 'data-mb-settings': '' },
        h('style', null, SETTINGS_CSS),
        ...notes,
        ...cards,
      )
    }

    function IconComponent(props) {
      const size = props && props.size ? props.size : 16
      if (GearIcon) return h(GearIcon, { size })
      return h('span', { style: { fontSize: size, lineHeight: 1 } }, '⚙')
    }

    /** 绑定 locale 命名空间，不可用时回退到 zh 字典。 */
    function bindT(ctx) {
      try {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.locale.register(LOCALE_NS, { ...LOCALE, fallback: 'en' })
          if (typeof ctx.locale.bind === 'function') return ctx.locale.bind(LOCALE_NS)
        }
      } catch (_) {
        // locale 是可选的；字面量标签仍能渲染该分区。
      }
      const dict = LOCALE.zh
      return (key) => dict[key] || key
    }


export { AutoFetchCard, IconComponent, LOCALE, SETTINGS_CSS, SectionComponent, bindT }
