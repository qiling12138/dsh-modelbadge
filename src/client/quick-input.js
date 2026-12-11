// 客户端模块：quickInput。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { SNIPPETS_FIELD } from './constants.js'


    // ---- 快捷片段 ------------------------------------------------------
    // 片段现在存放在统一设置 store 中（经同源设置路由写入的 settings.json），而非 localStorage。
    // store 的 `snippets` 字段是 { id, text } 的扁平数组。我们保留一个带缓存、引用稳定的
    // 快照，使 useSyncExternalStore 永不陷入循环，并在 store 通知时（涵盖 bootstrap
    // 数据补充与跨标签页写入）重新派生它。
    // 无 store 场景下使用稳定的空快照（若 getSnapshot 每次渲染都返回新的 []，
    // useSyncExternalStore 会陷入循环）。
    const EMPTY_SNIPPETS = []

    function createQuickSnippetStore(settingsStore) {
      const listeners = new Set()
      const readEntries = () => {
        const snap = settingsStore && typeof settingsStore.getSnapshot === 'function'
          ? settingsStore.getSnapshot() : null
        const rows = snap && Array.isArray(snap[SNIPPETS_FIELD]) ? snap[SNIPPETS_FIELD] : []
        return rows.filter(e => e && typeof e.text === 'string')
      }
      let entries = readEntries()
      let nextId = entries.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0) + 1
      let snapshot = entries.slice()
      const commit = (next) => {
        entries = next
        snapshot = entries.slice()
        try { settingsStore.set({ [SNIPPETS_FIELD]: entries.slice() }) } catch (_) { /* 尽力而为 */ }
        for (const fn of Array.from(listeners)) {
          try { fn() } catch (_) { /* 绝不让监听器破坏变更 */ }
        }
      }
      // 跟随 store 变化（bootstrap 数据补充 / 外部编辑）：重新派生本地缓存、
      // 重指向快照，然后通知我们自己的订阅者。
      const off = settingsStore && typeof settingsStore.subscribe === 'function'
        ? settingsStore.subscribe(() => {
            entries = readEntries()
            snapshot = entries.slice()
            nextId = entries.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0) + 1
            for (const fn of Array.from(listeners)) {
              try { fn() } catch (_) { /* 保证监听器安全 */ }
            }
          })
        : null
      const list = () => entries.slice()
      return {
        list,
        subscribe(fn) {
          if (typeof fn !== 'function') return () => {}
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        getSnapshot() { return snapshot },
        add(text) {
          const snippet = { id: String(nextId++), text: String(text) }
          commit([...entries, snippet])
          return snippet
        },
        update(id, patch) {
          const next = entries.map(e => {
            if (e.id !== id) return e
            return patch && typeof patch.text === 'string' ? { ...e, text: patch.text } : e
          })
          if (next !== entries) commit(next)
        },
        remove(id) { commit(entries.filter(e => e.id !== id)) },
        filter(query) {
          const q = String(query || '').toLowerCase()
          if (q === '') return list()
          return entries.filter(e => e.text.toLowerCase().includes(q))
        },
        dispose() { if (typeof off === 'function') off() },
      }
    }

    /**
     * 构建官方 InputTriggerSource。`name: 'snippet'` 是一个独立的分组标签
     * （避开内置 command/skill 来源；重名会抛错）。`/` 与 `/k` 都展示所有片段：
     * `/k` 的别名前缀在此被吞掉，因此搜索 "k" 的内置项找不到任何内容，
     * 菜单自然聚焦于我们的片段。每个回调都安全降级。
     */
    function makeQuickInputSource(store, t) {
      const candidates = async (_session, req) => {
        try {
          const query = req && typeof req.query === 'string' ? req.query : ''
          const q = query.toLowerCase()
          const rows = q === '' || q === 'k' ? store.list() : store.filter(query)
          return rows.map(s => {
            // 菜单中单行显示；onPick 仍返回原始文本。
            const line = String(s.text).replace(/[\r\n]+/g, ' ')
            return { name: line, label: line, description: '', value: s.id }
          })
        } catch (_) {
          return []
        }
      }
      const onPick = (selection) => {
        try {
          const value = selection && selection.candidate && selection.candidate.value
          const found = store.list().find(s => s.id === value)
          return { text: found ? found.text : '' }
        } catch (_) {
          return { text: '' }
        }
      }
      return { trigger: '/', name: 'snippet', order: 30, candidates, onPick }
    }


export { EMPTY_SNIPPETS, createQuickSnippetStore, makeQuickInputSource }
