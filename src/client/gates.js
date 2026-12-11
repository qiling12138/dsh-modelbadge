// 客户端模块：gates。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { diag } from './runtime.js'


    /** 以与 createGate 相同的“布尔值或 true”语义读取开关 ref。 */
    function readToggle(ref) {
      try {
        const value = ref && ref.get && ref.get()
        return typeof value === 'boolean' ? value : true
      } catch (_) {
        return true
      }
    }

    /**
     * 开关打开时注册特性，关闭时销毁，并通过 subscribe() 跟随实时翻转。
     * enable() 返回注册的销毁函数。
     */
    function featureSwitch(ref, enable) {
      let current = null
      let off = null
      const evaluate = () => {
        const on = readToggle(ref)
        if (on && !current) {
          try {
            const disposer = enable()
            current = typeof disposer === 'function' ? disposer : null
          } catch (error) {
            diag.error = String(error)
            current = null
          }
        } else if (!on && current) {
          try { current() } catch (_) { /* 已销毁 */ }
          current = null
        }
      }
      evaluate()
      try { off = ref && ref.subscribe && ref.subscribe(evaluate) } catch (_) { /* 静态门控 */ }
      return () => {
        try { if (off) off() } catch (_) { /* 已销毁 */ }
        if (current) { try { current() } catch (_) { /* 已销毁 */ }; current = null }
      }
    }

    /** 注入一个 slot 占位项，并返回注入句柄的销毁函数。 */
    function registerSlot(ctx, slotName, desc, component) {
      const off = ctx.slots.inject(slotName, () => ctx.slots.register(desc, component))
      return () => { if (typeof off === 'function') off() }
    }

    /**
     * 按关键字在运行时实际提供的 config key 中解析特性的开关 ref。
     * 四个字段名仅在 src/common/types.js 的 TOGGLE_FIELDS 中定义；
     * 本入口从不重复声明它们。
     */
    function toggleRef(config, keyword) {
      const key = Object.keys(config || {}).find(k => k.toLowerCase().includes(keyword))
      return key ? config[key] : null
    }

    /**
     * 由统一设置 store 支撑的开关 ref。key 仍从 config 对象派生（绝不硬编码），
     * 满足单一来源约束，但值与订阅来自 settings.json。
     */
    function storeToggleRef(settingsStore, config, keyword) {
      const key = Object.keys(config || {}).find(k => k.toLowerCase().includes(keyword)) || keyword
      const snap = () => settingsStore && typeof settingsStore.getSnapshot === 'function'
        ? settingsStore.getSnapshot() : null
      return {
        get() {
          const v = snap() && snap()[key]
          return typeof v === 'boolean' ? v : true
        },
        subscribe(fn) {
          return settingsStore && typeof settingsStore.subscribe === 'function'
            ? settingsStore.subscribe(fn)
            : () => {}
        },
      }
    }

    /**
     * 统一设置 store 上的实时门控；订阅使值保持最新，开关翻转即时生效
     * （settings.json 为唯一事实来源）。开关 key 来自 config 对象本身，
     * 因此本入口绝不重复定义四个字段名（单一来源：
     * src/common/types.js TOGGLE_FIELDS）。
     */
    function createGate(settingsStore, keys) {
      const state = {}
      const read = (key, snap) => {
        const v = snap && snap[key]
        return typeof v === 'boolean' ? v : true
      }
      const snap0 = settingsStore && typeof settingsStore.getSnapshot === 'function'
        ? settingsStore.getSnapshot() : null
      for (const key of keys || []) state[key] = read(key, snap0)
      const refresh = () => {
        const snap = settingsStore && typeof settingsStore.getSnapshot === 'function'
          ? settingsStore.getSnapshot() : null
        for (const key of keys || []) state[key] = read(key, snap)
      }
      const off = settingsStore && typeof settingsStore.subscribe === 'function'
        ? settingsStore.subscribe(refresh) : null
      return {
        isEnabled: (key) => state[key] === true,
        snapshot: () => ({ ...state }),
        dispose: () => { if (typeof off === 'function') off() },
      }
    }

    /** 安全解析 aliasRules 配置字符串；格式错误 → []。 */
    function readRulesJson(json) {
      try {
        const parsed = JSON.parse(json)
        return Array.isArray(parsed) ? parsed.filter(r => r && typeof r === 'object') : []
      } catch (_) {
        return []
      }
    }

    /** 调用 writer，失败时返回解析为失败的 promise——绝不抛错。 */
    function callWriter(writer, ...args) {
      try {
        const result = writer(...args)
        return Promise.resolve(result)
      } catch (_) {
        return Promise.resolve(false)
      }
    }


export { callWriter, createGate, featureSwitch, readRulesJson, readToggle, registerSlot, storeToggleRef, toggleRef }
