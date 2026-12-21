// 客户端模块：constants。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。


    const SECTION_ID = 'model-badge'
    const LOCALE_NS = 'modelBadge'
    // 经由 configForms 写入的设置命名空间；与 src/common/types.js 中的
    // TOGGLE_NAMESPACE 保持一致（经典脚本无法 import 它）。它是 Host 插件入口 id
    // （`cordis.patch.yml` 的 `id:`），而非包名——设置镜像会把它与命名空间视图的 `ns` 比对。
    const TOGGLE_NAMESPACE = 'dsh-modelbadge'

    // ---- 内联共享逻辑 -------------------------------------------------
    // 经典脚本入口无法 import ESM 的 common/feature 模块，因此运行时逻辑放在这里。
    // src/common + src/feature 对其做了镜像，并通过 node:test 锁定契约
    // （见 AGENTS.md 双轨规则）。
    // 设置持久化常量——src/common/types.js 的镜像，由
    // tests/client-entry.test.mjs 锁定。浏览器侧无法通过 ESM import 它们。
    const SETTINGS_DIR = 'dsh-modelbadge'
    const SNIPPETS_FIELD = 'snippets'
    // 空闲模型排序窗口字段——src/common/types.js RANKING_CONFIG_FIELDS 的镜像，
    // 由 tests/client-entry.test.mjs 锁定。经典脚本无法 import ESM 常量。
    const RANKING_HOURS_KEY = 'recentSessionHours'
    // Host 在 ctx.webServer 上注册的同源、文档相对路由。
    // 不在 /api 下：该前缀需要 Peer token，裸 fetch 会得到 401。
    const SETTINGS_ROUTE = 'dsh-modelbadge/settings'
    // Host 半边注册的完整字段发现代理路由。
    const DISCOVERY_ROUTE = 'dsh-modelbadge/models'
    const SETTINGS_DEFAULTS = {
      aliasRules: '[]',
      badgeAliasEnabled: true,
      statusBarAliasEnabled: true,
      badgeEnabled: true,
      historyEnabled: true,
      statusBarEnabled: true,
      quickInputEnabled: true,
      runningModelBadgeEnabled: true,
      searchEnabled: true,
      recentSessionHours: 24,
      autoFetchVendors: [],
      [SNIPPETS_FIELD]: [],
    }

export { DISCOVERY_ROUTE, LOCALE_NS, RANKING_HOURS_KEY, SECTION_ID, SETTINGS_DEFAULTS, SETTINGS_DIR, SETTINGS_ROUTE, SNIPPETS_FIELD, TOGGLE_NAMESPACE }
