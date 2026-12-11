/**
 * 输入状态栏的纯逻辑（用于单测的 ESM 契约载体）。
 * 经典脚本客户端入口内联了一份等价实现。
 */

import { formatModelFromProjection, formatStatusBar } from '../../common/format.js'

/**
 * 从 modelSelection snapshot 项解析出状态栏文本。
 * projection 携带 `reasoningEffort`；显示视图中称之为 `effort`。
 *
 * @param {{ provider: unknown, model: unknown, reasoningEffort?: unknown } | null | undefined} modelProjection
 * @returns {string}
 */
export function resolveStatusBar(modelProjection) {
  const view = formatModelFromProjection(modelProjection)
  if (!view || !view.provider || !view.model) return ''
  return formatStatusBar(view)
}
