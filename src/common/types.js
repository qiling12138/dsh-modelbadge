/**
 * dsh-modelbadge bundle 的共享类型契约与字段名常量。
 * 这是一个叶子模块：不得从 feature/、host/ 或 client/ 导入。
 */

/** 设置命名空间等同于 Host 插件的入口 id（`cordis.patch.yml` 中的 `id:`），而非包名。 */
export const TOGGLE_NAMESPACE = 'dsh-modelbadge'

/**
 * 六个功能开关，集中声明于此，使 schema、UI 与 locale key 不会出现偏差。
 * 只有顶层的 volatile 布尔字段会投影到浏览器并在重启后保留。
 *
 * @type {ReadonlyArray<{ key: string, labelKey: string, descriptionKey: string, defaultValue: boolean }>}
 */
export const TOGGLE_FIELDS = Object.freeze([
  { key: 'badgeEnabled', labelKey: 'toggle.badge.label', descriptionKey: 'toggle.badge.description', defaultValue: true },
  { key: 'historyEnabled', labelKey: 'toggle.history.label', descriptionKey: 'toggle.history.description', defaultValue: true },
  { key: 'statusBarEnabled', labelKey: 'toggle.statusBar.label', descriptionKey: 'toggle.statusBar.description', defaultValue: true },
  { key: 'quickInputEnabled', labelKey: 'toggle.quickInput.label', descriptionKey: 'toggle.quickInput.description', defaultValue: true },
  { key: 'runningModelBadgeEnabled', labelKey: 'toggle.runningModel.label', descriptionKey: 'toggle.runningModel.description', defaultValue: true },
  { key: 'searchEnabled', labelKey: 'toggle.search.label', descriptionKey: 'toggle.search.description', defaultValue: true },
])

/**
 * @typedef {{ badgeEnabled: boolean, historyEnabled: boolean, statusBarEnabled: boolean, quickInputEnabled: boolean, runningModelBadgeEnabled: boolean, searchEnabled: boolean }} ToggleConfig
 */

/**
 * 显示配置字段，在此作为唯一事实来源声明，使 Host schema、设置 UI 与 locale key
 * 不会出现偏差。经典脚本客户端入口无法导入本模块；它内联了一份完全一致的镜像，
 * 由 tests/client-entry.test.mjs 锁定。
 *
 * 这些字段与 TOGGLE_FIELDS 正交：六个开关通过 createGate 控制 slot 注册，
 * 而 aliasRules 加两个别名开关控制已注册的 slot 是否应用 aliasRules。
 *
 * @type {ReadonlyArray<{ key: string, defaultValue: string | boolean | number }>}
 */
export const DISPLAY_CONFIG_FIELDS = Object.freeze([
  { key: 'aliasRules', defaultValue: '[]' },
  { key: 'badgeAliasEnabled', defaultValue: true },
  { key: 'statusBarAliasEnabled', defaultValue: true },
])

/**
 * 空闲模型排序窗口字段：统计最近 N 小时未归档会话的最后使用模型。
 * 数字型配置字段在此单独声明，避免与 string/boolean 显示字段混淆。
 *
 * @type {ReadonlyArray<{ key: string, defaultValue: number }>}
 */
export const RANKING_CONFIG_FIELDS = Object.freeze([
  { key: 'recentSessionHours', defaultValue: 24 },
])

/**
 * @typedef {{ from: string, to: string }} AliasRule
 * 不区分大小写的字面量子串替换，按数组顺序应用。
 */

/**
 * @typedef {{ sessionId: string, provider: string, model: string, lastUsedAt: number }} SessionBadge
 * 某个会话最近使用的 model，在侧边栏显示为灰色的第二行徽标。
 */

/**
 * @typedef {{ provider: string, model: string, effort?: string }} StatusBarState
 * 输入框下方显示的当前 model 组合。
 */

