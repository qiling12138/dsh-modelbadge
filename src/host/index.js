/**
 * dsh-modelbadge bundle 的 Host 半边。
 * 负责 Config 契约以及一个 webServer 路由，该路由把
 * ~/.dsh/dsh-modelbadge/settings.json 暴露给浏览器客户端。所有渲染和用户状态
 * 都在 Client 模块中。
 *
 * 该路由注册在 ctx.webServer 上（与 shell 同源），而不是 /api 下的
 * connection.fetch：/api 是加密的 RPC 通道，其请求携带 Peer token，
 * 因此浏览器直接 fetch 会返回 401。open-in-app 正是采用这种 webServer 模式。
 */

export { Config } from '../feature/settings/config.js'

// Cordis strict 模式要求 host 半边接触到的每个服务都要预先声明；
// 否则访问 ctx.webServer 会在激活时抛错，整个插件静默启动失败
// （即"装了但什么都不出现"的情形）。
export const inject = ['webServer', 'connection']

import { SETTINGS_ROUTE, SETTINGS_DEFAULTS, MODEL_DISCOVERY_ROUTE } from '../common/types.js'
import { settingsLoad, settingsSave } from './settings-store.js'

const ROUTE_PATH = '/' + SETTINGS_ROUTE
const DISCOVERY_PATH = '/' + MODEL_DISCOVERY_ROUTE

const defaults = { settingsLoad, settingsSave, upstreamFetch: (...args) => globalThis.fetch(...args) }
let overrides = {}

/** 用于测试的依赖注入；传空对象则恢复为真实依赖。 */
export function __setTestDeps(next = {}) {
  overrides = next
}

function active() {
  return { ...defaults, ...overrides }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** 收集有长度上限的请求体，作为 UTF-8 文本；出错时返回空字符串。 */
function readBody(req) {
  return new Promise((resolve) => {
    let raw = ''
    try {
      req.on('data', chunk => {
        raw += chunk
        if (raw.length > 8 * 1024 * 1024) raw = raw.slice(0, 8 * 1024 * 1024)
      })
      req.on('end', () => resolve(raw))
      req.on('error', () => resolve(''))
    } catch {
      resolve('')
    }
  })
}

/**
 * 构建设置路由处理器。与注册逻辑分开，便于测试在没有真实 webServer 的情况下
 * 驱动 GET/POST/owner-guard。
 */
export function settingsHandler(connection) {
  return async (req, res) => {
    // WebServer 处理器只接收 (req, res) —— 不会传入 Peer。官方的 open-in-app
    // 路由通过 ctx.connection 做认证，它施加 Host/Origin 栅栏与浏览器会话：
    // 请求携带有效的 owner Peer 时返回 undefined，否则返回拒绝状态码。
    if (!connection || typeof connection.requestRejection !== 'function') {
      sendJson(res, 403, { ok: false, error: 'forbidden' })
      return
    }
    const rejection = connection.requestRejection(req)
    if (rejection !== undefined) {
      sendJson(res, rejection, { ok: false, error: 'forbidden' })
      return
    }
    const { settingsLoad: load, settingsSave: save } = active()
    try {
      const method = (req?.method || 'GET').toUpperCase()
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, settings: load() })
        return
      }
      if (method === 'POST') {
        let parsed = {}
        try {
          parsed = JSON.parse(await readBody(req))
        } catch { parsed = {} }
        const patch = parsed && typeof parsed === 'object' ? parsed : {}
        const next = save({ ...SETTINGS_DEFAULTS, ...patch })
        sendJson(res, 200, { ok: true, settings: next })
        return
      }
      sendJson(res, 405, { ok: false, error: 'method not allowed' })
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'internal error' })
      void err
    }
  }
}

/**
 * 把 OpenAI 兼容的 /v1/models 响应解析为完整的候选 model。
 * 类型错误的字段按字段逐个丢弃；每个 reasoning effort key 都保留。
 * 导出以便测试无需真实 webServer 即可驱动它。
 */
export function parseUpstreamModels(payload) {
  const rows = payload && Array.isArray(payload.data) ? payload.data : []
  const models = []
  let skipped = 0
  for (const m of rows) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id === '') { skipped++; continue }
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
    models.push(item)
  }
  return { models, skipped }
}

/**
 * 带 owner 守卫的 {baseURL}/models 代理。apiKey 只出现在请求的
 * Authorization 头中，被转发给上游，绝不持久化、记录或在响应中回显。
 */
export function discoveryHandler(connection) {
  return async (req, res) => {
    if (!connection || typeof connection.requestRejection !== 'function') {
      sendJson(res, 403, { ok: false, error: 'forbidden' })
      return
    }
    const rejection = connection.requestRejection(req)
    if (rejection !== undefined) {
      sendJson(res, rejection, { ok: false, error: 'forbidden' })
      return
    }
    if ((req?.method || 'GET').toUpperCase() !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'method not allowed' })
      return
    }
    let parsed = {}
    try { parsed = JSON.parse(await readBody(req)) } catch { parsed = {} }
    const raw = parsed && typeof parsed.baseURL === 'string' ? parsed.baseURL.trim() : ''
    let url
    try {
      url = new URL(raw)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('bad scheme')
    } catch {
      sendJson(res, 400, { ok: false, error: 'invalid baseURL' })
      return
    }
    const endpoint = url.href.replace(/\/+$/, '') + '/models'
    const auth = req?.headers?.authorization
    const headers = { accept: 'application/json' }
    if (typeof auth === 'string' && auth) headers.authorization = auth
    try {
      const { upstreamFetch } = active()
      const response = await upstreamFetch(endpoint, { method: 'GET', headers })
      if (!response || !response.ok) {
        sendJson(res, 502, { ok: false, error: 'upstream refused' })
        return
      }
      const text = await response.text()
      const payload = JSON.parse(text.slice(0, 8 * 1024 * 1024))
      const { models } = parseUpstreamModels(payload)
      sendJson(res, 200, { ok: true, models })
    } catch {
      sendJson(res, 502, { ok: false, error: 'upstream failed' })
    }
  }
}

/**
 * 激活钩子。在 ctx.webServer 上注册仅 owner 可访问的设置路由，
 * 并返回一个（通过 ctx.effect）注销它的 disposer。每一步都有防护：
 * 此处一旦失败会传到 app-boot 的致命错误处理，杀掉 DSH。
 *
 * @param {object} ctx - Host 上下文。
 * @param {object} _config - Host 配置（未使用；settings.json 才是事实来源）。
 */
export function apply(ctx, _config) {
  // 没有 webServer 的上下文意味着没有浏览器半边需要服务；保持真正的空操作，
  // 使冷启动检查与非 DSH 调用方不会注册任何东西。
  const webServer = ctx?.webServer
  if (!webServer?.register) return

  const connection = ctx?.connection
  const routes = [
    { kind: 'exact', path: ROUTE_PATH, handler: settingsHandler(connection) },
    { kind: 'exact', path: DISCOVERY_PATH, handler: discoveryHandler(connection) },
  ]

  for (const route of routes) {
    try {
      if (ctx?.effect) {
        ctx.effect(() => webServer.register(route), `dsh-modelbadge: ${route.path}`)
      } else {
        webServer.register(route)
      }
    } catch (err) {
      console.warn('[dsh-modelbadge] route registration failed', route.path, err)
    }
  }
}
