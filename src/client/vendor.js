// 客户端模块：vendor。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
//
// vendor 字段契约来自 src/common/types.js——唯一事实来源。
// 此前经典脚本入口在四处镜像了 VENDOR_FIELDS、默认值、flat 快照映射
// 以及持久化 fieldMap；新增一个字段需要改所有地方。现在由 esbuild 内联这些 import，
// 运行时在保持经典脚本语义的同时只有一个契约来源。
import {
  AUTO_FETCH_PROTOCOLS,
  AUTO_FETCH_RETRY_CODES,
  AUTO_FETCH_RETRY_MODES,
  AUTO_FETCH_VENDOR_FIELDS,
  VENDOR_PERSIST_FIELDS,
  VENDOR_TO_FLAT,
  createVendor,
  vendorSnapshotFrom,
} from '../common/types.js'

// REASONING_LEVELS 和官方 DSH 默认重试码是仅由客户端 UI 使用的展示常量；
// 它们不属于持久化的 vendor 契约，因此保留在本地（镜像官方 pi-ai schema）。
const REASONING_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const RETRY_DEFAULT_CODES = ['EMPTY_RESPONSE', 'RATE_LIMIT', 'SERVER', 'TIMEOUT', 'TRANSPORT']

// 从权威来源派生旧命名的数组常量，使客户端模块保留现有 import 名称，
// 而无需重复声明契约。
const VENDOR_FIELDS = AUTO_FETCH_VENDOR_FIELDS.map(f => f.key)
const RETRY_CHOICE_CODES = AUTO_FETCH_RETRY_CODES
const RETRY_MODES = AUTO_FETCH_RETRY_MODES

// flat-key → vendor-field 映射，由持久化白名单与唯一的 vendor→flat 契约派生一次。
// 取代了手写的 12 项 fieldMap。
const VENDOR_PERSIST_FIELD_MAP = Object.freeze(Object.fromEntries(
  VENDOR_PERSIST_FIELDS.map(field => [VENDOR_TO_FLAT[field], field]),
))

export {
  AUTO_FETCH_PROTOCOLS, REASONING_LEVELS, RETRY_CHOICE_CODES, RETRY_DEFAULT_CODES,
  RETRY_MODES, VENDOR_FIELDS, VENDOR_PERSIST_FIELD_MAP, createVendor, vendorSnapshotFrom,
}
