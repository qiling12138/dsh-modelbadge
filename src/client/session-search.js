// 会话内搜索：纯匹配逻辑。无 DOM / React / ctx 依赖，便于用 node:test 直接验证。
// 字符级区间匹配是 VSCode 风格查找栏的核心：命中要落到文本节点的精确偏移，
// 才能在同一节点上叠加 <mark> 高亮而不打断 DSH 自己的消息渲染。

export const MAX_QUERY_CHARS = 200

// 字面量查询必须转义，否则用户输入的 . * [ 等会被当成正则。
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 全词边界：前后不得紧邻 ASCII 字母或下划线。数字、中文、标点都视为可相邻边界字符。
// 这样英文 "concatenate" 里的 "cat" 被排除，中文 "看模型啊"/"模型2" 仍算全词命中，
// 只有紧贴 ASCII 字母（如 "cat模型"）才排除——正是查找栏期望的语义。
function wrapWordBoundary(pattern, wholeWord) {
  if (!wholeWord) return pattern
  return `(?<![A-Za-z_])(?:${pattern})(?![A-Za-z_])`
}

/**
 * 构造一个可复用的匹配器。
 * @param {string} query 原始查询串（超长截断到 MAX_QUERY_CHARS，避免逐字符遍历阻塞 UI）
 * @param {{caseSensitive?: boolean, wholeWord?: boolean, regex?: boolean}} options
 */
export function createMatcher(query, options = {}) {
  const { caseSensitive = false, wholeWord = false, regex = false } = options
  const src = typeof query === 'string' ? query.slice(0, MAX_QUERY_CHARS) : ''
  const mode = regex ? 'regex' : 'literal'
  const flags = caseSensitive ? 'g' : 'gi'
  let invalidRegex = false
  let re = null

  if (src.length > 0) {
    if (regex) {
      try {
        re = new RegExp(wrapWordBoundary(src, wholeWord), flags)
      } catch {
        // 非法正则降级为字面量匹配，保证用户输入到一半（如 "["）也不会抛错。
        invalidRegex = true
        re = new RegExp(wrapWordBoundary(escapeRegExp(src), wholeWord), flags)
      }
    } else {
      re = new RegExp(wrapWordBoundary(escapeRegExp(src), wholeWord), flags)
    }
  }

  return {
    mode,
    invalidRegex,
    query: src,
    findInText(text) {
      if (!re || typeof text !== 'string') return []
      const hits = []
      re.lastIndex = 0
      let match
      while ((match = re.exec(text)) !== null) {
        hits.push({ text: match[0], start: match.index, end: match.index + match[0].length })
        // 零宽匹配（如 "a*"）不会推进 lastIndex，手动 +1 防死循环。
        if (match[0].length === 0) re.lastIndex += 1
      }
      return hits
    },
  }
}

/**
 * 跨文本节点收集命中。返回项保留原节点引用与精确偏移，供渲染层就地加 <mark>。
 * @param {Array<{nodeValue: string}>} nodes
 * @param {ReturnType<typeof createMatcher>} matcher
 */
export function collectMatches(nodes, matcher) {
  const out = []
  if (!Array.isArray(nodes) || !matcher || typeof matcher.findInText !== 'function') return out
  for (const node of nodes) {
    const text = node && typeof node.nodeValue === 'string' ? node.nodeValue : ''
    for (const hit of matcher.findInText(text)) {
      out.push({ node, start: hit.start, end: hit.end, text: hit.text })
    }
  }
  return out
}

// 命中列表内前进/后退一步，首尾回绕。无当前项(-1)时按方向从两端进入。
export function stepIndex(current, total, direction) {
  if (!total || total <= 0) return -1
  if (typeof current !== 'number' || current < 0 || !Number.isFinite(current)) {
    return direction >= 0 ? 0 : total - 1
  }
  return ((current + direction) % total + total) % total
}

// 状态栏文案：current 为 0-based 下标。
export function formatCount(current, total) {
  if (!total || total <= 0) return ''
  if (typeof current !== 'number' || current < 0) return ''
  return `第 ${current + 1} 项，共 ${total} 项`
}

// CSS Custom Highlight 注册名；普通命中弱高亮，当前项强高亮。
export const HIGHLIGHT_NORMAL = 'dsh-modelbadge-search-hit'
export const HIGHLIGHT_ACTIVE = 'dsh-modelbadge-search-active'

