import { describe, expect, it } from 'vitest'
import { checkNickname, sanitizeRemoteNickname } from '../src/moderation/filter'
import { randomNickname } from '../src/content/nicknames'

describe('checkNickname', () => {
  it('接受正常昵称', () => {
    for (const n of ['Sunny Turtle', '慢悠悠的小金龟', 'Turtle_01', '거북이', 'かめ', 'เต่า']) expect(checkNickname(n).ok).toBe(true)
  })

  it('拒绝空、过长、非法字符', () => {
    expect(checkNickname('   ').ok).toBe(false)
    expect(checkNickname('A'.repeat(19)).ok).toBe(false)
    expect(checkNickname('<script>').ok).toBe(false)
  })

  it('拒绝联系方式与网址', () => {
    expect(checkNickname('加我13800138000').ok).toBe(false)
    expect(checkNickname('www点com').ok).toBe(false)
  })

  it('拒绝屏蔽词，包括空格、全角、谐音数字变体', () => {
    expect(checkNickname('傻 逼').ok).toBe(false)
    expect(checkNickname('ＦＵＣＫ').ok).toBe(false)
    expect(checkNickname('5hit').ok).toBe(false)
    expect(checkNickname('官方客服').ok).toBe(false)
  })

  it('随机昵称总能通过过滤', () => {
    for (let i = 0; i < 200; i++) expect(checkNickname(randomNickname()).ok).toBe(true)
  })

  it('远端昵称不合规时替换为占位名', () => {
    expect(sanitizeRemoteNickname('傻逼', 'abcdef')).toBe('Turtle abcd')
    expect(sanitizeRemoteNickname(42, 'abcdef')).toBe('Turtle abcd')
    expect(sanitizeRemoteNickname('小龟', 'abcdef')).toBe('小龟')
  })
})
