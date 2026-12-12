/**
 * 客户端 bundle 构建：esbuild CJS + ModuleLoader 信封。
 *
 * 源码 src/client/app.js（ESM）导出 createClient(require)；信封的 factory
 * 返回 createClient(require) 的 { inject, apply }，使 DSH 以经典脚本加载
 * lib/client.js 时行为与旧单文件入口一致。react / @deepseek-ai/* 由模块表
 * 通过 factory(require) 提供，声明为 external、不打包。顶层无 import/export。
 */
import * as esbuild from 'esbuild'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

// 身份唯一真相源取 package.json name：信封 factory id 必须与包名一致，
// 否则同一 client.js 会按两条身份路径各加载一次并抛 duplicate factory registration。
const { name: MODULE_ID } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const OUT = path.resolve('lib/client.js')

const options = {
  entryPoints: ['src/client/app.js'],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  logLevel: 'info',
  external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/*'],
  outdir: 'lib',
  absWorkingDir: process.cwd(),
}

function wrap(cjs) {
  return `window.__ModuleLoader__.load({id:${JSON.stringify(MODULE_ID)},factory:(require)=>{const module={exports:{}};const exports=module.exports;\n${cjs}\nreturn module.exports.createClient(require);}});\n`
}

async function emit(result) {
  const cjs = result.outputFiles?.find(f => f.path.endsWith('.js'))?.text ?? ''
  if (!cjs) throw new Error('客户端构建未产出 JS')
  await mkdir(path.dirname(OUT), { recursive: true })
  await writeFile(OUT, wrap(cjs), 'utf8')
  console.log(`客户端 bundle 已写出：${OUT}`)
}

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: 'envelope', setup(build) { build.onEnd(result => { if (result.errors.length === 0) void emit(result) }) } }],
  })
  await ctx.watch()
  console.log('客户端构建监听中：src/client/')
} else {
  await emit(await esbuild.build(options))
}
