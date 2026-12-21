// 客户端模块：apply。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { createAutoFetchController } from './auto-fetch.js'
import { badgeApi, makeBadgeComponent, makeHoverBadgeComponent, makeStatusBarComponent, selectionForSession } from './badge.js'
import { createGate, featureSwitch, readToggle, registerSlot, storeToggleRef } from './gates.js'
import { createHistoryController, makeHistoryBridgeComponent } from './history.js'
import { createQuickSnippetStore, makeQuickInputSource } from './quick-input.js'
import { registerMenuAutoFetch, registerSettingsSection } from './settings-registry.js'
import { createPortal, diag, Fragment, h, StateDot, useEffect, useState } from './runtime.js'
import { collectModelStates, getModelActiveCounts, getModelRanks, makeModelLabelComponent } from './running-models.js'
import { createSettingsStore } from './settings-store.js'
import { bindT } from './settings-ui.js'
import {
  createBrowserController, createSearchStore, makeSearchKeyHandler,
  makeSearchButtonComponent, SEARCH_SLOT_ID,
} from './session-search.js'

export function createClient(require) {
  return {

      // `inputTriggers` 故意不在此声明：即使该模块被禁用，整个插件也必须照常 apply，
      // 因此快捷输入块通过 ctx.inject(['inputTriggers']) 等待，而不阻塞插件启动。
      // `remote` 也故意不在此声明：缺少 `remote` 服务会挂起 apply() 并隐藏整个设置分区。
      // 它在 apply() 之后才惰性绑定（见下文），缺失时降级为 refused。
      inject: ['slots', 'locale', 'sessions', 'shortcuts', 'configForms'],
      apply(ctx, config) {
        try {
          // 六个特性开关的 key 直接从 config 对象解析——
          // 本入口从不重复声明 TOGGLE_FIELDS 的名称。
          const featureToggleKeys = {}
          for (const keyword of ['badge', 'history', 'statusBar', 'quickInput', 'runningModelBadge', 'search']) {
            const key = Object.keys(config || {}).find(k => k.toLowerCase() === keyword.toLowerCase() + 'enabled')
            if (key) featureToggleKeys[keyword] = key
          }
          const toggleKeys = Object.values(featureToggleKeys)
          // 用 config ref 为 store 播种（测试脚手架 / 启动前默认值）。
          // 当 Host webServer 路由响应后，来自 settings.json 的异步 bootstrap
          // 会覆盖这些值，因此持久化文件在运行时是唯一事实来源。
          const seed = {}
          for (const [k, ref] of Object.entries(config || {})) {
            if (ref && typeof ref.get === 'function') {
              try { seed[k] = ref.get() } catch (_) { /* 保留默认值 */ }
            }
          }
          // 统一设置 store：开关、展示字段与 snippets 的唯一来源，
          // 由 bootstrap() 从 ~/.dsh/<dir>/settings.json 填充。
          const settingsStore = createSettingsStore(seed)
          void settingsStore.bootstrap()
          try { ctx.modelBadgeSettings = settingsStore } catch (_) { /* ctx 已冻结 */ }
          const gate = createGate(settingsStore, toggleKeys)
          // 设置 store 本身就是共享的“form”：设置分区通过它写入，badge/状态栏
          // 通过同一实例读取，因此面板编辑与展示始终一致。configForms 已不再参与。
          const displayForm = settingsStore
          // 触发源与管理页面共享同一个 snippet store，
          // 因此编辑后的内容在下一次 candidates() 调用时即可见。
          const snippetStore = createQuickSnippetStore(settingsStore)
          // 自动发现：探测端点并写入官方 llm-pi-ai profile。
          const autoFetch = createAutoFetchController(ctx, settingsStore)
          // 显式等待 Remote 的各个侧面：它们是挂载在基础 `remote` 服务之后的
          // 独立 Cordis 服务，因此仅注入 `remote` 时，`remote.settings` 出现也不会重新绑定。
          try {
            if (typeof ctx.inject === 'function') {
              const handle = ctx.inject(['remote', 'remote.llm', 'remote.credentials', 'remote.settings'], (scope) => {
                try {
                  autoFetch.attachRemote({
                    llm: scope.get ? scope.get('remote.llm', false) : null,
                    credentials: scope.get ? scope.get('remote.credentials', false) : null,
                    settings: scope.get ? scope.get('remote.settings', false) : null,
                  })
                } catch (_) { /* 保留默认值 */ }
              })
              if (handle && typeof handle.dispose === 'function') {
                try { ctx.effect(() => () => { try { handle.dispose() } catch (_) {} }) } catch (_) {}
              }
            } else if (ctx.remote) {
              autoFetch.attachRemote(ctx.remote)
            }
          } catch (_) { /* remote 仍为可选项 */ }
          registerSettingsSection(ctx, bindT(ctx), displayForm, snippetStore, featureToggleKeys, autoFetch)
          registerMenuAutoFetch(ctx, autoFetch)
          // 向后续特性与桌面诊断暴露运行时适配器。
          const historyCtrl = createHistoryController()
          try {
            ctx.modelBadgeGate = gate
            ctx.modelBadge = badgeApi
            ctx.modelBadgeHistory = historyCtrl
            ctx.modelBadgeSnippets = snippetStore
            ctx.modelBadgeAutoFetch = autoFetch
          } catch (_) { /* ctx 可能被冻结 */ }

          const cleanups = []
          let searchStore = null
          try {
            // 会话 badge：没有官方的 title-subtitle slot；最接近的有据可依席位
            // 是会话行尾的非交互单元格。
            diag.badge = readToggle(storeToggleRef(settingsStore, config, 'badge'))
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'badge'), () => {
              const offTrailing = registerSlot(
                ctx,
                'sidebar.session.row.trailing',
                {
                  name: 'sidebar.session.row.trailing',
                  id: 'model-badge-badge',
                  order: 10,
                  inject: () => ({ badgeSettings: displayForm }),
                },
                makeBadgeComponent(badgeApi, ctx.sessions, config),
              )
              const offHover = registerSlot(
                ctx,
                'sidebar.session.row.hover',
                {
                  name: 'sidebar.session.row.hover',
                  id: 'model-badge-hover',
                  order: 20,
                  inject: () => ({}),
                },
                makeHoverBadgeComponent(badgeApi, ctx.sessions),
              )
              return () => {
                if (typeof offHover === 'function') { try { offHover() } catch (_) { /* 已销毁 */ } }
                if (typeof offTrailing === 'function') { try { offTrailing() } catch (_) { /* 已销毁 */ } }
              }
            }))
          } catch (error) { diag.error = String(error) }

          try {
            // 状态栏：输入框卡片下方的常驻入口。组件通过官方 useProjection hook
            // 读取 modelSelection，因此无需轮询或读取 DOM 即可跟随 model 的实时变化。
            diag.statusBar = readToggle(storeToggleRef(settingsStore, config, 'statusbar'))
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'statusbar'), () => registerSlot(
              ctx,
              'conversation.composer.dock',
              {
                name: 'conversation.composer.dock',
                id: 'model-badge-status',
                order: 10,
                inject: () => ({ badgeSettings: displayForm }),
              },
              makeStatusBarComponent(config),
            )))
          } catch (error) { diag.error = String(error) }

          try {
            // 全局输入历史：一个不可见的 composer.dock 桥接项向控制器提供
            // 草稿/动作，而 fixed-input 负责空草稿时 ArrowUp/ArrowDown 的拦截。
            // 两者都遵循门控。
            diag.history = readToggle(storeToggleRef(settingsStore, config, 'history'))
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'history'), () => {
              const offSlot = registerSlot(
                ctx,
                'conversation.composer.dock',
                {
                  name: 'conversation.composer.dock',
                  id: 'model-badge-history',
                  order: 5,
                  inject: () => ({}),
                },
                makeHistoryBridgeComponent(historyCtrl),
              )
              let offKeys = null
              try {
                offKeys = ctx.shortcuts && typeof ctx.shortcuts.observeFixedInput === 'function'
                  ? ctx.shortcuts.observeFixedInput(historyCtrl.handleKey)
                  : null
              } catch (error) { diag.error = String(error) }
              return () => {
                if (typeof offKeys === 'function') { try { offKeys() } catch (_) { /* 已销毁 */ } }
                if (typeof offSlot === 'function') { try { offSlot() } catch (_) { /* 已销毁 */ } }
              }
            }))
          } catch (error) { diag.error = String(error) }

          try {
            // 快捷输入：由第 4 个开关控制的官方 inputTriggers 来源。
            // 该 store 与管理页面共享（ctx.modelBadgeSnippets）。
            diag.quickInput = readToggle(storeToggleRef(settingsStore, config, 'quickinput'))
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'quickinput'), () => {
              // inputTriggers 可能在本插件 apply 之后才提供，因此运行时支持时
              // 注册会等待 ctx.inject，否则才回退到直接（非严格）读取。
              let disposeSource = null
              const attach = (triggers) => {
                if (!triggers || typeof triggers.registerSource !== 'function') {
                  diag.error = diag.error || 'inputTriggers unavailable'
                  return
                }
                // 重新提供的服务（ui-input-trigger 的 HMR 重载）会再次进入此回调；
                // 先移除过期的来源，以便名称可以被重新占用。
                detach()
                try {
                  const off = triggers.registerSource(makeQuickInputSource(snippetStore, bindT(ctx)))
                  disposeSource = typeof off === 'function' ? off : null
                } catch (error) { diag.error = String(error) }
              }
              const detach = () => {
                const off = disposeSource
                disposeSource = null
                if (off) { try { off() } catch (_) { /* 已销毁 */ } }
              }
              if (typeof ctx.inject === 'function') {
                let handle = null
                try {
                  handle = ctx.inject(['inputTriggers'], (scope) => {
                    let triggers = null
                    try { triggers = scope.get ? scope.get('inputTriggers', false) : null } catch (error) { diag.error = String(error) }
                    attach(triggers)
                    try { scope.effect(() => detach) } catch (_) { /* scope 不支持 effects */ }
                  })
                } catch (error) { diag.error = String(error) }
                return () => {
                  detach()
                  try { if (handle && typeof handle.dispose === 'function') handle.dispose() } catch (_) { /* 已销毁 */ }
                }
              }
              let triggers = null
              try { triggers = ctx.get && ctx.get('inputTriggers', false) } catch (error) { diag.error = String(error) }
              attach(triggers)
              return detach
            }))
          } catch (error) { diag.error = String(error) }

          try {
            // 进行中模型标识：就地读取状态服务，把「模型→关联会话状态」聚合结果
            // 交给 label 槽组件，在模型选项行右侧渲染 StateDot。服务缺失时降级仅用
            // sessions.list 的 running 字段（由 collectModelStates 内部处理）。
            const sessionStatusRef = { current: null }
            // 归档集合来源：官方 workspaces 服务（可选注入，缺失时按空集合降级）。
            const workspacesRef = { current: null }
            const statusListeners = new Set()
            let serviceOff = null
            let workspacesOff = null
            // 组件可能早于状态服务挂载；此桥接维持稳定订阅集合，服务就绪后
            // 由 attachStatus 订阅真实服务并扇出，确保实时刷新不漏早期组件。
            const subscribeStatus = (fn) => {
              statusListeners.add(fn)
              return () => statusListeners.delete(fn)
            }
            const notifyStatus = () => {
              for (const fn of [...statusListeners]) { try { fn() } catch (_) { /* 监听器安全 */ } }
            }
            const attachStatus = (service) => {
              if (typeof serviceOff === 'function') { try { serviceOff() } catch (_) { /* 已销毁 */ } }
              serviceOff = null
              sessionStatusRef.current = service || null
              if (service && typeof service.subscribe === 'function') {
                try {
                  serviceOff = service.subscribe(notifyStatus)
                } catch (_) { /* 订阅失败不影响首次渲染 */ }
              }
            }
            const attachWorkspaces = (service) => {
              if (typeof workspacesOff === 'function') { try { workspacesOff() } catch (_) { /* 已销毁 */ } }
              workspacesOff = null
              workspacesRef.current = service || null
              if (service && typeof service.subscribe === 'function') {
                try { workspacesOff = service.subscribe(notifyStatus) } catch (_) { /* 订阅失败按静态快照处理 */ }
              }
            }
            // 读取当前归档会话 id 集合，兼容 workspaces.list.getSnapshot() 与顶层 getSnapshot()。
            const readArchivedIds = () => {
              const service = workspacesRef.current
              if (!service) return []
              try {
                const list = service.list && typeof service.list.getSnapshot === 'function'
                  ? service.list.getSnapshot()
                  : (typeof service.getSnapshot === 'function' ? service.getSnapshot() : null)
                const ids = list && (list.archivedSessionIds || (list.value && list.value.archivedSessionIds))
                return Array.isArray(ids) ? ids : []
              } catch (_) { return [] }
            }
            // 排名键取会话 modelSelection 的 lastUsed（缺失退回 next），与状态标记口径分离。
            const rankSelectionForSession = (id) => {
              try {
                const list = ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === 'function'
                  ? ctx.sessions.list.getSnapshot()
                  : null
                const projected = list && list.projectionsBySession ? list.projectionsBySession[id] : null
                const snap = projected && projected.values ? projected.values.modelSelection : null
                if (!snap) return null
                return (snap.lastUsed || snap.next || null)
              } catch (_) { return null }
            }
            const getStates = () => collectModelStates(
              sessionStatusRef.current, ctx.sessions,
              (id) => selectionForSession(badgeApi, ctx.sessions, id),
              {
                recentHours: settingsStore.getSnapshot().recentSessionHours,
                archivedIds: readArchivedIds(),
                rankSelectionForSession,
              },
            )
            diag.runningModelBadge = readToggle(storeToggleRef(settingsStore, config, 'runningmodelbadge'))
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'runningmodelbadge'), () => {
              const offSlot = registerSlot(
                ctx,
                'conversation.input.model.label',
                {
                  name: 'conversation.input.model.label',
                  id: 'model-badge-running-model',
                  inject: () => ({}),
                },
                makeModelLabelComponent({ h, StateDot, getStates, getRanks: getModelRanks, getCounts: getModelActiveCounts, subscribe: subscribeStatus, useState, useEffect }),
              )
              let offStatus = null
              let offWorkspaces = null
              let offSettings = null
              if (typeof ctx.inject === 'function') {
                try {
                  offStatus = ctx.inject(['uiSession.sessionStatus'], (scope) => {
                    const service = scope && scope.get ? scope.get('uiSession.sessionStatus', false) : null
                    attachStatus(service)
                  })
                } catch (_) { /* 服务仍未就绪，降级路径生效 */ }
                try {
                  offWorkspaces = ctx.inject(['workspaces'], (scope) => {
                    const service = scope && scope.get ? scope.get('workspaces', false) : null
                    attachWorkspaces(service)
                  })
                } catch (_) { /* workspaces 服务缺失，归档集合降级为空 */ }
              }
              try { offSettings = settingsStore.subscribe(notifyStatus) } catch (_) { /* 设置订阅失败不影响渲染 */ }
              return () => {
                if (typeof offSlot === 'function') { try { offSlot() } catch (_) { /* 已销毁 */ } }
                attachStatus(null)
                attachWorkspaces(null)
                statusListeners.clear()
                if (typeof offSettings === 'function') { try { offSettings() } catch (_) { /* 已销毁 */ } }
                const off = typeof offStatus === 'function' ? offStatus : (offStatus && offStatus.dispose)
                if (typeof off === 'function') { try { off() } catch (_) { /* 已销毁 */ } }
                const offWs = typeof offWorkspaces === 'function' ? offWorkspaces : (offWorkspaces && offWorkspaces.dispose)
                if (typeof offWs === 'function') { try { offWs() } catch (_) { /* 已销毁 */ } }
              }
            }))
          } catch (error) { diag.error = String(error) }

          try {
            // 会话内查找（VSCode 风格）：右上角 utilities 的 🔍 按钮 + Ctrl+F
            // 触发浮层查找栏，仅对当前会话消息 DOM 做字符级匹配，不触碰输入框
            // 与兄弟插件。模块级 store 让按钮/快捷键/浮层共享一份状态。
            diag.search = readToggle(storeToggleRef(settingsStore, config, 'search'))
            searchStore = createSearchStore(createBrowserController())
            // 浮层并入右上角按钮组件内部渲染（portal 到 body），不再注册 conversation.view：
            // conversation.view 是 list 槽，每个注册项会渲染成会话视图 tab，浮层挂进去会多出空白标签页。
            const ButtonComponent = makeSearchButtonComponent(searchStore, {
              h, Fragment, useState, useEffect, createPortal, t: bindT(ctx),
            })
            cleanups.push(featureSwitch(storeToggleRef(settingsStore, config, 'search'), () => {
              const offTrigger = registerSlot(
                ctx,
                'conversation.session.header.utilities',
                {
                  name: 'conversation.session.header.utilities',
                  id: SEARCH_SLOT_ID,
                  order: 6,
                  inject: () => ({}),
                },
                ButtonComponent,
              )
              let offKeys = null
              try {
                offKeys = ctx.shortcuts && typeof ctx.shortcuts.observeFixedInput === 'function'
                  ? ctx.shortcuts.observeFixedInput(makeSearchKeyHandler(searchStore))
                  : null
              } catch (error) { diag.error = String(error) }
              return () => {
                if (typeof offKeys === 'function') { try { offKeys() } catch (_) { /* 已销毁 */ } }
                if (typeof offTrigger === 'function') { try { offTrigger() } catch (_) { /* 已销毁 */ } }
              }
            }))
          } catch (error) { diag.error = String(error) }

          try {
            // 单一 effect disposer 释放所有注册项以及门控的订阅句柄，
            // 因此卸载后不会残留任何存活的回调（T6）。
            ctx.effect(() => () => {
              for (const cleanup of cleanups) { try { cleanup() } catch (_) { /* 已销毁 */ } }
              try { gate.dispose() } catch (_) { /* 已销毁 */ }
              try { snippetStore.dispose() } catch (_) { /* 已销毁 */ }
              try { searchStore.dispose() } catch (_) { /* 已销毁 */ }
            })
          } catch (_) { /* ctx.effect 失败绝不能冒泡到进程层 */ }

          diag.applied = true
        } catch (error) {
          diag.error = String(error)
          console.error('[dsh-modelbadge] apply failed:', error)
        }
      },
    }
}
