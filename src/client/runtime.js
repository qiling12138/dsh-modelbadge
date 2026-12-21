// 客户端模块：runtime。由构建迁移从经典脚本入口拆分而来；
// 由 scripts/build-client.mjs 打包进 lib/client.js。


    // 浏览器模块表。单测在不传 require 的情况下调用 factory()，因此
    // 降级为无副作用的组件，而不是抛错。缺少 react 模块同样绝不能
    // 破坏 factory 加载（冷启动红线）。
    let React = null
    try {
      if (typeof require === 'function') React = require('react')
    } catch (_) {
      React = null
    }
    const h = React && React.createElement ? React.createElement : () => null
    const Fragment = React && React.Fragment ? React.Fragment : null
    // 当设置经由 configForms 写入时，展示配置 ref 会变化。
    // 通过 useSyncExternalStore 订阅，可让 badge/状态栏在下一次写入时重新渲染，
    // 而不是一直显示旧文本直到切换会话。
    // 若缺少该 hook（单测 / 非 React 宿主），则降级为直接 ref.get()。
    const useStore = React && typeof React.useSyncExternalStore === 'function'
      ? React.useSyncExternalStore.bind(React)
      : null
    // auto-fetch 卡片的本地 UI 状态；设为可选，以便在没有 React 时
    // 经典脚本仍能解析并 apply（单测 / 冷启动）。
    const useState = React && typeof React.useState === 'function'
      ? React.useState.bind(React)
      : null
    const useEffect = React && typeof React.useEffect === 'function'
      ? React.useEffect.bind(React)
      : null
    // 浮层用 createPortal 渲染到 body，避开会话头部 overflow 裁剪。
    // 可选：缺失时浮层退回内联渲染（单测/非浏览器环境）。
    let createPortal = null
    try {
      if (typeof require === 'function') {
        const reactDom = require('react-dom')
        if (reactDom && typeof reactDom.createPortal === 'function') {
          createPortal = reactDom.createPortal.bind(reactDom)
        }
      }
    } catch (_) {
      createPortal = null
    }

    // 官方平台 Switch（一个带滑动滑块的 role="switch" 按钮），
    // 启动时注入到网页浏览器模块表——无需修改 package.json 的 inject 配置。
    // 可选：若该模块不可用（单测或非网页宿主），则在 switchRow 中回退到原生 checkbox。
    let Switch = null
    // 设置导航图标使用的官方齿轮图标（SettingsRoot 默认导航图标所用的同一个组件）。
    // 可选：回退到 unicode 齿轮字符。
    let GearIcon = null
    // 会话行首状态点组件，模型菜单就地标记复用同款。
    let StateDot = null
    try {
      if (typeof require === 'function') {
        let primitives = null
        try { primitives = require('@deepseek-ai/dsh-client-ui-primitives') } catch (_) { primitives = null }
        if (!primitives || typeof primitives.StateDot !== 'function') {
          try { primitives = require('@deepseek-ai/dsh-client-ui-primitives/client') } catch (_) { /* 保持现状 */ }
        }
        if (primitives && typeof primitives.Switch === 'function') Switch = primitives.Switch
        if (primitives && typeof primitives.IconSettingsOutlineMedium === 'function') {
          GearIcon = primitives.IconSettingsOutlineMedium
        }
        if (primitives && typeof primitives.StateDot === 'function') StateDot = primitives.StateDot
      }
    } catch (_) {
      Switch = null
      GearIcon = null
      StateDot = null
    }

    /**
     * 用于真机验证的诊断出口：DSH 仅通过控制台警告报告从未激活的客户端模块，
     * 因此若没有它，设置分区可能缺失且无从排查。
     */
    const diag = {
      applied: false, section: false, icon: false, error: null,
      badge: false, statusBar: false, history: false, quickInput: false,
      runningModelBadge: false,
    }
    try { window.__dshModelBadge = diag } catch (_) { /* 非浏览器环境 */ }


export { Fragment, GearIcon, React, StateDot, Switch, createPortal, diag, h, useEffect, useState, useStore }
