/**
 * 特性：settings（设置卡片和功能开关）
 * 注册一个专用的设置分区及其导航图标。
 *
 * 冷启动红线：每次注册都包裹在 try/catch 中。激活时若出现未处理的拒绝，
 * 会传到 app-boot 的致命错误处理并杀掉整个 DSH 进程
 * （app-boot/src/index.ts proc.exit(1)）。
 */

/** 分区 id 由分区与其图标共享；DSH 会忽略不匹配的图标 id。 */
export const SECTION_ID = 'model-badge'

/** 标签解析所经由的 locale 命名空间。 */
export const LOCALE_NS = 'modelBadge'

/** M1 的最小占位；真正的 UI 在后续里程碑填充。 */
function SectionComponent() {
  return null
}

function IconComponent() {
  return null
}

/**
 * 注册设置分区及其图标，返回一个 disposer。
 *
 * 注册是同步的 —— 必须与 apply() 在同一 tick 内完成，这是所有正常工作的
 * 分区采用的形态（core settings-plugins、dsh-windows-mcp）。
 * 该分区不声明子项：'settings.section.icon' 本身就是一个独立的根 slot，
 * 把它声明为子项会导致导航条目没有图标。
 *
 * @param {object} ctx - Client 模块上下文（effect + slots）。
 * @param {object} config - 来自 Host 投影的同步 config refs。
 * @param {{ t?: Function }} [deps] - 可选的翻译辅助函数。
 * @returns {Function} 同时注销两个 slot 的 disposer。
 */
export function registerSettingsSection(ctx, config, deps) {
  const offs = []
  const label = () => (typeof deps?.t === 'function' ? deps.t('settings.section.title') : SECTION_ID)

  const register = (slotName, desc, component) => {
    try {
      const off = ctx.slots.inject(slotName, () => ctx.slots.register(desc, component))
      if (typeof off === 'function') offs.push(off)
    } catch (error) {
      console.error(`[dsh-modelbadge] ${slotName} registration failed:`, error)
    }
  }

  register(
    'settings.section',
    { name: 'settings.section', id: SECTION_ID, order: 10, label, locale: LOCALE_NS, inject: () => ({}) },
    SectionComponent,
  )
  register(
    'settings.section.icon',
    { name: 'settings.section.icon', id: SECTION_ID, label, locale: LOCALE_NS, inject: () => ({}) },
    IconComponent,
  )

  const dispose = () => {
    for (const off of offs) {
      try { off() } catch (_) { /* 已注销 */ }
    }
  }

  try {
    ctx.effect(() => dispose)
  } catch (_) {
    // ctx.effect 失败绝不能冒泡到进程层。
  }

  return dispose
}