/**
 * 重试策略的三态：default（继承，不写入策略）、normal 和
 * always —— 对应 llm-pi-ai 的 RetryPolicySchema 联合类型。
 */
export const AUTO_FETCH_RETRY_MODES = Object.freeze(['default', 'normal', 'always'])

/** DSH 提供的全部可重试错误码（`@deepseek-ai/dsh-llm/error`）。 */
export const AUTO_FETCH_RETRY_CODES = Object.freeze([
  'EMPTY_RESPONSE', 'MALFORMED_RESPONSE', 'QUOTA',
  'RATE_LIMIT', 'SERVER', 'STREAM_CLOSED', 'TIMEOUT', 'TRANSPORT',
])

/** 独立配置的供应商卡片列表（已持久化）。 */
export const AUTO_FETCH_VENDORS_FIELD = 'autoFetchVendors'

/**
 * 每张卡片的契约。每张卡片对应一条 `llm-pi-ai.providers[route]` 条目；
 * 卡片之间不共享任何字段。经典脚本客户端会内联这份镜像。
 */
export const AUTO_FETCH_VENDOR_FIELDS = Object.freeze([
  { key: 'id', defaultValue: '' },
  { key: 'route', defaultValue: '' },
  { key: 'name', defaultValue: 'Auto Fetch' },
  { key: 'baseURL', defaultValue: '' },
  { key: 'apiKey', defaultValue: '' },
  { key: 'protocol', defaultValue: 'openai-completions' },
  { key: 'enabled', defaultValue: true },
  { key: 'writeToDsh', defaultValue: false },
  { key: 'candidateAutoRefresh', defaultValue: false },
  { key: 'retryMode', defaultValue: 'default' },
  { key: 'retryMaxRetries', defaultValue: 5 },
  { key: 'retryCodes', defaultValue: ['EMPTY_RESPONSE', 'RATE_LIMIT', 'SERVER', 'TIMEOUT', 'TRANSPORT'] },
  { key: 'retryInitialDelayMs', defaultValue: 500 },
  { key: 'retryMaxDelayMs', defaultValue: 10000 },
  { key: 'retryJitterRatio', defaultValue: 0.1 },
  { key: 'candidates', defaultValue: [] },
  { key: 'checked', defaultValue: [] },
])

/**
 * 将一个 vendor 卡片字段映射到控制器/UI 使用的旧式 flat snapshot key。
 * `id` 是唯一特例（`vendorId`）；其余字段都变成 `autoFetch` + 首字母大写的字段名。
 * 这是 vendor↔flat 契约的唯一事实来源，取代了此前经典脚本客户端入口中
 * 手写的三份镜像。
 *
 * @param {string} vendorKey AUTO_FETCH_VENDOR_FIELDS 的某个 `key` 值之一
 * @returns {string} 对应的 flat snapshot key
 */
export function flatKeyFor(vendorKey) {
  if (vendorKey === 'id') return 'vendorId'
  return 'autoFetch' + vendorKey.charAt(0).toUpperCase() + vendorKey.slice(1)
}

/** 冻结的 vendor 字段 → flat key 映射表，由字段契约一次性派生。 */
export const VENDOR_TO_FLAT = Object.freeze(Object.fromEntries(
  AUTO_FETCH_VENDOR_FIELDS.map(f => [f.key, flatKeyFor(f.key)]),
))

/** 仅设置 UI 会持久化回卡片的字段（candidates/checked 等运行时状态除外）。 */
export const VENDOR_PERSIST_FIELDS = Object.freeze([
  'route', 'name', 'baseURL', 'apiKey', 'protocol', 'writeToDsh',
  'retryMode', 'retryMaxRetries', 'retryCodes', 'retryInitialDelayMs',
  'retryMaxDelayMs', 'retryJitterRatio',
])

/**
 * 依据单一字段契约为一个 vendor 卡片构建 flat snapshot。
 * 数组字段会被复制，调用方无法修改已持久化的卡片。
 *
 * @param {object} card 一个 vendor 卡片（参见 createVendor）
 * @returns {Record<string, any>} 以 VENDOR_TO_FLAT 为 key 的 flat snapshot
 */
