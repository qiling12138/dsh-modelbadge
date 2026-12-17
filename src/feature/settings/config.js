/**
 * 特性：settings（设置卡片和功能开关）
 * 四个功能开关的 Host Config schema。
 *
 * 四个字段必须保持为顶层且 volatile：
 * - config-projection.ts 只把顶层的 volatile 字段投影到浏览器，
 *   这正是切换开关无需重启 DSH 即可生效的原因。嵌套会破坏这一点。
 * - app-boot 的 isNativeConfigSchema() 要求一个真实的 schemastery schema
 *   （Symbol.for('schemastery') === true）；手工拼装的仿制品会在激活时
 *   通不过 config 校验，并可能在加载时让 DSH 崩溃。
 */

import z from '@deepseek-ai/schemastery'

import { TOGGLE_FIELDS, DISPLAY_CONFIG_FIELDS, RANKING_CONFIG_FIELDS } from '../../common/types.js'

/**
 * 从 TOGGLE_FIELDS 构建 Config schema，使字段名不会不一致。
 * 返回的对象是适合 Host Loader 使用的原生 schemastery schema。
 *
 * @param {{ object: Function, boolean: Function, string: Function, number: Function }} [lib] - schema 库；默认为 schemastery。
 * @returns {import('@deepseek-ai/schemastery').default} Config schema。
 */
export function createConfig(lib = z) {
  const shape = {}
  for (const field of TOGGLE_FIELDS) {
    shape[field.key] = lib.boolean().default(field.defaultValue).volatile()
  }
  // 显示字段（aliasRules 加两个别名开关）同样保持顶层 volatile，
  // 这样它们会投影到浏览器并在重启后保留。string 还是 boolean
  // 由默认值的类型决定。
  for (const field of DISPLAY_CONFIG_FIELDS) {
    const schema = typeof field.defaultValue === 'boolean' ? lib.boolean() : lib.string()
    shape[field.key] = schema.default(field.defaultValue).volatile()
  }
  // 排序窗口是数字型配置，同样顶层 volatile 以投影到浏览器。
  for (const field of RANKING_CONFIG_FIELDS) {
    shape[field.key] = lib.number().default(field.defaultValue).volatile()
  }
  return lib.object(shape)
}

/** 导出给 Host 半边使用的 Config schema（src/host/index.js）。 */
export const Config = createConfig()

/**
 * 设置分区 UI 的开关行，由 TOGGLE_FIELDS 派生。
 * `icon` 是稳定的图标名，由 Client host 解析为 lucide 组件；
 * 只存名字可让本模块不硬依赖 React/lucide。
 *
 * @type {ReadonlyArray<{ key: string, labelKey: string, descriptionKey: string, icon: string }>}
 */
export const TOGGLE_DEFINITIONS = Object.freeze(
  TOGGLE_FIELDS.map(field => ({
    key: field.key,
    labelKey: field.labelKey,
    descriptionKey: field.descriptionKey,
    icon: field.key,
  })),
)
