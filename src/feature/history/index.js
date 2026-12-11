/**
 * 全局输入历史的纯逻辑（用于单测的 ESM 契约载体）。
 * 经典脚本客户端入口内联了一份等价实现。
 * localStorage 访问被注入，以便测试并能安全降级。
 */

const SCHEMA_VERSION = 1

/** 安全的存储门面：存储抛错时回退为仅内存存储。 */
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
 * 在给定存储/key 之上创建一个历史控制器。
 *
 * @param {{ getItem: Function, setItem: Function } | null | undefined} storage
 * @param {string} key
 */
export function createHistory(storage, key = 'dsh-modelbadge.history') {
  const store = safeStorage(storage)
  let entries = loadEntries(store, key)
  // cursor 是指向 entries 的索引；-1 表示"当前没有条目"。
  let cursor = entries.length - 1

  const persist = () => {
    try {
      store.setItem(key, JSON.stringify({ schemaVersion: SCHEMA_VERSION, entries }))
    } catch (_) {
      // 持久化是尽力而为；历史在内存中仍可工作。
    }
  }

  const list = () => entries.slice()
  const at = (index) => (index >= 0 && index < entries.length ? entries[index].text : undefined)

  return {
    append(text) {
      if (typeof text !== 'string' || text === '') return
      const maxSeq = entries.reduce((m, e) => Math.max(m, Number(e.seq) || 0), 0)
      entries.push({ seq: maxSeq + 1, text, createdAt: Date.now() })
      cursor = entries.length - 1
      persist()
    },
    list,
    at,
    cursor() {
      return cursor
    },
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
    reset() {
      cursor = entries.length - 1
    },
  }
}
