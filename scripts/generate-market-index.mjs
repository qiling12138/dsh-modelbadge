// 生成 DSH 插件市场索引（format 1），供 GitHub Pages 托管。
// 索引格式以 DSH docs/user/guide/plugin-market 为准；只依赖 Node 内置模块。
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const en = JSON.parse(await readFile(path.join(root, 'locale/en.json'), 'utf8'));
const zh = JSON.parse(await readFile(path.join(root, 'locale/zh.json'), 'utf8'));

const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg.name)}`);
if (!response.ok) throw new Error(`npm registry responded ${response.status}`);
const registry = await response.json();

// 排除弃用、stub 和私有版本，只保留可安装包。
const published = Object.entries(registry.versions ?? {})
  .filter(([, manifest]) => !manifest.deprecated && !manifest.stub && !manifest.private)
  .map(([version]) => version);

// npm registry 刚发布后可能有传播延迟，用本地版本兜底。
if (!published.includes(pkg.version)) published.push(pkg.version);

const versions = published
  .map((version) => {
    const time = registry.time?.[version] ?? new Date().toISOString();
    return {
      version,
      publishTimestamp: Math.floor(Date.parse(time) / 1000),
      source: { type: 'npm' },
    };
  })
  .sort((a, b) => a.publishTimestamp - b.publishTimestamp);

const repository = String(pkg.repository?.url ?? '').replace(/^git\+/, '').replace(/\.git$/, '');

const index = {
  format: 1,
  title: { en: 'DSH Model Badge', zh: 'DSH 模型标识' },
  description: { en: 'Plugins by qiling12138.', zh: 'qiling12138 的插件。' },
  plugins: [
    {
      name: pkg.name,
      title: { en: en.meta.title, zh: zh.meta.title },
      description: { en: en.meta.description, zh: zh.meta.description },
      icon: 'icons/dsh-modelbadge.svg',
      author: 'qiling12138',
      ...(pkg.homepage ? { homepage: pkg.homepage } : {}),
      ...(repository ? { repository: { url: repository } } : {}),
      versions,
    },
  ],
};

await mkdir(path.join(site, 'icons'), { recursive: true });
await copyFile(path.join(root, 'icon.svg'), path.join(site, 'icons/dsh-modelbadge.svg'));
await writeFile(path.join(site, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`wrote site/index.json with ${versions.length} versions`);
