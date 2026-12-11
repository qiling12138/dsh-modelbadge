// 客户端模块：display。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { readToggle } from './gates.js'
import { useStore } from './runtime.js'


    function toDisplayString(value) {
      return value == null || value === '' ? '' : String(value)
    }

    /** `${provider} ${model}`，任一侧为空时返回 ''（空会话）。 */
    function formatSessionBadge(value) {
      if (!value) return ''
      const provider = toDisplayString(value.provider)
      const model = toDisplayString(value.model)
      if (!provider || !model) return ''
      return provider + ' ' + model
    }

    /**
     * 状态栏使用 `${provider} · ${model} · ${effort}`。effort 缺失时
     * 完全省略，因此不会留下尾部分隔符。
     */
    function formatStatusBar(value) {
      if (!value) return ''
      const provider = toDisplayString(value.provider)
      const model = toDisplayString(value.model)
      if (!provider || !model) return ''
      const effort = toDisplayString(value.effort)
      return effort ? provider + ' · ' + model + ' · ' + effort : provider + ' · ' + model
    }

    /** 将 modelSelection 快照条目规范化为统一的展示视图。 */
    function modelFromProjection(selection) {
      if (!selection) return null
      const provider = toDisplayString(selection.provider)
      const model = toDisplayString(selection.model)
      if (!provider || !model) return null
      const effort = toDisplayString(selection.reasoningEffort)
      return { provider, model, effort }
    }

    // ---- 展示配置（镜像 src/common/format.js） ----------------------
    // 契约镜像：键名等于 src/common/types.js 的 DISPLAY_CONFIG_FIELDS，
    // 由 tests/client-entry.test.mjs 锁定。经典脚本无法 ESM import。
    const ALIAS_RULES_KEY = 'aliasRules'
    const BADGE_ALIAS_KEY = 'badgeAliasEnabled'
    const STATUS_BAR_ALIAS_KEY = 'statusBarAliasEnabled'

    function escapeRegExp(text) {
      return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    /** 按数组顺序进行不区分大小写的字面量子串替换。 */
    function applyAliasRules(original, rules) {
      let value = toDisplayString(original)
      if (!Array.isArray(rules)) return value
      for (const rule of rules) {
        if (!rule || typeof rule.from !== 'string' || rule.from === '') continue
        const to = typeof rule.to === 'string' ? rule.to : toDisplayString(rule.to)
        try {
          value = value.replace(new RegExp(escapeRegExp(rule.from), 'gi'), () => to)
        } catch (_) { /* from 值异常：保留当前值 */ }
      }
      return value
    }

    /** badge 与状态栏共用的唯一视图级别名入口。 */
    function applyAliasToView(view, rules) {
      const provider = applyAliasRules(view && view.provider, rules)
      const model = applyAliasRules(view && view.model, rules)
      const effort = toDisplayString(view && view.effort)
      return effort ? { provider, model, effort } : { provider, model }
    }

    /** 应用别名后的 "provider model"；结构匹配 formatSessionBadge。 */
    function formatBadgeByRule(view, rules) {
      if (!view) return ''
      const v = applyAliasToView(view, rules)
      if (!v.provider || !v.model) return ''
      return v.provider + ' ' + v.model
    }

    /** 应用别名后的 "provider · model · effort"。 */
    function formatStatusBarByRule(view, rules) {
      if (!view) return ''
      const v = applyAliasToView(view, rules)
      if (!v.provider || !v.model) return ''
      return v.effort
        ? v.provider + ' · ' + v.model + ' · ' + v.effort
        : v.provider + ' · ' + v.model
    }

    // 从 config ref 读取 aliasRules，用安全的回退做 JSON.parse。
    function readAliasRules(config) {
      const ref = config && config[ALIAS_RULES_KEY]
      try {
        const raw = ref && ref.get && ref.get()
        if (typeof raw !== 'string') return []
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : []
      } catch (_) {
        return []
      }
    }

    // 订阅某个 config ref，以稳定的原始字符串作为快照。
    // 原始字符串在多次渲染间具有引用稳定性，而新解析出的数组则不然——
    // 每次渲染返回新对象会让 React 陷入循环。
    function useConfigString(config, key) {
      const ref = config && config[key]
      const subscribe = (fn) => {
        try { return ref && ref.subscribe ? ref.subscribe(fn) : () => {} } catch (_) { return () => {} }
      }
      const getSnapshot = () => {
        try { return ref && ref.get ? ref.get() : '' } catch (_) { return '' }
      }
      return useStore ? useStore(subscribe, getSnapshot) : getSnapshot()
    }

    // 订阅布尔型 config ref，语义与 readToggle 相同的“布尔值或 true”，
    // 这样缺失/畸形的 ref 仍保持特性处于启用状态。
    function useConfigToggle(config, key) {
      const ref = config && config[key]
      const subscribe = (fn) => {
        try { return ref && ref.subscribe ? ref.subscribe(fn) : () => {} } catch (_) { return () => {} }
      }
      const getSnapshot = () => readToggle(ref)
      return useStore ? useStore(subscribe, getSnapshot) : getSnapshot()
    }

    // 读取精确 key 的布尔 ref（而非 toggleRef 的关键字匹配——别名开关的 key
    // 含有 'badge'/'statusBar' 子串，会与之冲突）。
    function readExactToggle(config, key) {
      const ref = config && config[key]
      return readToggle(ref)
    }

    // 展示字段（aliasRules + 两个别名开关）由设置面板经 configForms 写入，
    // 而非经由投影 config 写入。平台只投影顶层布尔型 volatile 字段，
    // 因此字符串类型的 aliasRules 永远到不了浏览器 config ref。badge 与状态栏
    // 都必须读取面板写入的同一份表单。注入的表单通过 slot props 传入；
    // config ref 仅作后备（测试 / 无表单场景）。
    function displayFormFrom(props) {
      const form = props && props.badgeSettings
      return form && typeof form.getSnapshot === 'function' && typeof form.subscribe === 'function'
        ? form
        : null
    }

    // 旧式 configForms 表单（{ value: {...} }）与新版 settings store（扁平 {...}）
    // 都可能位于 badgeSettings 之后；统一规范化为扁平字段对象，
    // 使展示读取逻辑对两者都适用。
    function formValues(form) {
      const snapshot = form && typeof form.getSnapshot === 'function' ? form.getSnapshot() : null
      const value = snapshot && snapshot.value
      return value && typeof value === 'object' ? value : (snapshot && typeof snapshot === 'object' ? snapshot : {})
    }

    function useDisplayString(props, config, key) {
      const form = displayFormFrom(props)
      if (!form) return useConfigString(config, key)
      const subscribe = (fn) => {
        try { return form.subscribe(fn) } catch (_) { return () => {} }
      }
      const getSnapshot = () => {
        try {
          const value = formValues(form)
          return typeof value[key] === 'string' ? value[key] : ''
        } catch (_) { return '' }
      }
      return useStore ? useStore(subscribe, getSnapshot) : getSnapshot()
    }

    function useDisplayToggle(props, config, key) {
      const form = displayFormFrom(props)
      if (!form) return useConfigToggle(config, key)
      const subscribe = (fn) => {
        try { return form.subscribe(fn) } catch (_) { return () => {} }
      }
      const getSnapshot = () => {
        try {
          const value = formValues(form)
          const v = value[key]
          return typeof v === 'boolean' ? v : true
        } catch (_) { return true }
      }
      return useStore ? useStore(subscribe, getSnapshot) : getSnapshot()
    }


export { ALIAS_RULES_KEY, BADGE_ALIAS_KEY, STATUS_BAR_ALIAS_KEY, applyAliasRules, applyAliasToView, displayFormFrom, escapeRegExp, formValues, formatBadgeByRule, formatSessionBadge, formatStatusBar, formatStatusBarByRule, modelFromProjection, readAliasRules, readExactToggle, toDisplayString, useConfigString, useConfigToggle, useDisplayString, useDisplayToggle }
