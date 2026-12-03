// 界面只显示英文：去掉注释后，源码里不应再有中日韩文字
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

/** 去掉 // 行注释、块注释、HTML 注释；保留字符串里的 // （例如 URL） */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

// 屏蔽词表需要包含中文词，单独豁免
const EXEMPT = ['src/moderation/filter.ts']

describe('界面只用英文', () => {
  it('源码字符串中没有中文', () => {
    const files = [...walk(join(root, 'src')), join(root, 'index.html')].filter(
      (p) => /\.(ts|css|html)$/.test(p) && !EXEMPT.some((e) => p.endsWith(e)),
    )
    const offenders: string[] = []
    for (const p of files) {
      stripComments(readFileSync(p, 'utf8'))
        .split('\n')
        .forEach((line, i) => {
          if (/\p{Script=Han}/u.test(line)) offenders.push(`${p.replace(root + '/', '')}:${i + 1}: ${line.trim().slice(0, 80)}`)
        })
    }
    expect(offenders, offenders.join('\n')).toEqual([])
  })
})
