// 客户端模块：badge。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { ALIAS_RULES_KEY, BADGE_ALIAS_KEY, STATUS_BAR_ALIAS_KEY, formatBadgeByRule, formatSessionBadge, formatStatusBar, formatStatusBarByRule, modelFromProjection, toDisplayString, useDisplayString, useDisplayToggle } from './display.js'
import { h } from './runtime.js'


    /**
     * 每会话“上次使用模型”store。只保留 sessionId；
     * 投影适配器按需读取 modelSelection 的 next ?? lastUsed。
     */
    function createBadgeApi() {
      const badges = new Map()
      const api = {
        recordBadge(sessionId, modelView) {
          if (!sessionId || !modelView) return
          const provider = toDisplayString(modelView.provider)
          const model = toDisplayString(modelView.model)
          if (!provider || !model) return
          badges.set(sessionId, { sessionId, provider, model, lastUsedAt: Date.now() })
        },
        readBadge(sessionId) {
          if (!sessionId) return null
          return badges.get(sessionId) || null
        },
        formatBadge(sessionId) {
          return formatSessionBadge(api.readBadge(sessionId))
        },
        /** 读取某会话的 modelSelection 投影，并记录上次使用的模型。 */
        syncFrom(sessionId, session) {
          if (!sessionId || !session) return
          try {
            const face = session.projections && session.projections.faceOf
              ? session.projections.faceOf('modelSelection')
              : null
            const snap = face && face.getSnapshot ? face.getSnapshot() : null
            if (!snap) return
            const selection = snap.next || snap.lastUsed
            if (!selection) return
            api.recordBadge(sessionId, { provider: selection.provider, model: selection.model })
          } catch (_) {
            // 投影暂时不可用；保留上一枚 badge 不变。
          }
        },
      }
      return api
    }
    const badgeApi = createBadgeApi()

    /**
     * 读取某会话 modelSelection 快照中的条目，优先取 next 而非 lastUsed。
     * 既接受完整的投影 face（getSnapshot），也接受普通摘要对象
     * { next, lastUsed }，例如 projectionsBySession 中携带的那种。
     */
    function selectionFromSnapshot(snap) {
      if (!snap) return null
      return snap.next || snap.lastUsed || null
    }

    /**
     * 读取某会话行上次使用的模型选择。官方行尾占位项仅通过 sessionId 寻址，
     * 因此组件在每次渲染时从 ctx.sessions 派生其文本，而不是依赖
     * 事件预先填充 badge Map。
     *
     * 两个数据源，按优先级排列：
     *  1. sessions.list.projectionsBySession[sessionId] —— 列表侧 store，
     *     为“包括未打开会话在内的每个会话”发布
     *     （service.ts:69），因此未选中的会话也能显示其模型。
     *     directories.ts:27 以 sessionId 读取它且无 retain，可作为先例。
     *  2. binding(id).session.projections.faceOf('modelSelection') —— 被保留
     *     （选中/最近）会话的实时 face，作为后备。
     *
     * 除非会话被保留，binding() 返回 undefined，因此仅依赖它会让
     * 从未选中的会话即使有记录数据也显示为空。
     */
    function selectionForSession(api, sessions, sessionId) {
      if (!sessions || !sessionId) return null
      // 1. 已记录的 badge（来自运行时 Map）优先。
      try {
        const recorded = api && api.readBadge(sessionId)
        if (recorded) return recorded
      } catch (_) { /* 回退到投影 */ }
      // 2. 列表侧投影（覆盖未打开 / 未选中的会话）。
      try {
        const list = sessions.list && typeof sessions.list.getSnapshot === 'function'
          ? sessions.list.getSnapshot()
          : null
        const projected = list && list.projectionsBySession
          ? list.projectionsBySession[sessionId]
          : null
        const fromList = projected && projected.values
          ? selectionFromSnapshot(projected.values.modelSelection)
          : null
        if (fromList) return fromList
      } catch (_) { /* 回退到实时绑定 */ }
      try {
        if (typeof sessions.binding !== 'function') return null
        const binding = sessions.binding(sessionId)
        const session = binding && binding.session
        const face = session && session.projections && typeof session.projections.faceOf === 'function'
          ? session.projections.faceOf('modelSelection')
          : null
        const snap = face && typeof face.getSnapshot === 'function' ? face.getSnapshot() : null
        return selectionFromSnapshot(snap)
      } catch (_) {
        return null
      }
    }

    /** 渲染单条会话行 badge；已应用别名，数据缺失则不渲染任何内容。 */
    function makeBadgeComponent(api, sessions, config) {
      return function BadgeComponent(props) {
        const sessionId = props && props.sessionId
        const selection = selectionForSession(api, sessions, sessionId)
        if (!selection) return null
        // 从设置面板写入的同一份表单读取展示字段。
        const aliasEnabled = useDisplayToggle(props, config, BADGE_ALIAS_KEY)
        const raw = useDisplayString(props, config, ALIAS_RULES_KEY)
        let rules = []
        if (aliasEnabled && typeof raw === 'string') {
          try {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) rules = parsed
          } catch (_) { rules = [] }
        }
        const text = formatBadgeByRule(selection, rules)
        if (!text) return null
        return h('span', {
          style: {
            color: 'var(--dsw-alias-fg-muted, var(--dsh-fg-muted, #8b8b8b))',
            fontSize: 11,
            lineHeight: 1.2,
            pointerEvents: 'none',
          },
        }, text)
      }
    }

    /** 悬浮卡片：完整模型信息，从不应用别名，与开关无关。 */
    function makeHoverBadgeComponent(api, sessions) {
      return function HoverBadgeComponent(props) {
        const sessionId = props && props.sessionId
        const selection = selectionForSession(api, sessions, sessionId)
        if (!selection) return null
        const view = modelFromProjection(selection) || {
          provider: toDisplayString(selection.provider),
          model: toDisplayString(selection.model),
        }
        const text = formatStatusBar(view)
        if (!text) return null
        return h('span', {
          style: {
            color: 'var(--dsw-alias-fg-muted, var(--dsh-fg-muted, #8b8b8b))',
            fontSize: 11,
            lineHeight: 1.4,
            pointerEvents: 'none',
          },
        }, text)
      }
    }

    /**
     * composer.dock 的状态栏组件。它通过官方 `useProjection` hook
     * （由 slot props 提供）读取 modelSelection 投影，因此模型变化会
     * 无需轮询或 DOM 读取即可触发重新渲染。
     */
    function makeStatusBarComponent(config) {
      return function StatusBarComponent(props) {
        try {
          const useProjection = props && props.useProjection
          if (typeof useProjection !== 'function') return null
          const snapshot = useProjection('modelSelection') || {}
          const selection = snapshot.next || snapshot.lastUsed
          const view = modelFromProjection(selection)
          if (!view) return null
          // 从设置面板写入的同一份表单读取展示字段。
          const aliasEnabled = useDisplayToggle(props, config, STATUS_BAR_ALIAS_KEY)
          const raw = useDisplayString(props, config, ALIAS_RULES_KEY)
          let rules = []
          if (aliasEnabled && typeof raw === 'string') {
            try {
              const parsed = JSON.parse(raw)
              if (Array.isArray(parsed)) rules = parsed
            } catch (_) { rules = [] }
          }
          const text = formatStatusBarByRule(view, rules)
          if (!text) return null
          return h('span', {
            style: {
              color: 'var(--dsw-alias-fg-muted, var(--dsh-fg-muted, #8b8b8b))',
              fontSize: 11,
              lineHeight: 1.4,
              pointerEvents: 'none',
            },
          }, text)
        } catch (_) {
          return null
        }
      }
    }


export { badgeApi, createBadgeApi, makeBadgeComponent, makeHoverBadgeComponent, makeStatusBarComponent, selectionForSession, selectionFromSnapshot }
