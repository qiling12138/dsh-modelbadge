// 客户端模块：history。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。


    // ---- 全局输入历史 ------------------------------------------------
    // 原生 composer 的 recallHistory 是会话级的（draft-editor.ts:104-114），
    // 因此跨会话列表必须在此自行维护。键盘拦截借助官方固定输入通道；
    // 草稿状态来自 composer.dock 的标准 props，绝不读取 DOM。
    const HISTORY_KEY = 'dsh-modelbadge.history'
    const HISTORY_SCHEMA = 1

    function createHistory(storage) {
      const memory = new Map()
      const canUse = storage && typeof storage.getItem === 'function'
      const read = (key) => {
        if (canUse) {
          try {
            const value = storage.getItem(key)
            if (value != null) return value
          } catch (_) { /* 回退到内存 */ }
        }
        return memory.has(key) ? memory.get(key) : null
      }
      const write = (key, value) => {
        memory.set(key, String(value))
        if (canUse) { try { storage.setItem(key, String(value)) } catch (_) { /* 仅内存 */ } }
      }
      let entries = []
      try {
        const raw = read(HISTORY_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed && parsed.schemaVersion === HISTORY_SCHEMA && Array.isArray(parsed.entries)) {
            entries = parsed.entries.filter(e => e && typeof e.text === 'string')
          }
        }
      } catch (_) { entries = [] }
      let cursor = entries.length - 1
      const persist = () => {
        try { write(HISTORY_KEY, JSON.stringify({ schemaVersion: HISTORY_SCHEMA, entries })) } catch (_) { /* 尽力而为 */ }
      }
      const at = (i) => (i >= 0 && i < entries.length ? entries[i].text : undefined)
      return {
        append(text) {
          if (typeof text !== 'string' || text === '') return
          let maxSeq = 0
          for (const e of entries) maxSeq = Math.max(maxSeq, Number(e.seq) || 0)
          entries.push({ seq: maxSeq + 1, text, createdAt: Date.now() })
          cursor = entries.length - 1
          persist()
        },
        list() { return entries.slice() },
        at,
        cursor() { return cursor },
        back() {
          if (!entries.length) return undefined
          cursor = (cursor - 1 + entries.length) % entries.length
          return at(cursor)
        },
        forward() {
          if (!entries.length) return undefined
          cursor = (cursor + 1) % entries.length
          return at(cursor)
        },
        reset() { cursor = entries.length - 1 },
      }
    }

    /**
     * 固定输入观察者与不可见的 composer.dock 组件之间的桥梁。
     * 组件通过 observeDraft() 提供 draft/actions；键盘处理器读取它们，
     * 全程不访问 DOM。
     */
    function createHistoryController() {
      let storage = null
      try { storage = globalThis.localStorage || null } catch (_) { storage = null }
      const history = createHistory(storage)
      let draft = ''
      let actions = null
      let browsing = false
      let suppress = false

      function observeDraft(text, nextActions) {
        if (nextActions !== undefined) actions = nextActions
        const value = typeof text === 'string' ? text : ''
        if (suppress) {
          // 我们自己的回填刚刚落地：记录它，不要当成一次发送。
          suppress = false
          draft = value
          return
        }
        if (draft !== '' && value === '') {
          // 非空草稿变为空即为一条已发送消息。
          history.append(draft)
          history.reset()
          browsing = false
        } else if (value !== draft) {
          // 手动输入总是退出历史浏览模式。
          browsing = false
        }
        draft = value
      }

      function handleKey(input) {
        if (!input || input.type !== 'keydown') return
        const gesture = input.gesture
        if (!gesture || (gesture.code !== 'ArrowUp' && gesture.code !== 'ArrowDown')) return
        if (gesture.repeat || gesture.composing || gesture.control || gesture.alt || gesture.shift || gesture.meta) return
        const context = input.context
        if (context && (context.modal !== null || context.region === 'terminal' || context.target === null)) return
        // 只拦截空草稿，或处于活跃浏览会话中的情况。
        if (draft !== '' && !browsing) return
        if (!actions || typeof actions.setDraft !== 'function') return
        const text = gesture.code === 'ArrowUp' ? history.back() : history.forward()
        if (typeof text !== 'string') return
        browsing = true
        suppress = true
        if (typeof input.consume === 'function') input.consume()
        try { actions.setDraft(text) } catch (_) { suppress = false }
      }

      return { history, observeDraft, handleKey }
    }

    /** 同步标准输入 props 的不可见 composer.dock 组件。 */
    function makeHistoryBridgeComponent(ctrl) {
      return function HistoryBridge(props) {
        try {
          const useInput = props && props.useInput
          if (typeof useInput === 'function') {
            const state = useInput(s => s) || {}
            ctrl.observeDraft(state.draft || '', props && props.inputActions)
          }
        } catch (_) { /* 可选 props / 瞬态 */ }
        return null
      }
    }


export { HISTORY_KEY, HISTORY_SCHEMA, createHistory, createHistoryController, makeHistoryBridgeComponent }
