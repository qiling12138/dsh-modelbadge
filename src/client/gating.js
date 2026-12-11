/**
 * 四个开关的特性门控，供 M2/M3 特性使用。
 *
 * 值从已同步的 config ref（顶层 volatile 投影）读取，绝不从 localStorage 或 DOM 读取。
 * 每个 ref 的 subscribe() 都会重新调用 get()，因此门控无需重启即可反映开关的实时变化。
 */

import { TOGGLE_FIELDS } from '../common/types.js'

/**
 * 基于四个 config ref 构建实时门控。
 *
 * @param {Record<string, { get: Function, subscribe: Function }>} config - 已同步的 config ref。
 * @returns {{ isEnabled: (key: string) => boolean, snapshot: () => object, dispose: () => void }}
 */
export function createGate(config) {
  const state = {}
  const unsubscribers = []

  for (const field of TOGGLE_FIELDS) {
    const ref = config?.[field.key]
    const read = () => {
      try {
        const value = ref?.get?.()
        return typeof value === 'boolean' ? value : field.defaultValue
      } catch (_) {
        return field.defaultValue
      }
    }
    state[field.key] = read()
    try {
      const off = ref?.subscribe?.(() => {
        try { state[field.key] = read() } catch (_) { /* 保留上次的值 */ }
      })
      if (typeof off === 'function') unsubscribers.push(off)
    } catch (_) {
      // 订阅失败则降级为静态门控值。
    }
  }

  return {
    isEnabled(key) {
      return state[key] === true
    },
    snapshot() {
      return { ...state }
    },
    dispose() {
      for (const off of unsubscribers) {
        try { off() } catch (_) { /* 已销毁 */ }
      }
      unsubscribers.length = 0
    },
  }
}
