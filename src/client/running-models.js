// 客户端模块：running-models。把「模型 → 关联会话状态」聚合到模型菜单，
// 在模型选项行右侧就地渲染状态点。数据源：uiSession.sessionStatus（降级 sessions.list）。
// 状态优先级严格复用 Rows.tsx sessionStatuses()：warning > ongoing > error > done > idle。

const PRIORITY = { warning: 4, ongoing: 3, error: 2, done: 1, idle: 0 }
const DEFAULT_RECENT_HOURS = 24

// 模块级「最近一次聚合的空闲排名表」：模型键 → 序号（1 = 最近活跃）。
let modelRanks = new Map()
// 模块级「最近一次聚合的活跃会话计数表」：模型键 → ongoing/warning 会话数。
// 与优先级 state 正交，供选项行 ×N 使用；每次聚合重置。
let modelActiveCounts = new Map()

/**
 * 聚合「模型 → 会话状态」，模型选项行右侧仅就地渲染 StateDot，不更改模型名。
 * 有任一非 idle 状态时只保留非 idle 模型，其余 idle 标记取消。
 *
 * 全部空闲时的序号来自「最近 n 小时内、未归档、非 subagent 会话」的 updatedAt 降序：
 * 模型键取 rankSelectionForSession(id)（通常是会话 modelSelection.lastUsed），
 * 缺失则退回 selectionForSession(id)。无有效会话的模型不参与排名，但仍保留 idle 点。
 * @param {ReadonlyMap<string,object>|null} sessionStatus 状态表或服务对象（可含 getSnapshot）。
 * @param {object|null} sessions 会话服务，仅状态服务缺失时降级读取 sessions.list。
 * @param {(id:string)=>object|null} selectionForSession 会话→{provider,model}（状态标记口径）。
 * @param {{now?:number, recentHours?:number, archivedIds?:string[], rankSelectionForSession?:(id:string)=>object|null}} [options]
 */
function collectModelStates(sessionStatus, sessions, selectionForSession, options = {}) {
  const out = new Map()
  // 活跃会话计数：模型键 → ongoing/warning 会话数（CR-01）。
  const activeCounts = new Map()
  // 排名用：模型键 → 有效会话最大 updatedAt。
  const rank = new Map()
  const {
    now = Date.now(),
    recentHours = DEFAULT_RECENT_HOURS,
    archivedIds = [],
    rankSelectionForSession,
  } = options
  const archived = new Set(archivedIds)
  const cutoff = now - recentHours * 3600 * 1000

  // 官方 uiSession.sessionStatus 是服务对象，状态表经 getSnapshot() 取得；
  // 单测也可能直接传 Map，两种形态都要认。
  const statusTable = sessionStatus && typeof sessionStatus.getSnapshot === 'function'
    ? (() => { try { return sessionStatus.getSnapshot() } catch (_) { return null } })()
    : sessionStatus
  const hasService = !!(statusTable && typeof statusTable.get === 'function' && typeof statusTable.keys === 'function')
  let ids = []
  if (hasService) {
    ids = [...statusTable.keys()]
  } else if (sessions && sessions.list && typeof sessions.list.getSnapshot === 'function') {
    try {
      const snap = sessions.list.getSnapshot()
      ids = snap && snap.byId ? Object.keys(snap.byId) : []
    } catch (_) { ids = [] }
  }

  let rowOf = () => null
  if (sessions && sessions.list && typeof sessions.list.getSnapshot === 'function') {
    rowOf = (id) => {
      try {
        const snap = sessions.list.getSnapshot()
        return (snap && snap.byId && snap.byId[id]) || null
      } catch (_) { return null }
    }
  }

  for (const id of ids) {
    let state = null
    try {
      if (hasService) state = stateOf(statusTable.get(id))
      else state = stateFromSession(rowOf(id))
    } catch (_) { state = null }
    if (!state) continue

    const row = rowOf(id)
    // 子代理会话不属于用户可见会话，不参与状态标记与排名。
    if (row && row.origin === 'subagent') continue

    let key = null
    try {
      const selection = selectionForSession(id)
      if (!selection || !selection.provider || !selection.model) continue
      key = `${selection.provider}::${selection.model}`
    } catch (_) { continue }

    const prev = out.get(key)
    if (prev === undefined || PRIORITY[state] > PRIORITY[prev]) out.set(key, state)

    // CR-01：计数与优先级正交——每个 ongoing/warning 会话独立 +1。
    if (state === 'ongoing' || state === 'warning') {
      activeCounts.set(key, (activeCounts.get(key) || 0) + 1)
    }

    // 排名口径：有效会话（未归档、updatedAt 为数字且在窗口内）才累积时间。
    if (!archived.has(id)) {
      const updatedAt = row && typeof row.updatedAt === 'number' ? row.updatedAt : 0
      if (updatedAt > cutoff) {
        let rankKey = null
        try {
          const rs = typeof rankSelectionForSession === 'function' ? rankSelectionForSession(id) : null
          if (rs && rs.provider && rs.model) rankKey = `${rs.provider}::${rs.model}`
        } catch (_) { /* 退回状态标记口径 */ }
        if (!rankKey) rankKey = key
        if (!rank.has(rankKey) || updatedAt > rank.get(rankKey)) rank.set(rankKey, updatedAt)
      }
    }
  }

  // 空闲序号：仅当全局无活跃/未读模型时按有效会话 updatedAt 降序编号；
  // 一旦任意会话开始使用任意模型，所有 idle 标记取消，排名表清空。
  let hasActive = false
  for (const state of out.values()) {
    if (state !== 'idle') { hasActive = true; break }
  }
  modelRanks = new Map()
  modelActiveCounts = activeCounts
  if (hasActive) {
    for (const [key, state] of [...out]) {
      if (state === 'idle') out.delete(key)
    }
  } else {
    const keys = [...rank.keys()].sort((a, b) => rank.get(b) - rank.get(a))
    keys.forEach((key, index) => modelRanks.set(key, index + 1))
  }
  return out
}

