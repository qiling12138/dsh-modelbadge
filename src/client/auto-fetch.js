// 客户端模块：autoFetch。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { DISCOVERY_ROUTE } from './constants.js'
import { useEffect } from './runtime.js'
import { AUTO_FETCH_PROTOCOLS, RETRY_DEFAULT_CODES, RETRY_MODES, createVendor, vendorSnapshotFrom } from './vendor.js'


    // ---- 自动拉取模型到官方菜单 -----------------------------
    // 三个 Remote 面由 DSH 自带的 settings-models 插件所有；我们通过本插件注入的
    // `remote` 复用它们，而不是重新实现发现/写入逻辑。失败或迟到的 Remote 会降级为
    // 静默的“拒绝”，因此缺失服务绝不会破坏 apply() 或模型菜单（冷启动红线）。
    const LLM_NS = 'llm-pi-ai'
    const ROUTE_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

    /** 官方凭据引用（store.ts 的 deriveKeyRef）：UPPER_SNAKE_API_KEY。 */
    function deriveKeyRef(route) {
      return String(route || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_API_KEY'
    }

    /** 由端点 URL 生成确定性的、路由安全的 provider id。 */
    function routeForBaseURL(baseURL) {
      let hash = 2166136261 // FNV-1a
      const s = String(baseURL || '')
      for (let i = 0; i < s.length; i++) {
        hash ^= s.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
      }
      const route = 'modelbadge-' + (hash >>> 0).toString(36)
      return ROUTE_RE.test(route) ? route : 'modelbadge'
    }

    /** 提取 RemoteResult 的拒绝消息；成功即任何不带 ok:false 的结果。 */
    function remoteError(result, fallback) {
      if (!result || typeof result !== 'object' || result.ok !== false) return null
      const error = result.error
      if (typeof error === 'string') return error
      if (error && typeof error === 'object') {
        if (typeof error.message === 'string' && error.message) return error.message
        try { return JSON.stringify(error) } catch (_) { /* 继续往下走 */ }
      }
      return fallback
    }

    /** 去除空白与尾部斜杠；空白表示“未配置”。 */
    function normalizeBaseURL(baseURL) {
      const s = String(baseURL == null ? '' : baseURL).trim()
      return s.replace(/\/+$/, '')
    }

    /** 构建官方发现请求；协议与可选 key 均走白名单。 */
    function buildDiscoveryRequest(snapshot, apiKey) {
      const baseURL = normalizeBaseURL(snapshot.autoFetchBaseURL)
      const protocol = String(snapshot.autoFetchProtocol || '')
      const api = AUTO_FETCH_PROTOCOLS.includes(protocol) ? protocol : 'openai-completions'
      const req = { baseURL, api }
      const key = String(apiKey == null ? '' : apiKey).trim()
      if (key) req.apiKey = key
      return req
    }

    /** 保留每个发现到的字段，供插件侧候选目录使用。 */
    function mapUpstreamModels(discovered) {
      const out = []
      for (const m of Array.isArray(discovered) ? discovered : []) {
        if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id === '') continue
        const item = { id: m.id }
        const strings = ['name', 'model', 'realid', 'alias', 'owned_by']
        for (const key of strings) if (typeof m[key] === 'string') item[key] = m[key]
        if (Number.isFinite(m.contextWindow)) item.contextWindow = m.contextWindow
        if (Number.isFinite(m.maxTokens)) item.maxTokens = m.maxTokens
        if (Array.isArray(m.input) && m.input.every(v => typeof v === 'string')) item.input = [...m.input]
        if (m.reasoningEfforts && typeof m.reasoningEfforts === 'object' && !Array.isArray(m.reasoningEfforts)) {
          item.reasoningEfforts = { ...m.reasoningEfforts }
        }
        if (typeof m.object === 'string') item.object = m.object
        if (typeof m.aggregate === 'boolean') item.aggregate = m.aggregate
        out.push(item)
      }
      return out
    }

    /** 将发现到的模型投影到官方 profile 的 `models` 数组。 */
    function mapModels(discovered) {
      const out = []
      for (const m of Array.isArray(discovered) ? discovered : []) {
        if (!m || typeof m.id !== 'string' || m.id === '') continue
        const item = { id: m.id }
        if (typeof m.name === 'string' && m.name) item.name = m.name
        if (typeof m.contextWindow === 'number') item.contextWindow = m.contextWindow
        if (typeof m.maxTokens === 'number') item.maxTokens = m.maxTokens
        // 官方 pi-ai schema 使用 `input` + `reasoningEfforts`，而非 `inputModalities`。
        if (Array.isArray(m.input) && m.input.length) item.input = [...m.input]
        if (m.reasoningEfforts && typeof m.reasoningEfforts === 'object' && !Array.isArray(m.reasoningEfforts)) {
          item.reasoningEfforts = { ...m.reasoningEfforts }
        }
        out.push(item)
      }
      return out
    }

    /**
     * 将 Remote 各面绑定到 settings store 的控制器。集中在一处，
     * 以便 UI 卡片、菜单自动触发与诊断共享它。
     */
    function createAutoFetchController(ctx, settingsStore) {
      // Remote 各面是独立的 Cordis 服务（`remote.settings` 等），异步挂载；
      // 基础的 `remote` 对象从不暴露它们。软 getter + 惰性刷新可避免
      // 缺失/迟到的面阻断 apply()。
      let facesCache = {}
      const faceNames = ['remote.llm', 'remote.credentials', 'remote.settings']
      const readFace = (name) => {
        try { return (ctx && typeof ctx.get === 'function' ? ctx.get(name, false) : null) || null }
        catch (_) { return null }
      }
      const refreshFaces = () => {
        const next = {}
        for (const name of faceNames) {
          const face = readFace(name)
          if (face) next[name.slice('remote.'.length)] = face
        }
        facesCache = next
        return facesCache
      }
      refreshFaces()
      const attachRemote = (next) => {
        if (next && typeof next === 'object') {
          for (const key of ['llm', 'credentials', 'settings']) {
            if (next[key]) facesCache[key] = next[key]
          }
        }
        refreshFaces()
      }
      const faces = () => {
        if (!facesCache.credentials || !facesCache.settings || !facesCache.llm) refreshFaces()
        return {
          llm: facesCache.llm || {},
          credentials: facesCache.credentials || {},
          settings: facesCache.settings || {},
        }
      }
      let baseURLOverride = null // 让测试/UI 无需 config ref 即可设置值
      const lastApplied = new Map() // route → signature；避免重写相同 profile
      const cache = new Map()

      const vendorList = () => {
        const list = settingsStore.getSnapshot().autoFetchVendors
        return Array.isArray(list) ? list : []
      }
      const writeVendors = (list) => settingsStore.set({ autoFetchVendors: list })
      const findVendor = (id) => vendorList().find(v => v && v.id === id) || null
      // 未显式传 vendor id 的调用默认指向第一张卡片。扁平旧字段已不复存在：
      // 一切都放在 vendor 卡片里。
      const defaultVendorId = () => vendorList()[0]?.id || null

      /** 将一张 vendor 卡片摊平为旧控制器方法所期望的形状。 */
      // 扁平键来自 common/types.js 中的唯一字段契约；
      // apiKey 保留其旧式 '' 回退（缺失 key 表示“无凭据”）。
      const vendorSnapshot = (v) => {
        const flat = vendorSnapshotFrom(v)
        if (flat.autoFetchApiKey == null) flat.autoFetchApiKey = ''
        return flat
      }

      const snapshot = (vendorId) => {
        const id = vendorId || defaultVendorId()
        const v = id ? findVendor(id) : null
        if (!v) return null
        const s = vendorSnapshot(v)
        // baseURLOverride 让测试/UI 无需持久化卡片即可设置值。
        if (baseURLOverride !== null && !vendorId) s.autoFetchBaseURL = baseURLOverride
        return s
      }
      const cacheKey = (s, vendorId) => (vendorId || defaultVendorId() || 'none') + '|' + s.autoFetchRoute + '|' + normalizeBaseURL(s.autoFetchBaseURL)

      const controller = {
        deriveKeyRef,
        routeForBaseURL,
        buildDiscoveryRequest,
        mapUpstreamModels,
        mapModels,
        snapshot,
        // 供测试与诊断暴露；持久化值仍是唯一来源。
        __settingsStore: settingsStore,
        listVendors() { return vendorList().map(v => ({ ...v })) },
        addVendor(draft) {
          const input = draft || {}
          const route = String(input.route || '')
          if (!ROUTE_RE.test(route) || vendorList().some(v => v && v.route === route)) return null
          const used = new Set(vendorList().map(v => v && v.id).filter(Boolean))
          const id = typeof input.id === 'string' && input.id && !used.has(input.id) ? input.id : (() => {
            let n = used.size + 1
            while (used.has('vendor-' + n)) n++
            return 'vendor-' + n
          })()
          const card = createVendor({ ...input, id, route })
          writeVendors([...vendorList(), card])
          return card
        },
        updateVendor(id, patch) {
          const list = vendorList()
          const index = list.findIndex(v => v && v.id === id)
          if (index < 0) return null
          const input = patch || {}
          // route 可编辑；拒绝畸形值及与另一张卡片的冲突
          // （同一张卡片保留自己的 route 始终没问题）。
          const route = input.route !== undefined ? input.route : list[index].route
          if (!ROUTE_RE.test(route) || list.some(v => v && v.id !== id && v.route === route)) return null
          const next = createVendor({ ...list[index], ...input, id, route })
          const updated = [...list]
          updated[index] = next
          writeVendors(updated)
          lastApplied.delete(next.route)
          cache.delete(cacheKey(vendorSnapshot(next), id))
          return next
        },
        removeVendor(id) {
          const list = vendorList()
          const target = list.find(v => v && v.id === id)
          if (!target) return false
          writeVendors(list.filter(v => !v || v.id !== id))
          lastApplied.delete(target.route)
          cache.delete(cacheKey(vendorSnapshot(target), id))
          return true
        },
        /**
         * 仅从 DSH 侧撤销某 vendor 的 provider 与凭据；本地卡片保留。
         * 由显式删除动作以及写入-DSH 开关关闭时共用。清除缓存条目，
         * 以便日后重新启用时执行重写，而不是命中未变化的签名。
         */
        async deleteFromDsh(id) {
          const v = findVendor(id)
          if (!v) return { ok: false, message: 'vendor not found' }
          const keyRef = deriveKeyRef(v.route)
          const { credentials, settings } = faces()
          if (v.apiKey && credentials && typeof credentials.unset === 'function') {
            try {
              const result = await credentials.unset(keyRef)
              const refused = remoteError(result, 'credential delete refused')
              if (refused) return { ok: false, message: refused }
            } catch (error) { return { ok: false, message: String(error) } }
          }
          if (!settings || typeof settings.mutate !== 'function') return { ok: false, message: 'settings write unavailable' }
          try {
            const result = await settings.mutate(LLM_NS, [{ op: 'unset', path: ['providers', v.route] }], undefined)
            const refused = remoteError(result, 'settings delete refused')
            if (refused) return { ok: false, message: refused }
          } catch (error) { return { ok: false, message: String(error) } }
          // applyToMenu 以 vendorId || route 为“未变化签名”缓存建键。
          lastApplied.delete(id || v.route)
          cache.delete(cacheKey(vendorSnapshot(v), id))
          return { ok: true, route: v.route }
        },
        async removeVendorFromDsh(id) {
          const outcome = await this.deleteFromDsh(id)
          if (!outcome.ok) return outcome
          this.removeVendor(id)
          return outcome
        },
        // 未传 vendorId 的调用指向第一张卡片，因此旧调用方在扁平字段
        // 移除后仍可继续工作。
        setCandidates(models, vendorId) {
          const candidates = mapUpstreamModels(models)
          const id = vendorId || (vendorList()[0] && vendorList()[0].id)
          if (id) this.updateVendor(id, { candidates })
          return candidates
        },
        setChecked(indices, vendorId) {
          const checked = Array.isArray(indices) ? indices.filter(i => Number.isInteger(i) && i >= 0) : []
          const id = vendorId || (vendorList()[0] && vendorList()[0].id)
          if (id) this.updateVendor(id, { checked })
          return checked
        },
        addCandidate(raw, vendorId) {
          const [item] = mapUpstreamModels([raw])
          if (!item) return null
          const id = vendorId || (vendorList()[0] && vendorList()[0].id)
          const current = id ? findVendor(id)?.candidates : []
          const next = [...(Array.isArray(current) ? current : []), item]
          if (id) this.updateVendor(id, { candidates: next })
          return item
        },
        setApiKey(value, vendorId) {
          const key = String(value == null ? '' : value)
          const id = vendorId || (vendorList()[0] && vendorList()[0].id)
          if (id) this.updateVendor(id, { apiKey: key })
          lastApplied.clear()
        },
        // 测试钩子：真正的写入门控位于第一张 vendor 卡片。
        __setWriteGate(on) {
          const id = defaultVendorId()
          if (id) this.updateVendor(id, { writeToDsh: !!on })
        },
        setBaseURL(value) { baseURLOverride = value == null ? null : String(value); lastApplied.clear() },
        async discover(force, vendorId) {
          const s = snapshot(vendorId)
          if (!s) return { kind: 'refused', message: 'vendor not found' }
          if (!normalizeBaseURL(s.autoFetchBaseURL)) return { kind: 'refused', message: 'baseURL is empty' }
          const key = cacheKey(s, vendorId)
          const now = Date.now()
          const hit = cache.get(key)
          if (!force && hit && now - hit.at < (Number(s.autoFetchTtlMs) || 300000)) {
            return { kind: 'found', models: hit.models, cached: true }
          }
          try {
            const response = await fetch(DISCOVERY_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json', ...(s.autoFetchApiKey ? { authorization: 'Bearer ' + s.autoFetchApiKey } : {}) },
              body: JSON.stringify({ baseURL: normalizeBaseURL(s.autoFetchBaseURL) }),
            })
            if (!response || !response.ok) return { kind: 'refused', message: 'discovery refused' }
            const payload = await response.json()
            if (!payload || !payload.ok) {
              const message = payload && typeof payload.error === 'string' ? payload.error : 'discovery refused'
              return { kind: 'refused', message }
            }
            const models = mapUpstreamModels(payload.models)
            cache.set(key, { at: now, models })
            return { kind: 'found', models }
          } catch (error) {
            return { kind: 'refused', message: String(error) }
          }
        },
        // `force` 供显式的 Write 按钮使用：用户有意点击时必须生效，
        // 即使自动写入开关关闭（该开关只管被动的菜单触发）。
        async applyToMenu(models, routeHint, nameHint, force, vendorId) {
          const s = snapshot(vendorId)
          if (!s) return { ok: false, message: 'vendor not found' }
          if (!force && !s.autoFetchWriteToDsh) return { ok: false, message: 'write disabled' }
          const baseURL = normalizeBaseURL(s.autoFetchBaseURL)
          if (!baseURL) return { ok: false, message: 'baseURL is empty' }
          const route = routeHint && ROUTE_RE.test(routeHint) ? routeHint
            : (ROUTE_RE.test(s.autoFetchRoute) ? s.autoFetchRoute : routeForBaseURL(baseURL))
          // 拼出 DSH 在每个 provider 下写入的同样的 retryPolicy 形状。
          // 对 `default` 完全省略该字段，让 DSH 继承自己的策略。
          const mode = RETRY_MODES.includes(s.autoFetchRetryMode) ? s.autoFetchRetryMode : 'default'
          const backoff = {
            initialDelayMs: s.autoFetchRetryInitialDelayMs,
            maxDelayMs: s.autoFetchRetryMaxDelayMs,
            jitterRatio: s.autoFetchRetryJitterRatio,
          }
          let retryPolicy
          if (mode === 'always') {
            retryPolicy = { mode: 'always', backoff }
          } else if (mode === 'normal') {
            retryPolicy = {
              mode: 'normal',
              maxRetries: s.autoFetchRetryMaxRetries,
              retryableCodes: s.autoFetchRetryCodes.length ? [...s.autoFetchRetryCodes] : [...RETRY_DEFAULT_CODES],
              backoff,
            }
          }
          const keyRef = deriveKeyRef(route)
          const key = s.autoFetchApiKey
          const { credentials, settings } = faces()
          if (key && credentials && typeof credentials.set === 'function') {
            try {
              // Remote 调用返回 `{ok, value|error}` 信封，而不是抛错。
              const result = await credentials.set(keyRef, key)
              const refused = remoteError(result, 'credential write refused')
              if (refused) return { ok: false, message: refused }
            } catch (error) {
              return { ok: false, message: String(error) }
            }
          }
          const profile = {
            api: AUTO_FETCH_PROTOCOLS.includes(s.autoFetchProtocol) ? s.autoFetchProtocol : 'openai-completions',
            baseURL,
            ...(nameHint ? { displayName: nameHint } : {}),
            ...(retryPolicy ? { retryPolicy } : {}),
            models: mapModels(models),
            ...(key ? { apiKeyEnv: keyRef } : {}),
          }
          const signature = JSON.stringify(profile)
          const signatureKey = vendorId || route
          if (signature === lastApplied.get(signatureKey)) return { ok: true, route, unchanged: true }
          if (!settings || typeof settings.mutate !== 'function') return { ok: false, message: 'settings write unavailable' }
          try {
            const result = await settings.mutate(LLM_NS, [{ op: 'set', path: ['providers', route], value: profile }], undefined)
            const refused = remoteError(result, 'settings write refused')
            if (refused) return { ok: false, message: refused }
            lastApplied.set(signatureKey, signature)
            return { ok: true, route }
          } catch (error) {
            return { ok: false, message: String(error) }
          }
        },
      }
      controller.attachRemote = attachRemote
      return controller
    }

    // ---- 菜单打开时自动触发 ---------------------------------------------
    // option slot 是一个 LIST 贡献项，在模型菜单渲染时被调用。我们贡献一个
    // 零视觉组件，其唯一职责是在挂载时发起一次新的发现（回写发生在 applyToMenu 中，
    // 而非此处，因此探测失败绝不会破坏菜单）。强制刷新绕过 TTL 缓存，
    // 使本菜单提供的模型反映上游此刻的状态。
    function createMenuAutoTrigger(autoFetch) {
      return function ModelBadgeAutoFetchSlot() {
        if (useEffect) {
          useEffect(() => {
            let alive = true
            const cards = (autoFetch.listVendors ? autoFetch.listVendors() : [])
              .filter(v => v && v.enabled && (v.candidateAutoRefresh || v.writeToDsh))
            if (!cards.length) return undefined
            for (const card of cards) {
              const run = async () => {
                try {
                  const outcome = await autoFetch.discover(false, card.id)
                  if (!alive || !outcome || outcome.kind !== 'found' || !Array.isArray(outcome.models) || !outcome.models.length) return
                  if (card.candidateAutoRefresh) autoFetch.setCandidates(outcome.models, card.id)
                  if (card.writeToDsh && Array.isArray(card.candidates) && card.candidates.length) {
                    const checkedModels = (card.checked || []).map(i => card.candidates[i]).filter(Boolean)
                    if (checkedModels.length) {
                      await autoFetch.applyToMenu(checkedModels, card.route, card.name, false, card.id)
                    }
                  }
                } catch (_) { /* 自动触发绝不能破坏菜单 */ }
              }
              void run()
            }
            return () => { alive = false }
          }, [])
        }
        return null
      }
    }


export { LLM_NS, ROUTE_RE, buildDiscoveryRequest, createAutoFetchController, createMenuAutoTrigger, deriveKeyRef, mapModels, mapUpstreamModels, normalizeBaseURL, remoteError, routeForBaseURL }
