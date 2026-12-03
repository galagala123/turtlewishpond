// 构建产物合规检查：npm run build 最后一步自动执行，任一项不通过即退出码 1
// 1. 废弃素材（按文件名与内容哈希）未进入 dist
// 2. 没有引用参考产品
// 3. 没有加载外部字体 CDN 或其他第三方 URL 的代码
// 4. 字体许可证随包分发
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const dist = join(root, 'dist')
const deprecatedDir = join(root, 'assets/deprecated_do_not_ship')

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

const errors = []
const files = walk(dist)

const banned = existsSync(deprecatedDir) ? new Set(walk(deprecatedDir).map(sha)) : new Set()
for (const f of files) {
  const rel = relative(dist, f)
  if (/deprecated_do_not_ship|scene_monks/i.test(rel)) errors.push(`废弃素材文件名出现在产物中：${rel}`)
  if (banned.has(sha(f))) errors.push(`废弃素材内容出现在产物中：${rel}`)
}

const textFiles = files.filter((f) => /\.(js|css|html|json|txt|svg)$/.test(f))
// PixiJS 源码里有文档、报错链接等字符串，只拦截会真正发出请求的写法
const thirdParty = [
  /fonts\.googleapis\.com/,
  /fonts\.gstatic\.com/,
  /googletagmanager|google-analytics|gtag\(/,
  /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/,
  /@import\s+url\(\s*['"]?https?:/,
  /url\(\s*['"]?https?:\/\//,
]
for (const f of textFiles) {
  const rel = relative(dist, f)
  const s = readFileSync(f, 'utf8')
  if (/sansatemple/i.test(s)) errors.push(`产物中出现参考产品名称：${rel}`)
  for (const re of thirdParty) if (re.test(s)) errors.push(`产物中出现第三方资源 ${re}：${rel}`)
}

for (const need of ['fonts/pond-kai/OFL.txt', 'fonts/pond-kai/PondKai-Regular.woff2']) {
  if (!existsSync(join(dist, need))) errors.push(`缺少 ${need}`)
}

if (errors.length) {
  console.error('✗ dist 合规检查未通过：\n  ' + errors.join('\n  '))
  process.exit(1)
}
console.log(`✓ dist 合规检查通过（${files.length} 个文件）`)
