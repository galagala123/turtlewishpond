// 对照 CLAUDE.md 硬性规则做源码扫描
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BLESSINGS } from '../src/content/blessings'

const root = join(__dirname, '..')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
const sources = [...walk(join(root, 'src')), join(root, 'index.html')].map((p) => ({ p, s: readFileSync(p, 'utf8') }))

describe('合规扫描', () => {
  it('界面文案不含宗教表述（规则 8）', () => {
    const banned = ['寺', '殿', '佛', '僧', '烧香', '供奉', '法堂', '保佑', '功德']
    const bannedEn = /\b(temple|buddha|monk|shrine|church|mosque|pray|prayer|incense|blessed by)\b/i
    for (const { p, s } of sources) {
      for (const w of banned) expect(s.includes(w), `${p} 含有「${w}」`).toBe(false)
      expect(bannedEn.test(s), `${p} 含有英文宗教表述`).toBe(false)
    }
  })

  it('不引用废弃素材与参考产品（规则 1、2）', () => {
    for (const { p, s } of sources) {
      expect(/deprecated_do_not_ship|scene_monks/.test(s) && !p.endsWith('vite.config.ts'), p).toBe(false)
      expect(/sansatemple|maru-/i.test(s), p).toBe(false)
    }
  })

  it('不加载外部字体或第三方脚本（规则 3、4）', () => {
    // 打赏链接只是用户点击才跳转的普通链接，不会自动加载，单独豁免并在 support.test.ts 里校验域名
    for (const { p, s } of sources) {
      if (p.endsWith('src/config/support.ts')) continue
      expect(/https?:\/\/(?!github\.com\/lxgw)/.test(s), `${p} 含外部 URL`).toBe(false)
    }
  })

  it('不卖硬币、不做付费随机、不卖幸运（规则 5）', () => {
    // 允许接入支付，但只能卖固定内容的物品
    const banned = /buy ?coins?|coin ?packs?|coins? for sale|gacha|loot ?box|mystery ?box|lucky ?boost|luck ?boost|hit ?rate ?boost|extra ?luck|充值|抽卡|盲盒/i
    for (const { p, s } of sources) expect(banned.test(s), p).toBe(false)
  })

  it('不自行代收加密货币（规则 5）', () => {
    for (const { p, s } of sources) expect(/usdt|tether|wallet ?address|trc-?20|erc-?20/i.test(s), p).toBe(false)
  })

  it('愿望文字不进入网络协议（规则 6）', () => {
    const protocol = readFileSync(join(root, 'src/net/protocol.ts'), 'utf8')
    expect(/wish(Text)?\s*:/i.test(protocol)).toBe(false)
    const world = readFileSync(join(root, 'src/game/world.ts'), 'utf8')
    expect(world.includes('wishText')).toBe(false)
  })

  it('统计数字不写死（规则 7）', () => {
    const hud = readFileSync(join(root, 'src/ui/hud.ts'), 'utf8')
    expect(/online\.textContent\s*=\s*['"`]?\d/.test(hud)).toBe(false)
    expect(/today\.textContent\s*=\s*['"`]?\d/.test(hud)).toBe(false)
  })

  it('祝福卡文案不重复', () => {
    expect(new Set(BLESSINGS.map((b) => b.text)).size).toBe(BLESSINGS.length)
  })
})
