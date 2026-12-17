// 客户端模块：registry。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { createMenuAutoTrigger } from './auto-fetch.js'
import { LOCALE_NS, RANKING_HOURS_KEY, SECTION_ID } from './constants.js'
import { ALIAS_RULES_KEY, BADGE_ALIAS_KEY, STATUS_BAR_ALIAS_KEY } from './display.js'
import { diag } from './runtime.js'
import { IconComponent, SectionComponent } from './settings-ui.js'


    /**
     * 注册设置分区及其图标，并把两者的销毁函数保留在模块上下文上。
     * 注册本身是同步的：它必须与 apply() 在同一 tick 内完成，
     * 所有能正常工作的分区（核心的
     * @deepseek-ai/dsh-client-ui-settings-plugins、dsh-windows-mcp）都是这么做的。
     *
     * 该分区不声明任何子项：'settings.section.icon' 是同级根 slot，
     * 若把它声明为本分区的子项，导航条目就没有可解析的图标承载面。
     */
    function registerSettingsSection(ctx, t, form, snippetStore, featureToggleKeys, autoFetch) {
      const offs = []
      const register = (slotName, desc, component) => {
        try {
          const off = ctx.slots.inject(slotName, () => ctx.slots.register(desc, component))
          if (typeof off === 'function') offs.push(off)
          diag[slotName === 'settings.section' ? 'section' : 'icon'] = true
        } catch (error) {
          diag.error = String(error)
          // 静默失败会让缺失的分区在运行时无从诊断。
          console.error(`[dsh-modelbadge] ${slotName} registration failed:`, error)
        }
      }

      // `form` 在 apply() 中解析一次，并与 badge/状态栏共享，
      // 使面板写入与展示读取使用同一个表单实例。
      // 缺失时 → 分区仅以只读方式渲染。

      const sectionInject = () => {
        const base = {
          // 覆盖渲染器标准的 `t` 席位：它按分区自身的 locale 命名空间解析，
          // 当字典不可用（HMR 重载 / 多次注册）时回退到原始 key。
          // 我们绑定的 t 用 zh 回退读取同一本字典，因此面板正文始终渲染译文。
          // 注入的 props 优先于渲染器 kit（{...kit, ...injected}）。
          t,
          // 开关 key 在 apply() 时从实际 config key 派生；
          // 本入口从不重复声明四个 TOGGLE_FIELDS 名称。
          featureToggleKeys: featureToggleKeys || {},
          snippets: snippetStore,
          autoFetch: autoFetch || null,
        }
        if (!form) return base
        // `form` 即统一设置 store；其 set() 接受对象 patch
        // （而非旧 configForms 表单的位置参数 (key, value)）。
        return {
          ...base,
          hooks: { badgeSettings: form },
          // 自管 store 作为普通 prop 传入（redline 风格）：面板从此绑定 store
          // 读取可写性，而不是从平台 hook 信号读取。
          mbSettingsStore: form,
          setAliasRules: (json) => form.set({ [ALIAS_RULES_KEY]: json }),
          setBadgeAliasEnabled: (on) => form.set({ [BADGE_ALIAS_KEY]: on }),
          setStatusBarAliasEnabled: (on) => form.set({ [STATUS_BAR_ALIAS_KEY]: on }),
          setRecentSessionHours: (hours) => form.set({ [RANKING_HOURS_KEY]: hours }),
          setFeatureToggle: (key, on) => form.set({ [key]: on }),
        }
      }
      const desc = {
        name: 'settings.section',
        id: SECTION_ID,
        order: 10,
        label: () => t('settings.section.title'),
        locale: LOCALE_NS,
        inject: sectionInject,
      }

      // 本插件拥有自己的设置命名空间，因此分区无条件注册——
      // `whileServed` 保留给编辑其他插件所拥有命名空间的页面。
      // 过去对 whileServed([namespace]) 做门控，会在命名空间未出现在
      // 设置镜像中时隐藏整个分区（namespace/id 与包名的不匹配使它成了永久状态）。
      // 上面的 `form` 绑定仍然隔离写入能力：没有它分区仅渲染为只读。
      register('settings.section', desc, SectionComponent)
      register(
        'settings.section.icon',
        {
          name: 'settings.section.icon',
          id: SECTION_ID,
          label: () => t('settings.section.title'),
          locale: LOCALE_NS,
          inject: () => ({}),
        },
        IconComponent,
      )

      try {
        ctx.effect(() => () => {
          for (const off of offs) { try { off() } catch (_) { /* 已销毁 */ } }
        })
      } catch (_) {
        // ctx.effect 失败绝不能冒泡到进程层。
      }
    }

    /** 注册零视觉 menu slot，驱动带缓存的自动发现。 */
    function registerMenuAutoFetch(ctx, autoFetch) {
      try {
        const off = ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register(
          { name: 'conversation.input.model.options', id: SECTION_ID + '-menu-autofetch' },
          createMenuAutoTrigger(autoFetch),
        ))
        if (typeof off === 'function') {
          try { ctx.effect(() => () => { try { off() } catch (_) {} }) } catch (_) {}
        }
        diag.menuAutoFetch = true
      } catch (error) {
        // 缺失的 slot 必须静默降级：手动卡片仍可用。
        diag.menuAutoFetchError = String(error)
      }
    }


export { registerMenuAutoFetch, registerSettingsSection }