/** 状态服务缺失时的降级：仅按会话行 running 字段判 ongoing，其余视为 idle。 */
function stateFromSession(session) {
  if (!session) return null
  return session.running === true ? 'ongoing' : 'idle'
}

/** 把一个状态对象投影为优先级状态值。 */
function stateOf(status) {
  if (!status) return null
  if (status.pendingInteraction) return 'warning'
  if (status.running) return 'ongoing'
  if (status.completionFailed) return 'error'
  if (status.completionUnread) return 'done'
  return 'idle'
}

const ROW_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
  gap: 6,
  minWidth: 0,
}
const NAME_STYLE = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
}
const MARKER_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  flexShrink: 0,
}

const STATE_LABEL = {
  ongoing: '进行中', warning: '等待处理', error: '失败', done: '已完成未读',
}

// CR-01：并发会话数——仅 N≥2 显示，乘号 U+00D7；单点定义供组件与断言复用。
const ACTIVE_COUNT_THRESHOLD = 2
function formatActiveCount(n) {
  return n >= ACTIVE_COUNT_THRESHOLD ? '×' + n : ''
}
const COUNT_STYLE = {
  fontSize: 11,
  color: 'var(--dsw-alias-fg-muted, var(--dsh-fg-muted, #8b8b8b))',
  marginLeft: 4,
  pointerEvents: 'none',
}

/**
 * 自绘的「空闲序号」徽标：青蓝圆底 + 白色数字，1 表示最近活跃。
 * 无序号（窗口外/归档/subagent/无关联会话）时返回 null：空胶囊会被误读为绘制不完整的数字标记，
 * 交由调用方短路退化为纯模型名，不渲染任何标记。
 */
function makeIdleDot(h, rank) {
  if (rank === undefined) return null
  return h('span', {
    title: `空闲 · 最近活跃第 ${rank}`,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 16,
      height: 16,
      padding: '0 4px',
      borderRadius: 8,
      background: '#4aa3df',
      color: '#fff',
      fontSize: 10,
      fontWeight: 600,
      lineHeight: 1,
      pointerEvents: 'none',
    },
  }, String(rank))
}

/**
 * 生成 `conversation.input.model.label` 槽组件。
 * single 槽取代 fallback，组件必须自行渲染 model.name；状态点仅追加在选项行右侧。
 * 只在模型下拉选项（placement='option'）显示，输入栏 trigger 与根菜单 menu 保持纯文本。
 */
function makeModelLabelComponent({ h, StateDot, getStates, getRanks, getCounts, subscribe, useState, useEffect }) {
  return function ModelLabelComponent(props) {
    // 用本地版本号订阅状态服务：状态变化时强制重渲染，使标记实时跟随。
    // 无 React（单测/冷启动）时 useState/useEffect 为空，直接读当前快照。
    const canHook = typeof useState === 'function' && typeof useEffect === 'function'
    const [version, setVersion] = canHook ? useState(0) : [0, null]
    const provider = props && props.provider
    const model = props && props.model
    const name = (model && model.name) || ''
    const placement = props && props.placement
    // 仅 option（模型列表打开、用户可见）才订阅状态服务：状态点与 ×N 共用此驱动，
    // 列表关闭后 option 组件卸载，effect cleanup 自动退订，trigger/menu 从不订阅。
    if (canHook && typeof subscribe === 'function') {
      useEffect(() => {
        if (placement !== 'option') return undefined
        const off = subscribe(() => setVersion(v => v + 1))
        return typeof off === 'function' ? off : undefined
      }, [placement])
    }
    void version // 触发订阅闭包依赖快照刷新

    if (placement !== 'option') return h('span', null, name)

    let key = null
    if (provider && model) key = `${provider.id}::${model.id}`
    const states = typeof getStates === 'function' ? getStates() : null
    const state = key && states ? states.get(key) : null
    if (!state) return h('span', null, name)

    let marker = null
    if (state === 'idle') {
      const ranks = typeof getRanks === 'function' ? getRanks() : modelRanks
      marker = makeIdleDot(h, ranks ? ranks.get(key) : undefined)
    } else if (typeof StateDot === 'function') {
      marker = h(StateDot, { state, size: 12, title: STATE_LABEL[state] || state })
    }
    if (!marker) return h('span', null, name)

    // CR-01：读取活跃会话计数，≥2 时在 marker 右侧追加 ×N；读取异常降级为无计数。
    let count = 0
    if (typeof getCounts === 'function') {
      try {
        const counts = getCounts()
        count = key && counts ? (counts.get(key) || 0) : 0
      } catch (_) { count = 0 }
    }
    const countText = formatActiveCount(count)
    const markerChildren = countText
      ? [marker, h('span', {
          style: COUNT_STYLE,
          title: `${count} 个会话正在使用该模型`,
        }, countText)]
      : [marker]

    return h('span', { style: ROW_STYLE },
      h('span', { style: NAME_STYLE }, name),
      h('span', { style: MARKER_STYLE }, ...markerChildren))
  }
}

/** 最近一次聚合得到的「模型 → 空闲序号」表（1 = 最近活跃）。 */
function getModelRanks() { return modelRanks }

/** 最近一次聚合得到的「模型 → 活跃会话数」表（ongoing + warning，CR-01）。 */
function getModelActiveCounts() { return modelActiveCounts }

export { collectModelStates, getModelActiveCounts, getModelRanks, makeIdleDot, makeModelLabelComponent, stateOf }
