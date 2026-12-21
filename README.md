# dsh-modelbadge

DSH（DeepSeek Harness）客户端 bundle 插件：在会话列表与输入框展示当前模型信息，提供会话内查找（Ctrl+F 浮层）、输入历史、输入状态栏、`/` 与 `/k` 双入口快捷输入，并能从自定义端点自动获取模型、1:1 写入 DSH 模型菜单。

全部功能通过 DSH 官方 slot、inputTriggers 与 Remote 契约实现，不修改 DSH 核心、不读取输入框 DOM、不读写兄弟插件状态。

## 功能

| 板块 | 说明 |
|------|------|
| 会话模型标识 | 在每个会话行尾显示厂商与模型名 |
| 进行中模型标识 | 在模型菜单中就地标记各会话占用状态（含并发会话数 ×N），避开正在使用的模型 |
| 会话内查找 | 右上角 🔍 按钮或 Ctrl+F 打开浮层，逐条定位并高亮当前会话消息中的关键词，支持全部/仅可见范围与大小写、全词、正则匹配 |
| 输入历史 | 输入框为空时用上下方向键回溯已发送内容 |
| 输入状态栏 | 在输入框上方显示当前模型、连接与输入状态 |
| 六个功能开关 | 设置分区内开关，切换即时生效且重启保留 |
| 快捷语句 | `/` 与 `/k` 触发插入已保存的提示词 |
| 自动获取模型 | 探测自定义端点，把模型 1:1 写入 DSH 模型菜单 |

### 自动获取模型

在设置分区的「自动获取模型」卡片中管理多个供应商，每个供应商包含：

- **供应商配置**：route、名称、Base URL、API Key 与协议（协议白名单，默认 `openai-completions`）。
- **探测候选**：调用端点发现可用模型，把完整字段（id、name、contextWindow、maxTokens、reasoningEfforts 等）放入候选列表，支持勾选、手动新增与自动刷新。
- **写入 DSH**：打开「写入 DSH」开关后按当前配置 1:1 推入 DSH 模型菜单；关闭时不探测、不写入。关闭开关或删除供应商会同步删除 DSH 侧的 provider 与 credential。
- **重试策略**：可选默认或自定义重试模式，配置重试次数、HTTP 状态码白名单、初始/最大延迟与抖动。

发现与写入复用 DSH 自带的 settings-models Remote；Remote 缺失或失败时静默降级，不影响 `apply()` 与模型菜单（冷启动零抛出红线）。

开关值、快捷语句、供应商配置与 API Key 都保存在 `~/.dsh/dsh-modelbadge/settings.json`；输入历史保存在浏览器 localStorage。详细功能见 [docs/DETAIL.md](docs/DETAIL.md)。

## 安装

通过 DSH 插件管理器安装本包：

```bash
dsh plugin --profile web add @qiling12138/dsh-modelbadge
```

安装后在设置中启用即可；六个开关默认全开。

## 开发

源码为 `src/client/*.js` 多文件 ESM，构建产物 `lib/client.js` 是单文件经典脚本（顶层无 `import`/`export`，供 DSH 以经典脚本加载）；vendor 字段契约单一来源于 `src/common/types.js`。

```bash
npm install
npm run build        # esbuild 构建 lib/client.js
npm run build:watch  # 开发期：源码变更即重建，配合 DSH 客户端 HMR 自动重载
npm test             # 先构建，再跑 Node 内置 node:test 全量单测
```

构建依赖只有 `esbuild`（开发期）；运行时依赖由 DSH 平台提供（React、`@deepseek-ai/*`），不随包发布。

## 许可

MIT
