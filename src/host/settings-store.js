/**
 * dsh-modelbadge 的 Host 侧 settings.json 持久化。
 * 开关、显示字段和片段的唯一可编辑事实来源。
 * 历史记录仍留在浏览器 localStorage 中（范围外）；不做数据迁移。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  SETTINGS_DIR, SETTINGS_DEFAULTS, SNIPPETS_FIELD,
  AUTO_FETCH_RETRY_MODES, AUTO_FETCH_RETRY_CODES, AUTO_FETCH_PROTOCOLS,
  AUTO_FETCH_VENDORS_FIELD, createVendor,
} from '../common/types.js'

export { SETTINGS_DEFAULTS }

/** 模块级缓存：后续读取直接返回同一 snapshot，不再重读磁盘。 */
let settingsCache = null

/** 解析 settings.json 路径：优先 DSH_HOME 覆盖，否则用 ~/.dsh。 */
export function settingsFile(env = process.env) {
  const home = env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, SETTINGS_DIR, 'settings.json')
}

function coerceSnippets(value) {
  if (!Array.isArray(value)) return []
  return value.filter(
    s => s && typeof s.id === 'string' && typeof s.text === 'string',
  ).map(s => ({ id: s.id, text: s.text }))
}

const ROUTE_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/** 只保留类型正确的候选字段；reasoning effort 的 key 原样保留。 */
function coerceCandidates(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const m of value) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id === '') continue
    const item = { id: typeof m.id === 'string' ? m.id : '' }
    if (typeof m.name === 'string') item.name = m.name
    if (Array.isArray(m.model) && m.model.every(v => typeof v === 'string')) item.model = [...m.model]
    if (Number.isFinite(m.contextWindow)) item.contextWindow = m.contextWindow
    if (Number.isFinite(m.maxTokens)) item.maxTokens = m.maxTokens
    if (Array.isArray(m.input) && m.input.every(v => typeof v === 'string')) item.input = [...m.input]
    if (m.reasoningEfforts && typeof m.reasoningEfforts === 'object' && !Array.isArray(m.reasoningEfforts)) {
      item.reasoningEfforts = { ...m.reasoningEfforts }
    }
    out.push(item)
  }
  return out
}

function clampRetryFields(card) {
  const c = createVendor(card)
  if (!AUTO_FETCH_RETRY_MODES.includes(c.retryMode)) c.retryMode = 'default'
  if (!Number.isFinite(c.retryMaxRetries) || c.retryMaxRetries < 0) c.retryMaxRetries = 5
  if (!AUTO_FETCH_PROTOCOLS.includes(c.protocol)) c.protocol = 'openai-completions'
  c.retryCodes = Array.isArray(c.retryCodes)
    ? [...new Set(c.retryCodes.filter(code => AUTO_FETCH_RETRY_CODES.includes(code)))]
    : [...createVendor().retryCodes]
  for (const [field, fallback, min] of [
    ['retryInitialDelayMs', 500, 1], ['retryMaxDelayMs', 10000, 1], ['retryJitterRatio', 0.1, 0],
  ]) {
    if (!Number.isFinite(c[field]) || c[field] < min) c[field] = fallback
  }
  if (c.retryInitialDelayMs > 2147483647) c.retryInitialDelayMs = 500
  if (c.retryMaxDelayMs > 2147483647) c.retryMaxDelayMs = 10000
  c.retryMaxDelayMs = Math.max(c.retryMaxDelayMs, c.retryInitialDelayMs)
  if (c.retryJitterRatio > 1) c.retryJitterRatio = 0.1
  return c
}

/** 约束单张独立 vendor 卡片；无效卡片会被调用方跳过。 */
function coerceVendor(value) {
  if (!value || typeof value !== 'object') return null
  const card = clampRetryFields(value)
  if (typeof card.id !== 'string' || card.id === '') return null
  card.id = card.id.slice(0, 120)
  if (typeof card.route !== 'string' || !ROUTE_RE.test(card.route)) return null
  if (typeof card.name !== 'string') card.name = 'Auto Fetch'
  card.name = card.name.slice(0, 200)
  if (typeof card.baseURL !== 'string') card.baseURL = ''
  if (typeof card.apiKey !== 'string') card.apiKey = ''
  for (const key of ['enabled', 'writeToDsh', 'candidateAutoRefresh']) {
    if (typeof card[key] !== 'boolean') card[key] = createVendor()[key]
  }
  card.candidates = coerceCandidates(card.candidates)
  card.checked = Array.isArray(card.checked)
    ? card.checked.filter(i => Number.isInteger(i) && i >= 0 && i < card.candidates.length)
    : []
  return card
}

function coerceVendors(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const raw of value) {
    const card = coerceVendor(raw)
    if (!card || seen.has(card.route)) continue
    seen.add(card.route)
    out.push(card)
  }
  return out
}

function coerceRules(value) {
  if (typeof value !== 'string') return '[]'
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? value : '[]'
  } catch {
    return '[]'
  }
}

/** 排序窗口：只接受 1..720 的整数，否则回退默认 24。 */
function coerceHours(value) {
  const fallback = SETTINGS_DEFAULTS.recentSessionHours
  return Number.isInteger(value) && value >= 1 && value <= 720 ? value : fallback
}

/** 把每个字段约束为其声明的类型，失败时回退到派生默认值。 */
function clamp(input) {
  const out = { ...SETTINGS_DEFAULTS }
  if (!input || typeof input !== 'object') return out
  for (const key of ['badgeEnabled', 'historyEnabled', 'statusBarEnabled', 'quickInputEnabled', 'runningModelBadgeEnabled',
    'badgeAliasEnabled', 'statusBarAliasEnabled']) {
    if (typeof input[key] === 'boolean') out[key] = input[key]
  }
  if (Object.hasOwn(input, 'aliasRules')) out.aliasRules = coerceRules(input.aliasRules)
  if (Object.hasOwn(input, 'recentSessionHours')) out.recentSessionHours = coerceHours(input.recentSessionHours)
  if (Object.hasOwn(input, SNIPPETS_FIELD)) out[SNIPPETS_FIELD] = coerceSnippets(input[SNIPPETS_FIELD])
  if (Object.hasOwn(input, AUTO_FETCH_VENDORS_FIELD)) {
    out[AUTO_FETCH_VENDORS_FIELD] = coerceVendors(input[AUTO_FETCH_VENDORS_FIELD])
  }
  return out
}

/** 加载设置：容错解析，合并到默认值之上，约束类型，并缓存。 */
export function settingsLoad(file = settingsFile()) {
  if (settingsCache) return settingsCache
  let parsed = {}
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    parsed = {}
  }
  settingsCache = clamp(parsed)
  return settingsCache
}

/** 原子地保存设置（临时文件 + 重命名），更新缓存，返回 snapshot。 */
export function settingsSave(next, file = settingsFile()) {
  const snapshot = clamp(next)
  settingsCache = snapshot
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(snapshot), 'utf8')
    try {
      fs.renameSync(tmp, file)
    } catch {
      // Windows：覆盖已有文件时重命名可能失败；回退为直接写入。
      fs.writeFileSync(file, JSON.stringify(snapshot), 'utf8')
      try { fs.unlinkSync(tmp) } catch { /* 尽力而为 */ }
    }
  } catch {
    try { fs.unlinkSync(tmp) } catch { /* 尽力而为 */ }
  }
  return snapshot
}

/** 清除进程内缓存（仅供测试使用）。 */
export function settingsReset() {
  settingsCache = null
}