export function vendorSnapshotFrom(card) {
  const v = card || {}
  const out = {}
  for (const [vendorKey, flatKey] of Object.entries(VENDOR_TO_FLAT)) {
    const value = v[vendorKey]
    out[flatKey] = Array.isArray(value) ? [...value] : value
  }
  return out
}

/** 用全新的数组默认值构建一个 vendor 卡片，可选覆盖。 */
export function createVendor(patch = {}) {
  const card = {}
  for (const f of AUTO_FETCH_VENDOR_FIELDS) {
    card[f.key] = Array.isArray(f.defaultValue) ? [...f.defaultValue] : f.defaultValue
  }
  if (patch && typeof patch === 'object') {
    for (const f of AUTO_FETCH_VENDOR_FIELDS) {
      if (!Object.hasOwn(patch, f.key) || patch[f.key] === undefined) continue
      card[f.key] = Array.isArray(patch[f.key]) ? [...patch[f.key]] : patch[f.key]
    }
  }
  return card
}

/** 同源的 Host 路由，代理 OpenAI 兼容的 /v1/models 探测请求。 */
export const MODEL_DISCOVERY_ROUTE = 'dsh-modelbadge/models'

/**
 * 官方 llm-pi-ai 发现机制能够查询其 model 列表的协议。
 * 设置 UI 仅提供这些协议 —— 不支持的协议会导致发现过程静默失败，
 * 让用户得到一个空的候选列表。
 *
 * @type {ReadonlyArray<string>}
 */
export const AUTO_FETCH_PROTOCOLS = Object.freeze([
  'anthropic-messages', 'google-generative-ai', 'openai-completions', 'openai-responses',
])

/**
 * @typedef {{ seq: number, text: string, createdAt: number }} HistoryEntry
 * 全局共享历史列表中的一条已发送输入。
 */

/**
 * 用户可编辑快捷片段的 localStorage key。名称中带版本，
 * 因此不兼容的 schema 会被忽略而非迁移（不涉及旧数据）。
 */
export const QUICK_INPUT_STORAGE_KEY = 'dsh-modelbadge.quickSnippets.schema2'

/**
 * @typedef {{ id: string, text: string }} QuickSnippet
 * 唯一的 `text` 字段既显示在候选菜单中，也是不区分大小写的过滤目标，
 * 还是选中时实际插入的字面内容。
 */

/** `~/.dsh` 下存放唯一 `settings.json` 的子目录。 */
export const SETTINGS_DIR = 'dsh-modelbadge'

/** settings.json 中快捷片段列表的字段名。 */
export const SNIPPETS_FIELD = 'snippets'

/**
 * 统一 settings store 的浏览器相对路由，由 Host 注册到自身的 webServer
 * （ctx.webServer.register），Client 以同源方式请求。刻意不放在 `/api` 下：
 * 该前缀是连接 RPC 通道，其请求需要带认证的 Peer token；浏览器直接 fetch
 * 会返回 401。应用内打开（open-in-app）的 host 路由采用同样的模式。
 * 与 src/client/constants.js 中的镜像保持一致。
 */
export const SETTINGS_ROUTE = 'dsh-modelbadge/settings'

/**
 * settings.json 中每个持久化字段的默认值。自动拉取的 credential/candidates 只存在于
 * vendor 卡片内部；没有 flat 的旧式字段。
 */
export const SETTINGS_DEFAULTS = Object.freeze({
  ...Object.fromEntries([...TOGGLE_FIELDS, ...DISPLAY_CONFIG_FIELDS, ...RANKING_CONFIG_FIELDS].map(f => [f.key, f.defaultValue])),
  [AUTO_FETCH_VENDORS_FIELD]: [],
  [SNIPPETS_FIELD]: [],
})