/**
 * 会话内查找栏的 DOM 控制层。所有浏览器/DOM 依赖通过 deps 注入，
 * 便于用 node:test 直接验证匹配、循环、高亮与清理，而不依赖真实浏览器。
 *
 * deps:
 *   getTextNodes()      → [{nodeValue, ...}] 当前会话消息的文本节点（虚拟化时只含可见消息）
 *   createRange()       → 可 setStart/setEnd 的 Range 桩（浏览器里传入 document.createRange）
 *   highlightSink       → CSS.highlights 形状：set(name, ranges) / delete(name)
 *   scrollTo(hit)       → 把当前命中滚动到视图中央（浏览器里 scrollIntoView）
 *   onState?(state)     → 每次状态变化回调（UI 用它更新计数）
 */
export function createMatchController(deps = {}) {
  let matches = []
  let current = -1
  let lastQuery = ''
  let lastInvalid = false

  const emit = () => {
    if (typeof deps.onState === 'function') {
      try { deps.onState(getState()) } catch (_) { /* 回调异常不影响控制器 */ }
    }
  }
  const getState = () => ({ current, total: matches.length, query: lastQuery, invalidRegex: lastInvalid })

  // 先把全部命中设为弱高亮，再把当前项单独设为强高亮；
  // 两项注册进不同名字，CSS 分别定义强弱样式。
  const paint = () => {
    const sink = deps.highlightSink
    if (!sink || typeof sink.set !== 'function') return
    try {
      const normal = []
      const active = []
      for (let i = 0; i < matches.length; i++) {
        const hit = matches[i]
        let range = null
        try {
          range = typeof deps.createRange === 'function' ? deps.createRange() : null
          if (!range || typeof range.setStart !== 'function') continue
          range.setStart(hit.node, hit.start)
          range.setEnd(hit.node, hit.end)
        } catch (_) {
          // 节点已被 React 回收/虚拟化：跳过该命中，不强行动 DOM。
          continue
        }
        if (i === current) active.push(range)
        else normal.push(range)
      }
      if (normal.length) sink.set(HIGHLIGHT_NORMAL, normal)
      else if (typeof sink.delete === 'function') sink.delete(HIGHLIGHT_NORMAL)
      if (active.length) sink.set(HIGHLIGHT_ACTIVE, active)
      else if (typeof sink.delete === 'function') sink.delete(HIGHLIGHT_ACTIVE)
    } catch (_) {
      // CSS Custom Highlight 不受支持时静默降级：匹配与滚动仍可用。
    }
  }

  const clearPaint = () => {
    const sink = deps.highlightSink
    if (!sink || typeof sink.delete !== 'function') return
    try {
      sink.delete(HIGHLIGHT_NORMAL)
      sink.delete(HIGHLIGHT_ACTIVE)
    } catch (_) { /* 清理失败不影响状态归零 */ }
  }

  const search = (query, options = {}) => {
    lastQuery = typeof query === 'string' ? query : ''
    // 查找范围：'visible' 只搜直接可见内容，'all' 搜整段（含折叠/隐藏）。
    // 作为 options 的一部分透传给 getTextNodes，由 DOM 适配层决定是否过滤。
    const scope = options && options.scope === 'visible' ? 'visible' : 'all'
    if (lastQuery === '') {
      matches = []
      current = -1
      lastInvalid = false
      clearPaint()
      emit()
      return getState()
    }
    const matcher = createMatcher(lastQuery, options)
    lastInvalid = matcher.invalidRegex
    let nodes = []
    try {
      nodes = typeof deps.getTextNodes === 'function' ? (deps.getTextNodes(scope) || []) : []
    } catch (_) {
      nodes = []
    }
    matches = collectMatches(nodes, matcher)
    current = matches.length ? 0 : -1
    paint()
    emit()
    return getState()
  }

  const move = (direction) => {
    if (!matches.length) return getState()
    current = stepIndex(current, matches.length, direction)
    paint()
    const hit = matches[current]
    if (hit && typeof deps.scrollTo === 'function') {
      try { deps.scrollTo(hit) } catch (_) { /* 滚动失败不影响高亮 */ }
    }
    emit()
    return getState()
  }

  const close = () => {
    matches = []
    current = -1
    lastQuery = ''
    lastInvalid = false
    clearPaint()
    emit()
    return getState()
  }

  return { search, move, close, getState }
}

