// 客户端模块：settingsStore。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。
import { SETTINGS_DEFAULTS, SETTINGS_ROUTE, SNIPPETS_FIELD } from './constants.js'


    /**
     * 创建供所有特性使用的统一内存设置 store。状态从 SETTINGS_DEFAULTS 起步，
     * 因此首次渲染无需等待网络；bootstrap() 通过同源 Host webServer 路由，
     * 从 ~/.dsh/<dir>/settings.json 补充数据，set() 则合并 + 通知 + 异步持久化。
     *
     * 若没有全局 fetch（单测 / 非网页宿主），则进入纯内存模式：不抛错、无挂起任务。
     * 持久化失败仅告警，内存状态照常更新。
     */
    function createSettingsStore(seed) {
      // 用 config ref 作为种子（测试夹具 / bootstrap 前的默认值）。来自 settings.json 的
      // 异步 bootstrap 会在 Host 路由响应后覆盖这些值，因此运行时以持久化文件为唯一事实来源。
      let state = { ...SETTINGS_DEFAULTS, [SNIPPETS_FIELD]: [], ...(seed || {}) }
      const listeners = new Set()
      // bootstrap 完成前所做的修改留在内存中，且必须优先于磁盘快照，
      // 否则用户的改动会被旧数据覆盖。
      let dirty = false
      let hydrated = false

      const notify = () => { for (const fn of [...listeners]) { try { fn() } catch (_) { /* 保证监听器安全 */ } } }
      const fetchFn = () => (typeof globalThis.fetch === 'function' ? Promise.resolve(globalThis.fetch) : null)

      const set = (patch) => {
        if (!patch || typeof patch !== 'object') return
        state = { ...state, ...patch }
        dirty = true
        notify()
        if (hydrated && persist()) dirty = false
      }

      const persist = () => {
        const fetch = globalThis.fetch
        if (typeof fetch !== 'function') return false
        try {
          Promise.resolve()
            .then(() => fetch(SETTINGS_ROUTE, {
              method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state),
            }))
            .catch(err => console.warn('[dsh-modelbadge] settings persist failed', err))
        } catch (err) {
          console.warn('[dsh-modelbadge] settings persist failed', err)
        }
        return true
      }

      const bootstrap = async () => {
        const fetch = await fetchFn()
        if (!fetch) return
        try {
          const resp = await fetch(SETTINGS_ROUTE)
          const body = resp && typeof resp.json === 'function' ? await resp.json() : null
          if (body && body.ok && body.settings && typeof body.settings === 'object') {
            // 脏客户端有尚未落盘的本地改动；不要让旧快照覆盖它们。
            if (!dirty) {
              state = { ...state, ...body.settings }
              notify()
            }
          }
          hydrated = true
          // 让订阅者（例如一次性配置迁移）观察到已补充数据的快照；
          // 它们在行动前会检查 getChannelState()。
          notify()
          // bootstrap 完成前所做的任何修改现在都必须持久化。
          if (dirty && persist()) dirty = false
        } catch (err) {
          console.warn('[dsh-modelbadge] settings bootstrap failed', err)
        }
      }

      return {
        subscribe(fn) { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn) },
        getSnapshot() { return state },
        set,
        bootstrap,
        dispose() {},
        // 用于真机验证设置通道的诊断信息。
        getChannelState() { return { hydrated } },
      }
    }


export { createSettingsStore }
