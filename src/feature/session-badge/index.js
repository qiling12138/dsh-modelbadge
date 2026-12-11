/**
 * 会话徽标的纯逻辑（用于单测的 ESM 契约载体）。
 * 经典脚本客户端入口内联了一份等价实现；本模块的存在是为了用 node:test
 * 锁定行为。不涉及 DOM/slot 访问。
 */

import { formatSessionBadge } from '../../common/format.js'

/** @type {Map<string, import('../../common/types.js').SessionBadge>} */
const badges = new Map()

/** 清除所有徽标；单测和 host 拆卸时使用。 */
export function resetBadges() {
  badges.clear()
}

/**
 * 记录（或更新）某个会话最近使用的 model。
 * 空的 model 视图会被忽略，因此空白会话绝不会产生徽标。
 *
 * @param {string} sessionId
 * @param {{ provider: unknown, model: unknown } | null | undefined} modelView
 */
export function recordBadge(sessionId, modelView) {
  if (!sessionId || !modelView) return
  const provider = modelView.provider == null || modelView.provider === '' ? '' : String(modelView.provider)
  const model = modelView.model == null || modelView.model === '' ? '' : String(modelView.model)
  if (!provider || !model) return
  badges.set(sessionId, { sessionId, provider, model, lastUsedAt: Date.now() })
}

/**
 * 读取某个会话的徽标。
 *
 * @param {string} sessionId
 * @returns {import('../../common/types.js').SessionBadge | null}
 */
export function readBadge(sessionId) {
  if (!sessionId) return null
  return badges.get(sessionId) || null
}

/**
 * 通过共享格式化器渲染某个会话的徽标文本。
 *
 * @param {import('../../common/types.js').SessionBadge | null} badge
 * @returns {string}
 */
export function formatBadgeText(badge) {
  if (!badge) return ''
  return formatSessionBadge(badge)
}