// ---- 浏览器 DOM 适配（只在浏览器里调用，Node 单测不执行）----

// DSH 自己发布的消息锚点，用它界定"当前会话消息"范围，绝不读输入框或兄弟插件 DOM。
const CHAT_ANCHOR_SELECTOR = '[data-chat-turn], [data-chat-anchor-key]'

/**
 * 判断一个文本节点是否"直接可见"（部分模式判据）。
 * 从节点的元素祖先逐级检查：hidden 属性、aria-expanded=false（折叠子树）、
 * 计算样式 display:none / visibility:hidden。命中任一即视为折叠/隐藏内容。
 * styleReader 参数化以便 Node 单测注入，浏览器里传 getComputedStyle 包装。
 */
export function isNodeVisible(node, styleReader) {
  if (!node) return false
  let el = node.nodeType === 1 ? node : node.parentElement
  while (el && el.nodeType === 1) {
    if (typeof el.hasAttribute === 'function' && el.hasAttribute('hidden')) return false
    if (typeof el.getAttribute === 'function' && el.getAttribute('aria-expanded') === 'false') return false
    if (typeof styleReader === 'function') {
      let s = null
      try { s = styleReader(el) } catch (_) { /* 读取失败按可见处理 */ }
      if (s && (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse')) return false
    }
    el = el.parentElement
  }
  return true
}

// 浏览器样式读取器：把 getComputedStyle 包成 isNodeVisible 期望的形状。
const browserStyleReader = (el) => {
  if (typeof getComputedStyle !== 'function') return null
  try {
    const s = getComputedStyle(el)
    return { display: s.display, visibility: s.visibility }
  } catch (_) { return null }
}

/**
 * 遍历当前会话消息锚点下的文本节点；空文本跳过。
 * scope='visible'（部分）时再过滤掉折叠/隐藏子树，全量模式不过滤。
 */
export function getChatTextNodes(root = null, mode = 'all') {
  const scope = root || (typeof document !== 'undefined' ? document : null)
  if (!scope || typeof scope.querySelectorAll !== 'function') return []
  const out = []
  const containers = scope.querySelectorAll(CHAT_ANCHOR_SELECTOR)
  const showText = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4
  const onlyVisible = mode === 'visible'
  for (const el of containers) {
    const walker = (typeof document !== 'undefined' && typeof document.createTreeWalker === 'function')
      ? document.createTreeWalker(el, showText)
      : null
    if (walker) {
      let node = walker.nextNode()
      while (node) {
        if (node.nodeValue && node.nodeValue.trim()
          && (!onlyVisible || isNodeVisible(node, browserStyleReader))) out.push(node)
        node = walker.nextNode()
      }
    }
  }
  return out
}

/** 把命中所在消息滚动到视图中央。 */
export function makeScrollTo() {
  return (hit) => {
    const node = hit && hit.node
    if (!node) return
    const parent = node.parentElement || (node.nodeType === 1 ? node : null)
    const turn = parent && typeof parent.closest === 'function'
      ? parent.closest(CHAT_ANCHOR_SELECTOR)
      : null
    const target = turn || parent
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
}

/** CSS Custom Highlight 适配器；不支持时返回 null，由 controller 静默降级。 */
export function makeHighlightSink() {
  const highlights = (typeof CSS !== 'undefined' && CSS.highlights) ? CSS.highlights : null
  if (!highlights || typeof Highlight === 'undefined') return null
  return {
    set(name, ranges) {
      try { highlights.set(name, new Highlight(...ranges)) } catch (_) { /* 不支持时降级 */ }
    },
    delete(name) {
      try { highlights.delete(name) } catch (_) { /* 清理失败不影响状态 */ }
    },
  }
}

// CSS Custom Highlight 必须配合 ::highlight() 规则才会着色；注入一次全局样式。
// 用 data 标记保证幂等，HMR 重建 factory 也不会重复插入。
const HIGHLIGHT_STYLE_ID = 'dsh-modelbadge-search-highlight-style'
const HIGHLIGHT_CSS = `
::highlight(${HIGHLIGHT_NORMAL}) { background-color: #d7a52b66; color: inherit; }
::highlight(${HIGHLIGHT_ACTIVE}) { background-color: #e06c00cc; color: #fff; }
`.trim()

/** 幂等注入高亮样式；无 document 时安全返回。 */
export function ensureHighlightStyles() {
  if (typeof document === 'undefined' || !document.head) return
  try {
    if (document.getElementById && document.getElementById(HIGHLIGHT_STYLE_ID)) return
    const style = document.createElement('style')
    style.id = HIGHLIGHT_STYLE_ID
    style.textContent = HIGHLIGHT_CSS
    document.head.appendChild(style)
  } catch (_) { /* 样式注入失败不影响查找本身 */ }
}

/** 浏览器 controller 工厂：把真实 DOM 依赖注入纯控制层。 */
export function createBrowserController() {
  ensureHighlightStyles()
  return createMatchController({
    getTextNodes: (mode) => getChatTextNodes(null, mode),
    createRange: () => (typeof document !== 'undefined' ? document.createRange() : null),
    highlightSink: makeHighlightSink(),
    scrollTo: makeScrollTo(),
  })
}

// ---- VSCode 风格查找栏组件 ----

const SEARCH_SLOT_ID = 'model-badge-session-search'

// 默认文案；settings-ui.js 的 zh/en 字典提供同名条目的正式翻译。
const TEXT = {
  'search.placeholder': '查找当前会话…',
  'search.noResult': '无结果',
  'search.scope.all': '全部',
  'search.scope.visible': '部分',
  'search.scope.title': '查找范围：全部 / 仅可见内容（点击切换）',
  'search.caseSensitive': '区分大小写 (Aa)',
  'search.wholeWord': '全词匹配 (ab)',
  'search.regex': '正则表达式 (.*)',
  'search.invalidRegex': '正则无效，已按字面查找',
  'search.open': '查找消息',
  'search.close': '关闭查找',
  'search.prev': '上一项',
  'search.next': '下一项',
}

/**
 * composer.dock 查找栏组件工厂。所有浏览器/DOM 依赖经 deps 注入，
 * 组件本身只维护输入/选项/计数状态并驱动 controller。
 * @param {{h: Function, useState: Function, useEffect: Function, createController: Function, t?: Function}} deps
 */
export function makeSessionSearchComponent(deps = {}) {
  const { h, useState, useEffect, createController, t } = deps
  const label = (key) => (typeof t === 'function' && t(key)) || TEXT[key] || key
  const btn = (text, title, onClick, active) => ({
    type: 'button',
    title,
    onClick,
    'aria-label': title,
    style: {
      cursor: 'pointer', border: '1px solid transparent', borderRadius: 3,
      background: active ? 'rgba(255,255,255,0.16)' : 'transparent',
      color: 'inherit', fontSize: 12, lineHeight: '16px', minWidth: 20,
      padding: '1px 4px',
    },
  })

  return function SessionSearchComponent(props) {
    const sessionId = props && props.sessionId
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [options, setOptions] = useState({ caseSensitive: false, wholeWord: false, regex: false })
    const [state, setState] = useState({ current: -1, total: 0, invalidRegex: false })
    // 每个组件实例持有稳定 controller；选项/查询变化时重新匹配。
    const [ctrl] = useState(() => (typeof createController === 'function' ? createController() : null))

    useEffect(() => {
      if (!ctrl) return
      try { setState(ctrl.search(query, options)) } catch (_) { /* 控制器异常不影响 UI */ }
    }, [query, options, ctrl, sessionId])

    useEffect(() => () => { if (ctrl) { try { ctrl.close() } catch (_) {} } }, [ctrl])

    if (!open) {
      return h('button', {
        type: 'button',
        title: label('search.open'),
        'aria-label': label('search.open'),
        onClick: () => setOpen(true),
        style: { cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', fontSize: 14, padding: '0 6px' },
      }, '🔍')
    }

    const toggle = (key) => setOptions({ ...options, [key]: !options[key] })
    const move = (dir) => { if (ctrl) { try { setState(ctrl.move(dir)) } catch (_) {} } }
    const close = () => {
      if (ctrl) { try { ctrl.close() } catch (_) {} }
      setQuery('')
      setOpen(false)
    }
    const countText = state.total > 0
      ? formatCount(state.current, state.total)
      : (query ? label('search.noResult') : '')

    const bar = h('div', {
      style: {
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '4px 8px', fontSize: 12, lineHeight: '18px',
        background: 'var(--dsh-surface-2, rgba(127,127,127,0.12))',
        borderRadius: 6,
      },
    },
      h('input', {
        type: 'text',
        value: query,
        placeholder: label('search.placeholder'),
        'aria-label': label('search.placeholder'),
        onChange: (e) => setQuery((e && e.target && e.target.value) || ''),
        style: {
          flex: '1 1 auto', minWidth: 80, background: 'transparent',
          border: 'none', outline: 'none', color: 'inherit', fontSize: 12,
        },
      }),
      h('span', { style: { whiteSpace: 'nowrap', opacity: 0.85 } }, countText),
      h('button', btn('Aa', label('search.caseSensitive'), () => toggle('caseSensitive'), options.caseSensitive), 'Aa'),
      h('button', btn('ab', label('search.wholeWord'), () => toggle('wholeWord'), options.wholeWord), 'ab'),
      h('button', btn('.*', label('search.regex'), () => toggle('regex'), options.regex), '.*'),
      h('button', btn('↑', label('search.prev'), () => move(-1)), '↑'),
      h('button', btn('↓', label('search.next'), () => move(1)), '↓'),
      h('button', btn('✕', label('search.close'), close), '✕'),
    )
    // 非法正则提示做成独立行，避免挤压查找栏主行。
    if (state.invalidRegex) {
      return h('div', { style: { display: 'flex', flexDirection: 'column' } },
        bar,
        h('span', { style: { fontSize: 11, opacity: 0.7 } }, label('search.invalidRegex')),
      )
    }
    return bar
  }
}

export { SEARCH_SLOT_ID }

// ---- 浮层改造：模块级 store / 全局快捷键 / 触发按钮 / 浮层组件 ----

export const SEARCH_OVERLAY_ID = 'model-badge-session-search-overlay'

const EMPTY_OPTIONS = () => ({ caseSensitive: false, wholeWord: false, regex: false })

/**
 * 会话内查找的模块级状态源。controller 持有高亮/滚动，store 持有
 * open/query/options/计数；组件通过 getSnapshot+subscribe 订阅。
 * 模块级意味着 Ctrl+F 与右上角按钮、以及浮层本身共享同一份状态。
 */
export function createSearchStore(controller) {
  let snapshot = {
    open: false, query: '', options: EMPTY_OPTIONS(), scope: 'all',
    current: -1, total: 0, invalidRegex: false,
  }
  const listeners = new Set()
  const emit = () => { for (const fn of [...listeners]) { try { fn() } catch (_) {} } }
  const applyResult = (result) => {
    snapshot = {
      ...snapshot,
      current: result && typeof result.current === 'number' ? result.current : -1,
      total: result && typeof result.total === 'number' ? result.total : 0,
      invalidRegex: !!(result && result.invalidRegex),
    }
  }
  const doSearch = () => {
    if (!controller || typeof controller.search !== 'function') return
    try {
      applyResult(controller.search(snapshot.query, { ...snapshot.options, scope: snapshot.scope }))
    } catch (_) {}
  }
  const closeController = () => {
    if (controller && typeof controller.close === 'function') {
      try { controller.close() } catch (_) {}
    }
  }
  const open = () => {
    // 打开时按当前 DOM 重新匹配一次，避免会话内容在关闭期间变化导致漏高亮。
    doSearch()
    emit()
    snapshot = { ...snapshot, open: true }
    emit()
  }
  const close = () => {
    closeController()
    snapshot = {
      ...snapshot, open: false, query: '', options: EMPTY_OPTIONS(), scope: 'all',
      current: -1, total: 0, invalidRegex: false,
    }
    emit()
  }
  const toggle = () => { snapshot.open ? close() : open() }

  return {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {}
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    open,
    close,
    toggle,
    setQuery(q) {
      snapshot = { ...snapshot, query: typeof q === 'string' ? q : '' }
      doSearch()
      emit()
    },
    setOption(key) {
      if (!key) return
      snapshot = { ...snapshot, options: { ...snapshot.options, [key]: !snapshot.options[key] } }
      doSearch()
      emit()
    },
    // 查找范围：'all'（全部）/ 'visible'（部分，仅直接可见内容）循环切换。
    setScope(scope) {
      const next = scope === 'visible' ? 'visible' : (scope === 'all' ? 'all' : (snapshot.scope === 'all' ? 'visible' : 'all'))
      snapshot = { ...snapshot, scope: next }
      doSearch()
      emit()
    },
    move(dir) {
      if (!controller || typeof controller.move !== 'function') return
      try { applyResult(controller.move(dir)) } catch (_) {}
      emit()
    },
    dispose() {
      closeController()
      listeners.clear()
    },
  }
}

/**
 * 全局固定输入键盘处理器：Ctrl+F / Cmd+F 切换浮层，Esc 关闭。
 * 接在 ctx.shortcuts.observeFixedInput 上（与历史 ↑↓ 同一链路），
 * 输入法组合态/重复键/模态框/多余修饰键一律跳过，命中后 consume 防止
 * 落进 DSH 自身的输入处理。
 */
export function makeSearchKeyHandler(store) {
  return (input) => {
    if (!input || input.type !== 'keydown') return
    const g = input.gesture
    if (!g || typeof g.code !== 'string') return
    const context = input.context || {}
    if (context.modal !== null && context.modal !== undefined) return
    if (context.region === 'terminal') return
    if (g.composing || g.repeat || g.defaultPrevented) return
    const plain = !g.alt && !g.shift
    const mod = (g.control && !g.meta) || (g.meta && !g.control)

    if (g.code === 'KeyF' && plain && mod) {
      if (typeof store.toggle === 'function') store.toggle()
      if (typeof input.consume === 'function') input.consume()
      return
    }
    if (g.code === 'Escape' && store.getSnapshot && store.getSnapshot().open) {
      if (typeof store.close === 'function') store.close()
      if (typeof input.consume === 'function') input.consume()
    }
  }
}

/** 右上角 utilities 的 🔍 触发按钮（纯渲染，点击调 store.open）。 */
export function makeSearchTriggerComponent(store, deps = {}) {
  const { h, t } = deps
  const label = (key) => (typeof t === 'function' && t(key)) || TEXT[key] || key
  return function SearchTriggerComponent() {
    return h('button', {
      type: 'button',
      title: label('search.open'),
      'aria-label': label('search.open'),
      onClick: () => { if (store && typeof store.open === 'function') store.open() },
      style: { cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', fontSize: 14, padding: '0 6px' },
    }, '🔍')
  }
}

/** 浮层查找栏主体：返回可放进 portal 的虚拟节点树。 */
function renderFinder(h, snapshot, store, label, btn) {
  const toggle = (key) => store.setOption(key)
  const move = (dir) => store.move(dir)
  const countText = snapshot.total > 0
    ? formatCount(snapshot.current, snapshot.total)
    : (snapshot.query ? label('search.noResult') : '')
  const bar = h('div', {
    style: {
      display: 'flex', alignItems: 'center', gap: 4,
      padding: '4px 8px', fontSize: 12, lineHeight: '18px',
      // 亮色配色：与浅色主题一致，不依赖 DSH 的深色 surface 变量。
      background: '#ffffff',
      borderRadius: 8, whiteSpace: 'nowrap',
      width: '100%', boxSizing: 'border-box',
    },
  },
    h('input', {
      type: 'text',
      value: snapshot.query,
      placeholder: label('search.placeholder'),
      'aria-label': label('search.placeholder'),
      autoFocus: true,
      onChange: (e) => store.setQuery((e && e.target && e.target.value) || ''),
      style: {
        flex: '1 1 auto', minWidth: 60, background: 'transparent',
        border: 'none', outline: 'none', color: 'inherit', fontSize: 12,
      },
    }),
    // 计数文本固定宽度：命中数从个位涨到百位时不再挤压/撑大浮层。
    h('span', { style: { opacity: 0.85, flex: '0 0 auto', minWidth: 104, textAlign: 'right' } }, countText),
    h('button', btn(
      snapshot.scope === 'visible' ? label('search.scope.visible') : label('search.scope.all'),
      label('search.scope.title'),
      () => store.setScope(),
      snapshot.scope === 'visible',
    ), snapshot.scope === 'visible' ? label('search.scope.visible') : label('search.scope.all')),
    h('button', btn('Aa', label('search.caseSensitive'), () => toggle('caseSensitive'), snapshot.options.caseSensitive), 'Aa'),
    h('button', btn('ab', label('search.wholeWord'), () => toggle('wholeWord'), snapshot.options.wholeWord), 'ab'),
    h('button', btn('.*', label('search.regex'), () => toggle('regex'), snapshot.options.regex), '.*'),
    h('button', btn('↑', label('search.prev'), () => move(-1)), '↑'),
    h('button', btn('↓', label('search.next'), () => move(1)), '↓'),
    h('button', btn('✕', label('search.close'), () => store.close()), '✕'),
  )
  if (snapshot.invalidRegex) {
    return h('div', { style: { display: 'flex', flexDirection: 'column' } },
      bar,
      h('span', { style: { fontSize: 11, opacity: 0.7 } }, label('search.invalidRegex')),
    )
  }
  return bar
}

/**
 * 右上角浮层组件：关闭时返回 null；打开时经 createPortal 渲染到 body，
 * 固定在视口右上角、贴合会话区顶部。用 useState+useEffect 订阅 store，
 * 不依赖 useSyncExternalStore（deps 只注入这两个 hook）。
 */
export function makeSearchOverlayComponent(store, deps = {}) {
  const { h, useState, useEffect, createPortal, t } = deps
  const label = (key) => (typeof t === 'function' && t(key)) || TEXT[key] || key
  const btn = (text, title, onClick, active) => ({
    type: 'button',
    title,
    onClick,
    'aria-label': title,
    style: {
      cursor: 'pointer', border: '1px solid transparent', borderRadius: 3,
      background: active ? 'rgba(0,0,0,0.08)' : 'transparent',
      color: '#1f1f1f', fontSize: 12, lineHeight: '16px', minWidth: 20,
      padding: '1px 4px',
    },
  })

  return function SearchOverlayComponent() {
    const [, forceRender] = useState(0)
    useEffect(() => {
      if (!store || typeof store.subscribe !== 'function') return undefined
      return store.subscribe(() => forceRender(n => n + 1))
    }, [store])
    const snapshot = store && typeof store.getSnapshot === 'function'
      ? store.getSnapshot() : null
    if (!snapshot || !snapshot.open) return null

    const finder = renderFinder(h, snapshot, store, label, btn)
    const shell = h('div', {
      'data-model-badge-search-overlay': '',
      style: {
        // 下移到会话头部 darker 分隔线之下（约视口 y=140），避免压在 tab 行上。
        position: 'fixed', top: 150, right: 24, zIndex: 10000,
        // 固定宽度：结果计数变化（如「第 1 项」→「第 125 项」）不再撑大浮层。
        width: 520, boxSizing: 'border-box',
        padding: 4, borderRadius: 10,
        border: '1px solid rgba(0,0,0,0.14)',
        background: '#ffffff',
        color: '#1f1f1f',
        boxShadow: '0 6px 24px rgba(0,0,0,0.18)',
      },
    }, finder)
    if (typeof createPortal === 'function') {
      const container = typeof document !== 'undefined' && document.body ? document.body : null
      return createPortal(shell, container)
    }
    return shell
  }
}

/**
 * 右上角查找按钮 + 浮层的合并组件。
 * 浮层必须作为按钮的子节点渲染（经 createPortal 到 body），不能注册到
 * conversation.view —— 那是 list 槽，每个注册项会被渲染成一个会话视图 tab，
 * 浮层挂进去会多出一个空白的 model-badg... 标签页。
 */
export function makeSearchButtonComponent(store, deps = {}) {
  const { h, Fragment, t } = deps
  const label = (key) => (typeof t === 'function' && t(key)) || TEXT[key] || key
  const OverlayComponent = makeSearchOverlayComponent(store, deps)
  return function SearchButtonComponent() {
    return h(Fragment || 'div', null,
      h('button', {
        type: 'button',
        title: label('search.open'),
        'aria-label': label('search.open'),
        onClick: () => { if (store && typeof store.open === 'function') store.open() },
        style: { cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', fontSize: 14, padding: '0 6px' },
      }, '🔍'),
      h(OverlayComponent),
    )
  }
}
