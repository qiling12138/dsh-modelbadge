/**
 * provider/model 显示名称的共享格式化辅助函数。
 * 放在 common 叶子模块中，让每个特性都以一致的方式渲染名称。
 * 这些是纯函数，不依赖 DOM 或存储，因此经典脚本客户端入口可以内联等价实现。
 */

/**
 * 格式化 provider 的显示名称。M1 只防护空输入；真正的格式化在 M2
 * 拿到来自 host 的 provider 数据后再加入。
 *
 * @param {unknown} provider - 来自 host 的 provider 名称，可能缺失。
 * @returns {string} 安全的显示名称，缺失时为空字符串。
 */
export function formatProviderName(provider) {
  if (provider === undefined || provider === null || provider === '') return ''
  return String(provider)
}

/** 当某个值在显示时应视为缺失，返回 true。 */
function isEmpty(value) {
  return value === undefined || value === null || value === ''
}

/**
 * 格式化侧边栏会话徽标："provider model"。
 * 没有完整 model 视图的会话不渲染任何内容（空白会话）。
 *
 * @param {{ provider: unknown, model: unknown } | null | undefined} view
 * @returns {string}
 */
export function formatSessionBadge(view) {
  if (!view) return ''
  const provider = formatProviderName(view.provider)
  const model = view.model === undefined || view.model === null || view.model === '' ? '' : String(view.model)
  if (isEmpty(provider) || isEmpty(model)) return ''
  return `${provider} ${model}`
}

/**
 * 格式化输入状态栏："provider · model · effort"。
 * effort 缺失时完全省略，不留下尾部分隔符。
 *
 * @param {{ provider: unknown, model: unknown, effort?: unknown } | null | undefined} view
 * @returns {string}
 */
export function formatStatusBar(view) {
  if (!view) return ''
  const provider = formatProviderName(view.provider)
  const model = view.model === undefined || view.model === null || view.model === '' ? '' : String(view.model)
  if (isEmpty(provider) || isEmpty(model)) return ''
  const effort = isEmpty(view.effort) ? '' : String(view.effort)
  return effort ? `${provider} · ${model} · ${effort}` : `${provider} · ${model}`
}

/**
 * 转义字面量子串中的每个正则元字符，使其可安全地用于构建 RegExp。
 * `from` 始终是字面量子串，绝不是模式。
 */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 对一个字符串应用 aliasRules：不区分大小写、字面量、全局子串替换，
 * 按数组顺序进行。空的 `from` 规则会被跳过（替换空字符串会在每个字符间
 * 插入别名）。`to` 按原样写回，保留其配置的大小写。
 *
 * @param {unknown} original - 要应用别名的字符串；非字符串会被转成字符串。
 * @param {Array<{from: string, to: string}>} rules
 * @returns {string}
 */
export function applyAliasRules(original, rules) {
  let value = isEmpty(original) ? '' : String(original)
  if (!Array.isArray(rules)) return value
  for (const rule of rules) {
    if (!rule || typeof rule.from !== 'string' || rule.from === '') continue
    const to = typeof rule.to === 'string' ? rule.to : String(rule.to == null ? '' : rule.to)
    try {
      value = value.replace(new RegExp(escapeRegExp(rule.from), 'gi'), () => to)
    } catch (_) {
      // 防御性处理：病态的 `from` 绝不应破坏渲染。
    }
  }
  return value
}

/**
 * 行徽标与状态栏共用的单一视图级别名入口。
 * provider 和 model 都应用同样的规则（"contains" 匹配也会命中 model 名称）；
 * effort 是枚举值，原样透传。返回新对象，绝不修改输入的 view。
 *
 * @param {{ provider: unknown, model: unknown, effort?: unknown }} view
 * @param {Array<{from: string, to: string}>} rules
 * @returns {{ provider: string, model: string, effort?: string }}
 */
export function applyAliasToView(view, rules) {
  const provider = applyAliasRules(view && view.provider, rules)
  const model = applyAliasRules(view && view.model, rules)
  const effort = view && !isEmpty(view.effort) ? String(view.effort) : undefined
  return effort === undefined ? { provider, model } : { provider, model, effort }
}

/**
 * 用 aliasRules 格式化侧边栏徽标。输出形状与
 * formatSessionBadge 一致（"provider model"），因此默认的空规则集渲染结果
 * 与定制前的徽标完全相同。
 *
 * @param {{ provider: unknown, model: unknown } | null | undefined} view
 * @param {Array<{from: string, to: string}>} rules
 * @returns {string}
 */
export function formatBadgeByRule(view, rules) {
  if (!view) return ''
  const v = applyAliasToView(view, rules)
  if (isEmpty(v.provider) || isEmpty(v.model)) return ''
  return `${v.provider} ${v.model}`
}

/**
 * 用 aliasRules 格式化状态栏。输出形状与 formatStatusBar 一致
 * （"provider · model · effort"），effort 缺失时省略。
 *
 * @param {{ provider: unknown, model: unknown, effort?: unknown } | null | undefined} view
 * @param {Array<{from: string, to: string}>} rules
 * @returns {string}
 */
export function formatStatusBarByRule(view, rules) {
  if (!view) return ''
  const v = applyAliasToView(view, rules)
  if (isEmpty(v.provider) || isEmpty(v.model)) return ''
  return v.effort === undefined ? `${v.provider} · ${v.model}` : `${v.provider} · ${v.model} · ${v.effort}`
}

/**
 * 将 modelSelection snapshot 项规范化为共享的显示视图。
 * 徽标和状态栏都消费它，因此两者的命名不会不一致。
 *
 * @param {{ provider: unknown, model: unknown, reasoningEffort?: unknown } | null | undefined} projection
 * @returns {{ provider: string, model: string, effort?: string } | null}
 */
export function formatModelFromProjection(projection) {
  if (!projection) return null
  const provider = formatProviderName(projection.provider)
  const model = projection.model === undefined || projection.model === null || projection.model === '' ? '' : String(projection.model)
  if (isEmpty(provider) || isEmpty(model)) return { provider, model }
  const effort = isEmpty(projection.reasoningEffort) ? undefined : String(projection.reasoningEffort)
  return effort === undefined ? { provider, model } : { provider, model, effort }
}
