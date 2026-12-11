/**
 * 快捷片段的纯逻辑（用于单测的 ESM 契约载体）。
 * 经典脚本客户端入口内联了一份等价实现。
 * localStorage 访问被注入，以便测试并能安全降级。
 * 片段存放在 localStorage 而非 Host Config：用户会频繁编辑它们，
 * 而 volatile 的配置数组并不适合（技术选型决策 11）。
 * 片段只有一个 `text` 字段：它既是菜单标签、搜索目标，
 * 也是选中时插入的字面内容（没有单独的显示名称）。
 */

const SCHEMA_VERSION = 2

/** 安全的存储门面：存储抛错或不存在时回退为仅内存存储。 */
function safeStorage(storage) {
  const memory = new Map()
  const canUse = storage && typeof storage.getItem === 'function'
  return {
    getItem(key) {
      if (canUse) {
        try { return storage.getItem(key) } catch (_) { /* 继续往下走 */ }
      }
      return memory.has(key) ? memory.get(key) : null
    },
    setItem(key, value) {
      memory.set(key, String(value))
      if (canUse) {
        try { storage.setItem(key, String(value)) } catch (_) { /* 仅内存 */ }
      }
    },
  }
}

/** 加载并校验已持久化的条目；坏数据降级为空列表。 */
function loadEntries(store, key) {
  try {
    const raw = store.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.entries)) return []
    return parsed.entries.filter(e => e && typeof e.text === 'string')
  } catch (_) {
    return []
  }
}

/**
 * 在给定存储/key 之上创建一个片段 store。
 *
 * @param {{ getItem: Function, setItem: Function } | null | undefined} storage
 * @param {string} key
 */
export function createSnippetStore(storage, key = 'dsh-modelbadge.quickSnippets.schema2') {
  const store = safeStorage(storage)
  let entries = loadEntries(store, key)
  let nextId = entries.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0) + 1

  const persist = () => {
    try {
      store.setItem(key, JSON.stringify({ schemaVersion: SCHEMA_VERSION, entries }))
    } catch (_) {
      // 持久化是尽力而为；片段在内存中仍可工作。
    }
  }

  const list = () => entries.slice()

  return {
    list,
    add(text) {
      const snippet = { id: String(nextId++), text: String(text) }
      entries.push(snippet)
      persist()
      return snippet
    },
    update(id, patch) {
      const target = entries.find(e => e.id === id)
      if (!target) return
      if (patch && typeof patch.text === 'string') target.text = patch.text
      persist()
    },
    remove(id) {
      entries = entries.filter(e => e.id !== id)
      persist()
    },
    filter(query) {
      const q = String(query || '').toLowerCase()
      if (q === '') return list()
      return entries.filter(e => e.text.toLowerCase().includes(q))
    },
  }
}
